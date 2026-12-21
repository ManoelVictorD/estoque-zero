import { afterEach, describe, expect, it, vi } from "vitest";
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

/** Auditoria quíntupla 21/12/2026 (frente F): o workflow agendado
 * "Elevação (mutação)" reprovou no HEAD com score 64,04 abaixo do
 * break 65 (36 sobreviventes + 5 sem cobertura em src/rateLimit.ts).
 * Os testes abaixo fixam o comportamento real das fronteiras que os
 * mutantes sobreviventes alteravam sem nenhum teste perceber:
 * expiração exata do desafio, operandos, teto de desafios, varredura
 * (throttle, expiração total/parcial, teto de chaves) e a fronteira
 * exata da janela deslizante sem a varredura mascarar o filtro. */
describe("fronteiras de evicção e expiração (mutação 21/12)", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("desafio vale no instante exato da expiração e recusa 1 ms depois", () => {
    vi.useFakeTimers();
    vi.setSystemTime(2_000_000);
    const store = new ChallengeStore();
    const noLimite = store.issue();
    const m1 = noLimite.question.match(/(\d+) \+ (\d+)/);
    const soma1 = Number(m1?.[1]) + Number(m1?.[2]);
    vi.setSystemTime(2_000_000 + 5 * 60 * 1000);
    expect(store.verify(noLimite.id, String(soma1))).toBe(true);
    const expirado = store.issue();
    const m2 = expirado.question.match(/(\d+) \+ (\d+)/);
    const soma2 = Number(m2?.[1]) + Number(m2?.[2]);
    vi.setSystemTime(2_000_000 + 5 * 60 * 1000 + 5 * 60 * 1000 + 1);
    expect(store.verify(expirado.id, String(soma2))).toBe(false);
  });

  it("operandos do desafio vão de 2 a 9 conforme o sorteio", () => {
    const store = new ChallengeStore();
    vi.spyOn(Math, "random").mockReturnValue(0);
    const minimo = store.issue();
    expect(minimo.question).toBe("Quanto é 2 + 2?");
    expect(store.verify(minimo.id, "4")).toBe(true);
    vi.spyOn(Math, "random").mockReturnValue(0.999_999);
    const maximo = store.issue();
    expect(maximo.question).toBe("Quanto é 9 + 9?");
    expect(store.verify(maximo.id, "18")).toBe(true);
  });

  it("emitir não apaga desafio vivo nem o que expira exatamente agora", () => {
    vi.useFakeTimers();
    vi.setSystemTime(3_000_000);
    const store = new ChallengeStore();
    const vivo = store.issue();
    const map = (
      store as unknown as {
        challenges: Map<string, { answer: number; expiresAt: number }>;
      }
    ).challenges;
    map.get(vivo.id)!.expiresAt = 3_000_000;
    store.issue();
    expect(map.has(vivo.id)).toBe(true);
    expect(map.size).toBe(2);
  });

  it("teto de desafios descarta só o mais antigo ao emitir", () => {
    const store = new ChallengeStore();
    const map = (
      store as unknown as {
        challenges: Map<string, { answer: number; expiresAt: number }>;
      }
    ).challenges;
    const futuro = Date.now() + 60_000;
    for (let i = 0; i < 10_000; i++) {
      map.set(`seed-${i}`, { answer: 4, expiresAt: futuro });
    }
    const novo = store.issue();
    expect(map.size).toBe(10_000);
    expect(map.has("seed-0")).toBe(false);
    expect(map.has("seed-1")).toBe(true);
    expect(map.has(novo.id)).toBe(true);
  });

  it("janela deslizante libera exatamente ao fim da janela", () => {
    vi.useFakeTimers();
    vi.setSystemTime(4_000_000);
    const rl = new RateLimiter();
    expect(rl.check("k", 1, 10_000).allowed).toBe(true);
    vi.setSystemTime(4_000_000 + 9_999);
    expect(rl.check("k", 1, 10_000).allowed).toBe(false);
    vi.setSystemTime(4_000_000 + 10_000);
    expect(rl.check("k", 1, 10_000).allowed).toBe(true);
  });

  it("varredura respeita o throttle de 60 s e roda no instante exato", () => {
    vi.useFakeTimers();
    vi.setSystemTime(5_000_000);
    const rl = new RateLimiter();
    rl.check("velha", 5, 1_000);
    const hits = (rl as unknown as { hits: Map<string, number[]> }).hits;
    vi.setSystemTime(5_000_000 + 59_999);
    rl.check("nova", 5, 1_000);
    expect(hits.has("velha")).toBe(true);
    vi.setSystemTime(5_000_000 + 60_000);
    rl.check("outra", 5, 1_000);
    expect(hits.has("velha")).toBe(false);
    expect(hits.has("nova")).toBe(true);
    expect(hits.has("outra")).toBe(true);
  });

  it("varredura apaga só a chave com todos os hits expirados, na fronteira", () => {
    vi.useFakeTimers();
    vi.setSystemTime(6_000_000);
    const rl = new RateLimiter();
    rl.check("velha", 5, 70_000);
    rl.check("mista", 5, 70_000);
    vi.setSystemTime(6_000_000 + 30_000);
    rl.check("mista", 5, 70_000);
    const hits = (rl as unknown as { hits: Map<string, number[]> }).hits;
    vi.setSystemTime(6_000_000 + 70_000);
    rl.check("nova", 5, 70_000);
    expect(hits.has("velha")).toBe(false);
    expect(hits.has("mista")).toBe(true);
    expect(hits.has("nova")).toBe(true);
  });

  it("com exatamente o teto de chaves a varredura não roda antes do throttle", () => {
    vi.useFakeTimers();
    vi.setSystemTime(7_000_000);
    const rl = new RateLimiter();
    rl.check("seed-0", 5, 60_000);
    const interno = rl as unknown as {
      hits: Map<string, number[]>;
      lastSweep: number;
    };
    for (let i = 1; i < 10_000; i++) interno.hits.set(`seed-${i}`, [7_000_000]);
    vi.setSystemTime(7_000_000 + 1_000);
    rl.check("seed-0", 5, 60_000);
    expect(interno.hits.size).toBe(10_000);
    expect(interno.lastSweep).toBe(7_000_000);
  });

  it("acima do teto descarta só o excedente mais antigo", () => {
    vi.useFakeTimers();
    vi.setSystemTime(8_000_000);
    const rl = new RateLimiter();
    const hits = (rl as unknown as { hits: Map<string, number[]> }).hits;
    for (let i = 0; i < 10_001; i++) hits.set(`seed-${i}`, [8_000_000]);
    rl.check("seed-10000", 5, 60_000);
    expect(hits.size).toBe(10_000);
    expect(hits.has("seed-0")).toBe(false);
    expect(hits.has("seed-1")).toBe(true);
    expect(hits.has("seed-10000")).toBe(true);
  });
});
