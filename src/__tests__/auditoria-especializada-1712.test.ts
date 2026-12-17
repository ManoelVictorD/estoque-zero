// Regressão AUD-03/AUD-04 (auditoria especializada 17/12/2026):
// login sem h1, sem anel de foco visível e erro cru "Erro 501" na tela.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("auditoria especializada 17/12 — login", () => {
  it("login tem h1 e foco visível global", () => {
    const login = readFileSync("web/src/pages/Login.tsx", "utf8");
    const css = readFileSync("web/src/index.css", "utf8");
    expect(login).toContain("<h1");
    expect(css).toContain(":focus-visible");
  });

  it("erro de API nunca vaza código cru para a tela", () => {
    const api = readFileSync("web/src/lib/api.ts", "utf8");
    expect(api).not.toContain("`Erro ${res.status}`");
    expect(api).toContain("E-mail ou senha incorretos.");
  });
});
