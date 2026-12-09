import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setupTestApp, teardownTestApp, createProductViaApi, type TestContext } from "./helpers.js";
import { evaluateStockAfterMovement, dispatchPendingNotifications } from "../services/alerts.js";
import { buildLowStockMessage, CloudWhatsAppSender } from "../services/whatsapp.js";
import { getProductById, listAlerts, listPendingNotifications } from "../store.js";

let ctx: TestContext;
let lowProduct: { id: string };

beforeAll(async () => {
  ctx = await setupTestApp();
  // Loja A com número de WhatsApp configurado.
  await ctx.app.inject({
    method: "PATCH",
    url: "/api/settings",
    headers: { cookie: ctx.cookieA },
    payload: { whatsappNumber: "+5511999999999" },
  });
  const created = await createProductViaApi(ctx, ctx.cookieA, {
    sku: "ALR-001",
    name: "Produto de Alerta",
    stock: 10,
    minStock: 5,
    priceCents: 100,
  });
  expect(created.statusCode).toBe(201);
  lowProduct = created.body.product as { id: string };
});

afterAll(async () => {
  await teardownTestApp(ctx);
});

describe("alerta de estoque mínimo", () => {
  it("saída que cruza o mínimo cria alerta ativo e enfileira notificação", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/movements",
      headers: { cookie: ctx.cookieA },
      payload: { productId: lowProduct.id, type: "out", quantity: 6, reason: "venda" },
    });
    expect(res.statusCode).toBe(201);
    expect(JSON.parse(res.body).product.stock).toBe(4);
    const { alerts, total } = await listAlerts(ctx.db.client, ctx.tenantA.id, { status: "active" });
    expect(total).toBe(1);
    expect(alerts[0].threshold).toBe(5);
    expect(alerts[0].stock_at_trigger).toBe(4);
    const pending = await listPendingNotifications(ctx.db.client);
    expect(pending.length).toBe(1);
    expect(pending[0].destination).toBe("+5511999999999");
    expect(pending[0].message).toContain("Produto de Alerta");
    expect(pending[0].message).toContain("4 un");
  });

  it("GET /api/alerts aceita status=active e status=resolved (regressão: 400 indevido)", async () => {
    for (const s of ["active", "resolved", "all"]) {
      const res = await ctx.app.inject({
        method: "GET",
        url: `/api/alerts?status=${s}`,
        headers: { cookie: ctx.cookieA },
      });
      expect(res.statusCode).toBe(200);
    }
  });

  it("segunda saída abaixo do mínimo NÃO duplica alerta nem notificação", async () => {
    await ctx.app.inject({
      method: "POST",
      url: "/api/movements",
      headers: { cookie: ctx.cookieA },
      payload: { productId: lowProduct.id, type: "out", quantity: 1, reason: "venda" },
    });
    const { total } = await listAlerts(ctx.db.client, ctx.tenantA.id, { status: "active" });
    expect(total).toBe(1);
    const pending = await listPendingNotifications(ctx.db.client);
    expect(pending.length).toBe(1);
  });

  it("dispatcher envia a notificação e marca alerta como notificado", async () => {
    const sent: { to: string; message: string }[] = [];
    const result = await dispatchPendingNotifications(ctx.db, {
      send: async (to, message) => {
        sent.push({ to, message });
        return { ok: true };
      },
    });
    expect(result.sent).toBe(1);
    expect(sent[0].to).toBe("+5511999999999");
    const pending = await listPendingNotifications(ctx.db.client);
    expect(pending.length).toBe(0);
    const { alerts } = await listAlerts(ctx.db.client, ctx.tenantA.id, { status: "active" });
    expect(alerts[0].notified_at).not.toBeNull();
  });

  it("entrada que repõe acima do mínimo resolve o alerta", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/movements",
      headers: { cookie: ctx.cookieA },
      payload: { productId: lowProduct.id, type: "in", quantity: 10, reason: "reposição" },
    });
    expect(res.statusCode).toBe(201);
    const { total: active } = await listAlerts(ctx.db.client, ctx.tenantA.id, { status: "active" });
    expect(active).toBe(0);
    const { total: resolved } = await listAlerts(ctx.db.client, ctx.tenantA.id, { status: "resolved" });
    expect(resolved).toBe(1);
  });

  it("produto criado já abaixo do mínimo nasce com alerta", async () => {
    const created = await createProductViaApi(ctx, ctx.cookieA, {
      sku: "ALR-002",
      name: "Já nasce baixo",
      stock: 1,
      minStock: 5,
    });
    expect(created.statusCode).toBe(201);
    const product = await getProductById(ctx.db.client, ctx.tenantA.id, (created.body.product as { id: string }).id);
    expect(product).not.toBeNull();
    const { alerts } = await listAlerts(ctx.db.client, ctx.tenantA.id, { status: "active" });
    expect(alerts.some((a) => a.product_id === product!.id)).toBe(true);
  });

  it("evaluateStockAfterMovement é idempotente (chamada direta duas vezes)", async () => {
    const product = await getProductById(ctx.db.client, ctx.tenantA.id, lowProduct.id);
    expect(product).not.toBeNull();
    // Baixa o estoque de novo para o nível de alerta via movimento direto.
    await ctx.app.inject({
      method: "POST",
      url: "/api/movements",
      headers: { cookie: ctx.cookieA },
      payload: { productId: lowProduct.id, type: "out", quantity: 9, reason: "venda" },
    });
    const p2 = await getProductById(ctx.db.client, ctx.tenantA.id, lowProduct.id);
    await evaluateStockAfterMovement(ctx.db.client, ctx.tenantA.id, p2!);
    await evaluateStockAfterMovement(ctx.db.client, ctx.tenantA.id, p2!);
    const { total } = await listAlerts(ctx.db.client, ctx.tenantA.id, { status: "active" });
    expect(total).toBe(2); // ALR-001 (de novo) + ALR-002
    const pending = await listPendingNotifications(ctx.db.client);
    expect(pending.length).toBe(2);
  });
});

describe("mensagem e provedor de WhatsApp", () => {
  it("mensagem de alerta traz loja, produto, saldo e mínimo — sem link", () => {
    const msg = buildLowStockMessage({
      storeName: "Mercado Exemplo",
      productName: "Arroz 5 kg",
      sku: "ARZ-001",
      stock: 2,
      minStock: 10,
      unit: "pct",
    });
    expect(msg).toContain("Mercado Exemplo");
    expect(msg).toContain("Arroz 5 kg (ARZ-001)");
    expect(msg).toContain("2 pct");
    expect(msg).toContain("10 pct");
    expect(msg).not.toContain("http");
  });

  it("Cloud API: sucesso com fetch mockado", async () => {
    const calls: unknown[] = [];
    const sender = new CloudWhatsAppSender("token-teste", "12345", "v20.0", (async (url: string, init: { body: string }) => {
      calls.push({ url, init });
      return { ok: true, status: 200, text: async () => `{"messages":[{"id":"wamid.1"}]}` };
    }) as never);
    const result = await sender.send("+5511999999999", "teste");
    expect(result.ok).toBe(true);
    expect(String((calls[0] as { url: string }).url)).toContain("graph.facebook.com/v20.0/12345/messages");
    const body = JSON.parse((calls[0] as { init: { body: string } }).init.body);
    expect(body.messaging_product).toBe("whatsapp");
    expect(body.to).toBe("+5511999999999");
    expect(body.type).toBe("text");
  });

  it("Cloud API: sem token configurado, falha sem tentar enviar", async () => {
    const sender = new CloudWhatsAppSender("", "", "v20.0", (async () => {
      throw new Error("não deveria ser chamado");
    }) as never);
    const result = await sender.send("+5511999999999", "teste");
    expect(result.ok).toBe(false);
  });

  it("Cloud API: HTTP 401 vira falha com o status (sem vazar o token)", async () => {
    const sender = new CloudWhatsAppSender("token-secreto-xyz", "12345", "v20.0", (async () => ({
      ok: false,
      status: 401,
      text: async () => "Unauthorized",
    })) as never);
    const result = await sender.send("+5511999999999", "teste");
    expect(result.ok).toBe(false);
    expect(result.error).toContain("401");
    expect(result.error).not.toContain("token-secreto-xyz");
  });
});
