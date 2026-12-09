# WhatsApp — alerta de estoque mínimo

O Estoque Zero avisa a loja no WhatsApp quando um produto chega ao mínimo.
O envio usa **só o caminho oficial**: a **Meta WhatsApp Cloud API**. Nenhuma
API não oficial (Baileys, Evolution API e similares) é usada como padrão —
elas violam os termos da Meta e a conta pode ser banida.

## Como funciona no produto

1. O dono da loja configura o número de destino em **Configurações** (formato
   E.164, ex.: `+5511999999999`).
2. Quando um produto chega ao mínimo (ou abaixo), o servidor cria o alerta e
   enfileira a notificação na outbox.
3. O dispatcher envia a mensagem pelo provedor configurado em
   `WHATSAPP_PROVIDER`:
   - `log` (padrão): **nada é enviado** — a mensagem só é registrada no log
     do servidor, com o destino mascarado. É o modo da demo.
   - `cloud`: envia pela Cloud API (abaixo).
4. A mensagem é texto simples, sem link:

```
ALERTA DE ESTOQUE — Mercado Exemplo
O produto Arroz branco 5 kg (ARZ-001) está com 2 pct em estoque, abaixo do
mínimo de 10 pct.
Reponha antes de perder a venda.
```

## Ligando a Cloud API (caminho oficial)

1. Crie um app em [developers.facebook.com](https://developers.facebook.com)
   e adicione o produto **WhatsApp**.
2. Em **WhatsApp → Configuração da API**, copie:
   - o **ID do número de telefone** (`WHATSAPP_PHONE_NUMBER_ID`);
   - um **token de acesso** temporário (para testar) ou permanente (para
     produção — crie um usuário de sistema com a permissão
     `whatsapp_business_messaging`).
3. No `.env` do deploy:
   ```
   WHATSAPP_PROVIDER=cloud
   WHATSAPP_TOKEN=<seu token>
   WHATSAPP_PHONE_NUMBER_ID=<id do número>
   WHATSAPP_API_VERSION=v20.0
   ```
4. Reinicie o serviço. O próximo alerta será enviado de verdade.

## Limites honestos da Cloud API

- **Janela de 24 h:** mensagem de texto livre só pode ser enviada até 24 h
  depois da última mensagem do cliente. Fora da janela, a Meta exige um
  **template aprovado** — o alerta usa texto livre, então, se a Meta recusar,
  a notificação fica como `failed` na outbox (com o motivo) e o alerta
  continua visível no painel. Template aprovado é evolução documentada.
- **Número de teste:** o número de teste da Meta só fala com até 5 números
  cadastrados. Para produção, use um número de telefone próprio verificado.
- **Custo:** a Meta cobra por conversa (o valor varia por país e por tipo de
  mensagem). O provedor `log` custa zero e serve para validar o fluxo antes
  de ligar o envio real.
- **O token é segredo:** nunca vai para o código, para o log nem para o
  front-end — só em variável de ambiente no servidor. Se vazar, revogue no
  painel da Meta e gere outro.

## Testando sem enviar nada

Com `WHATSAPP_PROVIDER=log`, configure o número e faça uma saída que cruze o
mínimo: o alerta aparece no painel e a mensagem aparece no log do servidor
(`docker compose logs app`). Quando o fluxo estiver certo, troque para
`cloud`.
