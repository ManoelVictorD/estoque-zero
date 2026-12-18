import "dotenv/config";
import { randomBytes } from "node:crypto";

/**
 * Configuração central. Regra fail-closed (baseline A30/A10 + ESP-11
 * 18/12/2026): NODE_ENV é allowlist com apelidos canonizados — antes,
 * produção era só o literal "production", NODE_ENV=prod caía no
 * SERVER_SECRET público dev-only e SERVER_SECRET="" vazio passava em
 * produção (o `??` não tratava string vazia). Valor desconhecido não
 * sobe; sem NODE_ENV o padrão é production; o segredo público só
 * existe em development explícito (em test, segredo efêmero gerado
 * por processo; em homologação/produção, SERVER_SECRET >= 16 é
 * obrigatório e o servidor não sobe sem ele).
 */
export type NodeEnv = "production" | "development" | "test" | "staging";

const APELIDOS: Record<NodeEnv, ReadonlySet<string>> = {
  production: new Set(["production", "prod", "producao", "produção", "prd", "live"]),
  development: new Set(["development", "dev", "desenvolvimento", "local"]),
  test: new Set(["test", "testing", "teste"]),
  staging: new Set(["staging", "stage", "homolog", "homologacao", "homologação", "hml", "qa"]),
};

export function parseNodeEnv(bruto: string | undefined = process.env.NODE_ENV): NodeEnv {
  const normalizado = (bruto ?? "").trim().toLowerCase();
  if (!normalizado) return "production"; // padrão fail-closed
  for (const [canonico, apelidos] of Object.entries(APELIDOS) as [NodeEnv, ReadonlySet<string>][]) {
    if (apelidos.has(normalizado)) return canonico;
  }
  throw new Error(
    `NODE_ENV desconhecido: "${normalizado}" (use production/prod, development/dev, ` +
      "test ou staging/homologacao). Valor não reconhecido aborta a subida — " +
      "nunca vira development.",
  );
}

/** True para qualquer apelido de produção (cookie Secure etc.). */
export function isProductionEnv(bruto: string | undefined = process.env.NODE_ENV): boolean {
  return parseNodeEnv(bruto) === "production";
}

const nodeEnv = parseNodeEnv();

function serverSecret(): string {
  const raw = process.env.SERVER_SECRET?.trim() ?? "";
  if (raw.length >= 16) return raw;
  if (nodeEnv === "development") return raw || "dev-only-secret-troque-em-producao";
  if (nodeEnv === "test" && !raw) return randomBytes(32).toString("hex");
  // Vazio/curto fora de dev NÃO passa (o `??` antigo aceitava "").
  throw new Error(
    `SERVER_SECRET obrigatório com ao menos 16 caracteres em ${nodeEnv} ` +
      "(fail-closed: nunca usa o segredo público dev-only fora de development explícito).",
  );
}

export const config = {
  port: Number(process.env.PORT ?? 3000),
  nodeEnv,
  isProduction: nodeEnv === "production",
  databaseUrl: process.env.DATABASE_URL ?? "",
  publicBaseUrl: (process.env.PUBLIC_BASE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  /** Cadastro público de loja: DESLIGADO por padrão (fail-closed, B1). */
  allowPublicSignup: process.env.ALLOW_PUBLIC_SIGNUP === "true",
  /** Provedor de WhatsApp: "log" (demo — só registra) ou "cloud" (Meta Cloud API). */
  whatsappProvider: (process.env.WHATSAPP_PROVIDER ?? "log") as "log" | "cloud",
  whatsappToken: process.env.WHATSAPP_TOKEN ?? "",
  whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "",
  whatsappApiVersion: process.env.WHATSAPP_API_VERSION ?? "v20.0",
  serverSecret: serverSecret(),
  // Limites anti-abuso (baseline B8)
  loginMaxAttempts: 5,
  loginWindowMs: 15 * 60 * 1000,
  signupMaxPerHour: 5,
  // Rate limit geral da API: 120/min por IP.
  apiRateLimitMaxPerMinute: 120,
  apiRateLimitWindowMs: 60 * 1000,
  // Sessão opaca (baseline B23): 8 h absolutas, 1 h de inatividade.
  sessionTtlMs: 8 * 60 * 60 * 1000,
  sessionInactivityMs: 60 * 60 * 1000,
  bodyLimitBytes: 64 * 1024,
  // Dispatcher de notificações: varre a outbox a cada 60 s.
  notifyIntervalMs: 60 * 1000,
  notifyMaxAttempts: 3,
} as const;
