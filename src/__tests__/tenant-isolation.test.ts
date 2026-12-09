import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setupTestApp, teardownTestApp, createProductViaApi, type TestContext } from "./helpers.js";

let ctx: TestContext;
let productB: { id: string };

beforeAll(async () => {
  ctx = await setupTestApp();
  const created = await createProductViaApi(ctx, ctx.cookieB, {
    sku: "ISO-001",
    name: "Produto da Loja B",
    stock: 5,
    minStock: 2,
    priceCents: 500,
  });
  expect(created.statusCode).toBe(201);
  productB = (created.body.product as { id: string });
});

afterAll(async () => {
  await teardownTestApp(ctx);
});

describe("isolamento multi-tenant (teste A/B — baseline B2/B9)", () => {
  it("loja A não lê o produto da loja B (404, não 403 — não revela existência)", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: `/api/products/${productB.id}`,
      headers: { cookie: ctx.cookieA },
    });
    expect(res.statusCode).toBe(404);
  });

  it("loja A não consegue dar saída no estoque da loja B", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/movements",
      headers: { cookie: ctx.cookieA },
      payload: { productId: productB.id, type: "out", quantity: 1, reason: "tentativa" },
    });
    expect(res.statusCode).toBe(404);
    // O saldo da loja B não mudou.
    const after = await ctx.app.inject({
      method: "GET",
      url: `/api/products/${productB.id}`,
      headers: { cookie: ctx.cookieB },
    });
    expect(JSON.parse(after.body).product.stock).toBe(5);
  });

  it("loja A não consegue alterar nem excluir o produto da loja B", async () => {
    const patch = await ctx.app.inject({
      method: "PATCH",
      url: `/api/products/${productB.id}`,
      headers: { cookie: ctx.cookieA },
      payload: { name: "Invadido" },
    });
    expect(patch.statusCode).toBe(404);
    const del = await ctx.app.inject({
      method: "DELETE",
      url: `/api/products/${productB.id}`,
      headers: { cookie: ctx.cookieA },
    });
    expect(del.statusCode).toBe(404);
  });

  it("loja A não vê movimentações nem alertas da loja B", async () => {
    const movs = await ctx.app.inject({
      method: "GET",
      url: `/api/movements?productId=${productB.id}`,
      headers: { cookie: ctx.cookieA },
    });
    expect(JSON.parse(movs.body).total).toBe(0);
    const alerts = await ctx.app.inject({
      method: "GET",
      url: "/api/alerts",
      headers: { cookie: ctx.cookieA },
    });
    expect(JSON.parse(alerts.body).total).toBe(0);
  });

  it("dashboard da loja A não mistura dados da loja B", async () => {
    const dash = await ctx.app.inject({
      method: "GET",
      url: "/api/dashboard",
      headers: { cookie: ctx.cookieA },
    });
    const body = JSON.parse(dash.body);
    expect(body.stats.totalProducts).toBe(0);
    expect(body.stats.stockValueCents).toBe(0);
  });

  it("tenant_id vindo do body é ignorado (o servidor usa o da sessão)", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/products",
      headers: { cookie: ctx.cookieA },
      payload: {
        sku: "ISO-002",
        name: "Tentativa de outro tenant",
        stock: 1,
        minStock: 0,
        tenantId: ctx.tenantB.id,
        tenant_id: ctx.tenantB.id,
      },
    });
    expect(res.statusCode).toBe(201);
    // O produto foi criado na loja A, não na B.
    const listB = await ctx.app.inject({
      method: "GET",
      url: "/api/products",
      headers: { cookie: ctx.cookieB },
    });
    expect(JSON.parse(listB.body).total).toBe(1);
    const listA = await ctx.app.inject({
      method: "GET",
      url: "/api/products",
      headers: { cookie: ctx.cookieA },
    });
    expect(JSON.parse(listA.body).total).toBe(1);
  });
});
