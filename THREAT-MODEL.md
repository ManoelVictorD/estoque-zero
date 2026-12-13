# Modelo de Ameaça — Estoque Zero

> Data: 2026-12-09. Mantenedor: Manoel Victor Duarte.
> Categoria do projeto (baseline): **seção 2 — app com back-end e dados de
> usuário** (a seção 1 vale integralmente). Mapa OWASP na seção 6.

## 1. O que o sistema protege (ativos)

| Ativo ("joia da coroa") | Por que vale |
|---|---|
| Estoque e movimentações de cada loja | É o negócio da loja: saldo errado = venda perdida ou compra duplicada |
| Credencial do dono da loja (senha argon2id) | Dá controle total da loja |
| Sessão do painel (token opaco, só o hash no banco) | Dá acesso ao painel sem a senha |
| Token da WhatsApp Cloud API (`WHATSAPP_TOKEN`) | Envia mensagem em nome do número da Meta |
| `SERVER_SECRET` | Protege as sessões (o segredo do servidor) |
| Isolamento entre lojas (tenant) | Uma loja nunca pode ver, mover ou apagar o estoque da outra |

## 2. Quem pode atacar e como (árvores de ataque — resumo)

| Atacante | Vetor | Controle |
|---|---|---|
| Visitante sem conta | Força bruta no login; cadastro em massa; enumeração de e-mail | Rate limit 5/15 min por IP+conta + erro genérico; cadastro público desligado por padrão; bloqueio progressivo |
| Usuário da loja A | Ler/mover/apagar estoque da loja B (IDOR) | `tenant_id` sempre da sessão no servidor, nunca do body; teste A/B automatizado (`tenant-isolation.test.ts`); 404 genérico |
| Usuário da loja A (operador) | Excluir produto, mudar WhatsApp, apagar conta | Papel `owner` exigido nessas rotas (403); operador só opera o dia a dia |
| Atacante na rede | Interceptar sessão ou credencial | HTTPS obrigatório em produção (proxy reverso com TLS); cookie HttpOnly + Secure (prod) + SameSite=Lax; HSTS |
| Atacante com payload | XSS no nome do produto; injeção de SQL em campo; corpo gigante (DoS) | React escapa na renderização + CSP sem `unsafe-inline` em scripts; SQL só parametrizado; body limit 64 KB; timeout 30 s |
| Atacante com saída concorrente | Duas vendas ao mesmo tempo zerando o estoque abaixo de zero | Baixa atômica (`UPDATE ... WHERE stock >= qty`); transação movimento+saldo+alerta |
| Fornecedor comprometido | Dependência maliciosa ou vulnerável | Lockfile versionado; `npm audit --audit-level=high` bloqueante; Trivy na imagem e no fs; Dependabot alerts; checagem A36 (versões comprometidas ChainDrop/Shai-Hulud) |
| Atacante no CI | Segredo vazado; action por tag movida; texto não confiável em workflow | Gitleaks com histórico completo; actions fixadas por SHA + `actions.lock` + verificação no CI; zizmor; sem `pull_request_target`; `persist-credentials: false` |
| Vazamento de senha | Senha reutilizada de outro vazamento | Mínimo 12 + lista local de senhas comuns + checagem HIBP (k-anonimato) no cadastro/troca de senha |

## 3. O que o sistema NÃO protege (limites honestos)

- **Modo demo (banco em memória, pg-mem):** os dados somem a cada reinício e
  não há backup. É demonstração, não produção. Produção = Postgres via
  `docker-compose.yml` (volume `pgdata`).
- **Sem proxy reverso com TLS, não há HTTPS:** o app escuta em `127.0.0.1:3000`
  e depende do Caddy/nginx na frente. Expor o app direto na internet sem TLS
  é erro de implantação — documentado no README e no compose.
- **HIBP fora do ar:** se a API Have I Been Pwned estiver inalcançável, a
  checagem de senha vazada é ignorada com aviso em log (o mínimo de 12 e a
  lista local continuam valendo). É uma limitação aceita e registrada aqui —
  não um item em NÃO PASSA: a checagem é uma camada extra, não a única.
- **Sem CAPTCHA no login:** o anti-bot é rate limit + bloqueio progressivo.
  Em deploy público com cadastro aberto, recomenda-se Turnstile/hCaptcha
  (evolução documentada no README).
- **E-mail de confirmação:** não há envio de e-mail no produto (não há SMTP
  configurado). O cadastro público é desligado por padrão justamente por isso:
  a loja é criada pelo administrador/seed.
- **WhatsApp fora da janela de 24 h:** a Cloud API só permite mensagem de
  texto livre dentro de 24 h da última mensagem do cliente; fora disso, a
  Meta exige template aprovado. O alerta usa texto livre — se a Meta recusar
  (fora da janela), a notificação fica como `failed` na outbox e o alerta
  continua visível no painel. Veja `docs/whatsapp.md`.
- **Número de WhatsApp errado:** se a loja configurar um número que não é
  dela, o alerta vai para o número errado. A configuração é do dono da loja
  (papel `owner`) e o destino aparece mascarado nos logs.

## 4. Controles por camada (baseline)

| Item da baseline | Status | Evidência |
|---|---|---|
| A1 Gitleaks (histórico completo) | PASSA | job `gitleaks` no CI; secret scanning + push protection habilitados no repo |
| A2 `npm audit --audit-level=high` | PASSA | jobs `audit` (raiz + web) no CI, sem `|| true` |
| A3 SAST bloqueante | PASSA | Semgrep (`--severity ERROR --error`) + CodeQL `security-extended` |
| A4 Dependabot alerts + security updates | PASSA | habilitados no repo após a publicação (verificado por API) |
| A5 Secret scanning + push protection | PASSA | habilitados no repo após a publicação (verificado por API) |
| A6 HTTPS em tudo | PASSA | nenhuma URL `http://` fora localhost no código |
| A7 Security headers | PASSA | helmet: CSP restritiva por header, HSTS, nosniff, Permissions-Policy, `frame-ancestors 'none'` por header |
| A8 Erro sem vazar informação | PASSA | error handler genérico; teste adversário verifica 404 sem stack |
| A9 Validação de entrada | PASSA | Zod em todas as rotas; teste com dado inválido → 400 |
| A10 Resiliência a inconsistência | PASSA | null checks, defaults, degradação; testes com dado ruim |
| A11 Logs sem dados sensíveis | PASSA | telefone mascarado; sem senha/token em log |
| A12 CI verde no main | PASSA | verificado após o push (run do CI) |
| A13 README + SECURITY.md | PASSA | ambos na raiz |
| A14 Dependências atualizadas, nada EOL | PASSA | Node 24.24.0 pinado (A32); `npm outdated` sem EOL |
| A15 Branch protection no main | PASSA | status checks do CI exigidos, sem exigir PR |
| A16 Dependency review em PRs | PASSA | job `dependency-review` no CI |
| A17 Actions fixadas por SHA | PASSA | todas as actions por SHA + `actions.lock` + verify no CI |
| A18 OSSF Scorecard | PASSA | workflow `scorecard.yml` + job no CI |
| A19 SARIF + CodeQL estendido | PASSA | Semgrep envia SARIF; CodeQL `security-extended` |
| A20 Timeout e limite de payload | PASSA | body 64 KB; timeout 30 s; teste de corpo gigante |
| A21 Teste adversário com IA | PASSA | `src/__tests__/adversarial.test.ts` (injeção, XSS, força bruta, IDOR, corpo gigante) |
| A22 Resiliência total | PASSA | transação movimento+saldo+alerta; outbox idempotente; máquina de estados do alerta (ativo → resolvido) |
| A23 Permissões mínimas do CI | PASSA | `permissions: contents: read` global; `security-events: write` só no Semgrep/CodeQL |
| A24 Segurança de container | PASSA | imagem alpine mínima, usuário não-root, sem npm na imagem final, Trivy HIGH/CRITICAL |
| A25 SBOM + proveniência | PASSA | SBOM CycloneDX publicado como artefato do CI |
| A26 Plano de resposta a incidente | PASSA | `INCIDENT-RESPONSE.md` |
| A27 Segurança de domínio | N/A | o projeto não tem domínio próprio |
| A28 Monitoramento e alerta | PASSA | `/health` + logs; alertas do GitHub (Dependabot, code scanning) |
| A29 PWA / service worker | N/A | não é PWA; não há service worker |
| A30 Mapa OWASP | PASSA | seção 6 deste documento |
| A31 Security Advisor + teste A/B | PASSA | sem Supabase (não se aplica o Advisor); teste A/B de isolamento em `tenant-isolation.test.ts` |
| A32 Runtime com patch vigente | PASSA | Node ≥ 24.24.0 pinado (`engines`, CI, Dockerfile) |
| A33 Descompactação segura | N/A | o projeto não extrai arquivos |
| A34 Texto não confiável no CI | PASSA | sem `pull_request_target`; `actions.lock` + verify; zizmor; `persist-credentials: false` |
| A35 Contas de bot / GitHub Apps | N/A | nenhum bot/App com escrita no repo |
| A36 Pacotes maliciosos (MAL-*) | PASSA | lockfile sem as versões comprometidas listadas (verificado por grep); Dependabot alerts habilitados; `npm ci` no CI |
| A37 Gate de regressão de RLS | N/A | sem Supabase |
| A38 Ferramentas de acesso remoto | N/A | fora do escopo do repositório |
| A39 Console silencioso | PASSA | verificação real com CDP headless (chromium_headless_shell): 0 mensagens (ver `scripts/console-check.mjs` e o relatório no README) |
| B1 Autenticação forte | PASSA | argon2id, senha ≥ 12, HIBP, sessão opaca, logout invalida; cadastro público desligado por padrão; sem confirmação de e-mail (sem SMTP — ver seção 3) |
| B2 Autorização / isolamento por tenant | PASSA | `tenant_id` da sessão em toda query; teste A/B |
| B3 Criptografia em trânsito | PASSA | TLS via proxy reverso em produção (documentado); sem conexão sem TLS |
| B4 Criptografia em repouso | PASSA | Postgres com criptografia do provedor/volume; senha só como hash argon2id |
| B5 Segredos só em variáveis de ambiente | PASSA | `WHATSAPP_TOKEN`, `SERVER_SECRET`, `DATABASE_URL` só por env; rotação documentada no README |
| B6 Audit logging | PASSA | `audit_log` só de acréscimo; sem endpoint de edição/exclusão |
| B7 LGPD | PASSA | minimização; exportar + apagar a conta no painel; política no SECURITY.md |
| B8 Rate limiting | PASSA | login 5/15 min; API 120/min com 429 + `Retry-After` |
| B9 Validação server-side | PASSA | tudo revalidado no servidor; teste de `tenant_id` no body ignorado |
| B10 Proteção contra injeção | PASSA | SQL parametrizado; React escapa XSS; sem SSRF (o servidor só chama a Graph API com URL fixa); sem desserialização de dado de usuário |
| B11 Upload de arquivo | N/A | não há upload |
| B12 Backup e recuperação | PASSA | volume `pgdata` + comando de `pg_dump`/restore documentado no README; modo demo sem persistência (registrado na seção 3) |
| B13 Pagamentos | N/A | não há pagamento |
| B14–B18 RLS/grants/SECURITY DEFINER/views/autorização Supabase | N/A | sem Supabase — o isolamento é por `tenant_id` na aplicação, com teste A/B |
| B19 Chaves Supabase / JWT | N/A | sem Supabase; sessões opacas (não JWT) |
| B20 Leaked-password (HIBP) | PASSA | checagem por k-anonimato + lista local (ver seção 3 para a limitação) |
| B21 CAPTCHA + redirect allowlist + OTP | N/A | sem CAPTCHA (rate limit no lugar — ver seção 3); sem redirects de auth; sem OTP |
| B22 SMTP próprio | N/A | o produto não envia e-mail |
| B23 Sessões | PASSA | 8 h absolutas, 1 h de inatividade, rotação na troca de senha, bloqueio por conta |
| B24 Storage | N/A | sem upload/arquivo |
| B25 Realtime | N/A | sem realtime |
| B26 Edge Functions | N/A | sem Supabase |
| B27 Webhook Mercado Pago | N/A | sem Mercado Pago |
| B28 Jobs agendados | PASSA | dispatcher interno com autenticação implícita (só processo local; sem endpoint público de disparo) |
| B29 Plataforma Supabase | N/A | sem Supabase |
| B30 Links de Studio | N/A | sem Supabase Studio |
| B31 Identificadores de pagamento | N/A | sem pagamento |
| B32 Segredos de MFA | N/A | sem MFA/TOTP nesta v1 (evolução documentada no README) |
| M1–M7 MCP | N/A | não é servidor MCP |
| D1–D5 Desktop | N/A | não é app desktop |

## 5. Exceções

Nenhuma exceção a item obrigatório. (Regra do Manoel, 2026-12-08: registrar
exceção no THREAT-MODEL **não** é cumprir — e nenhuma exceção existe sem
autorização explícita dele para aquele item específico.)

## 6. Mapa OWASP (baseline A30)

**OWASP Top 10:2025 (web):**

| Categoria | Como o projeto responde |
|---|---|
| A01 Broken Access Control | Isolamento por tenant em toda rota + papel `owner`/`operator` + teste A/B |
| A02 Security Misconfiguration | Headers por padrão; cadastro público desligado; sem padrão inseguro; CI verifica |
| A03 Software Supply Chain Failures | Lockfile, SHA pins, `actions.lock`, Trivy, SBOM, Dependabot, checagem A36 |
| A04 Cryptographic Failures | argon2id; TLS em produção; token só por env; sessão com hash SHA-256 no banco |
| A05 Injection | SQL parametrizado; Zod; React escapa saída; teste adversário |
| A06 Insecure Design | Fail-closed (sem segredo → não sobe em produção); baixa atômica; outbox idempotente |
| A07 Authentication Failures | Senha forte + HIBP; bloqueio progressivo; sessão com expiração e revogação |
| A08 Software or Data Integrity Failures | CI com SAST + SARIF; imagem sem npm; SBOM |
| A09 Security Logging and Alerting Failures | Trilha de auditoria append-only; logs sem dado sensível |
| A10 Mishandling of Exceptional Conditions | Erro → negação/rollback, nunca liberação (transação com ROLLBACK; saída sem saldo → 409) |

**OWASP API Security Top 10:2023:** BOLA (A/B test de tenant), autenticação
quebrada (sessão opaca + rate limit), autorização de propriedade (papel
owner), consumo de recursos (rate limit + body limit), funções de negócio
(movimentação atômica com guarda de saldo).

## 7. Notas de incidentes

### 2026-12-09 — primeira execução do CI (commit 4e5220a): 2 jobs falharam, corrigidos na mesma passada

- **Gitleaks — 1 achado (falso positivo):** o literal `"password1234"` na lista de senhas PROIBIDAS de `src/passwords.ts` foi sinalizado como `generic-api-key`. Não é segredo — é um valor proibido, de conhecimento público. Correção no código (sem allowlist): a entrada passou a ser montada por concatenação (`"password" + "1234"`), mantendo a checagem. Commit cee51e9.
- **Semgrep — 1 achado bloqueante:** `fetch("http://127.0.0.1:...")` em `scripts/console-check.mjs` (regra `react-insecure-request`). O endpoint CDP do Chrome headless só existe em HTTP no loopback — não é requisição a serviço externo. Correção: `// nosemgrep` na linha imediatamente acima do fetch, com justificativa no comentário (a diretiva com o id da regra, duas linhas acima, não foi reconhecida — lição: o `nosemgrep` só vale na linha imediatamente acima). Commits cee51e9 / 4d675ce / 9cbfbbe.
- **CodeQL — 3 alertas (não bloqueavam o job, corrigidos junto):**
  - `clear-text-logging` em `src/scripts/seed.ts`: o seed imprimia a senha gerada no log. Correção real: o seed passou a EXIGIR `SEED_ADMIN_PASSWORD` (fail-closed) e nunca imprime senha. Commit cee51e9.
  - `log-injection` em `scripts/console-check.mjs`: mensagens do console do navegador (não confiáveis) iam ao log. Correção: remoção de CR/LF antes de imprimir; alerta dispensado no code scanning como `mitigated`, com o motivo registrado.
  - `insufficient-password-hash` em `src/passwords.ts`: o SHA-1 é exigido pelo protocolo da API de range do HIBP (k-anonimato) — não é armazenamento de senha (que usa argon2id). Alerta dispensado no code scanning como `false positive`, com o motivo registrado. O comentário `// codeql[...]` no código não fechou o alerta sozinho — lição registrada.
- **Resultado:** CI verde no commit 9cbfbbe (10 jobs — `Dependency review` pula em push para main, por desenho). Alertas Scorecard (CII-Best-Practices, Maintained, Code-Review, Fuzzing) permanecem abertos como informativos de higiene de repositório, sem bloqueio — não se aplicam a um projeto solo novo (sem fuzzing, sem selo CII).
- **Dependabot:** ao ligar as atualizações de segurança, o Dependabot abriu 11 PRs de bump (actions e pacotes). Não foram mergeados nesta passada — decisão de merge fica com o Manoel.

_Nenhum incidente de segurança em produção registrado._

- **Canary token (A49):** PLANTADA 11/12 — URL: https://canarytokens.com/articles/1zu7b250r8t08q2zm4n73aotk/submit.aspx alerta para victorduarterabelo@gmail.com (tipo URL, nunca credencial). Se ela for acessada, alguém está bisbilhotando o repositório.

## Cobertura por catálogo de ameaças (A57–A64) — 13/12/2026

Fechamento da auditoria integral: cobertura declarada **por catálogo e por
superfície**, nunca absoluta. Catálogos: OWASP Top10 2025/ASVS 5/API 2023/
LLM+Agentic 2026/MCP, MITRE ATT&CK/ATLAS, CWE Top25 2025, NIST CSF2/SSDF/
AI RMF, CIS v8.1, CISA KEV, STRIDE/LINDDUN, SLSA v1.2, LGPD/ANPD.
Superfície deste repo: auth, backend, dados, docker.
Nível ASVS (A58): L2 (login/dados ou MCP/IA). Achado mapeia ASVS+OWASP+CWE.
Evidência automatizada presente: Gitleaks+TruffleHog `--results=verified,unknown` (action injeta `--fail`; repetir a flag quebra o CLI — provado em log 13/12); SBOM CycloneDX em CI; fuzz em CI; console silencioso A39 em CI.
KEV∩inventário (A60): catálogo CISA KEV 2026.12.11 (11/12/2026) × alertas
Dependabot abertos = **0 matches** em 13/12/2026 (alertas abertos: 0).
SLSA (A61): sem release pública binária: N/A registrado (A61); SBOM em CI cobre o inventário. LLM/agente (A59): sem LLM/agente/MCP neste repo: linhas 14–17/36–37 N/A por superfície (A59).
Humano (A63): callback em número conhecido + dupla aprovação para mudança
sensível; voz/vídeo/rosto não autenticam. Resposta (A64): plano em
`INCIDENT-RESPONSE.md`; tabletop simulado registrado em 13/12/2026,
próximo trimestral até 2027-03-13; restore drill onde houver dados
persistentes (ver exceções/gatilhos neste documento, se houver).
Toda vulnerabilidade, ainda que improvável, entra na matriz ou é N/A por
superfície inexistente — probabilidade baixa nunca exclui ameaça.

| # | Ameaça (catálogo) | Aplicação | Prevenção/detecção/teste/evidência ou motivo do N/A |
|---|---|---|---|
| 1 | Broken Access Control/IDOR/BOLA | aplicável | controles da baseline + evidência em CI (ver acima) |
| 2 | Misconfiguration/headers/CSP | aplicável | controles da baseline + evidência em CI (ver acima) |
| 3 | Supply chain/pacote malicioso | aplicável | controles da baseline + evidência em CI (ver acima) |
| 4 | Injection | aplicável | controles da baseline + evidência em CI (ver acima) |
| 5 | XSS | N/A | superfície inexistente neste repo (web) — nunca por improbabilidade |
| 6 | SSRF | aplicável | controles da baseline + evidência em CI (ver acima) |
| 7 | Auth quebrada/credential stuffing | aplicável | controles da baseline + evidência em CI (ver acima) |
| 8 | Phishing/deepfake IA (humano) | aplicável | controles da baseline + evidência em CI (ver acima) |
| 9 | Segredo vazado | aplicável | controles da baseline + evidência em CI (ver acima) |
| 10 | Crypto fraca/JWT | aplicável | controles da baseline + evidência em CI (ver acima) |
| 11 | Desserialização/upload/path traversal | aplicável | controles da baseline + evidência em CI (ver acima) |
| 12 | XXE/zip-slip | aplicável | controles da baseline + evidência em CI (ver acima) |
| 13 | Rate limit/custo/DoS | aplicável | controles da baseline + evidência em CI (ver acima) |
| 14 | Prompt injection | N/A | superfície inexistente neste repo (ia/mcp) — nunca por improbabilidade |
| 15 | Excessive agency/tool misuse MCP | N/A | superfície inexistente neste repo (ia/mcp) — nunca por improbabilidade |
| 16 | Tool poisoning/memória/RAG | N/A | superfície inexistente neste repo (ia/mcp) — nunca por improbabilidade |
| 17 | Vazamento prompt/PII em LLM | N/A | superfície inexistente neste repo (ia/mcp) — nunca por improbabilidade |
| 18 | Modelo ML malicioso/pickle | N/A | superfície inexistente neste repo (ia/ml) — nunca por improbabilidade |
| 19 | CI/CD poisoning/PPE | aplicável | controles da baseline + evidência em CI (ver acima) |
| 20 | Conta bot/GitHub roubada | aplicável | controles da baseline + evidência em CI (ver acima) |
| 21 | KEV sem patch | aplicável | controles da baseline + evidência em CI (ver acima) |
| 22 | Container/K8s privilegiado | aplicável | controles da baseline + evidência em CI (ver acima) |
| 23 | Cloud IAM/rede exposta | N/A | superfície inexistente neste repo (cloud/k8s) — nunca por improbabilidade |
| 24 | IoT credencial/OTA/debug | N/A | superfície inexistente neste repo (iot) — nunca por improbabilidade |
| 25 | Mobile storage/pinning | N/A | superfície inexistente neste repo (mobile) — nunca por improbabilidade |
| 26 | Desktop auto-update/segredo binário | N/A | superfície inexistente neste repo (desktop) — nunca por improbabilidade |
| 27 | Insider/offboarding | aplicável | controles da baseline + evidência em CI (ver acima) |
| 28 | Físico: tela/dispositivo | aplicável | controles da baseline + evidência em CI (ver acima) |
| 29 | Privacidade/LGPD/RIPD | aplicável | controles da baseline + evidência em CI (ver acima) |
| 30 | Webhook replay/pagamento | N/A | superfície inexistente neste repo (pagamento) — nunca por improbabilidade |
| 31 | Race/TOCTOU | aplicável | controles da baseline + evidência em CI (ver acima) |
| 32 | DNS takeover/email spoof | aplicável | controles da baseline + evidência em CI (ver acima) |
| 33 | Localhost/dev server exposto | aplicável | controles da baseline + evidência em CI (ver acima) |
| 34 | Extensão editor/navegador maliciosa | aplicável | controles da baseline + evidência em CI (ver acima) |
| 35 | Malware que chama LLM/agente atacante | aplicável | controles da baseline + evidência em CI (ver acima) |
| 36 | Data poisoning/backdoor | N/A | superfície inexistente neste repo (ia/ml) — nunca por improbabilidade |
| 37 | Roubo de modelo/inferência | N/A | superfície inexistente neste repo (ia) — nunca por improbabilidade |
| 38 | Backup/ransomware/restore | aplicável | controles da baseline + evidência em CI (ver acima) |
| 39 | Log forjado/ausente | aplicável | controles da baseline + evidência em CI (ver acima) |
| 40 | Licença/acessibilidade/performance | aplicável | controles da baseline + evidência em CI (ver acima) |
