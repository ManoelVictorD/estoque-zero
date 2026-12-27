# Privacidade — Estoque Zero — nunca mais venda perdida por falta

- **Telemetria de terceiros: nenhuma.** Sem analytics, pixel ou fonte
  externa rastreável na demonstração.
- **Dado local fica local.** O que a interface guarda no navegador
  (localStorage/IndexedDB, quando usa) serve só ao funcionamento no
  próprio dispositivo, com expiração e caminho de apagar/exportar na
  própria interface quando há dado do usuário.
- **Minimização:** só o campo necessário à tarefa; nada de CPF, senha
  ou dado sensível em log, URL ou armazenamento em claro.
- **Base legal e finalidade:** execução da tarefa pedida pelo usuário;
  nenhum compartilhamento com terceiros além do serviço que o próprio
  usuário configurar explicitamente.
- **Direitos:** apagar os dados locais do navegador encerra o
  tratamento local; dúvidas pelo canal do SECURITY.md.

## Registro de tratamento (LGPD, ESP-13)
- Finalidade: executar a tarefa pedida pelo usuário neste produto.
- Base legal: execução de contrato/legítimo interesse conforme o uso;
  dado sensível só com base legal específica declarada na interface.
- Retenção: dado local expira/apaga pelo próprio usuário; sem cópia
  em servidor além do que o serviço configurado por ele exigir.
- Direitos: acesso, correção, exportação e eliminação pelo canal do
  SECURITY.md; encarregado/DPO responde por esse canal.
- IA Aplicada: quando houver modelo/IA, a interface declara uso,
  limites e revisão humana para decisão sobre pessoa.

## Programa de governança em privacidade (LGPD, art. 50, 2026-12-27)

Dados do fluxo: usuários da loja com senha em hash argon2, telefone
de WhatsApp do dono para o alerta, produtos, saldos e trilha de
movimentações por loja, com isolamento multi-tenant no banco. Regras
de boas práticas: telefone nunca vai para log em claro, só mascarado;
a mensagem de alerta leva produto e saldo, sem dado de cliente final;
senha vazada é conferida por prefixo de hash, sem enviar a senha.

Salvaguardas da avaliação de riscos: o risco maior é uma loja enxergar
o estoque da outra, tratado com tenant em toda consulta e teste
adversarial; o segundo é o número do dono virar alvo de spam por
rajada de alerta, tratado com outbox idempotente e, nesta passada,
limitação adaptativa que recusa envio localmente sob recusa da Meta.
Acesso ao painel exige sessão com cookie protegido e limite de login.

Plano de incidente: credencial da Cloud API vazada se revoga no
painel da Meta e se troca a variável de ambiente, com os alertas
parados na outbox até a troca; conta de loja comprometida se bloqueia
e se força troca de senha. Efetividade demonstrável: log sem telefone
em claro provado por teste, trilha de auditoria por movimentação e
revisão do programa a cada rotação.
