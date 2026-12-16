// Frescor: N/A por superfície inexistente (onda 4, 16/12/2026).
// src/scripts/seed.ts é seed de demonstração, não base de dados exibida;
// os dados reais vivem no Postgres do usuário. Este teste trava a premissa.
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("frescor de dados", () => {
  it("sem base de dados versionada exibida como atual", () => {
    expect(existsSync(new URL("../../data", import.meta.url))).toBe(false);
  });
});
