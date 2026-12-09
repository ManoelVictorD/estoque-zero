import { config } from "./config.js";
import { createDb } from "./db.js";
import { buildApp } from "./server.js";
import { dispatchPendingNotifications, startNotificationDispatcher } from "./services/alerts.js";

const db = await createDb(config.databaseUrl);
const app = await buildApp(db);

const dispatcher = startNotificationDispatcher(db);

await app.listen({ port: config.port, host: "0.0.0.0" });
console.log(
  `estoque-zero ouvindo em ${config.publicBaseUrl} ` +
    `(banco: ${db.mode}; whatsapp: ${config.whatsappProvider})`,
);
// Envia o que ficou pendente de uma execução anterior, sem esperar o ciclo.
void dispatchPendingNotifications(db).catch((err) => {
  console.error(`[dispatcher] falha inicial: ${err instanceof Error ? err.message : err}`);
});

const shutdown = async (): Promise<void> => {
  clearInterval(dispatcher);
  await app.close();
  await db.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
