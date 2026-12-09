# Plano de Resposta a Incidente — estoque-zero (Estoque Zero)

> Data: 2026-12-08. Mantenedor: Manoel Victor Duarte.
> Documento complementar à [Política de Segurança](SECURITY.md) e ao
> [Modelo de Ameaça](THREAT-MODEL.md). Em caso de conflito, vale o que
> protege mais o lojista e os clientes dele.

## 1. Escopo

Este plano cobre incidentes no **Estoque Zero**: a API (auth e painel), o painel web, o banco Postgres (volume `pgdata`), o dispatcher de notificações WhatsApp e a imagem Docker publicada a partir deste repositório.

O Estoque Zero é um serviço auto-hospedado de operador único por deploy: há conta do lojista e dados de clientes do lojista (avaliações). Se o incidente expuser dado pessoal de cliente, a seção 7 se aplica.

## 2. Severidade

| Nível | Exemplos | Prazo de resposta |
|---|---|---|
| **Crítico** | Estoque/movimentação de uma loja visível/editável por outra loja; sessão de lojista tomada por terceiro; senha vazada; banco Postgres exposto | Até 24 h após a confirmação |
| **Alto** | Tentativa de exploração contida (sem sucesso confirmado); vulnerabilidade HIGH/CRITICAL em dependência usada em produção; painel servindo conteúdo alterado | Até 5 dias úteis |
| **Médio** | Anomalia sem impacto confirmado (picos de 401/429, spam de avaliação contido pelo rate limit, alerta de segurança do GitHub sem exploração) | Até 10 dias úteis |
| **Baixo** | Alerta informativo, dependência de desenvolvimento vulnerável, melhoria de monitoramento | Próxima janela de manutenção |

A severidade é definida pelo mantenedor na triagem (seção 4). Na dúvida entre dois níveis, vale o mais alto.

## 3. Contatos e papéis

| Papel | Quem | Contato |
|---|---|---|
| Mantenedor / resposta | Manoel Victor Duarte | victorduarterabelo@gmail.com |
| Reporte externo de vulnerabilidade | Quem encontrou o problema | E-mail para victorduarterabelo@gmail.com, assunto `[SECURITY] estoque-zero — <resumo>` (ver SECURITY.md) |
| Lojista afetado | Quem opera o deploy | Contato cadastrado no deploy (o mantenedor avisa por e-mail após a correção) |

O mantenedor é o único responsável por decidir, conter, comunicar e registrar. Não há escalonamento externo: se o incidente envolver dado pessoal de terceiros, a seção 7 se aplica.

## 4. Triagem (primeiras horas)

1. **Não abra issue pública** enquanto o problema não estiver contido e corrigido — o reporte segue por e-mail (SECURITY.md).
2. **Confirme o fato:** reproduza com o menor escopo possível; registre data, hora, rota afetada e o que foi observado. O erro genérico da API não vaza detalhe interno — o detalhe está no log do servidor.
3. **Classifique** a severidade (seção 2) e anote a decisão no post-mortem (seção 8).
4. **Preserve evidência antes de apagar qualquer coisa:** copie o volume do banco, os logs do servidor e a saída de `docker logs` para um diretório fora do host afetado. Não reinicie o serviço antes de preservar — o reinício apaga o estado em memória.
5. Se houver suspeita de dado pessoal exposto, acione a seção 7 em paralelo com a contenção.

## 5. Contenção, erradicação e recuperação

### 5.1 Conta do lojista comprometida ou suspeita

1. Troque a senha no painel (a troca desloga **todas** as outras sessões) e, se a senha for trocada, as outras sessões são deslogadas automaticamente.
2. Se não houver acesso ao painel, rode o `SERVER_SECRET` no `.env` e reinicie o serviço (invalida todas as sessões) e gere um novo `ADMIN_PASSWORD_HASH` com `npm run hash-password`.
3. Revise a trilha de auditoria (`audit_log`): logins, trocas de senha, criações de produto, movimentações e exclusões feitas com a conta — e por qual origem.

### 5.2 Vazamento entre empresas (isolamento quebrado)

1. Pare o serviço (`docker compose down`) para interromper o acesso.
2. Preserve o banco e os logs (seção 4, passo 4) antes de qualquer restauração.
3. Identifique quais produtos/movimentações foram lidos, alterados ou apagados indevidamente (pela trilha de auditoria e pelos logs) e quais lojas foram afetadas.
4. Corrija a causa (filtro por `business_id` na rota afetada) e rode o teste A/B (`src/__tests__/api.test.ts`) antes de retomar — o teste só passa com isolamento íntegro.
5. Trate como **crítico** e acione a seção 7 se houver dado pessoal de cliente exposto.

### 5.3 Banco Postgres exposto ou alterado

1. Isole o host: pare o serviço para interromper o acesso.
2. Preserve o volume do banco e os logs antes de qualquer restauração.
3. Restaure a partir do backup mais recente íntegro; se não houver backup, reconstrua as avaliações a partir dos CSVs exportados pelo painel e da trilha de auditoria.
4. Rode o `SERVER_SECRET` e a senha do admin (seção 5.1) — a exposição do banco pode ter exposto o hash da senha .

### 5.4 Imagem Docker ou dependência vulnerável

1. Identifique a CVE e o componente (imagem base, pacote npm) pelo alerta do Trivy, do Dependabot ou do reporte.
2. Atualize o componente (nova versão da imagem base, `npm update` do pacote) e regenere o SBOM (publicado como artefato do CI).
3. O CI bloqueia HIGH/CRITICAL: a correção só é considerada pronta quando a run do `main` volta a ficar verde.

### 5.5 Painel alterado ou servindo conteúdo estranho

1. Tire o painel do ar (pare o serviço) e compare os arquivos de `web/dist` e `src/` com o `main` do repositório.
2. Se a alteração veio do código, corrija no repositório e publique uma nova imagem; se veio do host, trate como comprometimento do host (seção 5.3) e reconstrua o ambiente a partir de uma base limpa.

### 5.6 Recuperação

1. Suba o serviço com a correção aplicada e as credenciais rodadas (quando aplicável).
2. Verifique a saúde: `GET /health` responde 200; o painel carrega; uma movimentação de teste (entrada e saída) completa o fluxo e o alerta de mínimo dispara.
3. Confirme que a run do CI no `main` está verde antes de considerar o incidente encerrado.
4. Monitore os logs e a trilha de auditoria nas 24 h seguintes para recorrência.

## 6. Comunicação

| Público | Quando | Como |
|---|---|---|
| Quem reportou o problema | Na triagem e no encerramento | E-mail de resposta ao reporte |
| Lojista afetado | Após a correção, antes de divulgar o detalhe técnico | E-mail direto, com o que aconteceu, o que foi corrigido e o que ele precisa fazer (ex.: trocar a senha, revisar as avaliações) |
| Público geral | Somente se houver impacto além dos operadores conhecidos | Nota no README ou release do repositório |

Nunca divulgue detalhe de exploração (payload, rota exata) antes da correção estar publicada. Nunca inclua senha, token ou dado pessoal em nenhuma comunicação.

## 7. Dado pessoal e LGPD

O projeto guarda dados da loja (produtos, movimentações, número de WhatsApp). Se o incidente expuser dado pessoal:

1. Identifique quais dados foram expostos e de quem (a partir dos registros preservados — nunca a partir de memória).
2. Avalie se há risco aos titulares: se houver, o lojista (controlador) deve comunicar os titulares afetados e avaliar a comunicação à ANPD, nos prazos da LGPD. O mantenedor apoia com os registros técnicos.
3. Registre a avaliação e a decisão no post-mortem, mesmo quando a conclusão for de que não houve exposição de dado pessoal.

## 8. Registro (post-mortem)

Todo incidente crítico ou alto gera um registro curto no THREAT-MODEL.md (seção de notas), com:

- data e hora da detecção e do encerramento;
- o que aconteceu e qual foi a causa-raiz;
- o que foi feito (contenção, correção, comunicação);
- o que mudou no código, no CI ou neste plano para não se repetir.

Incidentes médios e baixos são registrados na issue de segurança do repositório. O registro nunca contém segredo, senha, token ou dado pessoal.

## 9. Revisão deste plano

Este plano é revisado a cada incidente crítico ou alto e, no mínimo, a cada 6 meses — ou quando mudar o modelo de ameaça (THREAT-MODEL.md), a forma de autenticação (hoje: senha argon2 + sessão opaca de 8 h com inatividade de 1 h) ou a forma de implantação (hoje: Docker Compose, Postgres 16).
