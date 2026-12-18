# Elevação ESP-01–21 — estoque-zero (2026-12-18)

Superfície: API/serviço. IA Aplicada: sem IA/modelo.
Aplicado nesta passada: molde universal (CONTRIBUTING/CODE_OF_CONDUCT/
templates/ADR/PRODUTO/PRIVACY/SLO/ROLLBACK/release fechada SBOM+
atestação/concurrency/ZAP reprova/npm ci --ignore-scripts/skip link/
foco/movimento reduzido/CSP/teclado/lighthouserc/lint+format reais),
CHANGELOG/SUPPORT, workflow `elevacao-esp.yml` (teclado/formato/lint
reprovam), nomeados do repo quando existiam.
Workflows presentes: canary-trava.yml, ci.yml, elevacao.yml, fuzz.yml, pre-commit.yml, scorecard.yml, secret-scan.yml, socket.yml + elevacao-esp.yml + release.yml.

## Segurança por classe (prevenção/detecção/teste/evidência)
- XSS/CSRF/clickjacking/CSP: CSP restritiva sem script inline,
  textContent/DOM, frame-buster quando Pages; detecção: CodeQL/Semgrep/
  ZAP no CI; evidência: workflows acima.
- Authn/authz/IDOR/injeção/SSRF/race/replay: aplicável (API): auth fail-closed, validação na borda, rate limit, idempotência e testes adversariais no CI.
- Desktop: N/A por superfície inexistente (sem app desktop).
- IoT/firmware: N/A por superfície inexistente (sem firmware).
- IA/MCP adversarial: N/A por superfície inexistente (sem IA/modelo/agente/RAG/chatbot).
- Dados/BI: dicionário/frescor executável quando há dado; CSV injection
  neutralizado na exportação quando há export.
- Supply chain: actions pinadas por SHA, persist-credentials false,
  Dependabot, secret scan, SBOM/atestação na release, npm ci
  --ignore-scripts, vulnerability alerts/automated fixes via API.
- Transversal: sem segredo em repo/log, comparação/aleatoriedade dos
  módulos sensíveis revisadas, path traversal/ReDoS nos parsers com fuzz.

## Testes (matriz de camadas)
Unidade/integração/e2e/contrato/visual/a11y (axe+teclado)/performance/
fuzz/mutação/property/snapshot/segurança SAST-SCA-DAST-secret/dados
(frescor) conforme superfície, automatizados no CI; camada sem
superfície = N/A justificado acima (carga/soak/spike só com serviço;
HIL só com firmware; ML eval/viés/drift só com modelo). Nenhum teste
pulado: ambiente ausente falha alto nos gates novos.
