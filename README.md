# Estoque Zero — nunca mais venda perdida por falta

> **A dor, em uma frase:** a loja descobre a falta de estoque na hora da venda — com o cliente na frente.

O dono da loja pequena controla o estoque na cabeça, no caderno ou na planilha. Quando percebe o problema, a venda já foi perdida — e cada compra duplicada é capital parado. O **Estoque Zero** resolve isso: controle de estoque multi-loja com **alerta de mínimo no WhatsApp**. Quando um produto chega ao mínimo, o dono recebe o aviso na hora — antes de perder a venda.

## Captura de tela

![Captura de tela da interface do projeto](tests/visual-baselines/desktop.png)

## Para quem

Dono de loja pequena (mercado, papelaria, loja de bairro, MEI). O público foi validado pelas 6 perguntas da seção 8 de `conhecimento-engenharia.md` (ver `analise-mercado-projetos-github-2026-12-07.md`, §3.5): quem paga é o dono da loja; usa hoje cabeça, caderno ou planilha; descobre buscando "controle de estoque grátis MEI"; o menor entregável que prova o valor é o estoque multi-tenant com alerta de mínimo no WhatsApp.

**Contexto de mercado (com fonte):** são 11 milhões+ de MEIs ativos no Brasil (Sebrae, via guia Serasa, citado na análise de mercado do programa, §2) — o público que gerencia tudo no WhatsApp e na cabeça, e que perde dinheiro quando o problema só aparece na hora da venda.

## O que o produto faz (v1)

- **Produtos** — cadastro com SKU, nome, unidade, categoria, preço, saldo e estoque mínimo; busca por nome/SKU; filtro por situação (em dia, abaixo do mínimo, zerado).
- **Entradas e saídas** — registro de compra, venda, perda e devolução com motivo. A baixa é **atômica**: nunca deixa o estoque negativo, nem com duas vendas ao mesmo tempo.
- **Alerta de mínimo no WhatsApp** — quando o saldo chega ao mínimo (ou abaixo), nasce o alerta no painel e o aviso vai para o WhatsApp da loja pelo caminho oficial (Meta WhatsApp Cloud API). Ao repor acima do mínimo, o alerta se resolve sozinho. Dá para reenviar o aviso manualmente.
- **Painel** — valor em estoque, produtos abaixo do mínimo e zerados, gráfico de entradas × saídas dos últimos 7 dias, movimentações recentes.
- **Multi-tenant com isolamento real** — cada loja só vê os próprios dados. O isolamento é provado por teste automatizado A/B (uma loja tenta ler, mover e apagar o estoque da outra — e não consegue).
- **Trilha de auditoria** — quem fez o quê, e quando; só de acréscimo.
- **LGPD** — exportar todos os dados da loja em JSON e apagar a conta inteira, no painel.

## Demonstração rápida (5 minutos, sem Docker)

```bash
npm ci
npm run seed        # cria a loja "Mercado Exemplo" com 8 produtos
npm run build       # servidor
npm run build:web   # painel
npm start           # http://localhost:3000
```

O seed cria a loja de exemplo com 8 produtos; a senha do dono vem de `SEED_ADMIN_PASSWORD` e **nunca é impressa no log**. Entre no painel, faça uma saída no produto "Feijão carioca 1 kg" (saldo 8, mínimo 12) e veja o alerta nascer. Sem `DATABASE_URL`, o banco é em memória (pg-mem) — **não persiste entre reinícios**. É demonstração.

## Produção (Docker)

```bash
cp .env.example .env   # preencha SERVER_SECRET (openssl rand -hex 32)
docker compose up -d --build
```

O app sobe com Postgres 16 (volume `pgdata`) em `127.0.0.1:3000`. Exponha por proxy reverso com TLS (Caddy/nginx) — nunca exponha o app direto sem HTTPS. O cadastro público de loja nasce desligado (`ALLOW_PUBLIC_SIGNUP=false`); crie a loja com `npm run seed` ou ligue o cadastro com consciência (veja "Limites honestos").

**Backup:** `docker compose exec db pg_dump -U estoquezero estoquezero > backup.sql` (restauração: `psql`). Faça backup antes de qualquer atualização.

## Stack

| Camada | Tecnologia |
|---|---|
| Back-end | Node 24.24.0 + Fastify 5 + TypeScript + Zod |
| Banco | Postgres 16 (produção) / pg-mem (demo, mesmo SQL) |
| Front-end | React 19 + Vite 6 + Tailwind 4 |
| WhatsApp | Meta WhatsApp Cloud API (oficial) ou provedor `log` (demo) |
| Container | Docker multi-stage, usuário não-root, sem npm na imagem final |
| Testes | Vitest (unidade + integração + adversário) |
| CI | Gitleaks, `npm audit`, Semgrep + CodeQL, Trivy, Scorecard, `actions.lock`, zizmor |

## Identidade visual

Paleta própria, nunca a da Armadaine: laranja queimado `#9A3412` (primária), pêssego `#FDBA74` (secundária), fundo creme `#FFF6EF`, texto marrom `#2E1405`. Tipografia serifada de display nos títulos e números (letreiro de mercado), sans limpa no resto.

## Testes

```bash
npm test            # vitest: unidade + integração + adversário
npm run lint        # eslint
npm run typecheck   # tsc --noEmit
npm run console-check   # CDP headless (chromium_headless_shell): console do navegador silencioso
```

Cobertura de teste (o que é provado, não só afirmado):

- **Autenticação:** login errado → 401 genérico; sonda de sessão sem login → 200 com `user: null` (console limpo); logout invalida; cadastro público desligado por padrão.
- **Estoque:** entrada soma, saída subtrai, saída maior que o saldo → 409 e o saldo não muda; quantidade inválida → 400; produto com movimentação não pode ser excluído.
- **Alertas:** saída que cruza o mínimo cria alerta + enfileira notificação; segunda saída não duplica; dispatcher envia e marca como notificado; reposição resolve o alerta; produto criado já abaixo do mínimo nasce com alerta.
- **Isolamento multi-tenant (A/B):** loja A não lê, não move, não altera e não exclui nada da loja B; `tenant_id` no body é ignorado; dashboard não mistura dados.
- **Adversário:** injeção de SQL no nome do produto, XSS, força bruta no login (429), corpo gigante, ID malformado, sessão forjada, operador tentando excluir produto e mudar configuração.

## Segurança

Resumo em [SECURITY.md](SECURITY.md); modelo de ameaça completo em [THREAT-MODEL.md](THREAT-MODEL.md); plano de incidente em [INCIDENT-RESPONSE.md](INCIDENT-RESPONSE.md); arquitetura em [docs/architecture.md](docs/architecture.md); WhatsApp em [docs/whatsapp.md](docs/whatsapp.md).
- **Canary token (A49):** tripwire de detecção — https://canarytokens.com/articles/1zu7b250r8t08q2zm4n73aotk/submit.aspx — se alguém acessar essa URL, um alerta vai para o e-mail de monitoramento do mantenedor.

- Senha mínima de 12 caracteres, hash argon2id, bloqueio de senha comum e checagem de vazamento (Have I Been Pwned, k-anonimato — a senha nunca sai do servidor).
- Sessão opaca de 8 h com inatividade de 1 h; troca de senha desloga as outras sessões.
- Rate limit: login 5 tentativas / 15 min por IP+conta; API 120/min por IP (429 + `Retry-After`); corpo de 64 KB; timeout de 30 s.
- CSP restritiva por header (sem `unsafe-inline` em scripts), HSTS, nosniff, Permissions-Policy, `frame-ancestors 'none'` por header — nunca em `<meta>` (regra 24: console silencioso, verificado de verdade com CDP headless — `scripts/console-check.mjs`).
- Erro genérico sem vazar stack trace, caminho interno ou SQL.
- `NODE_ENV` é allowlist fail-closed (apelidos de produção como `prod`/`prd` contam como produção, valor desconhecido não sobe, sem `NODE_ENV` o padrão é produção e `npm run dev` fixa `development`); fora de development explícito, `SERVER_SECRET` (>= 16 caracteres, vazio não passa) é obrigatório e o segredo público dev-only nunca é usado.
- Segredos só em variável de ambiente (`SERVER_SECRET`, `DATABASE_URL`, `WHATSAPP_TOKEN`); rotação: gere um novo valor, reinicie o serviço — a troca de `SERVER_SECRET` invalida todas as sessões.

## Limites honestos (o que a v1 NÃO faz)

- **Sem confirmação de e-mail:** o produto não envia e-mail (não há SMTP). Por isso o cadastro público nasce desligado — a loja é criada pelo administrador/seed.
- **Sem segundo fator (TOTP):** evolução documentada em `docs/architecture.md`.
- **Sem CAPTCHA no login:** o anti-bot é rate limit + bloqueio progressivo. Em deploy público com cadastro aberto, ligue Turnstile/hCaptcha.
- **WhatsApp fora da janela de 24 h:** a Cloud API só aceita texto livre até 24 h após a última mensagem do cliente; fora disso, exige template aprovado. Se a Meta recusar, a notificação fica como `failed` na outbox e o alerta continua no painel.
- **Modo demo não persiste:** sem `DATABASE_URL`, tudo some ao reiniciar.
- **Um usuário por loja na prática:** dono + operador (o operador é criado no banco). Convite multiusuário é evolução.
- **Sem relatórios avançados:** giro de estoque, curva ABC e sugestão de compra são evolução.

## Fontes

- Dor e validação (6 perguntas): `analise-mercado-projetos-github-2026-12-07.md`, §3.5 (estoque-zero) e §2.5 (Nuvem/SaaS).
- 11 milhões+ de MEIs ativos: Sebrae, via guia Serasa (citado na análise de mercado do programa, §2).
- WhatsApp Cloud API: documentação oficial da Meta — [developers.facebook.com/docs/whatsapp/cloud-api](https://developers.facebook.com/docs/whatsapp/cloud-api).
- OWASP Top 10:2025 (web) e API Security Top 10:2023 — mapa em [THREAT-MODEL.md](THREAT-MODEL.md#6-mapa-owasp-baseline-a30).
- Referências do arsenal usadas: **fastify/fastify** (o servidor — padrão do programa), **tailwindlabs/tailwindcss** (o front-end), **OWASP/CheatSheetSeries** (autenticação, sessão, CSP, segredos), **gitleaks/gitleaks** e **semgrep/semgrep** (CI de segurança).

## Roadmap

TOTP para o dono · CAPTCHA no login · templates aprovados da Cloud API · convite multiusuário · Postgres gerenciado + PITR · relatórios (giro, curva ABC, sugestão de compra).

## Licença

MIT — veja [LICENSE](LICENSE).


Matriz de camadas de testes (baseline A65): [docs/MATRIZ-TESTES.md](docs/MATRIZ-TESTES.md).

## Como usar

```bash
npm ci --ignore-scripts
npm start
npm run dev
```

Testes: rode a suíte do repositório antes de qualquer mudança (comando no `package.json`/CI). Contribuição: veja `CONTRIBUTING.md`.
