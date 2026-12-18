# Changelog — estoque-zero

## 2026-12-18

- Segurança (ESP-11): fail-open por apelido de ambiente corrigido —
  `NODE_ENV` agora é allowlist com apelidos canonizados
  (`prod`/`producao`/`prd`/`live` são produção; desconhecido não sobe;
  sem `NODE_ENV` o padrão é produção). O `SERVER_SECRET` público
  dev-only só existe em development explícito, `SERVER_SECRET=""`
  vazio não passa mais fora de dev, homologação/produção exigem
  segredo >= 16 caracteres e test usa segredo efêmero por processo.
  `npm run dev` fixa `NODE_ENV=development`. Regressão em
  `src/__tests__/ambiente-fail-closed.test.ts` (24 casos).

- ESP-04: CSP por header (Helmet) confirmada restritiva (`script-src 'self'`,
  sem unsafe-inline/eval, `frame-ancestors 'none'`); teste de regressão
  adicionado em `src/__tests__/api.test.ts`.
