import { randomUUID } from "node:crypto";
import { DataType, newDb } from "pg-mem";
import pg from "pg";

export type DbClient = {
  query: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount: number }>;
};

export type Db = {
  client: DbClient;
  /** "postgres" em produção (DATABASE_URL) ou "memory" na demo. */
  mode: "postgres" | "memory";
  /** Executa fn dentro de uma transação (BEGIN/COMMIT/ROLLBACK). */
  tx: <T>(fn: (client: DbClient) => Promise<T>) => Promise<T>;
  close: () => Promise<void>;
};

const MIGRATION_SQL = `
CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  whatsapp_number TEXT,
  alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'operator')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'un',
  category TEXT,
  price_cents INTEGER NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  min_stock INTEGER NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, sku)
);

CREATE TABLE IF NOT EXISTS movements (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('in', 'out')),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  reason TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'resolved')),
  threshold INTEGER NOT NULL,
  stock_at_trigger INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  notified_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  alert_id TEXT REFERENCES alerts(id) ON DELETE SET NULL,
  channel TEXT NOT NULL DEFAULT 'whatsapp',
  destination TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_tenant_stock
  ON products (tenant_id, stock, min_stock);
CREATE INDEX IF NOT EXISTS idx_movements_tenant_created
  ON movements (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_movements_product_created
  ON movements (product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_tenant_status
  ON alerts (tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_pending
  ON notifications (status, created_at);
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash
  ON sessions (token_hash);
CREATE INDEX IF NOT EXISTS idx_audit_tenant_created
  ON audit_log (tenant_id, created_at DESC);
`;

/** Gera um id opaco (UUID v4) — nunca sequencial, nunca adivinhável. */
export function newId(): string {
  return randomUUID();
}

function toClient(pool: pg.Pool): DbClient {
  return {
    query: async (text, params) => {
      const res = await pool.query(text, (params as unknown[]) ?? []);
      return { rows: res.rows as Record<string, unknown>[], rowCount: res.rowCount ?? 0 };
    },
  };
}

export async function createDb(databaseUrl: string): Promise<Db> {
  if (databaseUrl) {
    const pool = new pg.Pool({ connectionString: databaseUrl, max: 10 });
    const client = toClient(pool);
    await client.query(MIGRATION_SQL);
    return {
      client,
      mode: "postgres",
      tx: async <T>(fn: (c: DbClient) => Promise<T>): Promise<T> => {
        const pgClient = await pool.connect();
        try {
          await pgClient.query("BEGIN");
          const txClient: DbClient = {
            query: async (text, params) => {
              const res = await pgClient.query(text, (params as unknown[]) ?? []);
              return { rows: res.rows as Record<string, unknown>[], rowCount: res.rowCount ?? 0 };
            },
          };
          const out = await fn(txClient);
          await pgClient.query("COMMIT");
          return out;
        } catch (err) {
          await pgClient.query("ROLLBACK");
          throw err;
        } finally {
          pgClient.release();
        }
      },
      close: async () => {
        await pool.end();
      },
    };
  }

  // Demonstração: Postgres em memória (pg-mem), mesmo SQL, sem Docker.
  const mem = newDb({ autoCreateForeignKeyIndices: true });
  mem.public.registerFunction({
    name: "now",
    returns: DataType.timestamp,
    implementation: () => new Date(),
  });
  const { Pool } = mem.adapters.createPg();
  const pool = new Pool();
  const client = toClient(pool);
  await client.query(MIGRATION_SQL);
  return {
    client,
    mode: "memory",
    tx: async <T>(fn: (c: DbClient) => Promise<T>): Promise<T> => {
      const pgClient = await pool.connect();
      try {
        await pgClient.query("BEGIN");
        const txClient: DbClient = {
          query: async (text, params) => {
            const res = await pgClient.query(text, (params as unknown[]) ?? []);
            return { rows: res.rows as Record<string, unknown>[], rowCount: res.rowCount ?? 0 };
          },
        };
        const out = await fn(txClient);
        await pgClient.query("COMMIT");
        return out;
      } catch (err) {
        await pgClient.query("ROLLBACK");
        throw err;
      } finally {
        pgClient.release();
      }
    },
    close: async () => {
      await pool.end();
    },
  };
}
