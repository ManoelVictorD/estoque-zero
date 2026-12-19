import { describe, expect, it, vi, afterEach } from "vitest";
import { ChallengeStore, RateLimiter, hashIp, rateLimitHook } from "../rateLimit.js";

// Elevação ESP-14: fronteiras exatas do rate limiter/desafio/hash
// (break de mutação elevado nesta passada).
describe("fronteiras do rate limiter", () => {
  afterEach(() => vi.useRealTimers());
  it("permite exatamente o limite e recusa o seguinte com retryAfter", () => {
    vi.useFakeTimers(); vi.setSystemTime(1_000_000);
    const rl = new RateLimiter();
    expect(rl.check("k", 2, 60_000)).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(rl.check("k", 2, 60_000).allowed).toBe(true);
    const negado = rl.check("k", 2, 60_000);
    expect(negado.allowed).toBe(false);
    expect(negado.retryAfterSeconds).toBe(60);
    vi.setSystemTime(1_000_000 + 59_999);
    expect(rl.check("k", 2, 60_000).retryAfterSeconds).toBe(1);
    vi.setSystemTime(1_000_000 + 60_000);
    expect(rl.check("k", 2, 60_000).allowed).toBe(true);
  });
  it("limite zero recusa sempre; reset libera só a chave", () => {
    const rl = new RateLimiter();
    expect(rl.check("z", 0, 60_000).allowed).toBe(false);
    rl.check("a", 1, 60_000); rl.check("b", 1, 60_000);
    rl.reset("a");
    expect(rl.check("a", 1, 60_000).allowed).toBe(true);
    expect(rl.check("b", 1, 60_000).allowed).toBe(false);
  });
  it("hashIp é determinístico, 32 hex e depende do segredo", () => {
    const h = hashIp("203.0.113.7", "segredo-a");
    expect(h).toMatch(/^[0-9a-f]{32}$/);
    expect(hashIp("203.0.113.7", "segredo-a")).toBe(h);
    expect(hashIp("203.0.113.7", "segredo-b")).not.toBe(h);
    expect(hashIp("203.0.113.8", "segredo-a")).not.toBe(h);
  });
  it("desafio: uso único, resposta errada e formato inválido recusam", () => {
    const store = new ChallengeStore();
    const { id, question } = store.issue();
    const m = question.match(/(\d+) \+ (\d+)/);
    const soma = Number(m?.[1]) + Number(m?.[2]);
    expect(store.verify(id, String(soma + 1))).toBe(false);
    expect(store.verify(id, String(soma))).toBe(false); // já consumido
    const outro = store.issue();
    const m2 = outro.question.match(/(\d+) \+ (\d+)/);
    expect(store.verify(outro.id, `${Number(m2?.[1]) + Number(m2?.[2])}.5`)).toBe(false);
    const terceiro = store.issue();
    const m3 = terceiro.question.match(/(\d+) \+ (\d+)/);
    expect(store.verify(terceiro.id, String(Number(m3?.[1]) + Number(m3?.[2])))).toBe(true);
    expect(store.verify("inexistente", "4")).toBe(false);
  });
  it("hook responde 429 com Retry-After só quando excede", async () => {
    const rl = new RateLimiter();
    const hook = rateLimitHook(rl, () => "ip:x", 1, 60_000, "devagar");
    interface FakeReply {
      headers: Record<string, string>; codeV: number; body: unknown;
      header(k: string, v: string): FakeReply;
      code(c: number): FakeReply;
      send(b: unknown): FakeReply;
    }
    const mk = (): FakeReply => {
      const r: FakeReply = { headers: {}, codeV: 0, body: null,
        header(k: string, v: string) { r.headers[k] = v; return r; },
        code(c: number) { r.codeV = c; return r; },
        send(b: unknown) { r.body = b; return r; } };
      return r;
    };
    const r1 = mk(); await hook({} as never, r1 as never);
    expect(r1.codeV).toBe(0);
    const r2 = mk(); await hook({} as never, r2 as never);
    expect(r2.codeV).toBe(429);
    expect(r2.headers["Retry-After"]).toBeDefined();
    expect(r2.body).toEqual({ error: "devagar" });
  });
});
