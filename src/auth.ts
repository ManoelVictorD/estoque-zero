import { createHash, randomBytes } from "node:crypto";
import type { FastifyRequest } from "fastify";
import type { DbClient } from "./db.js";
import { newId } from "./db.js";
import { config } from "./config.js";

export const SESSION_COOKIE = "estoquezero_session";

export type SessionUser = {
  userId: string;
  tenantId: string;
  email: string;
  role: "owner" | "operator";
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(
  db: DbClient,
  user: { id: string },
  ttlMs: number,
): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();
  await db.query(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, last_seen_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [newId(), user.id, hashToken(token), expiresAt, new Date().toISOString()],
  );
  return token;
}

export async function getSessionUser(
  db: DbClient,
  token: string | undefined,
): Promise<SessionUser | null> {
  if (!token) return null;
  const { rows } = await db.query(
    `SELECT u.id AS user_id, u.tenant_id, u.email, u.role, s.expires_at, s.last_seen_at, s.id AS session_id
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1`,
    [hashToken(token)],
  );
  const row = rows[0] as
    | {
        user_id: string;
        tenant_id: string;
        email: string;
        role: "owner" | "operator";
        expires_at: string;
        last_seen_at: string;
        session_id: string;
      }
    | undefined;
  if (!row) return null;
  const now = Date.now();
  // Sessão expirada (absoluta) ou inativa há mais de 1 h (baseline B23).
  if (new Date(row.expires_at).getTime() <= now) return null;
  if (now - new Date(row.last_seen_at).getTime() > config.sessionInactivityMs) return null;
  // Renova a marca de atividade (sem estender o prazo absoluto).
  await db.query(`UPDATE sessions SET last_seen_at = now() WHERE id = $1`, [row.session_id]);
  return { userId: row.user_id, tenantId: row.tenant_id, email: row.email, role: row.role };
}

export async function destroySession(db: DbClient, token: string | undefined): Promise<void> {
  if (!token) return;
  await db.query(`DELETE FROM sessions WHERE token_hash = $1`, [hashToken(token)]);
}

export async function destroyAllUserSessions(db: DbClient, userId: string): Promise<void> {
  await db.query(`DELETE FROM sessions WHERE user_id = $1`, [userId]);
}

/** Lê o token da sessão do cookie (ou do header Authorization: Bearer). */
export function readSessionToken(req: FastifyRequest): string | undefined {
  const fromCookie = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
  if (fromCookie) return fromCookie;
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) return auth.slice("Bearer ".length);
  return undefined;
}
