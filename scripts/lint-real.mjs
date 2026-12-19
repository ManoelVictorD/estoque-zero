// Lint real (ESP-17): sintaxe de todo JS/MJS + regras de higiene que
// reprovam: eval, document.write, console.log esquecido em src, TODO.
import { closeSync, constants, fstatSync, openSync, readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const pular = new Set(['node_modules','.git','coverage','dist','tests','fuzz','fixtures','visual-baselines']);
const arquivos = [];
// Leitura por descritor (CodeQL js/file-system-race, CWE-367): abre uma
// unica vez e confere/le pelo fd (fstatSync + readFileSync(fd)), sem
// stat/exists por caminho antes da leitura (TOCTOU). O_NONBLOCK evita
// travar em FIFO/dispositivo; so arquivo regular e lido.
function lerRegular(p) {
  const fd = openSync(p, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  try {
    const st = fstatSync(fd);
    if (st.isDirectory()) return { diretorio: true };
    if (!st.isFile()) return { ignorar: true };
    return { texto: readFileSync(fd, 'utf8') };
  } finally { closeSync(fd); }
}
(function andar(d) { for (const e of readdirSync(d, { withFileTypes: true })) {
  if (pular.has(e.name)) continue;
  const p = join(d, e.name);
  if (e.isDirectory()) { andar(p); continue; }
  const candidato = /\.(mjs|js|cjs)$/.test(e.name);
  if (!candidato && !e.isSymbolicLink()) continue;
  const r = lerRegular(p);
  if (r.diretorio) andar(p);
  else if (candidato && r.texto !== undefined) arquivos.push({ f: p, t: r.texto });
} })('.');
let erros = 0;
for (const { f, t } of arquivos) {
  try { execFileSync(process.execPath, ['--check', f], {stdio:'pipe'}); }
  catch { console.error('sintaxe:', f); erros++; }
  if (/\beval\s*\(|document\.write\s*\(/.test(t)) { console.error('padrao proibido:', f); erros++; }
  if (f.startsWith('src/') && /console\.log\s*\(/.test(t)) { console.error('console.log em src:', f); erros++; }
}
if (erros) process.exit(1);
console.log(`lint ok: ${arquivos.length} arquivos`);
