import { createHash, randomBytes } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";

/**
 * Rate limiting em memória por chave (IP + rota) — baseline B8.
 * Janela deslizante simples: conta os hits na janela e recusa com 429
 * quando passa do limite. Em produção multi-instância, trocar por Redis
 * (a interface é a mesma: `check(key, limit, windowMs)`).
 */
export class RateLimiter {
  private hits = new Map<string, number[]>();
  private lastSweep = 0;
  /** Teto de chaves retidas (auditoria 13/12): sem evicção, chaves únicas
   * (ex.: e-mails forjados no login) cresciam a memória sem limite. */
  private static readonly MAX_KEYS = 10_000;

  /** Remove chaves cuja janela já expirou por completo (varredura no
   * máximo 1×/min) e, se ainda acima do teto, descarta as mais antigas. */
  private sweep(now: number, windowMs: number): void {
    if (now - this.lastSweep < 60_000 && this.hits.size <= RateLimiter.MAX_KEYS) return;
    this.lastSweep = now;
    for (const [k, list] of this.hits) {
      if (list.every((t) => now - t >= windowMs)) this.hits.delete(k);
    }
    while (this.hits.size > RateLimiter.MAX_KEYS) {
      const oldest = this.hits.keys().next().value;
      if (oldest === undefined) break;
      this.hits.delete(oldest);
    }
  }

  check(key: string, limit: number, windowMs: number): { allowed: boolean; retryAfterSeconds: number } {
    const now = Date.now();
    this.sweep(now, windowMs);
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length >= limit) {
      const oldest = list[0] ?? now;
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)) };
    }
    list.push(now);
    this.hits.set(key, list);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  reset(key: string): void {
    this.hits.delete(key);
  }
}

/**
 * Fábrica de middleware de rate limit (hook `preHandler` do Fastify).
 *
 * O limite é aplicado ANTES do handler, como middleware da rota — é a
 * forma que o CodeQL `js/missing-rate-limiting` reconhece: a checagem
 * feita dentro do handler não conta para a query (ela exige a rota
 * guardada por um middleware de rate limiting). O comportamento é o
 * mesmo da checagem que existia dentro dos handlers: mesma chave,
 * mesmo limite, mesma janela, 429 com `Retry-After`.
 *
 * Uso na definição da rota:
 * `{ preHandler: rateLimitHook(rateLimiter, keyFn, limit, windowMs, mensagem) }`
 * A chave é derivada da requisição (IP e, quando houver, o identificador
 * da operação — e-mail no login, usuário da sessão no painel).
 */
export function rateLimitHook(
  rateLimiter: RateLimiter,
  keyFn: (req: FastifyRequest) => string,
  limit: number,
  windowMs: number,
  message: string,
): (req: FastifyRequest, reply: FastifyReply) => Promise<void> {
  return async (req, reply) => {
    const result = rateLimiter.check(keyFn(req), limit, windowMs);
    if (!result.allowed) {
      reply.header("Retry-After", String(result.retryAfterSeconds));
      reply.code(429).send({ error: message });
    }
  };
}

/** Hash do IP para registro (LGPD: nunca guardar o IP em claro). */
export function hashIp(ip: string, secret: string): string {
  return createHash("sha256").update(`${secret}:${ip}`).digest("hex").slice(0, 32);
}

/**
 * Desafio anti-spam simples (soma de dois números) — baseline B21.
 * O servidor guarda a resposta por 5 min; o cliente resolve e devolve.
 * Junto com o honeypot e o rate limit por IP, barra bots triviais sem
 * exigir conta externa de CAPTCHA. Evolução: Turnstile/hCaptcha.
 */
export class ChallengeStore {
  private challenges = new Map<string, { answer: number; expiresAt: number }>();

  issue(): { id: string; question: string } {
    // Evicção (auditoria 13/12): desafios expirados nunca eram removidos
    // se ninguém tentasse verificar — crescimento sem limite do Map.
    const now = Date.now();
    for (const [k, v] of this.challenges) {
      if (now > v.expiresAt) this.challenges.delete(k);
    }
    while (this.challenges.size >= 10_000) {
      const oldest = this.challenges.keys().next().value;
      if (oldest === undefined) break;
      this.challenges.delete(oldest);
    }
    const a = 2 + Math.floor(Math.random() * 8);
    const b = 2 + Math.floor(Math.random() * 8);
    const id = randomBytes(16).toString("hex");
    this.challenges.set(id, { answer: a + b, expiresAt: Date.now() + 5 * 60 * 1000 });
    return { id, question: `Quanto é ${a} + ${b}?` };
  }

  /** Consome o desafio (uso único) e diz se a resposta está certa. */
  verify(id: string, answerRaw: string): boolean {
    const entry = this.challenges.get(id);
    this.challenges.delete(id);
    if (!entry || Date.now() > entry.expiresAt) return false;
    const answer = Number(answerRaw);
    return Number.isInteger(answer) && answer === entry.answer;
  }
}
