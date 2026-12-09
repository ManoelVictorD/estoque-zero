# Arquitetura — Estoque Zero

## Visão geral

SaaS multi-tenant auto-hospedado de controle de estoque para lojas pequenas.
Um único deploy atende várias lojas; cada loja só vê os próprios dados. O
alerta de estoque mínimo chega no WhatsApp da loja.

```
                 ┌─────────────────────────────┐
                 │  Navegador (painel React)   │
                 │  Tailwind · paleta própria  │
                 └──────────────┬──────────────┘
                                │ HTTPS (proxy reverso)
                 ┌──────────────▼──────────────┐
                 │  Fastify + TypeScript       │
                 │  helmet/CSP · rate limit    │
                 │  rotas: auth, produtos,     │
                 │  movimentações, alertas,    │
                 │  configurações, LGPD        │
                 └──────┬──────────────┬───────┘
                        │              │ dispatcher (60 s)
              ┌─────────▼──────┐  ┌────▼──────────┐
              │ Postgres 16    │  │ Outbox de     │
              │ (ou pg-mem     │  │ notificações  │
              │  na demo)      │  │ → WhatsApp    │
              └────────────────┘  └───────────────┘
```

## Decisões

### Banco: Postgres em produção, pg-mem na demo

O mesmo SQL roda nos dois modos (`src/db.ts`): `DATABASE_URL` preenchido usa
Postgres real (pool `pg`); vazio usa Postgres em memória (pg-mem), sem Docker.
A demo não persiste — é para testar o fluxo em minutos. O caminho de evolução
é o próprio Postgres: nada muda no código quando se aponta a `DATABASE_URL`.

### Isolamento multi-tenant

Toda tabela de negócio tem `tenant_id` e **toda** query filtra por ele. O
`tenant_id` vem da sessão verificada no servidor — nunca do body, da query ou
do header do cliente. O teste `tenant-isolation.test.ts` prova, com duas
lojas, que A não lê, não move, não altera e não apaga nada de B (e que o
dashboard não mistura os dados).

### Estoque: baixa atômica, nunca negativa

A saída é um `UPDATE ... SET stock = stock - qty WHERE stock >= qty`
dentro de uma transação que também insere a movimentação e avalia o alerta.
Se o saldo não cobre, o banco recusa (0 linhas) e a API responde 409 — sem
condição de corrida, mesmo com duas vendas simultâneas. A transação dá
ROLLBACK em qualquer erro: nunca há movimento sem ajuste de saldo, nem saldo
sem movimento.

### Alertas: avaliação por evento + outbox

Depois de cada movimentação (e da criação/edição de produto), o estoque é
comparado com o mínimo:

- `estoque <= mínimo` → cria o alerta ativo (se não existir) e enfileira **uma**
  notificação na outbox (idempotente: sem duplicata para o mesmo alerta);
- `estoque > mínimo` → resolve o alerta ativo (a loja repôs).

O dispatcher varre a outbox a cada 60 s e envia pelo provedor configurado,
com até 3 tentativas. Falha não apaga nada: a notificação fica registrada
como `failed`, com o motivo, e o alerta continua visível no painel.

### WhatsApp: só o caminho oficial

Provedor `log` (padrão): registra a mensagem no log, não envia nada.
Provedor `cloud`: Meta WhatsApp Cloud API — `POST
https://graph.facebook.com/{versão}/{phone_number_id}/messages` com Bearer
token, ambos só por variável de ambiente. Nenhuma API não oficial (Baileys e
similares) é usada como padrão: o risco de banimento da conta é documentado
no planejamento do programa. Detalhes em `docs/whatsapp.md`.

### Autenticação e sessão

Senha com hash argon2id (mínimo 12, lista de senhas comuns, checagem HIBP por
k-anonimato). Sessão opaca: token aleatório de 256 bits, só o hash SHA-256 no
banco, 8 h absolutas e 1 h de inatividade, cookie HttpOnly + Secure (prod) +
SameSite=Lax. Troca de senha desloga as outras sessões. Cadastro público
desligado por padrão (`ALLOW_PUBLIC_SIGNUP=false`) — a loja nasce pelo seed.

### Auditoria

Toda ação relevante (login, produto, movimento, alerta, configuração) vai
para `audit_log`, só de acréscimo — não há endpoint de edição ou exclusão.
O painel mostra os últimos registros em Configurações.

## Estrutura do código

```
src/
  config.ts            env + limites (fail-closed)
  db.ts                Postgres/pg-mem + migrations + transações
  store.ts             queries por domínio (tenant/produto/movimento/alerta/...)
  auth.ts              sessões opacas
  passwords.ts         argon2id + senhas comuns + HIBP
  schemas.ts           validação Zod de toda entrada
  rateLimit.ts         rate limit em memória + hash de IP
  server.ts            Fastify: helmet/CSP, rate limit, erro genérico, SPA
  index.ts             subida + dispatcher
  routes/
    auth.ts            login/logout/me/signup (gated)/troca de senha
    api.ts             dashboard, produtos, movimentos, alertas, settings, LGPD
  services/
    whatsapp.ts        provedores log + Cloud API, mensagem do alerta
    alerts.ts          avaliação de mínimo + dispatcher da outbox
  scripts/
    seed.ts            loja de exemplo + produtos de demonstração
    hash-password.ts   gera hash argon2id para senha fixa
web/
  src/                 React 19 + Vite + Tailwind 4 (paleta própria)
    pages/             Login, Dashboard, Produtos, Movimentações, Alertas, Configurações
    lib/api.ts         cliente da API + formatação pt-BR
```

## Evolução (fora da v1, registrado)

- TOTP (segundo fator) para o dono da loja;
- CAPTCHA (Turnstile) no login quando o cadastro público for ligado;
- templates aprovados da Cloud API para alerta fora da janela de 24 h;
- múltiplos usuários por loja com convite (hoje: dono + operador criado no banco);
- Postgres gerenciado + PITR + backup automático (hoje: volume + `pg_dump` manual);
- relatórios (giro de estoque, curva ABC, sugestão de compra).
