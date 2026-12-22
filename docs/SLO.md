# SLO do Estoque Zero

Serviço medido: a API e o painel auto-hospedados (Docker, `GET /health`
na porta 3000) que controlam o estoque multi-loja e disparam o alerta
de mínimo no WhatsApp da loja.

## Alvos (SLO)

- **Disponibilidade: 99,5%** das sondas de `GET /health` a cada minuto
  em janela móvel de 30 dias, na hospedagem do operador.
- **Alerta de mínimo não se perde: 99,9%** das movimentações que levam
  o saldo ao mínimo (ou abaixo) geram o alerta ativo no painel na mesma
  operação. Com número de WhatsApp configurado, a tentativa de envio
  pela API oficial da Meta sai em até 5 minutos em **99,0%** dos casos;
  falha da Meta fica registrada e o alerta continua visível no painel.
- **Baixa atômica:** saldo negativo por venda simultânea é invariante
  violada, não estatística. Aconteceu, é incidente e a correção vem
  antes de qualquer funcionalidade.

## Error budget

O error budget de disponibilidade é de 0,5% da janela: cerca de 3,6 h
fora do ar em 30 dias. O de alerta é de 0,1% das travessias de mínimo.
Metade do orçamento queimada em 7 dias congela funcionalidade nova;
orçamento estourado ou alerta perdido por defeito da versão publicada
aciona o procedimento de ROLLBACK de `docs/ROLLBACK.md`: reverter para
a imagem da release anterior boa, subir, conferir `/health`, uma baixa
de teste e o painel de alertas, sem tocar o banco da loja.

## Medição e revisão

Disponibilidade pela sonda do operador sobre `/health`; alerta, pela
trilha de auditoria e pelo registro de envios. Mês sem sonda é mês sem
SLO comprovado. Revisão a cada release maior e na entrada da primeira
loja real, quando a sonda passa a ser externa.
