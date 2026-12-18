import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setupTestApp, teardownTestApp, createProductViaApi, type TestContext } from "./helpers.js";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await setupTestApp();
});

afterAll(async () => {
  await teardownTestApp(ctx);
});

describe("CSP por header (ESP-04 18/12)", () => {
  it("script-src só 'self', sem unsafe-inline/eval; frame-ancestors 'none'", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/api/dashboard" });
    const csp = String(res.headers["content-security-policy"] ?? "");
    const scriptSrc = csp.split(";").map((d) => d.trim()).find((d) => d.startsWith("script-src")) ?? "";
    expect(scriptSrc).toBe("script-src 'self'");
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
  });
});

describe("autenticação", () => {
  it("login com senha errada retorna 401 genérico (não revela se o e-mail existe)", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: ctx.emailA, password: "SenhaErrada123!" },
    });
    expect(res.statusCode).toBe(401);
    expect(res.body).not.toContain(ctx.emailA);
    expect(JSON.parse(res.body).error).toBe("E-mail ou senha inválidos.");
  });

  it("login com e-mail inexistente retorna o mesmo 401 genérico", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "ninguem@exemplo.local", password: "SenhaErrada123!" },
    });
    expect(res.statusCode).toBe(401);
    expect(JSON.parse(res.body).error).toBe("E-mail ou senha inválidos.");
  });

  it("rota protegida sem sessão retorna 401", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/api/dashboard" });
    expect(res.statusCode).toBe(401);
  });

  it("/api/auth/me devolve usuário e loja da sessão", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { cookie: ctx.cookieA },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.user.email).toBe(ctx.emailA);
    expect(body.tenant.slug).toBe(ctx.tenantA.slug);
  });

  it("cadastro público desligado por padrão (fail-closed)", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/auth/signup",
      payload: { storeName: "Loja X", slug: "loja-x", email: "x@exemplo.local", password: "SenhaForte123!" },
    });
    expect(res.statusCode).toBe(403);
  });

  it("logout invalida a sessão no servidor", async () => {
    const login = await ctx.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: ctx.emailA, password: "SenhaForte123!" },
    });
    const cookie = String(login.headers["set-cookie"]).split(";")[0];
    const out = await ctx.app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { cookie },
    });
    expect(out.statusCode).toBe(200);
    const me = await ctx.app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { cookie },
    });
    // Sonda de sessão sem login: 200 com user null (AUD-05, 17/12/2026) —
    // 401 sujava o console da tela de login a cada abertura.
    expect(me.statusCode).toBe(200);
    expect(me.json()).toEqual({ user: null, tenant: null });
  });
});

describe("produtos e movimentações", () => {
  it("cria produto e lista só os da própria loja", async () => {
    const created = await createProductViaApi(ctx, ctx.cookieA, {
      sku: "TST-001",
      name: "Produto Teste",
      unit: "un",
      priceCents: 1000,
      stock: 10,
      minStock: 2,
    });
    expect(created.statusCode).toBe(201);
    const list = await ctx.app.inject({
      method: "GET",
      url: "/api/products",
      headers: { cookie: ctx.cookieA },
    });
    const body = JSON.parse(list.body);
    expect(body.total).toBe(1);
    expect(body.products[0].sku).toBe("TST-001");
    // A outra loja não vê nada.
    const listB = await ctx.app.inject({
      method: "GET",
      url: "/api/products",
      headers: { cookie: ctx.cookieB },
    });
    expect(JSON.parse(listB.body).total).toBe(0);
  });

  it("SKU duplicado na mesma loja retorna 409", async () => {
    const again = await createProductViaApi(ctx, ctx.cookieA, {
      sku: "TST-001",
      name: "Outro nome",
      stock: 1,
      minStock: 0,
    });
    expect(again.statusCode).toBe(409);
  });

  it("entrada soma e saída subtrai o saldo", async () => {
    const list = await ctx.app.inject({
      method: "GET",
      url: "/api/products",
      headers: { cookie: ctx.cookieA },
    });
    const product = JSON.parse(list.body).products[0];
    const out = await ctx.app.inject({
      method: "POST",
      url: "/api/movements",
      headers: { cookie: ctx.cookieA },
      payload: { productId: product.id, type: "out", quantity: 3, reason: "venda no balcão" },
    });
    expect(out.statusCode).toBe(201);
    expect(JSON.parse(out.body).product.stock).toBe(7);
    const inn = await ctx.app.inject({
      method: "POST",
      url: "/api/movements",
      headers: { cookie: ctx.cookieA },
      payload: { productId: product.id, type: "in", quantity: 5, reason: "compra do fornecedor" },
    });
    expect(JSON.parse(inn.body).product.stock).toBe(12);
  });

  it("saída maior que o saldo retorna 409 e NÃO deixa o estoque negativo", async () => {
    const list = await ctx.app.inject({
      method: "GET",
      url: "/api/products",
      headers: { cookie: ctx.cookieA },
    });
    const product = JSON.parse(list.body).products[0];
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/movements",
      headers: { cookie: ctx.cookieA },
      payload: { productId: product.id, type: "out", quantity: 9999, reason: "tentativa" },
    });
    expect(res.statusCode).toBe(409);
    const after = await ctx.app.inject({
      method: "GET",
      url: `/api/products/${product.id}`,
      headers: { cookie: ctx.cookieA },
    });
    expect(JSON.parse(after.body).product.stock).toBe(12);
  });

  it("movimentação com quantidade inválida retorna 400", async () => {
    const list = await ctx.app.inject({
      method: "GET",
      url: "/api/products",
      headers: { cookie: ctx.cookieA },
    });
    const product = JSON.parse(list.body).products[0];
    for (const bad of [0, -5, 1.5, "3"]) {
      const res = await ctx.app.inject({
        method: "POST",
        url: "/api/movements",
        headers: { cookie: ctx.cookieA },
        payload: { productId: product.id, type: "out", quantity: bad },
      });
      expect(res.statusCode).toBe(400);
    }
  });

  it("produto com movimentação não pode ser excluído (histórico preservado)", async () => {
    const list = await ctx.app.inject({
      method: "GET",
      url: "/api/products",
      headers: { cookie: ctx.cookieA },
    });
    const product = JSON.parse(list.body).products[0];
    const res = await ctx.app.inject({
      method: "DELETE",
      url: `/api/products/${product.id}`,
      headers: { cookie: ctx.cookieA },
    });
    expect(res.statusCode).toBe(409);
  });

  it("erro de rota desconhecida não vaza stack trace nem caminho interno", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: "/api/rota-que-nao-existe",
      headers: { cookie: ctx.cookieA },
    });
    expect(res.statusCode).toBe(404);
    expect(res.body).not.toContain("node_modules");
    expect(res.body).not.toContain("at ");
    expect(res.body).not.toContain("/home/");
  });
});
