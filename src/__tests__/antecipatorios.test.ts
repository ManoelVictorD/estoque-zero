// Testes antecipatórios (A109): concorrência/race + metamórfico do rate limiter.
import { describe, expect, it } from "vitest";
import { RateLimiter } from "../rateLimit.js";

describe("antecipatórios", () => {
  it("concorrência/race: rajada paralela nunca passa do limite", async () => {
    const limiter = new RateLimiter();
    const resultados = await Promise.all(
      Array.from({ length: 200 }, async () => limiter.check("login:a@b.c", 30, 60_000).allowed),
    );
    expect(resultados.filter(Boolean)).toHaveLength(30);
  });
  it("metamórfico: chaves distintas têm orçamentos independentes", () => {
    const limiter = new RateLimiter();
    for (let i = 0; i < 5; i++) limiter.check("a", 5, 60_000);
    expect(limiter.check("a", 5, 60_000).allowed).toBe(false);
    expect(limiter.check("b", 5, 60_000).allowed).toBe(true);
    limiter.reset("a");
    expect(limiter.check("a", 5, 60_000).allowed).toBe(true);
  });
});
