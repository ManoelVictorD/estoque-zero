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
