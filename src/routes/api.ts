import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Db } from "../db.js";
import { newId } from "../db.js";
import {
  alertsQuerySchema,
  movementSchema,
  paginationSchema,
  productCreateSchema,
  productUpdateSchema,
  settingsSchema,
} from "../schemas.js";
import {
  audit,
  countMovementsForProduct,
  createProduct,
  dashboardStats,
  deleteProduct,
  getAlertById,
  getProductById,
  listAlerts,
  listAuditLog,
  listMovements,
  listProducts,
  movementsPerDay,
  registerMovement,
  resolveAlert,
  updateProduct,
  updateTenantSettings,
} from "../store.js";
import { getSessionUser, readSessionToken } from "../auth.js";
import { evaluateStockAfterMovement, requeueAlertNotification } from "../services/alerts.js";
import type { RateLimiter } from "../rateLimit.js";

type Deps = { db: Db; rateLimiter: RateLimiter };

/**
 * API do painel — tudo com isolamento por tenant (baseline B2/B9):
 * o tenant_id vem SEMPRE da sessão verificada no servidor, nunca do
 * body/query do cliente. Qualquer tentativa de acessar dado de outro
 * tenant retorna 404 (não revela que o recurso existe — A8).
 */
export async function apiRoutes(app: FastifyInstance, deps: Deps): Promise<void> {
  const { db } = deps;

  const requireSession = async (req: FastifyRequest, reply: FastifyReply) => {
    const session = await getSessionUser(db.client, readSessionToken(req));
    if (!session) {
      reply.code(401).send({ error: "Não autenticado." });
      return null;
    }
    return session;
  };

  // ---- dashboard ---------------------------------------------------------
  app.get("/api/dashboard", async (req, reply) => {
    const session = await requireSession(req, reply);
    if (!session) return;
    const [stats, low, recent, perDay] = await Promise.all([
      dashboardStats(db.client, session.tenantId),
      listProducts(db.client, session.tenantId, { status: "low", limit: 10 }),
      listMovements(db.client, session.tenantId, { limit: 8 }),
      movementsPerDay(db.client, session.tenantId, 7),
    ]);
    const outOfStock = await listProducts(db.client, session.tenantId, { status: "out", limit: 10 });
    return {
      stats,
      lowStock: low.products,
      outOfStock: outOfStock.products,
      recentMovements: recent.movements,
      perDay,
    };
  });

  // ---- produtos ----------------------------------------------------------
  app.get("/api/products", async (req, reply) => {
    const session = await requireSession(req, reply);
    if (!session) return;
    const parsed = paginationSchema.safeParse(req.query);
    if (!parsed.success) return reply.code(400).send({ error: "Parâmetros inválidos." });
    const { products, total } = await listProducts(db.client, session.tenantId, parsed.data);
    return { products, total };
  });

  app.post("/api/products", async (req, reply) => {
    const session = await requireSession(req, reply);
    if (!session) return;
    const parsed = productCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Dados do produto inválidos. Confira os campos." });
    }
    const sku = parsed.data.sku ?? `SKU-${newId().slice(0, 8).toUpperCase()}`;
    try {
      const product = await createProduct(db.client, {
        tenantId: session.tenantId,
        sku,
        name: parsed.data.name,
        unit: parsed.data.unit,
        category: parsed.data.category ?? null,
        priceCents: parsed.data.priceCents,
        stock: parsed.data.stock,
        minStock: parsed.data.minStock,
      });
      await audit(db.client, {
        tenantId: session.tenantId,
        actor: session.email,
        action: "product.create",
        resource: `product:${product.id}`,
      });
      // Produto criado já abaixo do mínimo nasce com alerta (dor do produto).
      await evaluateStockAfterMovement(db.client, session.tenantId, product);
      return reply.code(201).send({ product });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("duplicate key") || msg.includes("UNIQUE")) {
        return reply.code(409).send({ error: "Já existe um produto com esse SKU nesta loja." });
      }
      throw err;
    }
  });

  app.get("/api/products/:id", async (req, reply) => {
    const session = await requireSession(req, reply);
    if (!session) return;
    const product = await getProductById(db.client, session.tenantId, (req.params as { id: string }).id);
    if (!product) return reply.code(404).send({ error: "Produto não encontrado." });
    return { product };
  });

  app.patch("/api/products/:id", async (req, reply) => {
    const session = await requireSession(req, reply);
    if (!session) return;
    const parsed = productUpdateSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "Dados inválidos." });
    const product = await updateProduct(
      db.client,
      session.tenantId,
      (req.params as { id: string }).id,
      parsed.data,
    );
    if (!product) return reply.code(404).send({ error: "Produto não encontrado." });
    await audit(db.client, {
      tenantId: session.tenantId,
      actor: session.email,
      action: "product.update",
      resource: `product:${product.id}`,
    });
    // Mudança de mínimo pode criar ou resolver alerta.
    await evaluateStockAfterMovement(db.client, session.tenantId, product);
    return { product };
  });

  app.delete("/api/products/:id", async (req, reply) => {
    const session = await requireSession(req, reply);
    if (!session) return;
    if (session.role !== "owner") {
      return reply.code(403).send({ error: "Só o dono da loja pode excluir produtos." });
    }
    const id = (req.params as { id: string }).id;
    const product = await getProductById(db.client, session.tenantId, id);
    if (!product) return reply.code(404).send({ error: "Produto não encontrado." });
    // Histórico preservado: produto com movimentação não some (A22/B6).
    if ((await countMovementsForProduct(db.client, id)) > 0) {
      return reply.code(409).send({
        error: "O produto tem movimentações registradas e não pode ser excluído (histórico preservado).",
      });
    }
    await deleteProduct(db.client, session.tenantId, id);
    await audit(db.client, {
      tenantId: session.tenantId,
      actor: session.email,
      action: "product.delete",
      resource: `product:${id}`,
    });
    return { ok: true };
  });

  // ---- movimentações ------------------------------------------------------
  app.post("/api/movements", async (req, reply) => {
    const session = await requireSession(req, reply);
    if (!session) return;
    const parsed = movementSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Movimentação inválida. Confira produto, tipo e quantidade." });
    }
    try {
      const { product, movement } = await registerMovement(db, {
        tenantId: session.tenantId,
        productId: parsed.data.productId,
        type: parsed.data.type,
        quantity: parsed.data.quantity,
        reason: parsed.data.reason,
        createdBy: session.email,
      });
      await audit(db.client, {
        tenantId: session.tenantId,
        actor: session.email,
        action: `movement.${parsed.data.type}`,
        resource: `product:${product.id}`,
      });
      await evaluateStockAfterMovement(db.client, session.tenantId, product);
      return reply.code(201).send({ movement, product });
    } catch (err) {
      const code = (err as Error & { code?: string }).code;
      if (code === "NOT_FOUND") return reply.code(404).send({ error: "Produto não encontrado." });
      if (code === "INSUFFICIENT_STOCK") {
        return reply.code(409).send({ error: "Saldo insuficiente para essa saída." });
      }
      throw err;
    }
  });

  app.get("/api/movements", async (req, reply) => {
    const session = await requireSession(req, reply);
    if (!session) return;
    const parsed = paginationSchema.safeParse(req.query);
    if (!parsed.success) return reply.code(400).send({ error: "Parâmetros inválidos." });
    const { movements, total } = await listMovements(db.client, session.tenantId, parsed.data);
    return { movements, total };
  });

  // ---- alertas -----------------------------------------------------------
  app.get("/api/alerts", async (req, reply) => {
    const session = await requireSession(req, reply);
    if (!session) return;
    const parsed = alertsQuerySchema.safeParse(req.query);
    if (!parsed.success) return reply.code(400).send({ error: "Parâmetros inválidos." });
    const s = parsed.data.status ?? "all";
    const { alerts, total } = await listAlerts(db.client, session.tenantId, {
      status: s,
      limit: parsed.data.limit,
      offset: parsed.data.offset,
    });
    return { alerts, total };
  });

  app.post("/api/alerts/:id/resolve", async (req, reply) => {
    const session = await requireSession(req, reply);
    if (!session) return;
    const id = (req.params as { id: string }).id;
    const alert = await getAlertById(db.client, session.tenantId, id);
    if (!alert) return reply.code(404).send({ error: "Alerta não encontrado." });
    await resolveAlert(db.client, session.tenantId, id);
    await audit(db.client, {
      tenantId: session.tenantId,
      actor: session.email,
      action: "alert.resolve",
      resource: `alert:${id}`,
    });
    return { ok: true };
  });

  app.post("/api/alerts/:id/resend", async (req, reply) => {
    const session = await requireSession(req, reply);
    if (!session) return;
    const id = (req.params as { id: string }).id;
    const alert = await getAlertById(db.client, session.tenantId, id);
    if (!alert) return reply.code(404).send({ error: "Alerta não encontrado." });
    const ok = await requeueAlertNotification(db.client, session.tenantId, id);
    if (!ok) {
      return reply.code(409).send({
        error: "Não foi possível reenviar: configure o número de WhatsApp da loja nas Configurações.",
      });
    }
    return { ok: true };
  });

  // ---- configurações da loja ---------------------------------------------
  app.patch("/api/settings", async (req, reply) => {
    const session = await requireSession(req, reply);
    if (!session) return;
    if (session.role !== "owner") {
      return reply.code(403).send({ error: "Só o dono da loja pode alterar as configurações." });
    }
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "Configuração inválida." });
    const tenant = await updateTenantSettings(db.client, session.tenantId, {
      name: parsed.data.name,
      whatsapp_number: parsed.data.whatsappNumber,
      alerts_enabled: parsed.data.alertsEnabled,
    });
    if (!tenant) return reply.code(404).send({ error: "Loja não encontrada." });
    await audit(db.client, {
      tenantId: session.tenantId,
      actor: session.email,
      action: "tenant.settings",
      resource: `tenant:${tenant.id}`,
    });
    return { tenant };
  });

  // ---- trilha de auditoria (só leitura) ----------------------------------
  app.get("/api/audit-log", async (req, reply) => {
    const session = await requireSession(req, reply);
    if (!session) return;
    return { entries: await listAuditLog(db.client, session.tenantId) };
  });

  // ---- LGPD: exportar e apagar os próprios dados (B7) --------------------
  app.get("/api/account/export", async (req, reply) => {
    const session = await requireSession(req, reply);
    if (!session) return;
    const tenant = await db.client.query(`SELECT * FROM tenants WHERE id = $1`, [session.tenantId]);
    const products = await listProducts(db.client, session.tenantId, { limit: 200 });
    const movements = await listMovements(db.client, session.tenantId, { limit: 200 });
    const alerts = await listAlerts(db.client, session.tenantId, { status: "all", limit: 200 });
    return {
      exportedAt: new Date().toISOString(),
      tenant: tenant.rows[0] ?? null,
      products: products.products,
      movements: movements.movements,
      alerts: alerts.alerts,
    };
  });

  app.delete("/api/account", async (req, reply) => {
    const session = await requireSession(req, reply);
    if (!session) return;
    if (session.role !== "owner") {
      return reply.code(403).send({ error: "Só o dono da loja pode apagar a conta." });
    }
    await db.client.query(`DELETE FROM tenants WHERE id = $1`, [session.tenantId]);
    reply.clearCookie("estoquezero_session", { path: "/" });
    return { ok: true };
  });
}
