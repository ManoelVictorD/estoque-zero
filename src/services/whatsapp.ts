import { config } from "../config.js";

/**
 * WhatsApp — envio do alerta de estoque mínimo.
 *
 * Dois provedores (docs/whatsapp.md tem o passo a passo do caminho oficial):
 * - "log" (padrão da demo): não envia nada — registra a mensagem no log do
 *   servidor, com o destino mascarado. Nada sai do servidor.
 * - "cloud" (Meta WhatsApp Cloud API, o caminho oficial): POST no Graph API
 *   com o token de acesso e o ID do número de telefone, ambos só por
 *   variável de ambiente. Sem API não oficial como padrão (risco de
 *   banimento — decisão do Manoel no planejamento).
 *
 * A mensagem é texto simples, sem link e sem dado sensível além do nome do
 * produto e do saldo. O número de destino nunca vai para log em claro.
 */

export function maskPhone(phone: string): string {
  if (phone.length <= 5) return "***";
  return `${phone.slice(0, 4)}***${phone.slice(-2)}`;
}

export function buildLowStockMessage(input: {
  storeName: string;
  productName: string;
  sku: string;
  stock: number;
  minStock: number;
  unit: string;
}): string {
  return (
    `ALERTA DE ESTOQUE — ${input.storeName}\n` +
    `O produto ${input.productName} (${input.sku}) está com ${input.stock} ${input.unit} ` +
    `em estoque, abaixo do mínimo de ${input.minStock} ${input.unit}.\n` +
    `Reponha antes de perder a venda.`
  );
}

export type SendResult = { ok: boolean; error?: string };

export interface WhatsAppSender {
  send(destination: string, message: string): Promise<SendResult>;
}

/** Provedor "log": registra e não envia (demo). */
export class LogWhatsAppSender implements WhatsAppSender {
  async send(destination: string, message: string): Promise<SendResult> {
    // Log sem dado sensível além do destino mascarado (baseline A11).
    console.warn(
      `[whatsapp:log] destino=${maskPhone(destination)} mensagem=${JSON.stringify(message)}`,
    );
    return { ok: true };
  }
}

type FetchFn = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{
  ok: boolean;
  status: number;
  text: () => Promise<string>;
}>;

/** Provedor "cloud": Meta WhatsApp Cloud API (caminho oficial). */
export class CloudWhatsAppSender implements WhatsAppSender {
  constructor(
    private readonly token: string,
    private readonly phoneNumberId: string,
    private readonly apiVersion: string,
    private readonly fetchFn: FetchFn = fetch as unknown as FetchFn,
  ) {}

  async send(destination: string, message: string): Promise<SendResult> {
    if (!this.token || !this.phoneNumberId) {
      return { ok: false, error: "WhatsApp Cloud API não configurado (WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID)." };
    }
    const url = `https://graph.facebook.com/${this.apiVersion}/${this.phoneNumberId}/messages`;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15_000);
      try {
        const res = await this.fetchFn(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: destination,
            type: "text",
            text: { preview_url: false, body: message },
          }),
        });
        if (!res.ok) {
          const detail = await res.text();
          return { ok: false, error: `Cloud API HTTP ${res.status}: ${detail.slice(0, 200)}` };
        }
        return { ok: true };
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Erro de rede ao enviar." };
    }
  }
}

export function createWhatsAppSender(): WhatsAppSender {
  if (config.whatsappProvider === "cloud") {
    return new CloudWhatsAppSender(
      config.whatsappToken,
      config.whatsappPhoneNumberId,
      config.whatsappApiVersion,
    );
  }
  return new LogWhatsAppSender();
}
