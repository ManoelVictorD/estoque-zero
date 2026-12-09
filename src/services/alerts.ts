import type { Db, DbClient } from "../db.js";
import { config } from "../config.js";
import {
  enqueueNotification,
  ensureActiveAlert,
  getTenantById,
  listPendingNotifications,
  markAlertNotified,
  markNotificationFailed,
  markNotificationSent,
  resolveAlertIfRecovered,
  type ProductRow,
} from "../store.js";
import { buildLowStockMessage, createWhatsAppSender, maskPhone, type WhatsAppSender } from "./whatsapp.js";

/**
 * Alertas de estoque mínimo (o coração do produto):
 * - depois de cada movimentação, o estoque é comparado com o mínimo;
 * - abaixo (ou igual) ao mínimo: cria o alerta ativo (se não existir) e
 *   enfileira a notificação na outbox (idempotente — sem duplicata);
 * - acima do mínimo: resolve o alerta ativo (a loja repôs).
 * O envio em si é feito pelo dispatcher (outbox), com retentativas.
 */
export async function evaluateStockAfterMovement(
  db: DbClient,
  tenantId: string,
  product: ProductRow,
): Promise<void> {
  if (product.stock <= product.min_stock) {
    const alert = await ensureActiveAlert(db, tenantId, product);
    if (!alert) return;
    const tenant = await getTenantById(db, tenantId);
    if (!tenant || !tenant.alerts_enabled) return;
    if (!tenant.whatsapp_number) return; // sem destino configurado: alerta fica no painel
    const message = buildLowStockMessage({
      storeName: tenant.name,
      productName: product.name,
      sku: product.sku,
      stock: product.stock,
      minStock: product.min_stock,
      unit: product.unit,
    });
    await enqueueNotification(db, {
      tenantId,
      alertId: alert.id,
      destination: tenant.whatsapp_number,
      message,
    });
  } else {
    await resolveAlertIfRecovered(db, tenantId, product);
  }
}

/** Reenfileira a notificação de um alerta ativo (botão "reenviar" do painel). */
export async function requeueAlertNotification(
  db: DbClient,
  tenantId: string,
  alertId: string,
): Promise<boolean> {
  const { rows } = await db.query(
    `SELECT a.*, p.name AS product_name, p.sku AS product_sku, p.unit, p.stock, p.min_stock
     FROM alerts a JOIN products p ON p.id = a.product_id
     WHERE a.id = $1 AND a.tenant_id = $2`,
    [alertId, tenantId],
  );
  const row = rows[0] as
    | { product_name: string; sku: string; unit: string; stock: number; min_stock: number }
    | undefined;
  if (!row) return false;
  const tenant = await getTenantById(db, tenantId);
  if (!tenant?.whatsapp_number) return false;
  const message = buildLowStockMessage({
    storeName: tenant.name,
    productName: row.product_name,
    sku: row.sku,
    stock: Number(row.stock),
    minStock: Number(row.min_stock),
    unit: row.unit,
  });
  await enqueueNotification(db, {
    tenantId,
    alertId,
    destination: tenant.whatsapp_number,
    message,
  });
  return true;
}

/**
 * Dispatcher da outbox: envia as notificações pendentes, com no máximo
 * N tentativas (depois disso, marca como falha — nunca perde o registro).
 * Retorna quantas foram enviadas e quantas falharam.
 */
export async function dispatchPendingNotifications(
  db: Db,
  sender: WhatsAppSender = createWhatsAppSender(),
): Promise<{ sent: number; failed: number }> {
  const pending = await listPendingNotifications(db.client);
  let sent = 0;
  let failed = 0;
  for (const n of pending) {
    const result = await sender.send(n.destination, n.message);
    if (result.ok) {
      await markNotificationSent(db.client, n.id);
      if (n.alert_id) await markAlertNotified(db.client, n.alert_id);
      sent++;
    } else {
      await markNotificationFailed(db.client, n.id, result.error ?? "Falha desconhecida.", config.notifyMaxAttempts);
      failed++;
    }
  }
  return { sent, failed };
}

/** Liga o dispatcher periódico (intervalo configurado). */
export function startNotificationDispatcher(db: Db): NodeJS.Timeout {
  return setInterval(() => {
    dispatchPendingNotifications(db).catch((err) => {
      console.error(`[dispatcher] falha ao enviar notificações: ${maskPhone(String(err?.message ?? err))}`);
    });
  }, config.notifyIntervalMs);
}
