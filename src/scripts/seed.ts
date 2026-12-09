import { config } from "../config.js";
import { createDb } from "../db.js";
import { audit, createProduct, createTenant, createUser, getTenantBySlug } from "../store.js";
import { hashPassword } from "../passwords.js";

/**
 * Seed da demo: cria a loja "Mercado Exemplo" com produtos e um usuário
 * dono. A senha do dono VEM do ambiente e NUNCA é impressa (fail-closed):
 *   SEED_ADMIN_PASSWORD="SenhaForte123!" npm run seed
 * Sem a variável o seed aborta — gerar senha e imprimi-la no log era
 * registro de credencial em texto claro e foi removido.
 */
const DEMO_PRODUCTS = [
  { sku: "ARZ-001", name: "Arroz branco 5 kg", unit: "pct", category: "Mercearia", priceCents: 2490, stock: 42, minStock: 10 },
  { sku: "FEJ-002", name: "Feijão carioca 1 kg", unit: "pct", category: "Mercearia", priceCents: 890, stock: 8, minStock: 12 },
  { sku: "OLE-003", name: "Óleo de soja 900 ml", unit: "un", category: "Mercearia", priceCents: 740, stock: 3, minStock: 6 },
  { sku: "ACU-004", name: "Açúcar cristal 1 kg", unit: "pct", category: "Mercearia", priceCents: 490, stock: 25, minStock: 8 },
  { sku: "CAF-005", name: "Café torrado 500 g", unit: "pct", category: "Mercearia", priceCents: 1690, stock: 0, minStock: 5 },
  { sku: "LEI-006", name: "Leite UHT integral 1 L", unit: "un", category: "Laticínios", priceCents: 520, stock: 18, minStock: 12 },
  { sku: "SAB-007", name: "Sabão em pó 1 kg", unit: "pct", category: "Limpeza", priceCents: 1290, stock: 15, minStock: 5 },
  { sku: "PAP-008", name: "Papel higiênico 4 rolos", unit: "pct", category: "Limpeza", priceCents: 990, stock: 30, minStock: 10 },
];

const db = await createDb(config.databaseUrl);
let aborted = false;
try {
  const slug = process.env.SEED_TENANT_SLUG ?? "mercado-exemplo";
  const email = process.env.SEED_ADMIN_EMAIL ?? "dono@mercado-exemplo.local";
  let tenant = await getTenantBySlug(db.client, slug);
  if (!tenant) {
    tenant = await createTenant(db.client, { name: "Mercado Exemplo", slug });
    console.log(`Loja criada: ${tenant.name} (${tenant.slug})`);
  }
  const existing = await db.client.query(`SELECT id FROM users WHERE email = $1`, [email]);
  if (existing.rows.length > 0) {
    console.log(`Usuário ${email} já existe — nada a fazer.`);
  } else {
    const password = process.env.SEED_ADMIN_PASSWORD;
    if (!password) {
      console.error(
        "SEED_ADMIN_PASSWORD não definida — o seed não cria usuário sem senha conhecida. " +
          "Rode com SEED_ADMIN_PASSWORD=\"SenhaForte123!\" npm run seed.",
      );
      process.exitCode = 1;
      aborted = true;
    } else {
      const user = await createUser(db.client, {
        tenantId: tenant.id,
        email,
        passwordHash: await hashPassword(password),
        role: "owner",
      });
      await audit(db.client, {
        tenantId: tenant.id,
        actor: "seed",
        action: "tenant.seed",
        resource: `tenant:${tenant.id}`,
      });
      console.log(`Usuário dono criado: ${email} (senha definida via SEED_ADMIN_PASSWORD, não impressa).`);
      void user;
    }
  }
  if (!aborted) {
    for (const p of DEMO_PRODUCTS) {
      const found = await db.client.query(
        `SELECT id FROM products WHERE tenant_id = $1 AND sku = $2`,
        [tenant.id, p.sku],
      );
      if (found.rows.length === 0) {
        await createProduct(db.client, { tenantId: tenant.id, ...p });
      }
    }
    console.log(`Seed concluído: ${DEMO_PRODUCTS.length} produtos de demonstração.`);
  }
} finally {
  await db.close();
}
