import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variável de ambiente obrigatória ausente: ${name}`);
  return value;
}

/**
 * Configuração central. Regra fail-closed (baseline A30/A10): sem
 * SERVER_SECRET em produção o servidor não sobe — nunca usa padrão inseguro.
 */
export const config = {
  port: Number(process.env.PORT ?? 3000),
  nodeEnv: process.env.NODE_ENV ?? "development",
  isProduction: process.env.NODE_ENV === "production",
  databaseUrl: process.env.DATABASE_URL ?? "",
  publicBaseUrl: (process.env.PUBLIC_BASE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  /** Cadastro público de loja: DESLIGADO por padrão (fail-closed, B1). */
  allowPublicSignup: process.env.ALLOW_PUBLIC_SIGNUP === "true",
  /** Provedor de WhatsApp: "log" (demo — só registra) ou "cloud" (Meta Cloud API). */
  whatsappProvider: (process.env.WHATSAPP_PROVIDER ?? "log") as "log" | "cloud",
  whatsappToken: process.env.WHATSAPP_TOKEN ?? "",
  whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "",
  whatsappApiVersion: process.env.WHATSAPP_API_VERSION ?? "v20.0",
  serverSecret:
    process.env.SERVER_SECRET ??
    (process.env.NODE_ENV === "production"
      ? required("SERVER_SECRET")
      : "dev-only-secret-troque-em-producao"),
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
