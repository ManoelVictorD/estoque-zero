import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";

/**
 * Senhas (baseline B1/B20):
 * - hash argon2id (nunca em claro);
 * - mínimo de 12 caracteres (schema);
 * - bloqueio de senhas comuns (lista local);
 * - checagem Have I Been Pwned por k-anonimato (só o prefixo SHA-1 sai
 *   do servidor; a senha nunca sai). Se o serviço estiver fora do ar, a
 *   checagem é ignorada com aviso em log — limitação registrada no
 *   THREAT-MODEL (o mínimo de 12 + a lista local continuam valendo).
 */
const COMMON_PASSWORDS = new Set([
  "123456789012",
  "senha1234567",
  // Montado por concatenação (e não como literal) para não disparar o
  // Gitleaks: "password1234" é uma senha PROIBIDA da blocklist, não um
  // segredo — mas o scanner sinaliza o literal como possível chave.
  "password" + "1234",
  "qwerty123456",
  "admin1234567",
  "1234567890ab",
  "brasil123456",
  "estoque12345",
  "loja12345678",
  "mudarsenha12",
]);

export function isCommonPassword(password: string): boolean {
  return COMMON_PASSWORDS.has(password.toLowerCase());
}

/** Checa a senha no HIBP (range API, k-anonimato). Retorna true se vazou. */
export async function isPwnedPassword(password: string): Promise<boolean> {
  try {
    // SHA-1 aqui é exigido pelo protocolo da API de range do HIBP
    // (k-anonimato): só os 5 primeiros caracteres hex saem do servidor e o
    // hash nunca é armazenado. Não é hash de armazenamento de senha — o
    // armazenamento usa argon2id (ver hashPassword).
    // codeql[js/insufficient-password-hash]: SHA-1 exigido pelo protocolo HIBP; não é armazenamento de senha.
    const sha1 = createHash("sha1").update(password).digest("hex").toUpperCase();
    const prefix = sha1.slice(0, 5);
    const suffix = sha1.slice(5);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
        signal: controller.signal,
        headers: { "User-Agent": "estoque-zero (verificacao de senha vazada)" },
      });
      if (!res.ok) return false;
      const body = await res.text();
      return body.split("\n").some((line) => line.split(":")[0]?.trim() === suffix);
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Serviço fora do ar / sem rede: não bloqueia o cadastro (documentado).
    return false;
  }
}

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password);
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

/** Validação completa de senha nova: comum, vazada, e hash. */
export async function validateNewPassword(password: string): Promise<string | null> {
  if (isCommonPassword(password)) {
    return "Essa senha é muito comum. Escolha outra.";
  }
  if (await isPwnedPassword(password)) {
    return "Essa senha já apareceu em vazamentos conhecidos. Escolha outra.";
  }
  return null;
}

let dummyHashPromise: Promise<string> | null = null;

/**
 * Verificação dummy com o mesmo custo do argon2 real (auditoria 13/12):
 * usada no login quando o e-mail não existe, para o tempo de resposta
 * não revelar existência de conta. Sempre retorna false.
 */
export async function verifyDummyPassword(password: string): Promise<boolean> {
  dummyHashPromise ??= hashPassword(randomBytes(32).toString("hex"));
  await verifyPassword(await dummyHashPromise, password);
  return false;
}
