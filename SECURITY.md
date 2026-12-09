# Política de Segurança — Estoque Zero

## Como reportar uma vulnerabilidade

**Não abra issue pública.** Envie um e-mail para **victorduarterabelo@gmail.com**
com o assunto `[SECURITY] estoque-zero — <resumo>`, descrevendo:

- o que você encontrou e onde (rota, versão/commit);
- como reproduzir, com o menor escopo possível;
- qual é o impacto que você avalia.

Prazo de resposta: até **5 dias úteis** para o primeiro retorno; correção de
itens críticos em até **24 h** após a confirmação. Quem reporta de boa-fé não
será responsabilizado por ter testado o sistema dentro desse escopo — não teste
em deploys de terceiros sem autorização deles.

## O que o projeto faz com os seus dados

- **Dados guardados:** nome e identificador da loja, e-mail e senha (hash
  argon2id, nunca em claro) dos usuários, número de WhatsApp da loja (só se
  você configurar), produtos, movimentações de estoque, alertas e trilha de
  auditoria. Nada além disso.
- **Onde ficam:** no banco Postgres do seu próprio deploy (ou em memória, no
  modo demo — que não persiste). O projeto não envia os seus dados para nenhum
  servidor nosso: não existe "nuvem do Estoque Zero".
- **WhatsApp:** o alerta de estoque mínimo é enviado pelo provedor que você
  configurar. No provedor `log` (padrão), nada é enviado — a mensagem só é
  registrada no log do seu servidor. No provedor `cloud` (Meta WhatsApp Cloud
  API), a mensagem vai para o número que você configurou, pela API oficial da
  Meta, com o seu token.
- **Seus direitos (LGPD):** no painel, em Configurações, você exporta todos os
  dados da loja em JSON e pode apagar a conta inteira (loja, usuários e
  histórico). A exclusão é imediata.
- **Logs:** o servidor não registra senha, token, conteúdo de mensagem
  privada nem dado pessoal além do necessário. O número de WhatsApp aparece
  mascarado nos logs.

## O que o projeto NÃO faz

- Não guarda dado de cartão ou de pagamento (não há pagamento no produto).
- Não compartilha os dados de uma loja com outra loja: o isolamento é por
  tenant em toda rota, e há teste automatizado (A/B) que prova isso.
- Não usa API não oficial de WhatsApp como padrão (risco de banimento da
  conta): o caminho oficial é a WhatsApp Cloud API — veja `docs/whatsapp.md`.

## Controles de segurança (resumo)

- Senha mínima de 12 caracteres, hash argon2id, bloqueio de senha comum e
  checagem de vazamento (Have I Been Pwned, por k-anonimato);
- sessão opaca de 8 h com inatividade de 1 h; troca de senha desloga as
  outras sessões; logout invalida no servidor;
- bloqueio progressivo de login (5 tentativas / 15 min por IP+conta);
- rate limit geral da API (120/min por IP) e limite de corpo (64 KB);
- validação de entrada com Zod em toda rota; saída de estoque atômica (nunca
  negativa, nem com requisições concorrentes);
- headers de segurança (CSP restritiva por header, HSTS, nosniff,
  Permissions-Policy, `frame-ancestors 'none'`);
- trilha de auditoria só de acréscimo; erro genérico sem vazar detalhe interno;
- CI com Gitleaks (histórico completo), `npm audit` (HIGH/CRITICAL bloqueia),
  Semgrep + CodeQL (security-extended) com envio de SARIF, Trivy na imagem e
  no filesystem, Dependency Review, OSSF Scorecard e `actions.lock`;
- Dependabot alerts + security updates, secret scanning + push protection
  habilitados no repositório.

Detalhes no [Modelo de Ameaça](THREAT-MODEL.md) e na
[arquitetura](docs/architecture.md).
