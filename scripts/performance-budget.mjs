#!/usr/bin/env node
// Performance budget (baseline A86 / falha F65): trava de tamanho medido.
//
// Soma os bytes de src/, docs/, web/ e public/ (os que existirem) e
// reprova (exit 1) quando o total passa do budget registrado em
// scripts/performance-budget.json. O budget é um ratchet medido: nasceu
// dos bytes reais da árvore do repositório x 1,25 e so sobe com medição
// nova registrada no JSON, nunca abaixo do que já foi alcançado.
// Sem dependencias: roda com o Node do job de CI, antes de instalar
// qualquer pacote, medindo exatamente a arvore commitada.
import { existsSync, lstatSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const configPath = join(root, "scripts", "performance-budget.json");
const config = JSON.parse(readFileSync(configPath, "utf8"));
const budgetBytes = config.budgetBytes;
if (!Number.isInteger(budgetBytes) || budgetBytes <= 0) {
  process.stderr.write("performance-budget: budgetBytes inválido em scripts/performance-budget.json\n");
  process.exit(1);
}

const candidates = ["src", "docs", "web", "public"];
const present = candidates.filter((dir) => existsSync(join(root, dir)));
if (present.length === 0) {
  process.stderr.write("performance-budget: nenhum diretório medido (src/, docs/, web/, public/) existe\n");
  process.exit(1);
}

function dirBytes(dir) {
  let bytes = 0;
  let files = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    // Dependência instalada não é código do repositório e não entra na
    // medição (a árvore commitada não contém node_modules).
    if (entry.name === "node_modules") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = dirBytes(full);
      bytes += sub.bytes;
      files += sub.files;
    } else {
      bytes += lstatSync(full).size;
      files += 1;
    }
  }
  return { bytes, files };
}

let total = 0;
for (const dir of present) {
  const { bytes, files } = dirBytes(join(root, dir));
  total += bytes;
  process.stdout.write(`performance-budget: ${dir}/ ${files} arquivos, ${bytes} bytes\n`);
}
process.stdout.write(
  `performance-budget: total ${total} bytes, budget ${budgetBytes} bytes, folga ${budgetBytes - total} bytes\n`,
);
if (total > budgetBytes) {
  process.stderr.write(
    `performance-budget: REPROVADO, ${total} bytes acima do budget de ${budgetBytes} bytes (A86/F65). ` +
      "Reduza o tamanho ou registre medição nova e budget novo em scripts/performance-budget.json.\n",
  );
  process.exit(1);
}
process.stdout.write("performance-budget: OK, dentro do budget medido (A86/F65).\n");
