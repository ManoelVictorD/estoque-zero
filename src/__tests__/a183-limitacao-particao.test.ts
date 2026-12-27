// A183: limitacao adaptativa do cliente WhatsApp (ESP-10) e particao
// de equivalencia do alerta de estoque minimo (ISTQB CTFL 4.2.1,
// ESP-14). Particoes da mascara e da mensagem, sem sobreposicao,
// incluindo invalidas: 1 numero longo mascarado, 2 numero curto,
// 3 numero vazio, 4 saldo abaixo do minimo, 5 saldo igual ao minimo,
// 6 saldo zerado. Cobertura declarada: 6 de 6, mais o comportamento
// do limitador com fetch simulado.
import { describe, expect, it } from "vitest";
import { LimitacaoEnvioWhatsApp } from "../services/limitacaoAdaptativa.js";
import {
  buildLowStockMessage,
  CloudWhatsAppSender,
  maskPhone,
} from "../services/whatsapp.js";

describe("limitacao adaptativa WhatsApp (ESP-10)", () => {
  it("recusa 429 da Cloud API barra o proximo envio sem rede", async () => {
    let chamadas = 0;
    const fetchFn = async () => {
      chamadas += 1;
      return { ok: false, status: 429, text: async () => "rate limit" };
    };
    const lim = new LimitacaoEnvioWhatsApp({ sorteio: () => 0.5 });
    const sender = new CloudWhatsAppSender("token", "12345", "v20.0", fetchFn, lim);
    const primeiro = await sender.send("5531999991234", "alerta");
    expect(primeiro.ok).toBe(false);
    const segundo = await sender.send("5531999991234", "alerta");
    expect(segundo.ok).toBe(false);
    expect(segundo.error).toContain("recusado localmente");
    expect(chamadas).toBe(1);
  });

  it("sucesso mantem a porta aberta", async () => {
    const fetchFn = async () => ({ ok: true, status: 200, text: async () => "{}" });
    const lim = new LimitacaoEnvioWhatsApp({ sorteio: () => 0.99 });
    const sender = new CloudWhatsAppSender("token", "12345", "v20.0", fetchFn, lim);
    expect((await sender.send("5531999991234", "alerta")).ok).toBe(true);
    expect((await sender.send("5531999991234", "alerta")).ok).toBe(true);
  });
});

describe("particao de equivalencia do alerta (ESP-14)", () => {
  it("particao 1: numero longo sai mascarado", () => {
    expect(maskPhone("5531999991234")).toBe("5531***34");
  });
  it("particao 2: numero curto vira asteriscos", () => {
    expect(maskPhone("12345")).toBe("***");
  });
  it("particao 3: numero vazio vira asteriscos", () => {
    expect(maskPhone("")).toBe("***");
  });
  const base = {
    storeName: "Mercadinho Central",
    productName: "Arroz 5 kg",
    sku: "ARR-5",
    minStock: 10,
    unit: "un",
  };
  it("particao 4: saldo abaixo do minimo nomeia produto e saldo", () => {
    const msg = buildLowStockMessage({ ...base, stock: 3 });
    expect(msg).toContain("Arroz 5 kg (ARR-5)");
    expect(msg).toContain("3 un");
    expect(msg).toContain("mínimo de 10 un");
  });
  it("particao 5: saldo igual ao minimo tambem alerta", () => {
    expect(buildLowStockMessage({ ...base, stock: 10 })).toContain("10 un");
  });
  it("particao 6: saldo zerado alerta sem numero negativo", () => {
    const msg = buildLowStockMessage({ ...base, stock: 0 });
    expect(msg).toContain("0 un");
    expect(msg).not.toContain("estoque negativo");
  });
});
