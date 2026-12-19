// Format check (ESP-17): espaco no fim de linha e quebra final.
// Exclui dado gerado/snapshot/lockfile (nao e codigo-fonte).
import { closeSync, constants, fstatSync, openSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const pular = new Set(['node_modules','.git','coverage','dist','data','visual-baselines','visual-regression-snapshots','__snapshots__','target']);
let erros = 0, total = 0;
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
function conferir(p, t) {
  total++;
  if (/[ \t]+\n/.test(t)) { console.error('espaco no fim:', p); erros++; }
  if (t && !t.endsWith('\n')) { console.error('sem quebra final:', p); erros++; }
}
(function andar(d) { for (const e of readdirSync(d, { withFileTypes: true })) {
  if (pular.has(e.name)) continue;
  const p = join(d, e.name);
  if (e.isDirectory()) { andar(p); continue; }
  const candidato = /\.(mjs|js|cjs|json|md|html|css|yml|yaml)$/.test(e.name) && !/lock|sbom/i.test(e.name);
  if (!candidato && !e.isSymbolicLink()) continue;
  const r = lerRegular(p);
  if (r.diretorio) andar(p);
  else if (candidato && r.texto !== undefined) conferir(p, r.texto);
} })('.');
if (erros) process.exit(1);
console.log(`format ok: ${total} arquivos`);
