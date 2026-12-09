import type { FastifyInstance } from "fastify";
import { createDb, type Db } from "../db.js";
import { buildApp } from "../server.js";
import { createTenant, createUser } from "../store.js";
import { hashPassword } from "../passwords.js";

export type TestContext = {
  app: FastifyInstance;
  db: Db;
  tenantA: { id: string; slug: string };
  tenantB: { id: string; slug: string };
  cookieA: string;
  cookieB: string;
  emailA: string;
  emailB: string;
};

let counter = 0;

/** Cria o app com banco em memória + 2 lojas isoladas, com login feito. */
export async function setupTestApp(): Promise<TestContext> {
  counter++;
  const db = await createDb("");
  const app = await buildApp(db);
  await app.ready();

  const mkTenant = async (suffix: string) => {
    const tenant = await createTenant(db.client, {
      name: `Loja ${suffix}`,
      slug: `loja-${suffix}-${counter}`,
    });
    const email = `dono-${suffix}-${counter}@exemplo.local`;
    await createUser(db.client, {
      tenantId: tenant.id,
      email,
      passwordHash: await hashPassword("SenhaForte123!"),
      role: "owner",
    });
    return { tenant, email };
  };

  const a = await mkTenant("a");
  const b = await mkTenant("b");

  const login = async (email: string): Promise<string> => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email, password: "SenhaForte123!" },
    });
    if (res.statusCode !== 200) throw new Error(`login falhou: ${res.statusCode} ${res.body}`);
    const setCookie = res.headers["set-cookie"];
    const raw = Array.isArray(setCookie) ? setCookie[0] : (setCookie ?? "");
    return raw.split(";")[0];
  };

  const cookieA = await login(a.email);
  const cookieB = await login(b.email);

  return {
    app,
    db,
    tenantA: { id: a.tenant.id, slug: a.tenant.slug },
    tenantB: { id: b.tenant.id, slug: b.tenant.slug },
    cookieA,
    cookieB,
    emailA: a.email,
    emailB: b.email,
  };
}

export async function teardownTestApp(ctx: TestContext): Promise<void> {
  await ctx.app.close();
  await ctx.db.close();
}

export async function createProductViaApi(
  ctx: TestContext,
  cookie: string,
  input: Record<string, unknown>,
): Promise<{ statusCode: number; body: Record<string, unknown> }> {
  const res = await ctx.app.inject({
    method: "POST",
    url: "/api/products",
    headers: { cookie },
    payload: input,
  });
  return { statusCode: res.statusCode, body: JSON.parse(res.body) as Record<string, unknown> };
}
