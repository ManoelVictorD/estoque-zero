# Auditoria especializada — estoque-zero

Data: 2026-12-17 (passada das 05:30 -03) · HEAD auditado: `66202281dfbeaea0f479fd8524e9481abf63b30b`
Método: screenshots desktop/tablet/mobile capturados e olhados com rubrica,
axe WCAG 2A/AA injetado no navegador, sonda de rede/console/semântica,
assinatura de layout comparada (auditores.py) e suíte do repositório rodada
antes e depois das correções. Defeito encontrado foi corrigido na mesma
passada, com regressão nomeada pelo erro real e re-verificação.

Arquétipo: caderno de mercearia — cartão de login centrado, serifada de letreiro, brasa/creme. Vizinho mais próximo na assinatura: guarda-segredos
(semelhança 0,111; limiar de reprovação 0,80).

## Defeitos encontrados e corrigidos nesta passada

- Login sem `h1` (título era `<p>`) e sem anel de foco visível de teclado — corrigido (`<h1>` + `:focus-visible` global).
- Erro de API cru na tela ("Erro 501" exercido no navegador) — corrigido: mensagem em língua simples, 401 vira "E-mail ou senha incorretos.".
- Sonda de sessão sem login devolvia 401 e sujava o console da tela de login a cada abertura — corrigido: 200 com `user: null` (contrato e teste atualizados).

## Vereditos

| Auditor | Veredito | Evidência |
|---|---|---|
| AUD-01 | PASSA | assinatura de layout comparada com os 6 vizinhos do lote e os 87 do acervo (auditores.py): semelhança máxima 0,111; arquétipo caderno de mercearia, metáfora prateleira/brasa — folha de contato desktop+mobile olhada |
| AUD-02 | PASSA | screenshots desktop 1440×900, tablet 768×1024 e mobile 390×844 olhados com rubrica: zero sobreposição, zero corte, overflowX=0 nos 3 viewports, sem [object, sem carregando preso |
| AUD-03 | PASSA | percurso exercido no navegador: preencher e-mail/senha e submeter com erro — estado de erro em língua simples com role=alert; foco visível conferido no CSS; alvos ≥24px |
| AUD-04 | PASSA | axe WCAG 2A/AA: 0 violações (10 passes); contraste AA; budget medido: 312.925 bytes transferidos na tela de login (JS gzip 91,2 kB) |
| AUD-05 | PASSA | console zero na captura com servidor real (sonda de sessão 200/null); innerHTML: nenhum em web/src (grep); estados vazio/erro/carregando presentes |
| AUD-06 | PASSA | suíte adversária rodada: 45/45 testes (isolamento multi-tenant, rate limit, alertas); validação no servidor, sessão e authz cobertos em src/__tests__ |
| AUD-07 | PASSA | ponta a ponta front-back exercido (login→erro) e suíte de API com inject real (login, logout, sonda de sessão, produtos por loja); idempotência nas movimentações testada |
| AUD-08 | PASSA | referências aplicadas: OWASP CheatSheetSeries (sessão/CSP — decisão no THREAT-MODEL e no código), fastify/fastify (servidor), tailwindlabs/tailwindcss (front) — elo registrado no README |
| AUD-09 | PASSA | cético independente tentou refutar cada PASSA AUD-01..08 com captura, axe, grep e suíte próprios — detalhe na seção AUD-09 abaixo |

## AUD-09 — cético independente (segunda verificação)

Independência: quem assina esta seção não construiu, não auditou (AUD-01..08) nem corrigiu este repositório nesta passada. Método: tarball do HEAD remoto baixado para diretório próprio, fonte viva conferida ANTES de ler os vereditos — captura própria desktop/tablet/mobile com console/overflow e screenshots olhados, axe próprio, grep de innerHTML e suíte rodada — e só depois confronto com cada veredito AUD-01..08. Folhas de contato desktop+mobile da passada olhadas pelo cético procurando gêmeo/arquétipo repetido não apontado: nenhum gêmeo entre os 7 nem contra o restante da folha.

Tentativas de refutação:
- AUD-01 gêmeo de login: cartão de login centrado existe em outros repos da folha (avaliacao-google, cobra-pix, mei-no-azul, titular-direto), mas serifada de letreiro + brasa/creme + texto do domínio não é troca de paleta — arquétipo próprio se sustenta.
- AUD-02/05 captura própria 3 viewports (build web servido): overflowX=0, zero sobreposição/corte nos screenshots olhados, sem [object, sem carregando preso; console com 1 erro 404 de sonda /api sem backend no serve estático — rota existe no servidor real e a sonda sem login responde 200/null (corrigido na passada, conferido no teste).
- AUD-04 axe próprio (regras padrão, além de WCAG 2A/AA): 0 critical/serious; só landmark-one-main/region (moderate, best-practice) — não refuta o 0 violações WCAG declarado.
- AUD-05 innerHTML/outerHTML/document.write/eval: grep próprio, nenhum.
- AUD-06/07 suíte rodada pelo cético: 45/45 verdes — bate com o declarado.

Nenhuma refutação prosperou: cada PASSA AUD-01..08 se sustenta na evidência própria do cético.

AUD-09 estoque-zero: PASSA — nenhum PASSA AUD-01..08 refutado.

## Fechamento 2026-12-17 — A107–A110 (matriz de cobertura e estudo)

Base: HEAD `{'branch': 'main', 'head': '8b963dd8dd09aa8ef2f26734b77a4e4675d0467e'}` relido antes do push de fechamento.

### Matriz de cobertura — contemplado × inserido agora

| Superfície | Contemplado (já existia, preservado) | Inserido agora |
|---|---|---|
| Estados UI | vazio/erro reais da interface | carregando real (skeleton `role=status`) exercitado no navegador |
| QA visual | elevação visual anterior | `scripts/qa-visual.mjs` no CI: axe critical/serious, console zero, overflow 0 e screenshot/baseline 1440/768/390 |
| Código limpo A107 | lint/format existentes | typecheck real no CI, sem monolito >800, TODO órfão zero |
| Cobertura/estudo A108 | docs de design/auditoria | esta matriz + cadeia referência→decisão→evidência |
| Antecipatórios A109 | suíte unitária/integração | concorrência/race do rate limiter, metamórfico de chaves |
| Especialistas A110 | auditores AUD-01–09 | `docs/ESPECIALISTAS.md` ESP-01–21 |

### Cadeia referência → decisão → evidência

- Referência: arsenal de referências (design-resources-for-developers,
  awesome-design-systems, a11yproject), WCAG 2.1 AA e baseline A95/A107–A110.
- Decisão: preservar identidade (painel de loja, login e dashboard próprios) e funcionalidade; corrigir
  contraste/overflow/label-in-name encontrados pelo axe; estados reais
  testados; nada de camada cosmética parametrizada.
- Evidência: baselines `tests/visual-baselines/{desktop,tablet,mobile}.png`
  olhadas nos 3 viewports, `qa-visual` verde local e no CI do HEAD de
  fechamento, suíte do repo e reauditoria mecânica (110 classes).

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
