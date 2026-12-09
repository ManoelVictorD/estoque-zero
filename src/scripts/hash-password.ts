import { createInterface } from "node:readline";
import { hashPassword } from "../passwords.js";

/** Gera o hash argon2 de uma senha para ADMIN_PASSWORD_HASH / SEED_*. */
const rl = createInterface({ input: process.stdin, output: process.stdout });
rl.question("Senha (mínimo 12 caracteres): ", async (password) => {
  rl.close();
  if (password.length < 12) {
    console.error("A senha precisa ter no mínimo 12 caracteres.");
    process.exit(1);
  }
  console.log(await hashPassword(password));
});
