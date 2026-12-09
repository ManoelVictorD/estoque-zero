import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setupTestApp, teardownTestApp, createProductViaApi, type TestContext } from "./helpers.js";
import { isCommonPassword } from "../passwords.js";
import { movementSchema, productCreateSchema, settingsSchema } from "../schemas.js";

let ctx: TestContext;
let productId: string;

beforeAll(async () => {
  ctx = await setupTestApp();
  const created = await createProductViaApi(ctx, ctx.cookieA, {
    sku: "ADV-001",
    name: "Produto Adversário",
    stock: 20,
    minStock: 2,
  });
  productId = (created.body.product as { id: string }).id;
});

afterAll(async () => {
  await teardownTestApp(ctx);
});

describe("teste adversário (baseline A21) — tentativas de quebrar", () => {
  it("injeção de SQL no nome do produto não quebra o banco nem apaga dados", async () => {
    const evil = "'; DROP TABLE products; --";
    const created = await createProductViaApi(ctx, ctx.cookieA, {
      sku: "ADV-002",
      name: evil,
      stock: 1,
      minStock: 0,
    });
    expect(created.statusCode).toBe(201);
    const list = await ctx.app.inject({
      method: "GET",
      url: "/api/products",
      headers: { cookie: ctx.cookieA },
    });
    expect(list.statusCode).toBe(200);
    expect(JSON.parse(list.body).total).toBe(2);
  });

  it("payload XSS no nome é guardado como texto (o React escapa na renderização)", async () => {
    const xss = `<script>alert("xss")</script><img src=x onerror=alert(1)>`;
    const created = await createProductViaApi(ctx, ctx.cookieA, {
      sku: "ADV-003",
      name: xss,
      stock: 1,
      minStock: 0,
    });
    expect(created.statusCode).toBe(201);
    const fetched = await ctx.app.inject({
      method: "GET",
      url: `/api/products/${(created.body.product as { id: string }).id}`,
      headers: { cookie: ctx.cookieA },
    });
    expect(JSON.parse(fetched.body).product.name).toBe(xss);
  });

  it("login em rajada é bloqueado com 429 (força bruta)", async () => {
    const email = "alvo-bloqueio@exemplo.local";
    let lastStatus = 0;
    for (let i = 0; i < 7; i++) {
      const res = await ctx.app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email, password: "SenhaErrada123!" },
      });
      lastStatus = res.statusCode;
    }
    expect(lastStatus).toBe(429);
  });

  it("corpo gigante é recusado (limite de payload, A20)", async () => {
    const big = "x".repeat(200_000);
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/products",
      headers: { cookie: ctx.cookieA, "content-type": "application/json" },
      payload: big,
    });
    expect([400, 413]).toContain(res.statusCode);
  });

  it("string gigante num campo é recusada pela validação (A9)", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/products",
      headers: { cookie: ctx.cookieA },
      payload: { sku: "ADV-004", name: "x".repeat(5000), stock: 1, minStock: 0 },
    });
    expect(res.statusCode).toBe(400);
  });

  it("ID de produto malformado não derruba a API", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/movements",
      headers: { cookie: ctx.cookieA },
      payload: { productId: "../../etc/passwd", type: "out", quantity: 1 },
    });
    expect([400, 404]).toContain(res.statusCode);
  });

  it("sessão forjada (token aleatório) não autentica", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: "/api/dashboard",
      headers: { cookie: "estoquezero_session=" + "a".repeat(64) },
    });
    expect(res.statusCode).toBe(401);
  });

  it("operador não exclui produto nem muda configuração (só o dono)", async () => {
    // Cria um operador na loja A diretamente no banco.
    const { createUser } = await import("../store.js");
    const { hashPassword } = await import("../passwords.js");
    await createUser(ctx.db.client, {
      tenantId: ctx.tenantA.id,
      email: "operador@exemplo.local",
      passwordHash: await hashPassword("SenhaForte123!"),
      role: "operator",
    });
    const login = await ctx.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "operador@exemplo.local", password: "SenhaForte123!" },
    });
    const cookie = String(login.headers["set-cookie"]).split(";")[0];
    const del = await ctx.app.inject({
      method: "DELETE",
      url: `/api/products/${productId}`,
      headers: { cookie },
    });
    expect(del.statusCode).toBe(403);
    const settings = await ctx.app.inject({
      method: "PATCH",
      url: "/api/settings",
      headers: { cookie },
      payload: { whatsappNumber: "+5511888888888" },
    });
    expect(settings.statusCode).toBe(403);
  });
});

describe("validação de entrada (baseline A9)", () => {
  it("schemas rejeitam o que é inválido e aceitam o que é válido", () => {
    expect(productCreateSchema.safeParse({ name: "", stock: 1 }).success).toBe(false);
    expect(productCreateSchema.safeParse({ name: "Ok", stock: -1 }).success).toBe(false);
    expect(productCreateSchema.safeParse({ name: "Ok", stock: 1.5 }).success).toBe(false);
    expect(productCreateSchema.safeParse({ name: "Ok", stock: 1 }).success).toBe(true);
    expect(movementSchema.safeParse({ productId: "x", type: "sell", quantity: 1 }).success).toBe(false);
    expect(movementSchema.safeParse({ productId: "x", type: "out", quantity: 0 }).success).toBe(false);
    expect(settingsSchema.safeParse({ whatsappNumber: "11999999999" }).success).toBe(false);
    expect(settingsSchema.safeParse({ whatsappNumber: "+5511999999999" }).success).toBe(true);
    expect(settingsSchema.safeParse({ whatsappNumber: null }).success).toBe(true);
  });

  it("senhas comuns são bloqueadas", () => {
    expect(isCommonPassword("123456789012")).toBe(true);
    expect(isCommonPassword("SenhaForte123!")).toBe(false);
  });
});
