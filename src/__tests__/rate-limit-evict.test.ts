import { describe, expect, it } from "vitest";
import { ChallengeStore, RateLimiter } from "../rateLimit.js";

/** Auditoria 13/12: RateLimiter/ChallengeStore sem evicção cresciam
 * a memória sem limite com chaves únicas forjadas. */
describe("evicção de memória (auditoria 13/12)", () => {
  it("RateLimiter descarta chaves acima do teto", () => {
    const rl = new RateLimiter();
    for (let i = 0; i < 20_000; i++) rl.check(`login:1.2.3.4:user${i}@x.com`, 5, 60_000);
    const size = (rl as unknown as { hits: Map<string, number[]> }).hits.size;
    expect(size).toBeLessThanOrEqual(10_001);
  });

  it("ChallengeStore remove expirados ao emitir", () => {
    const store = new ChallengeStore();
    const first = store.issue();
    const map = (store as unknown as { challenges: Map<string, { expiresAt: number }> }).challenges;
    map.get(first.id)!.expiresAt = Date.now() - 1;
    store.issue();
    expect(map.has(first.id)).toBe(false);
  });
});
