import type { DbClient } from "./db.js";
import { newId } from "./db.js";

export type Tenant = {
  id: string;
  name: string;
  slug: string;
  whatsapp_number: string | null;
  alerts_enabled: boolean;
  created_at: string;
};

export type UserRow = {
  id: string;
  tenant_id: string;
  email: string;
  password_hash: string;
  role: "owner" | "operator";
};

export type ProductRow = {
  id: string;
  tenant_id: string;
  sku: string;
  name: string;
  unit: string;
  category: string | null;
  price_cents: number;
  stock: number;
  min_stock: number;
  created_at: string;
  updated_at: string;
};

export type MovementRow = {
  id: string;
  tenant_id: string;
  product_id: string;
  type: "in" | "out";
  quantity: number;
  reason: string;
  created_by: string | null;
  created_at: string;
  product_name?: string;
  product_sku?: string;
};

export type AlertRow = {
  id: string;
  tenant_id: string;
  product_id: string;
  status: "active" | "resolved";
  threshold: number;
  stock_at_trigger: number;
  created_at: string;
  resolved_at: string | null;
  notified_at: string | null;
  product_name?: string;
  product_sku?: string;
};

export type NotificationRow = {
  id: string;
  tenant_id: string;
  alert_id: string | null;
  channel: string;
  destination: string;
  message: string;
  status: "pending" | "sent" | "failed";
  attempts: number;
  last_error: string | null;
  created_at: string;
  sent_at: string | null;
};

// ---- tenants -------------------------------------------------------------

export async function createTenant(
  db: DbClient,
  input: { name: string; slug: string },
): Promise<Tenant> {
  const { rows } = await db.query(
    `INSERT INTO tenants (id, name, slug) VALUES ($1, $2, $3) RETURNING *`,
    [newId(), input.name, input.slug],
  );
  return rows[0] as Tenant;
}

export async function getTenantById(db: DbClient, id: string): Promise<Tenant | null> {
  const { rows } = await db.query(`SELECT * FROM tenants WHERE id = $1`, [id]);
  return (rows[0] as Tenant | undefined) ?? null;
}

export async function getTenantBySlug(db: DbClient, slug: string): Promise<Tenant | null> {
  const { rows } = await db.query(`SELECT * FROM tenants WHERE slug = $1`, [slug]);
  return (rows[0] as Tenant | undefined) ?? null;
}

export async function updateTenantSettings(
  db: DbClient,
  tenantId: string,
  input: { name?: string; whatsapp_number?: string | null; alerts_enabled?: boolean },
): Promise<Tenant | null> {
  const sets: string[] = [];
  const params: unknown[] = [];
  if (input.name !== undefined) {
    params.push(input.name);
    sets.push(`name = $${params.length}`);
  }
  if (input.whatsapp_number !== undefined) {
    params.push(input.whatsapp_number);
    sets.push(`whatsapp_number = $${params.length}`);
  }
  if (input.alerts_enabled !== undefined) {
    params.push(input.alerts_enabled);
    sets.push(`alerts_enabled = $${params.length}`);
  }
  if (sets.length === 0) return getTenantById(db, tenantId);
  params.push(tenantId);
  const { rows } = await db.query(
    `UPDATE tenants SET ${sets.join(", ")}, updated_at = now() WHERE id = $${params.length} RETURNING *`,
    params,
  );
  return (rows[0] as Tenant | undefined) ?? null;
}

// ---- users ---------------------------------------------------------------

export async function getUserByEmail(db: DbClient, email: string): Promise<UserRow | null> {
  const { rows } = await db.query(`SELECT * FROM users WHERE email = $1`, [email]);
  return (rows[0] as UserRow | undefined) ?? null;
}

export async function getUserById(db: DbClient, id: string): Promise<UserRow | null> {
  const { rows } = await db.query(`SELECT * FROM users WHERE id = $1`, [id]);
  return (rows[0] as UserRow | undefined) ?? null;
}

export async function createUser(
  db: DbClient,
  input: { tenantId: string; email: string; passwordHash: string; role?: "owner" | "operator" },
): Promise<UserRow> {
  const { rows } = await db.query(
    `INSERT INTO users (id, tenant_id, email, password_hash, role)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [newId(), input.tenantId, input.email, input.passwordHash, input.role ?? "owner"],
  );
  return rows[0] as UserRow;
}

export async function updateUserPassword(
  db: DbClient,
  userId: string,
  passwordHash: string,
): Promise<void> {
  await db.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [passwordHash, userId]);
}

// ---- products ------------------------------------------------------------

export async function createProduct(
  db: DbClient,
  input: {
    tenantId: string;
    sku: string;
    name: string;
    unit: string;
    category: string | null;
    priceCents: number;
    stock: number;
    minStock: number;
  },
): Promise<ProductRow> {
  const { rows } = await db.query(
    `INSERT INTO products (id, tenant_id, sku, name, unit, category, price_cents, stock, min_stock)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
    [
      newId(),
      input.tenantId,
      input.sku,
      input.name,
      input.unit,
      input.category,
      input.priceCents,
      input.stock,
      input.minStock,
    ],
  );
  return rows[0] as ProductRow;
}

export async function getProductById(
  db: DbClient,
  tenantId: string,
  id: string,
): Promise<ProductRow | null> {
  const { rows } = await db.query(
    `SELECT * FROM products WHERE id = $1 AND tenant_id = $2`,
    [id, tenantId],
  );
  return (rows[0] as ProductRow | undefined) ?? null;
}

export async function listProducts(
  db: DbClient,
  tenantId: string,
  opts: { q?: string; status?: "all" | "low" | "out" | "ok"; limit?: number; offset?: number },
): Promise<{ products: ProductRow[]; total: number }> {
  const where: string[] = [`tenant_id = $1`];
  const params: unknown[] = [tenantId];
  if (opts.q) {
    params.push(`%${opts.q.toLowerCase()}%`);
    where.push(`(LOWER(name) LIKE $${params.length} OR LOWER(sku) LIKE $${params.length})`);
  }
  if (opts.status === "low") where.push(`stock <= min_stock AND stock > 0`);
  if (opts.status === "out") where.push(`stock = 0`);
  if (opts.status === "ok") where.push(`stock > min_stock`);
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const offset = Math.max(opts.offset ?? 0, 0);
  const { rows } = await db.query(
    `SELECT * FROM products WHERE ${where.join(" AND ")} ORDER BY name ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset],
  );
  const count = await db.query(
    `SELECT COUNT(*)::int AS n FROM products WHERE ${where.join(" AND ")}`,
    params,
  );
  return { products: rows as ProductRow[], total: Number(count.rows[0]?.n ?? 0) };
}

export async function updateProduct(
  db: DbClient,
  tenantId: string,
  id: string,
  input: { name?: string; unit?: string; category?: string | null; priceCents?: number; minStock?: number },
): Promise<ProductRow | null> {
  const sets: string[] = [];
  const params: unknown[] = [];
  if (input.name !== undefined) {
    params.push(input.name);
    sets.push(`name = $${params.length}`);
  }
  if (input.unit !== undefined) {
    params.push(input.unit);
    sets.push(`unit = $${params.length}`);
  }
  if (input.category !== undefined) {
    params.push(input.category);
    sets.push(`category = $${params.length}`);
  }
  if (input.priceCents !== undefined) {
    params.push(input.priceCents);
    sets.push(`price_cents = $${params.length}::int`);
  }
  if (input.minStock !== undefined) {
    params.push(input.minStock);
    sets.push(`min_stock = $${params.length}::int`);
  }
  if (sets.length === 0) return getProductById(db, tenantId, id);
  params.push(id, tenantId);
  const { rows } = await db.query(
    `UPDATE products SET ${sets.join(", ")}, updated_at = now()
     WHERE id = $${params.length - 1} AND tenant_id = $${params.length} RETURNING *`,
    params,
  );
  return (rows[0] as ProductRow | undefined) ?? null;
}

export async function countMovementsForProduct(db: DbClient, productId: string): Promise<number> {
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS n FROM movements WHERE product_id = $1`,
    [productId],
  );
  return Number(rows[0]?.n ?? 0);
}

export async function deleteProduct(db: DbClient, tenantId: string, id: string): Promise<boolean> {
  const { rowCount } = await db.query(
    `DELETE FROM products WHERE id = $1 AND tenant_id = $2`,
    [id, tenantId],
  );
  return rowCount > 0;
}

// ---- movements (estoque) -------------------------------------------------
//
// A baixa é atômica: o UPDATE condicional só acontece quando há saldo
// suficiente — nunca deixa o estoque negativo, nem com requisições
// concorrentes (o banco decide, não a aplicação). Tudo dentro de uma
// transação: movimento + ajuste de saldo + avaliação de alerta.

export async function registerMovement(
  db: { tx: <T>(fn: (c: DbClient) => Promise<T>) => Promise<T> },
  input: {
    tenantId: string;
    productId: string;
    type: "in" | "out";
    quantity: number;
    reason: string;
    createdBy: string | null;
  },
): Promise<{ product: ProductRow; movement: MovementRow }> {
  return db.tx(async (tx) => {
    const product = await getProductById(tx, input.tenantId, input.productId);
    if (!product) {
      const err = new Error("Produto não encontrado.") as Error & { code?: string };
      err.code = "NOT_FOUND";
      throw err;
    }
    let updated: ProductRow | undefined;
    if (input.type === "in") {
      const { rows } = await tx.query(
        `UPDATE products SET stock = stock + $1::int, updated_at = now()
         WHERE id = $2 AND tenant_id = $3 RETURNING *`,
        [input.quantity, input.productId, input.tenantId],
      );
      updated = rows[0] as ProductRow | undefined;
    } else {
      const { rows } = await tx.query(
        `UPDATE products SET stock = stock - $1::int, updated_at = now()
         WHERE id = $2 AND tenant_id = $3 AND stock >= $1::int RETURNING *`,
        [input.quantity, input.productId, input.tenantId],
      );
      updated = rows[0] as ProductRow | undefined;
      if (!updated) {
        const err = new Error("Saldo insuficiente para essa saída.") as Error & { code?: string };
        err.code = "INSUFFICIENT_STOCK";
        throw err;
      }
    }
    if (!updated) throw new Error("Falha ao atualizar o estoque.");
    const { rows } = await tx.query(
      `INSERT INTO movements (id, tenant_id, product_id, type, quantity, reason, created_by)
       VALUES ($1, $2, $3, $4, $5::int, $6, $7) RETURNING *`,
      [newId(), input.tenantId, input.productId, input.type, input.quantity, input.reason, input.createdBy],
    );
    return { product: updated, movement: rows[0] as MovementRow };
  });
}

export async function listMovements(
  db: DbClient,
  tenantId: string,
  opts: { productId?: string; limit?: number; offset?: number },
): Promise<{ movements: MovementRow[]; total: number }> {
  const where = [`m.tenant_id = $1`];
  const params: unknown[] = [tenantId];
  if (opts.productId) {
    params.push(opts.productId);
    where.push(`m.product_id = $${params.length}`);
  }
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const offset = Math.max(opts.offset ?? 0, 0);
  const { rows } = await db.query(
    `SELECT m.*, p.name AS product_name, p.sku AS product_sku
     FROM movements m JOIN products p ON p.id = m.product_id
     WHERE ${where.join(" AND ")}
     ORDER BY m.created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset],
  );
  const count = await db.query(
    `SELECT COUNT(*)::int AS n FROM movements m WHERE ${where.join(" AND ")}`,
    params,
  );
  return { movements: rows as MovementRow[], total: Number(count.rows[0]?.n ?? 0) };
}

// ---- alerts --------------------------------------------------------------

/** Cria o alerta ativo do produto, se ainda não existir um. */
export async function ensureActiveAlert(
  db: DbClient,
  tenantId: string,
  product: ProductRow,
): Promise<AlertRow | null> {
  const existing = await db.query(
    `SELECT * FROM alerts WHERE tenant_id = $1 AND product_id = $2 AND status = 'active' ORDER BY created_at DESC LIMIT 1`,
    [tenantId, product.id],
  );
  if (existing.rows[0]) return existing.rows[0] as AlertRow;
  const { rows } = await db.query(
    `INSERT INTO alerts (id, tenant_id, product_id, status, threshold, stock_at_trigger)
     VALUES ($1, $2, $3, 'active', $4, $5) RETURNING *`,
    [newId(), tenantId, product.id, product.min_stock, product.stock],
  );
  return rows[0] as AlertRow;
}

/** Resolve o alerta ativo do produto quando o estoque volta acima do mínimo. */
export async function resolveAlertIfRecovered(
  db: DbClient,
  tenantId: string,
  product: ProductRow,
): Promise<void> {
  if (product.stock <= product.min_stock) return;
  await db.query(
    `UPDATE alerts SET status = 'resolved', resolved_at = now()
     WHERE tenant_id = $1 AND product_id = $2 AND status = 'active'`,
    [tenantId, product.id],
  );
}

export async function listAlerts(
  db: DbClient,
  tenantId: string,
  opts: { status?: "active" | "resolved" | "all"; limit?: number; offset?: number },
): Promise<{ alerts: AlertRow[]; total: number }> {
  const where = [`a.tenant_id = $1`];
  const params: unknown[] = [tenantId];
  if (opts.status && opts.status !== "all") {
    params.push(opts.status);
    where.push(`a.status = $${params.length}`);
  }
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const offset = Math.max(opts.offset ?? 0, 0);
  const { rows } = await db.query(
    `SELECT a.*, p.name AS product_name, p.sku AS product_sku
     FROM alerts a JOIN products p ON p.id = a.product_id
     WHERE ${where.join(" AND ")}
     ORDER BY a.created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset],
  );
  const count = await db.query(
    `SELECT COUNT(*)::int AS n FROM alerts a WHERE ${where.join(" AND ")}`,
    params,
  );
  return { alerts: rows as AlertRow[], total: Number(count.rows[0]?.n ?? 0) };
}

export async function getAlertById(
  db: DbClient,
  tenantId: string,
  id: string,
): Promise<AlertRow | null> {
  const { rows } = await db.query(
    `SELECT a.*, p.name AS product_name, p.sku AS product_sku
     FROM alerts a JOIN products p ON p.id = a.product_id
     WHERE a.id = $1 AND a.tenant_id = $2`,
    [id, tenantId],
  );
  return (rows[0] as AlertRow | undefined) ?? null;
}

export async function resolveAlert(db: DbClient, tenantId: string, id: string): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE alerts SET status = 'resolved', resolved_at = now()
     WHERE id = $1 AND tenant_id = $2 AND status = 'active'`,
    [id, tenantId],
  );
  return rowCount > 0;
}

// ---- notifications (outbox) ----------------------------------------------

export async function enqueueNotification(
  db: DbClient,
  input: { tenantId: string; alertId: string | null; destination: string; message: string },
): Promise<NotificationRow | null> {
  // Idempotência da outbox: não enfileira duas vezes a mesma notificação
  // pendente para o mesmo alerta e destino (A22).
  if (input.alertId) {
    const existing = await db.query(
      `SELECT * FROM notifications
       WHERE alert_id = $1 AND destination = $2 AND status = 'pending' LIMIT 1`,
      [input.alertId, input.destination],
    );
    if (existing.rows[0]) return existing.rows[0] as NotificationRow;
  }
  const { rows } = await db.query(
    `INSERT INTO notifications (id, tenant_id, alert_id, channel, destination, message)
     VALUES ($1, $2, $3, 'whatsapp', $4, $5) RETURNING *`,
    [newId(), input.tenantId, input.alertId, input.destination, input.message],
  );
  return rows[0] as NotificationRow;
}

export async function listPendingNotifications(
  db: DbClient,
  limit = 20,
): Promise<NotificationRow[]> {
  const { rows } = await db.query(
    `SELECT * FROM notifications WHERE status = 'pending' ORDER BY created_at ASC LIMIT $1`,
    [limit],
  );
  return rows as NotificationRow[];
}

export async function markNotificationSent(db: DbClient, id: string): Promise<void> {
  await db.query(
    `UPDATE notifications SET status = 'sent', sent_at = now() WHERE id = $1`,
    [id],
  );
}

export async function markNotificationFailed(
  db: DbClient,
  id: string,
  error: string,
  maxAttempts: number,
): Promise<void> {
  await db.query(
    `UPDATE notifications
     SET attempts = attempts + 1, last_error = $2,
         status = CASE WHEN attempts + 1 >= $3 THEN 'failed' ELSE 'pending' END
     WHERE id = $1`,
    [id, error.slice(0, 500), maxAttempts],
  );
}

export async function markAlertNotified(db: DbClient, alertId: string): Promise<void> {
  await db.query(
    `UPDATE alerts SET notified_at = now() WHERE id = $1`,
    [alertId],
  );
}

// ---- dashboard -----------------------------------------------------------

export async function dashboardStats(db: DbClient, tenantId: string): Promise<{
  totalProducts: number;
  lowStock: number;
  outOfStock: number;
  stockValueCents: number;
  movementsToday: number;
  activeAlerts: number;
}> {
  const q = async (sql: string, extraParams: unknown[] = []) => {
    const { rows } = await db.query(sql, [tenantId, ...extraParams]);
    return Number(rows[0]?.n ?? 0);
  };
  // Início do dia em JS (o pg-mem não converte CURRENT_DATE para timestamptz).
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [totalProducts, lowStock, outOfStock, stockValueCents, movementsToday, activeAlerts] =
    await Promise.all([
      q(`SELECT COUNT(*)::int AS n FROM products WHERE tenant_id = $1`),
      q(`SELECT COUNT(*)::int AS n FROM products WHERE tenant_id = $1 AND stock <= min_stock AND stock > 0`),
      q(`SELECT COUNT(*)::int AS n FROM products WHERE tenant_id = $1 AND stock = 0`),
      q(`SELECT COALESCE(SUM(price_cents * stock), 0)::int AS n FROM products WHERE tenant_id = $1`),
      q(
        `SELECT COUNT(*)::int AS n FROM movements
         WHERE tenant_id = $1 AND created_at >= $2`,
        [today.toISOString()],
      ),
      q(`SELECT COUNT(*)::int AS n FROM alerts WHERE tenant_id = $1 AND status = 'active'`),
    ]);
  return { totalProducts, lowStock, outOfStock, stockValueCents, movementsToday, activeAlerts };
}

export async function movementsPerDay(
  db: DbClient,
  tenantId: string,
  days = 7,
): Promise<{ day: string; entradas: number; saidas: number }[]> {
  // Agregação em JS (não em SQL): o `to_char`/interval do Postgres não
  // existe no pg-mem da demo — o mesmo SQL tem que rodar nos dois modos.
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const { rows } = await db.query(
    `SELECT type, quantity, created_at FROM movements
     WHERE tenant_id = $1 AND created_at >= $2`,
    [tenantId, since.toISOString()],
  );
  const byDay = new Map<string, { entradas: number; saidas: number }>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    byDay.set(d.toISOString().slice(0, 10), { entradas: 0, saidas: 0 });
  }
  for (const row of rows) {
    const day = new Date(String(row.created_at)).toISOString().slice(0, 10);
    const bucket = byDay.get(day);
    if (!bucket) continue;
    if (row.type === "in") bucket.entradas += Number(row.quantity);
    else bucket.saidas += Number(row.quantity);
  }
  return [...byDay.entries()].map(([day, v]) => ({ day, ...v }));
}

// ---- audit ---------------------------------------------------------------

export async function audit(
  db: DbClient,
  entry: { tenantId: string | null; actor: string; action: string; resource: string },
): Promise<void> {
  await db.query(
    `INSERT INTO audit_log (id, tenant_id, actor, action, resource) VALUES ($1, $2, $3, $4, $5)`,
    [newId(), entry.tenantId, entry.actor, entry.action, entry.resource],
  );
}

export async function listAuditLog(
  db: DbClient,
  tenantId: string,
  limit = 50,
): Promise<Record<string, unknown>[]> {
  const { rows } = await db.query(
    `SELECT * FROM audit_log WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT $2`,
    [tenantId, limit],
  );
  return rows;
}
