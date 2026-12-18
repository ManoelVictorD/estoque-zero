/**
 * Regressão ESP-11 (18/12/2026): fail-open por apelido de ambiente.
 * Antes, produção era só o literal "production": com NODE_ENV=prod o
 * SERVER_SECRET caía no literal público dev-only do repositório.
 * Agora NODE_ENV é allowlist com apelidos canonizados, desconhecido
 * não sobe, sem NODE_ENV o padrão é production (fail-closed) e o
 * segredo público só existe em development explícito.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

async function importarConfig() {
  vi.resetModules();
  return import("../config.js");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("NODE_ENV fail-closed (ESP-11)", () => {
  it.each(["prod", "production", "PRODUCTION", "producao", "produção", "prd", "live"])(
    "apelido de produção %s sem SERVER_SECRET não sobe",
    async (apelido) => {
      vi.stubEnv("NODE_ENV", apelido);
      vi.stubEnv("SERVER_SECRET", "");
      await expect(importarConfig()).rejects.toThrow(/SERVER_SECRET/);
    },
  );

  it.each(["prod", "PRODUCTION", "prd"])(
    "apelido de produção %s com segredo curto/vazio não usa o literal dev-only",
    async (apelido) => {
      vi.stubEnv("NODE_ENV", apelido);
      vi.stubEnv("SERVER_SECRET", "curto");
      await expect(importarConfig()).rejects.toThrow(/SERVER_SECRET/);
    },
  );

  it.each(["prod", "production", "PRODUCTION"])(
    "apelido de produção %s com segredo válido canoniza e marca isProduction",
    async (apelido) => {
      vi.stubEnv("NODE_ENV", apelido);
      vi.stubEnv("SERVER_SECRET", "segredo-de-teste-com-mais-de-16");
      const { config } = await importarConfig();
      expect(config.nodeEnv).toBe("production");
      expect(config.isProduction).toBe(true);
      expect(config.serverSecret).toBe("segredo-de-teste-com-mais-de-16");
    },
  );

  it.each(["prodution", "qualquer-coisa"])(
    "ambiente desconhecido %s não sobe",
    async (desconhecido) => {
      vi.stubEnv("NODE_ENV", desconhecido);
      vi.stubEnv("SERVER_SECRET", "segredo-de-teste-com-mais-de-16");
      await expect(importarConfig()).rejects.toThrow(/NODE_ENV desconhecido/);
    },
  );

  it("sem NODE_ENV o padrão é production e exige SERVER_SECRET", async () => {
    vi.stubEnv("NODE_ENV", "");
    vi.stubEnv("SERVER_SECRET", "");
    await expect(importarConfig()).rejects.toThrow(/SERVER_SECRET/);
  });

  it.each(["staging", "homologacao", "hml", "qa"])(
    "homologação %s sem SERVER_SECRET não sobe nem usa o literal público",
    async (apelido) => {
      vi.stubEnv("NODE_ENV", apelido);
      vi.stubEnv("SERVER_SECRET", "");
      await expect(importarConfig()).rejects.toThrow(/SERVER_SECRET/);
    },
  );

  it.each(["development", "dev", "local"])(
    "dev explícito %s mantém o segredo dev-only",
    async (apelido) => {
      vi.stubEnv("NODE_ENV", apelido);
      vi.stubEnv("SERVER_SECRET", "");
      const { config } = await importarConfig();
      expect(config.nodeEnv).toBe("development");
      expect(config.isProduction).toBe(false);
      expect(config.serverSecret).toBe("dev-only-secret-troque-em-producao");
    },
  );

  it("test sem SERVER_SECRET usa segredo efêmero, nunca o literal público", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("SERVER_SECRET", "");
    const { config } = await importarConfig();
    expect(config.nodeEnv).toBe("test");
    expect(config.serverSecret).not.toBe("dev-only-secret-troque-em-producao");
    expect(config.serverSecret.length).toBeGreaterThanOrEqual(32);
  });
});
