import argon2 from "argon2";
import type { FastifyInstance } from "fastify";
import { config } from "../config.js";
import type { Db } from "../db.js";
import { changePasswordSchema, loginSchema, signupSchema } from "../schemas.js";
import {
  audit,
  createTenant,
  createUser,
  getTenantBySlug,
  getUserByEmail,
  updateUserPassword,
} from "../store.js";
import {
  SESSION_COOKIE,
  createSession,
  destroyAllUserSessions,
  destroySession,
  getSessionUser,
  readSessionToken,
} from "../auth.js";
import { hashPassword, validateNewPassword, verifyDummyPassword, verifyPassword } from "../passwords.js";
import type { RateLimiter } from "../rateLimit.js";
import { rateLimitHook } from "../rateLimit.js";

type Deps = { db: Db; rateLimiter: RateLimiter };

/**
 * Autenticação (baseline B1/B8/B23):
 * - senha com hash argon2id (nunca em claro), mínimo 12, bloqueio de
 *   senha comum e checagem de vazamento (HIBP, k-anonimato);
 * - bloqueio progressivo após 5 falhas / 15 min por IP+conta;
 * - sessão opaca de 8 h com inatividade de 1 h, cookie HttpOnly +
 *   Secure (prod) + SameSite=Lax; logout invalida no servidor;
 * - erro genérico no login (não revela se o e-mail existe — A8);
 * - cadastro público DESLIGADO por padrão (ALLOW_PUBLIC_SIGNUP) — a loja
 *   é criada pelo seed/CLI; fail-closed.
 */
export async function authRoutes(app: FastifyInstance, deps: Deps): Promise<void> {
  const { db, rateLimiter } = deps;

  // Chave do rate limit: e-mail vem do body ANTES da validação zod —
  // tipo e tamanho são conferidos aqui e o valor entra hasheado e
  // truncado (auditoria 13/12: chave gigante/não-string quebrava ou
  // inchava o Map do RateLimiter).
  const loginLimitKey = (ip: string, email: unknown): string => {
    const normalized =
      typeof email === "string" && email.length <= 254 ? email.trim().toLowerCase() : "unknown";
    return `login:${ip}:${normalized}`;
  };

  app.post(
    "/api/auth/login",
    {
      preHandler: rateLimitHook(
        rateLimiter,
        (req) =>
          loginLimitKey(
            req.ip ?? "unknown",
            (req.body as { email?: unknown } | undefined)?.email,
          ),
        config.loginMaxAttempts,
        config.loginWindowMs,
        "Muitas tentativas. Aguarde e tente novamente.",
      ),
    },
    async (req, reply) => {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "E-mail ou senha inválidos." });
      }
      const { email, password } = parsed.data;
      const limitKey = loginLimitKey(req.ip ?? "unknown", email);
      const user = await getUserByEmail(db.client, email);
      // Timing (auditoria 13/12): usuário inexistente verifica contra um
      // hash dummy com o mesmo custo argon2 — sem isso, o tempo de
      // resposta revelava se o e-mail existe, apesar do erro genérico.
      const passwordOk = user
        ? await verifyPassword(user.password_hash, password)
        : await verifyDummyPassword(password);
      if (!user || !passwordOk) {
        return reply.code(401).send({ error: "E-mail ou senha inválidos." });
      }
      rateLimiter.reset(limitKey);
      const token = await createSession(db.client, user, config.sessionTtlMs);
      await audit(db.client, {
        tenantId: user.tenant_id,
        actor: user.email,
        action: "auth.login",
        resource: `user:${user.id}`,
      });
      reply.setCookie(SESSION_COOKIE, token, {
        httpOnly: true,
        secure: config.isProduction,
        sameSite: "lax",
        path: "/",
        maxAge: config.sessionTtlMs / 1000,
      });
      return { ok: true };
    },
  );

  app.post(
    "/api/auth/signup",
    {
      preHandler: rateLimitHook(
        rateLimiter,
        (req) => `signup:${req.ip ?? "unknown"}`,
        config.signupMaxPerHour,
        60 * 60 * 1000,
        "Muitas tentativas de cadastro. Aguarde e tente novamente.",
      ),
    },
    async (req, reply) => {
      if (!config.allowPublicSignup) {
        return reply.code(403).send({
          error: "Cadastro público desligado. A loja é criada pelo administrador (veja o README).",
        });
      }
      const parsed = signupSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "Dados inválidos. Confira os campos e tente novamente." });
      }
      const { storeName, slug, email, password } = parsed.data;
      const passwordError = await validateNewPassword(password);
      if (passwordError) return reply.code(400).send({ error: passwordError });
      if (await getUserByEmail(db.client, email)) {
        return reply.code(409).send({ error: "Já existe uma conta com esse e-mail." });
      }
      if (await getTenantBySlug(db.client, slug)) {
        return reply.code(409).send({ error: "Esse identificador de loja já está em uso." });
      }
      const tenant = await createTenant(db.client, { name: storeName, slug });
      const user = await createUser(db.client, {
        tenantId: tenant.id,
        email,
        passwordHash: await hashPassword(password),
        role: "owner",
      });
      await audit(db.client, {
        tenantId: tenant.id,
        actor: email,
        action: "tenant.create",
        resource: `tenant:${tenant.id}`,
      });
      const token = await createSession(db.client, user, config.sessionTtlMs);
      reply.setCookie(SESSION_COOKIE, token, {
        httpOnly: true,
        secure: config.isProduction,
        sameSite: "lax",
        path: "/",
        maxAge: config.sessionTtlMs / 1000,
      });
      return { ok: true, tenant: { id: tenant.id, name: tenant.name, slug: tenant.slug } };
    },
  );

  app.post("/api/auth/logout", async (req, reply) => {
    const token = readSessionToken(req);
    const session = await getSessionUser(db.client, token);
    if (session) {
      await audit(db.client, {
        tenantId: session.tenantId,
        actor: session.email,
        action: "auth.logout",
        resource: `user:${session.userId}`,
      });
    }
    await destroySession(db.client, token);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  });

  app.get("/api/auth/me", async (req, reply) => {
    const session = await getSessionUser(db.client, readSessionToken(req));
    // Sonda de sessão (AUD-05, 17/12/2026): sem sessão é estado normal
    // da tela de login, não erro — 401 sujava o console a cada abertura.
    if (!session) return { user: null, tenant: null };
    const tenant = await db.client.query(`SELECT id, name, slug, whatsapp_number, alerts_enabled FROM tenants WHERE id = $1`, [session.tenantId]);
    return {
      user: { id: session.userId, email: session.email, role: session.role },
      tenant: tenant.rows[0] ?? null,
    };
  });

  app.post("/api/auth/change-password", async (req, reply) => {
    const session = await getSessionUser(db.client, readSessionToken(req));
    if (!session) return reply.code(401).send({ error: "Não autenticado." });
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Senha nova inválida (mínimo 12 caracteres)." });
    }
    const user = await getUserByEmail(db.client, session.email);
    if (!user || !(await argon2.verify(user.password_hash, parsed.data.currentPassword))) {
      return reply.code(401).send({ error: "Senha atual incorreta." });
    }
    const passwordError = await validateNewPassword(parsed.data.newPassword);
    if (passwordError) return reply.code(400).send({ error: passwordError });
    await updateUserPassword(db.client, user.id, await hashPassword(parsed.data.newPassword));
    // Troca de senha desloga as outras sessões (baseline B23).
    await destroyAllUserSessions(db.client, user.id);
    const token = await createSession(db.client, user, config.sessionTtlMs);
    reply.setCookie(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: config.isProduction,
      sameSite: "lax",
      path: "/",
      maxAge: config.sessionTtlMs / 1000,
    });
    await audit(db.client, {
      tenantId: session.tenantId,
      actor: session.email,
      action: "auth.change-password",
      resource: `user:${user.id}`,
    });
    return { ok: true };
  });
}
