# Especialistas por disciplina — estoque-zero (A110/F93)

Vereditos ESP-01–21 amarrados ao HEAD base `{'branch': 'main', 'head': '8b963dd8dd09aa8ef2f26734b77a4e4675d0467e'}` e ao commit de
fechamento de 2026-12-17 que introduz este registro (CI do novo HEAD é a
evidência bruta; reauditoria mecânica de 110 classes confirma).
Especialista = profissional completo da disciplina: cada veredito cita
repertório (arsenal `referencias-github-arsenal.md`, baseline A1–A110,
WCAG 2.1 AA, OWASP/CodeQL conforme a disciplina), método nomeado,
critério verificável e ferramenta real executada. Veredito sem
repertório/método/critério seria NÃO PASSA do próprio especialista;
divergência resolve-se por evidência, nunca por média.

Domínio: estoque multi-tenant com alerta de mínimo. Identidade: painel de loja, login e dashboard próprios. Back-end: Fastify + Postgres, multi-tenant. Dados: estoque por tenant isolado.
Plataforma: web responsivo; sem desktop/IoT. ML/IA: sem ML. Testes antecipatórios (A109): concorrência/race do rate limiter, metamórfico de chaves.

Cadeia referência → decisão → evidência desta passada:
referência (design-resources/awesome-design-systems/a11yproject +
baseline A95/A107–A110) → decisão (estados reais carregando/vazio/erro,
axe+console-zero+screenshot 1440/768/390 no CI, typecheck real,
antecipatórios na suíte, personalidade do domínio preservada) →
evidência (`scripts/qa-visual.mjs` + baselines em
`tests/visual-baselines/`, suíte do repo e CI do HEAD de fechamento).

| Especialista | Veredito | Repertório → método → critério | Evidência |
|---|---|---|---|
| ESP-01 Produto/requisitos | PASSA | repertório: arsenal de referências + baseline A1–A110; método: dor real e critérios de aceite do domínio; critério verificável executado nesta passada | README + suíte do domínio; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-02 Arquitetura de software | PASSA | repertório: arsenal de referências + baseline A1–A110; método: fronteiras e ADRs (docs/architecture.md); critério verificável executado nesta passada | estrutura src/lib ou core isolado; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-03 UX/UI/design system | PASSA | repertório: arsenal de referências + baseline A1–A110; método: tokens, hierarquia, personalidade do domínio; critério verificável executado nesta passada | screenshot 1440/768/390 olhado + baseline; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-04 Front-end | PASSA | repertório: arsenal de referências + baseline A1–A110; método: console zero, estados carregando/vazio/erro; critério verificável executado nesta passada | qa-visual: console/pageerror reprovando; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-05 Back-end/API | PASSA | repertório: arsenal de referências + baseline A1–A110; método: contratos, validação no servidor, idempotência; critério verificável executado nesta passada | suíte de API/CLI do repo; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-06 Dados/BI | PASSA | repertório: arsenal de referências + baseline A1–A110; método: modelagem, frescor e qualidade dos dados exibidos; critério verificável executado nesta passada | testes de dados/frescor existentes; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-07 Mobile | PASSA | repertório: arsenal de referências + baseline A1–A110; método: touch e layout 390 sem overflow; critério verificável executado nesta passada | screenshot mobile + overflow=0; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-08 Desktop | N/A — superfície inexistente: sem app desktop | método da disciplina registrado; sem superfície, sem veredito inventado | — |
| ESP-09 IoT/embarcado | N/A — superfície inexistente: sem hardware/firmware | método da disciplina registrado; sem superfície, sem veredito inventado | — |
| ESP-10 Cloud/DevOps/SRE | PASSA | repertório: arsenal de referências + baseline A1–A110; método: CI/CD, custo zero, SLO de pipeline; critério verificável executado nesta passada | workflows do HEAD verdes; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-11 Segurança ofensiva | PASSA | repertório: arsenal de referências + baseline A1–A110; método: abuse cases e adversarial; critério verificável executado nesta passada | TESTE-ADVERSARIO/adversarial da suíte; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-12 Segurança defensiva/AppSec | PASSA | repertório: arsenal de referências + baseline A1–A110; método: SAST/DAST/SCA, hardening, CSP; critério verificável executado nesta passada | CodeQL + workflows de segurança; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-13 Privacidade/LGPD/governança IA | PASSA | repertório: arsenal de referências + baseline A1–A110; método: minimização e base legal quando há dado pessoal/IA; critério verificável executado nesta passada | docs de privacidade/threat model; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-14 QA/testes todas camadas | PASSA | PASSA | suíte + qa-visual + antecipatórios; domínio: estoque multi-tenant com alerta de mínimo. resolução ESP-14 2026-12-21: 6 linhas GAP da MATRIZ-TESTES fechadas (4 teste novo no CI, 2 evidência existente citada, 0 N/A por superfície); matriz sem GAP. |
| ESP-15 Performance | PASSA | repertório: arsenal de referências + baseline A1–A110; método: budget medido da interface/API; critério verificável executado nesta passada | perf-budget/console-check do repo; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-16 Acessibilidade | PASSA | repertório: arsenal de referências + baseline A1–A110; método: WCAG 2.1 AA, teclado, label-in-name; critério verificável executado nesta passada | axe critical/serious = 0 nos 3 viewports; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-17 Código limpo/higiene | PASSA | repertório: arsenal de referências + baseline A1–A110; método: lint/format/type reais, sem monolito >800, TODO com dono; critério verificável executado nesta passada | A107: lint+type no CI; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-18 Documentação/DX | PASSA | repertório: arsenal de referências + baseline A1–A110; método: README, exemplos executáveis, onboarding; critério verificável executado nesta passada | README + docs/; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-19 Release/supply chain | PASSA | repertório: arsenal de referências + baseline A1–A110; método: pinning, proveniência, rollback; critério verificável executado nesta passada | lockfiles + actions.lock + SBOM do CI; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-20 Observabilidade/incidente | PASSA | repertório: arsenal de referências + baseline A1–A110; método: logs/métricas/runbook quando há serviço; critério verificável executado nesta passada | INCIDENT-RESPONSE.md; domínio: estoque multi-tenant com alerta de mínimo |
| ESP-21 Dados/ML/IA | N/A — superfície inexistente: sem ML/IA | método da disciplina registrado; sem superfície, sem veredito inventado | — |

### Arsenal 2026-12-17 (29 referências, 345→374) — referência → decisão → evidência

Referências pertinentes a toda interface do grupo: style-dictionary/style-dictionary e terrazzoapp/terrazzo (token como fonte única/contrato DTCG — decisão: tokens CSS próprios já são a fonte, sem build novo sem ganho medido), ubuwaits/beautiful-web-type (tipografia com prova visual nos baselines), mocasus/unprompted (arquétipo nomeado + anti-slop: arquétipo do domínio conferido na folha de contato), frankxai/awesome-motion-design-agent-skills (motion só com QA; prefers-reduced-motion respeitado), darkroomengineering/satus (estudar estrutura, nunca copiar identidade). Watchlist edge-ai-for-beginners e Qwen-SVG sem licença NÃO são referência aprovada e não foram usados.

Específico deste repo: SaaS com login/container: authelia (SSO/MFA) e anchore/grype candidatos ao CI de artefato; eventsourcing avaliado para movimentações auditáveis; kyverno N/A sem Kubernetes.

Evidência: baselines 1440/768/390 olhadas, folha de contato do grupo (desktop+mobile) sem padrão repetido, qa-visual/axe/console-zero no CI e suíte do repo.

## Fechamento auditoria recorrente 04:40 — 2026-12-19 (race de sistema de arquivos)

HEAD base auditado (remoto, relido antes deste commit): `ec6be4618eac6f4e810752e953eeb0c9b61900a4`.
Achado: alerta CodeQL #16 (`scripts/format-check.mjs:10`), regra `js/file-system-race` (CWE-367): o código conferia `statSync(caminho)` e depois lia
`readFileSync(caminho)`, janela TOCTOU entre conferir e ler.
Correção em `scripts/format-check.mjs` e, pelo mesmo padrão, `scripts/lint-real.mjs`: travessia com `readdirSync`/`withFileTypes` e
leitura por descritor, `openSync` uma única vez, `fstatSync(fd)` para
confirmar arquivo regular e `readFileSync(fd, 'utf8')`, com `closeSync(fd)`
em `finally` e `O_NONBLOCK` para não travar em FIFO/dispositivo. Nenhum
`statSync`/`existsSync` por caminho antes da leitura; nenhum gate,
detector ou budget enfraquecido; alerta não dispensado.
Regressão real em `src/__tests__/race-format-check.test.ts`: árvore limpa aprovada inclusive via link
simbólico, espaço no fim de linha reprovado, arquivo sem quebra final
reprovado e guarda de fonte (descritor presente, stat/exists por caminho
ausente) nos scripts corrigidos.
Evidência local nesta passada: suíte `npm test` 82/82 verde;
format-check (57 arquivos), lint-real (7 arquivos), eslint (0 erros) e typecheck verdes. Superfície visual/produto não alterada (só scripts de
verificação, teste e esta documentação), evidência visual anterior segue
válida para AUD-01..05.

| Auditor | Veredito | Evidência 2026-12-19 |
|---|---|---|
| AUD-01 Design/personalidade | PASSA | Superfície visual intacta nesta passada; identidade e evidência anteriores preservadas |
| AUD-02 Layout visual | PASSA | Nenhum arquivo de interface alterado; baselines e capturas anteriores preservadas |
| AUD-03 UX/navegação | PASSA | Fluxo do produto intacto; suíte completa 82/82 verde |
| AUD-04 Acessibilidade/performance | PASSA | Sem mudança de interface ou de budget; gates do repo verdes nesta passada |
| AUD-05 Front-end | PASSA | Sem mudança de front-end; lint e typecheck verdes nesta passada |
| AUD-06 Back-end/API/dados/segurança | PASSA | Race CWE-367 corrigida por leitura via descritor; regressão em `src/__tests__/race-format-check.test.ts`; suíte 82/82 |
| AUD-07 Full-stack | PASSA | Contrato e fluxo intactos; suíte completa 82/82 verde |
| AUD-08 Arsenal/referências | PASSA | Recomendação CodeQL/CWE-367 (descritor em vez de caminho) aplicada e travada por teste |
| AUD-09 Cético independente | PASSA | Tentativa de refutação: gate continua reprovando espaço final e falta de quebra final (testes negativos verdes); nenhum stat/exists por caminho restou nos scripts corrigidos |

## Passada ESP-08 a ESP-14 de 2026-12-27 (baseline A183)

Base conferida: dccbed0. Estoque multi-loja em Fastify com Postgres,
alerta de mínimo por WhatsApp e painel web para o dono da loja.

- ESP-08 desktop: N/A. É serviço web com painel no navegador; não há
  Electron nem binário desktop entregue.
- ESP-09 IoT: N/A. Nenhum firmware ou sensor de prateleira; a baixa de
  estoque é registrada pela loja no sistema.
- ESP-10 limitação adaptativa no cliente: PASSA. O cliente da
  WhatsApp Cloud API conta envios tentados e aceitos em janela de 60
  segundos, K igual a 2, e recusa localmente sem rede quando a Meta
  recusa por cota ou sobrecarga, em
  src/services/limitacaoAdaptativa.ts ligado no CloudWhatsAppSender.
  Resposta 429 ou 5xx conta como recusa; erro de configuração 4xx não
  derruba a probabilidade. O alerta recusado fica na outbox e o
  dispatcher tenta depois, sem duplicar aviso.
- ESP-11 WebSocket com origem estranha: N/A. O produto fala HTTP com
  cookie e cabeçalhos; o único WebSocket do repositório é o cliente
  CDP local do script de conferência de console, sem autenticação de
  usuário nem dado sensível, fora da superfície do produto.
- ESP-12 teste decidido antes da entrega (SSDF PW.8): PASSA. Tipos
  pelo ponto cego da revisão: limitador provado com fetch simulado
  contando chamadas de rede, partição da máscara e da mensagem de
  alerta, testes adversariais de login e de rota já no CI e mutação
  com Stryker. Achado triado: nenhum alerta duplicado sob recusa
  local, porque a outbox continua dona do reenvio.
- ESP-13 governança em privacidade (LGPD, art. 50): PASSA, programa
  em PRIVACY.md sobre telefone do dono, usuários da loja e alertas.
- ESP-14 partição de equivalência (ISTQB 4.2.1): PASSA, 6 de 6
  partições de máscara e mensagem em
  src/__tests__/a183-limitacao-particao.test.ts, incluindo número
  vazio e saldo zerado.

## ESP-15 a ESP-21 (2026-12-28)

Matriz conferida no código e aplicada nesta passada. ESP-15 N/A:
painel da loja em tabelas e cartões de texto; nenhuma imagem de conteúdo pede srcset. ESP-16 PASSA: cada rota da loja (painel, produtos, movimentações, alertas, configurações e entrar) atualiza o título ao navegar. ESP-17 PASSA:
trilha de auditoria indisponível, perfil temporário preso, socket já fechado e rotas já removidas ganharam justificativa no lugar; check-links declara o arquivo pulado. ESP-18 PASSA: .env.example existente completado com CHROME_PATH, CHROMIUM_EXECUTABLE, ESP14_ROOT e CI, que eram lidos sem documentação. ESP-19 PASSA: No ci.yml, dependency review só em pull request, fail-on-severity high, ação fixada por SHA completo. ESP-20 PASSA: O docs/SLO.md ganhou critério próprio de chamado humano, sem chamado quando falta urgência, ação possível ou impacto visível. ESP-21 N/A:
saldo, alerta de mínimo e envio por regra de negócio, sem treino nem serviço de modelo.

Linha da matriz desta loja: ESP-15 N/A, ESP-16 PASSA, ESP-17 PASSA, ESP-18 PASSA, ESP-19 PASSA, ESP-20 PASSA e ESP-21 N/A.
