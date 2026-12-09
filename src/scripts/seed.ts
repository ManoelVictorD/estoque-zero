import { randomBytes } from "node:crypto";
import { config } from "../config.js";
import { createDb } from "../db.js";
import { audit, createProduct, createTenant, createUser, getTenantBySlug } from "../store.js";
import { hashPassword } from "../passwords.js";

/**
 * Seed da demo: cria a loja "Mercado Exemplo" com produtos e um usuário
 * dono, e imprime a senha gerada UMA vez no log. Rode com:
 *   npm run seed
 *
 * A senha é efêmera e impressa no log da primeira subida (mesmo padrão do
 * cobra-pix). Para senha fixa, gere com `npm run hash-password` e use
 * ADMIN_PASSWORD_HASH / SEED_* no ambiente.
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
    const password = process.env.SEED_ADMIN_PASSWORD ?? randomBytes(9).toString("base64url");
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
    console.log(`Usuário dono criado: ${email}`);
    console.log(`Senha inicial (anote — só aparece aqui): ${password}`);
    void user;
  }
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
} finally {
  await db.close();
}
