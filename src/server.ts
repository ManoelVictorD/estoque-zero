import Fastify, { type FastifyError, type FastifyInstance } from "fastify";
import helmet from "@fastify/helmet";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";
import type { Db } from "./db.js";
import { authRoutes } from "./routes/auth.js";
import { apiRoutes } from "./routes/api.js";
import { RateLimiter } from "./rateLimit.js";

/**
 * Monta o servidor Fastify.
 *
 * Segurança (baseline A7/A20): helmet com CSP restritiva (sem
 * unsafe-inline/unsafe-eval em scripts), HSTS, nosniff; limite de body;
 * timeout de conexão; erro genérico sem vazar detalhe interno (A8).
 * A diretiva frame-ancestors vai SÓ por header (A39) — nunca em <meta>.
 */
export async function buildApp(db: Db): Promise<FastifyInstance> {
  const app = Fastify({
    logger: false,
    bodyLimit: config.bodyLimitBytes,
    connectionTimeout: 30_000,
    // O app roda atrás de proxy reverso (Caddy/nginx/Docker) que define o
    // X-Forwarded-For real; o rate limit usa esse IP. Sem proxy na frente,
    // um cliente pode forjar o XFF e driblar o limite — limitação registrada
    // no THREAT-MODEL (nunca exponha o app direto sem proxy em produção).
    trustProxy: true,
  });

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: "same-origin" },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  });
  await app.register(cookie);

  // Erro genérico: nunca vazar stack trace, caminho interno ou SQL (A8).
  app.setErrorHandler((error: FastifyError, _req, reply) => {
    const status = error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;
    const message =
      status >= 500
        ? "Erro interno. Tente novamente."
        : error.message || "Requisição inválida.";
    reply.code(status).send({ error: message });
  });

  const rateLimiter = new RateLimiter();

  // Rate limit da API com @fastify/rate-limit (baseline B8): aplicado a
  // TODAS as rotas da API (120/min por IP). É ele que o CodeQL
  // js/missing-rate-limiting reconhece como rate limiting. /health fica
  // fora (não é /api).
  await app.register(rateLimit, {
    global: true,
    max: config.apiRateLimitMaxPerMinute,
    timeWindow: config.apiRateLimitWindowMs,
    allowList: (req) => !req.url.startsWith("/api/"),
    errorResponseBuilder: (_req, context) => ({
      statusCode: 429,
      error: "Too Many Requests",
      message: "Muitas requisições. Aguarde e tente novamente.",
      retryAfter: Math.ceil(context.ttl / 1000),
    }),
  });

  app.addHook("onRequest", async (req, reply) => {
    // Permissions-Policy (A7): o helmet 13 não tem mais o middleware de
    // Permissions-Policy — o header é fixado manualmente em toda resposta.
    reply.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  });

  app.get("/health", async () => ({ ok: true, service: "estoque-zero", version: "1.0.0" }));

  await app.register(async (api) => {
    await authRoutes(api, { db, rateLimiter });
    await apiRoutes(api, { db, rateLimiter });
  });

  // Front-end (build do Vite) servido pelo próprio servidor em produção.
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const webDist = path.resolve(__dirname, "../web/dist");
  const hasWeb = existsSync(webDist);
  if (hasWeb) {
    await app.register(fastifyStatic, { root: webDist, prefix: "/" });
  }
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith("/api/")) {
      return reply.code(404).send({ error: "Rota não encontrada." });
    }
    if (hasWeb) {
      return reply.sendFile("index.html");
    }
    return reply.code(404).send({ error: "Rota não encontrada." });
  });

  return app;
}
