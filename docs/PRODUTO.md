# Produto - Estoque Zero - nunca mais venda perdida por falta

Estoque multi-tenant com alerta de mínimo no WhatsApp - a loja descobre a falta na hora da venda, não na hora da venda perdida.

## Persona
Quem sente a dor que este projeto resolve, no contexto de uso real
descrito no README. Sem persona inventada além do uso documentado.

## Métrica de sucesso
A tarefa principal conclui sem erro e sem vazamento: suíte verde,
console limpo, demonstração abrindo e fluxo principal executável de
ponta a ponta por um usuário novo seguindo o "Como usar".

## Critérios de aceite
- Fluxo principal funciona como documentado, com estados de erro claros.
- Nenhum dado sai do dispositivo/serviço sem necessidade declarada
  (ver PRIVACY.md quando aplicável).
- Acessível por teclado, com foco visível e movimento reduzido.
- Regressão coberta por teste automatizado no CI.

## Árvore de oportunidade e solução (OST)

- **Resultado:** dono de loja pequena descobre a falta quando o produto
  chega ao mínimo, pelo WhatsApp, e não com o cliente na frente do
  balcão.
- **North Star (registrada nesta passada, sem telemetria afirmada):**
  alertas de mínimo resolvidos por reposição antes de o produto zerar.
  É definição registrada a partir da métrica de sucesso acima; nenhum
  valor é afirmado sem medição correspondente nas lojas reais.
- **Oportunidades (dor real):**
  1. Estoque na cabeça, no caderno ou na planilha só avisa na hora da
     venda perdida.
  2. Compra duplicada por esquecimento é capital parado na prateleira.
  3. Duas vendas ao mesmo tempo podem furar o saldo em sistema ingênuo.
  4. Loja que compartilha sistema teme ver dado da loja vizinha.
- **Soluções comparadas:**
  | Solução | Decisão | Motivo |
  |---|---|---|
  | Alerta de mínimo no WhatsApp pelo caminho oficial, com resolução automática | Adotada | Avisa onde o dono já vive e some quando repõe |
  | Baixa atômica que nunca deixa saldo negativo | Adotada | Saldo confiável é a base de qualquer alerta |
  | Pedido de compra automático ao fornecedor | Descartada | Comprar sem o dono decidir amarra capital e fornecedor |
  | Vitrine online com venda ao consumidor final | Adiada | Outro produto; dispersa o foco de não perder venda por falta |
- **Teste de suposição:** hipótese de que alerta no WhatsApp no momento
  do mínimo faz o dono repor antes de zerar, sem virar ruído. Limiar
  declarado como hipótese antes de medir: pelo menos 7 em cada 10
  alertas de um piloto são resolvidos por entrada de mercadoria antes
  de o saldo chegar a zero.

## Classificação de Kano

Origem: hipótese fundamentada no uso documentado neste repositório, sem
amostra de usuários. Nenhum coeficiente é afirmado; coeficiente só entra
com o par de perguntas funcional e disfuncional aplicado a amostra real.
Regra: funcionalidade Obrigatória incompleta reprova o lançamento.

| Funcionalidade | Classe | Justificativa |
|---|---|---|
| Baixa atômica sem saldo negativo, mesmo com vendas simultâneas | Obrigatória | Saldo que fura destrói a confiança em todo o resto |
| Isolamento multi-tenant provado por teste A/B | Obrigatória | Loja vendo dado da outra é falha de privacidade e de negócio |
| Alerta de mínimo que nasce ao atingir o mínimo | Obrigatória | Sem alerta, o produto volta a ser caderno digital |
| Filtros por situação em dia, abaixo do mínimo e zerado | Unidimensional | Quanto mais rápido achar o problema, mais útil o painel |
| Gráfico de entradas e saídas dos últimos 7 dias | Unidimensional | Ritmo de giro visível melhora a decisão de compra |
| Alerta que se resolve sozinho ao repor acima do mínimo | Atrativa | Lista que se limpa sozinha surpreende quem vive de apagar aviso |
| Reenvio manual do aviso de mínimo | Atrativa | Cobrar o sócio ou o funcionário sem sair do painel é ganho inesperado |
| Trilha de auditoria só de acréscimo | Indiferente | Protege a história sem aparecer na rotina |
| Exportação LGPD e apagamento da conta no painel | Indiferente | Direito garantido que raramente é exercido |
| Pedido de compra automático sem aprovação do dono | Reversa | Gastar o capital da loja sem decisão afasta quem controla cada real |
