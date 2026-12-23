# Runbook de operação: Estoque Zero

Procedimento derivado do README, dos workflows em `.github/workflows/`,
de `docs/SLO.md` e de `docs/ROLLBACK.md` deste repositório. O que não
existe aqui não entra neste roteiro.

## Escopo

API e painel auto-hospedados de controle de estoque multi-loja, com
alerta de mínimo no WhatsApp da loja. Em produção roda com Docker e
Postgres 16; sem `DATABASE_URL` o banco é em memória e não persiste,
modo que serve só para demonstração.

## Subida local

Demonstração sem Docker, conforme o README:

```bash
npm ci
npm run seed
npm run build
npm run build:web
npm start
```

O painel abre em `http://localhost:3000`. A senha do dono da loja de
exemplo vem de `SEED_ADMIN_PASSWORD` e nunca é impressa no log.

Produção com Docker, conforme o README:

```bash
cp .env.example .env
docker compose up -d --build
```

Preencha `SERVER_SECRET` no `.env` antes de subir. O app escuta em
`127.0.0.1:3000` e deve ficar atrás de proxy reverso com TLS, nunca
exposto direto sem HTTPS. O cadastro público de loja nasce desligado
(`ALLOW_PUBLIC_SIGNUP=false`).

## Publicação

Não há deploy automático de produção neste repositório: os workflows
de CI rodam em push e pull request, e o workflow de release dispara
em tag `v*.*.*`. Publicar é gerar a tag, esperar o CI verde no commit
da tag e atualizar a hospedagem do operador com a imagem ou o artefato
da release. Antes de atualizar, faça backup do banco:

```bash
docker compose exec db pg_dump -U estoquezero estoquezero > backup.sql
```

## Saúde e verificação

- Sonda: `GET /health` na porta 3000, que responde com o nome do
  serviço e a versão. É a sonda citada em `docs/SLO.md`.
- Alvos de `docs/SLO.md`: disponibilidade de 99,5% das sondas a cada
  minuto em janela móvel de 30 dias; alerta de mínimo gerado no painel
  em 99,9% das travessias do mínimo; tentativa de envio ao WhatsApp em
  até 5 minutos em 99,0% dos casos com número configurado.
- Depois de subir ou atualizar: abra o painel, confira o console do
  navegador limpo, faça uma baixa de teste em produto de exemplo e
  veja o alerta nascer na tela de alertas.
- Suíte local antes de qualquer mudança: `npm test`, `npm run lint`,
  `npm run typecheck` e `npm run console-check`, conforme o README.

## Incidente

- Saldo negativo por venda simultânea é invariante violada, não
  estatística: trate como incidente, pare a atualização em curso e
  corrija antes de qualquer funcionalidade, conforme `docs/SLO.md`.
- Alerta que não nasceu ao cruzar o mínimo: registre produto, saldo,
  mínimo e horário, confira a trilha de auditoria e o registro de
  envios, e trate como queima do orçamento de alerta de `docs/SLO.md`.
- WhatsApp recusado pela Meta: a notificação fica como `failed` na
  outbox e o alerta continua visível no painel; fora da janela de 24
  horas a Cloud API exige template aprovado. Reenvie pelo painel
  depois de resolver a causa.
- Metade do orçamento de erro queimada em 7 dias congela
  funcionalidade nova; orçamento estourado aciona o rollback abaixo.
- Registre o observado, o commit em produção e o horário antes de
  corrigir. Correção entra pelo fluxo normal, com CI verde, nunca por
  edição direta no artefato publicado.
- Vulnerabilidade ou segredo exposto nunca vai para issue pública:
  siga o canal privado de `SECURITY.md` e `INCIDENT-RESPONSE.md`.

## Rollback

Conforme `docs/ROLLBACK.md`:

1. Identifique a última release ou tag boa em GitHub Releases.
2. Restaure o artefato dela, imagem ou binário da release, sem tocar
   o dado do usuário nem o banco da loja.
3. Verifique depois da restauração: `GET /health` respondendo, painel
   abrindo, console limpo, uma baixa de teste e o painel de alertas,
   com a suíte verde no commit restaurado.
4. Registre causa e correção no `CHANGELOG.md` antes de nova release.
5. Exercite este roteiro a cada release maior.

## Contatos e papéis

- Mantenedor: conta `ManoelVictorD` no GitHub, dona deste repositório.
- Dúvida de uso e bug: templates de issue do repositório, sem dado
  pessoal nem segredo, conforme `SUPPORT.md`.
- Segurança: somente o relato privado descrito em `SECURITY.md`.
- Não há plantão, telefone nem e-mail de suporte publicados neste
  repositório; não prometa prazo que não esteja em `SUPPORT.md` ou em
  `docs/SLO.md`.
