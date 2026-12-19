// Teclado em uso (ESP-16): skip link, foco visivel, movimento reduzido,
// ordem natural de tabulacao. Falha (exit 1) se regredir.
import { readFileSync, existsSync } from 'node:fs';
const candidatos = ['index.html','public/index.html','dist/index.html','web/index.html','docs/index.html','report/index.html','src/panel/index.html'];
const alvo = candidatos.find(existsSync);
if (!alvo) { console.error('sem index.html em', candidatos.join(', ')); process.exit(1); }
const html = (readFileSync(alvo, 'utf8') + (existsSync(alvo.replace(/index\.html$/, 'elevacao-a11y.css')) ? readFileSync(alvo.replace(/index\.html$/, 'elevacao-a11y.css'), 'utf8') : ''));
const erros = [];
if (!html.includes('skip-link') && !html.includes('class="pular"')) erros.push('sem skip link');
if (!html.includes(':focus-visible')) erros.push('sem foco visivel');
if (!html.includes('prefers-reduced-motion')) erros.push('sem movimento reduzido');
const focaveis = [...html.matchAll(/<(a|button|input|select|textarea)\b[^>]*>/gi)]
  .filter(m => !/tabindex\s*=\s*"-1"/.test(m[0]) && !/\bdisabled\b/.test(m[0]));
if (focaveis.some(m => /tabindex\s*=\s*"[1-9]/.test(m[0]))) erros.push('tabindex positivo');
if (erros.length) { console.error('teclado:', erros.join('; ')); process.exit(1); }
console.log(`teclado ok (${alvo}): ${focaveis.length} focaveis em ordem natural`);
