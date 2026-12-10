// fuzz-schemas.ts — fuzzing dos schemas Zod da API (A46, baseline v2.9).
//
// Entrada NÃO CONFIÁVEL: qualquer corpo JSON que chega às rotas da API.
// A propriedade prova que `safeParse` nunca lança exceção, para QUALQUER
// valor JSON, em todos os schemas — e que os valores aceitos respeitam os
// limites documentados em `src/schemas.ts` (baseline A9/A20).
// Erros de validação documentados: entrada fora do formato devolve
// `success === false` com mensagem em pt-BR — nunca exceção.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  alertsQuerySchema,
  changePasswordSchema,
  loginSchema,
  movementSchema,
  paginationSchema,
  productCreateSchema,
  productUpdateSchema,
  settingsSchema,
  signupSchema,
} from "../src/schemas";

const RUNS = Number(
  (
    globalThis as {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process?.env?.["FUZZ_RUNS"] ?? 1000,
);

const SCHEMAS = [
  ["login", loginSchema],
  ["signup", signupSchema],
  ["changePassword", changePasswordSchema],
  ["productCreate", productCreateSchema],
  ["productUpdate", productUpdateSchema],
  ["movement", movementSchema],
  ["settings", settingsSchema],
  ["pagination", paginationSchema],
  ["alertsQuery", alertsQuerySchema],
] as const;

describe("fuzzing dos schemas da API (A46)", () => {
  for (const [name, schema] of SCHEMAS) {
    it(`safeParse de ${name} nunca lança exceção`, () => {
      fc.assert(
        fc.property(fc.jsonValue(), (raw) => {
          const parsed = schema.safeParse(raw);
          expect(typeof parsed.success).toBe("boolean");
        }),
        { numRuns: RUNS },
      );
    });
  }

  it("produto aceito respeita os limites documentados", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (raw) => {
        const parsed = productCreateSchema.safeParse(raw);
        if (!parsed.success) return;
        const product = parsed.data;
        expect(product.name.length).toBeGreaterThanOrEqual(1);
        expect(product.name.length).toBeLessThanOrEqual(120);
        expect(Number.isInteger(product.priceCents)).toBe(true);
        expect(product.priceCents).toBeGreaterThanOrEqual(0);
        expect(product.priceCents).toBeLessThanOrEqual(999_999_999);
        expect(Number.isInteger(product.stock)).toBe(true);
        expect(product.stock).toBeGreaterThanOrEqual(0);
        expect(product.stock).toBeLessThanOrEqual(1_000_000);
        expect(Number.isInteger(product.minStock)).toBe(true);
        expect(product.minStock).toBeGreaterThanOrEqual(0);
        expect(product.minStock).toBeLessThanOrEqual(1_000_000);
      }),
      { numRuns: RUNS },
    );
  });

  it("movimentação aceita respeita os limites documentados", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (raw) => {
        const parsed = movementSchema.safeParse(raw);
        if (!parsed.success) return;
        const movement = parsed.data;
        expect(["in", "out"]).toContain(movement.type);
        expect(Number.isInteger(movement.quantity)).toBe(true);
        expect(movement.quantity).toBeGreaterThanOrEqual(1);
        expect(movement.quantity).toBeLessThanOrEqual(100_000);
      }),
      { numRuns: RUNS },
    );
  });
});
