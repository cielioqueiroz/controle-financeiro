# Plano de implementação do Capital Financeiro

**Objetivo.** Simplificar a leitura do Painel, fechar competências com evidências e explicar as diferenças entre os valores dos documentos.

**Base.** `main` no commit `6bd11ac` (PR #104). As nove melhorias vêm da pesquisa discutida no chat. O plano inclui as decisões de produto necessárias para implementar cada uma.

**Arquitetura.** Cálculos puros em `frontend/src/domain/`. O acesso a dados passa por `aplicacao/consultas/` e `aplicacao/comandos/`. As telas usam o recorte da URL, leem os dados do provedor existente e abrem as provas em Faturas ou Lançamentos. React, TypeScript, Vite, Tailwind e Neon Postgres.

## Ordem de entrega

| Entrega | Inclui | Resultado que se pode usar |
| --- | --- | --- |
| A · Painel e fechamento | 1, 2 e 3 | Painel Essencial, diagnóstico de saldos e pendências por competência, com resumo depois da importação |
| B · Explicação dos números | 4 e 5 | Variação em reais por categoria e leitura conjunta de Caixa e Resultado |
| C · Revisão dos vínculos | 6 e 7 | Candidatos a transferência/quitação e estornos ligados à compra com provas |
| D · Opções e histórico | 8 e 9 | Filtros favoritos, prévia de regras e resumo anual do histórico |

As tarefas 1 e 2 podem sair separadamente. A tarefa 3 começa com os estados existentes e incorpora o diagnóstico da tarefa 2 quando ele estiver disponível. A tarefa 6 acrescenta os casos ambíguos à lista de pendências. A tarefa 9 usa os indicadores e as ligações com os documentos das tarefas 2 e 4.

## Regras para todas as entregas

- Use centavos inteiros nas somas, `useDinheiro()` na interface e as datas civis e a competência definidas em [CONTEXT.md](../../../CONTEXT.md).
- Conte cada transação uma vez, mesmo com mais de um documento. Abra o conjunto de provas ao detalhar um valor.
- Preserve a diferença entre zero comprovado, saldo indisponível, documento sem datas e dias sem cobertura. Mostre o motivo junto do valor.
- Mantenha textos em PT, EN e ES, contraste em ambos os temas, foco visível, navegação por teclado e movimento reduzido. Proteja valores no modo discreto, inclusive em detalhes e tooltips.
- Trabalhe em branch. Para commit, push, merge, publicação ou migração no Neon, siga a autorização e o fluxo de [AGENTS.md](../../../AGENTS.md) e [RETOMADA.md](../../RETOMADA.md).

## Entrega A · Painel e fechamento

### 1. Painel Essencial e Completo

**Implementação na branch `codex/painel-essencial`.**

**Arquivos de partida.** `paginas/Painel.tsx`, `dados/useRecorte.ts`, `lib/preferencias.ts` e `paginas/Painel.*.test.tsx` em `frontend/src/`.

- [x] Usar **Essencial** como padrão. Manter competência, Entradas, Gasto real e Resultado visíveis. Reaproveitar as seções expansíveis para gráficos, rankings e contas. Preservar os atalhos de composição dos três indicadores.
- [x] Adicionar **Essencial / Completo** como controle com nome acessível. Completo abre as seções de detalhe. Salvar a escolha por perfil no aparelho nesta primeira entrega. Os links continuam determinando o recorte.
- [x] Com a tarefa 3, mostrar uma linha de pendências quando houver ação disponível. A 375 px, colocar o controle e a linha de pendências abaixo dos indicadores quando faltar espaço.
- [x] Aceite. Alternar o modo conserva filtros e competência. Recarregar recupera a preferência. Os detalhes continuam acessíveis por teclado. Confirmar os três indicadores e suas composições no modo discreto.

### 2. Continuidade de saldo entre extratos

**Arquivos de partida.** `domain/caixa-semanal.ts`, `domain/caixa-semanal.test.ts`, `domain/cobertura.ts`, `paginas/Faturas.tsx` e `paginas/SituacaoFinanceira.tsx`.

- [x] Extrair do cálculo de saldo por trecho um diagnóstico reutilizável. Retornar a conta, as referências aos documentos, as datas de cada saldo e o estado **confere**, **diverge**, **há lacuna** ou **saldo indisponível**. Para divergência, retornar esperado, declarado e diferença em centavos.
- [x] Comparar extratos da mesma conta e moeda com critérios equivalentes de saldo. Reutilizar a soma deduplicada já usada no Caixa Semanal. Para uma abertura logo após o fechamento anterior, a diferença é abertura declarada menos fechamento anterior. Em trechos mais longos, usar o fluxo comprovado entre as duas datas.
- [x] Mostrar o diagnóstico em Faturas e em Minha situação financeira. Dar acesso aos dois documentos. Apresentar a conferência por documento e a continuidade do saldo como verificações com escopos próprios.
- [x] Aceite. Fechamento de R$ 2.340 seguido de abertura de R$ 2.300 produz diferença de −R$ 40. Inserir um dia sem cobertura produz lacuna com as datas correspondentes. Extratos contíguos, sobrepostos, sem saldo e de contas distintas têm casos de regressão. O Caixa Semanal mantém fluxos comprovados quando o saldo fica indisponível.

**Prova local.** A conferência leu os extratos do Mercado Pago de setembro e
outubro de 2026 e os saldos conferiram. O ensaio consecutivo do Bradesco ficou
fora dos critérios de período declarado. Os PDFs do Nubank ficaram sem
identificação de conta suficiente para esse ensaio. No Chromium, as duas
telas passaram em 375 e 1280 px nos dois temas, com teclado, modo discreto e
acesso aos documentos.

### 3. Fechamento mensal e resumo de importação

**Arquivos de partida.** `paginas/Faturas.tsx`, `ui/CoberturaDocumentos.tsx`, `dados/alvo-da-cobertura.ts`, `dados/ImportacaoProvider.tsx`, `ui/ResultadoImport.tsx` e seus testes.

- [x] Em Faturas, criar uma seção **Fechamento do mês** para a competência selecionada. Derivar pendências de cobertura, documentos com datas indefinidas, divergência de saldo da tarefa 2 e pagamentos que já pedem verificação. Agrupar por banco e conta e unir avisos com a mesma ação para o mesmo documento.
- [x] Para cada caso, mostrar o motivo em texto e o atalho certo. Datas indefinidas levam à revisão do PDF. Dias faltantes levam à importação direcionada. Diferença de saldo abre o diagnóstico. O atalho do Painel abre o mesmo mês.
- [x] Na fila de importação atual, acumular o resultado por arquivo. No fim, mostrar quantos foram salvos, já existiam, foram ignorados ou falharam. Vincular documentos disponíveis e manter um atalho para o fechamento correspondente. Separar arquivos ainda na fila quando a pessoa interromper a leva.
- [x] Aceite. Uma leva com um PDF novo, um repetido e um com falha apresenta os três resultados separadamente. Depois de revisar um documento, a pendência se resolve quando o dado atualizado passa a sustentá-la. Em um mês com dados suficientes, a seção pode mostrar **Nenhuma pendência encontrada**. Enquanto a leitura falhar, usa estado indisponível.

A validação direcionada cobriu a competência na URL, a correção do período, os vínculos de pagamento, a distinção entre duplicidade e falha e a interrupção da fila. As três jornadas passaram no Chromium a 375 e 1280 px em ambos os temas, incluindo a posição do atalho do Painel abaixo dos indicadores.

## Entrega B · Explicação dos números

### 4. O que mudou nos gastos

**Arquivos de partida.** `domain/relatorios.ts`, `domain/agrupar.ts`, `paginas/Relatorios.tsx`, `ui/DetalheRelatorio.tsx` e testes de composição.

- [x] Usar a comparação existente de fontes e cobertura. Para cada categoria, calcular gasto atual menos gasto anterior a partir da composição de Gasto real. Considerar estornos, dívidas e a categoria residual segundo o mesmo indicador. A soma das contribuições deve igualar a diferença no total.
- [x] A partir do indicador de variação, abrir barras com sinal e valor, acompanhadas de lista legível no celular. Cada categoria abre os dois recortes e suas provas. Aplicar a opção de gastos atípicos igualmente aos dois lados quando essa leitura estiver ativa.
- [x] Aceite. Mercado +R$ 180 e Transporte −R$ 60 explicam exatamente +R$ 120. Uma categoria presente em apenas um período compõe a diferença quando ambos os períodos têm cobertura comparável. Se as fontes divergirem, o detalhamento fica indisponível com o motivo e acesso à cobertura.

### 5. Caixa e Resultado lado a lado

**Arquivos de partida.** `paginas/SituacaoFinanceira.tsx`, `paginas/Relatorios.tsx`, `domain/caixa-semanal.ts` e `domain/agrupar.ts`.

- [x] Mostrar **Resultado por competência** e **Movimentação em conta** no mesmo recorte com rótulos diferentes. O primeiro usa a regra de competência e o segundo usa datas e transações comprovadas pelos extratos. Usar o escopo por conta na coluna de caixa e indicar a abrangência da coluna de Resultado.
- [x] Ligar os casos já identificados de compra/fatura e quitação à explicação. Marcar semanas indisponíveis no gráfico ou tabela e abrir os documentos usados em cada coluna.
- [x] Aceite. Uma compra de setembro com quitação em outubro aparece na competência correta do Resultado e a quitação aparece no caixa de outubro. Uma transferência comprovada impacta as movimentações das contas correspondentes e fica fora do gasto real. O mesmo pagamento aparece uma vez em cada visão aplicável.

## Entrega C · Revisão dos vínculos

### 6. Transferências e quitações ambíguas

**Arquivos de partida.** `domain/link/`, `ui/ConferenciaVinculos.tsx`, `ui/EditarCompra.tsx` e `aplicacao/comandos/transacoes.ts`.

- [x] Usar os critérios atuais para localizar uma transação com mais de um candidato plausível. Mostrar conta, data, descrição, valor, documento e efeito sobre o Resultado de cada opção. Abrir a revisão do caso a partir do fechamento.
- [x] Reaproveitar o ajuste atual em EditarCompra quando ele representar a operação inteira. Onde um par de transferências ou uma quitação precisar de persistência própria, validar os documentos e as transações do mesmo usuário na escrita, registrar a escolha e permitir desfazê-la. Aplicar a alteração de todas as pontas em uma transação.
- [x] Aceite. Duas entradas PIX iguais ficam pendentes até haver uma escolha apoiada nos comprovantes. Ao confirmar, recarregar ou reimportar, o vínculo válido permanece. Ao desfazer, voltam os valores coerentes com as transações. Se uma prova for removida, avisar se o vínculo perder sustentação.

### 7. Estorno ligado à compra

**Arquivos de partida.** `domain/link/`, `domain/agrupar.ts`, `ui/EditarCompra.tsx` e a fronteira de comandos de transações.

- [x] Encontrar candidatos a partir dos registros importados, usando conta ou cartão, valor, data e evidência disponível da descrição. Levar ambiguidades à revisão. Permitir confirmar a associação após visualizar a compra e o crédito.
- [x] Na transação, exibir **cobrado**, **devolvido** e **líquido**, com todas as datas e provas. Sustentar devoluções parciais distribuídas em mais de um documento e manter cada transação na competência original.
- [x] Aceite. Uma compra de R$ 120 com estornos de R$ 30 e R$ 10 mostra R$ 40 devolvidos e R$ 80 líquidos. O total do relatório mantém cada compra e cada crédito uma única vez. Estornos concorrentes, crédito acima do valor cobrado ou prova excluída entram em revisão.

## Entrega D · Opções e histórico

### 8. Filtros favoritos e prévia de regras

**Arquivos de partida.** `dados/filtros.ts`, `ui/filtros-documentos.ts`, `ui/FiltrosDoHistorico.tsx`, `ui/FormularioRegra.tsx`, `domain/categorize/regras.ts` e `persist/editar.ts`.

- [x] **Filtros favoritos.** Salvar nome, rota e filtros válidos de Faturas ou Lançamentos no perfil local. Restaurar o favorito via URL. Permitir renomear e remover. Distinguir uma competência fixa, como outubro de 2026, de um filtro que acompanha o período atual.
- [x] **Prévia de regras.** Usar o próprio motor de categorização para calcular a quantidade de transações afetadas, uma amostra do antes e depois e as exceções manuais que seriam preservadas. Guardar a regra para novas importações pelo fluxo atual. Oferecer aplicação ao histórico com confirmação explícita.
- [x] Aceite. Abrir **Só extratos do Bradesco** restaura os filtros. Usar Voltar recupera o recorte anterior. A prévia de uma regra para duas transações exibe o mesmo resultado da aplicação. Se os candidatos mudarem durante a revisão, recalcular e pedir confirmação da nova prévia. Uma regra vazia ou inválida não produz alterações.

### 9. Resumo anual do histórico

**Arquivos de partida.** `paginas/Relatorios.tsx`, `domain/relatorios.ts`, `domain/agrupar.ts` e `domain/cobertura.ts`.

- [x] Adicionar **Resumo anual** aos Relatórios. Para o ano escolhido, mostrar meses com dados, cobertura por fonte, evolução do Resultado e maiores categorias do intervalo documentado.
- [x] Identificar visualmente a diferença entre um mês sem dados e um mês comprovadamente sem movimentação. Rotular totais do histórico parcial com o intervalo observado. Usar como base das comparações apenas meses com cobertura e fontes equivalentes.
- [x] Aceite. Para um histórico com junho a outubro, a tela explicita o intervalo observado e abre as provas ao selecionar um mês ou categoria. Meses ausentes aparecem como indisponíveis. Uma média mensal, se apresentada, indica quantos meses entram no cálculo.

## Ampliação do piloto OFX

A busca de 05/12/2026 em `D:/extratos` achou PDFs de junho a outubro e nenhum
OFX ou QFX. A compatibilidade anunciada continua limitada à conta corrente
Bradesco em reais. O teste de equivalência do piloto usa um par sintético
nas duas ordens de importação. Um par real anonimizado da mesma conta e do
mesmo período é necessário para ampliar a compatibilidade.

## Verificações de entrega

O [PR #106](https://github.com/cielioqueiroz/controle-financeiro/pull/106)
reuniu os itens 4 a 9. A Vercel confirmou o commit de merge no domínio
público. As migrações 0020 e 0021 foram aplicadas preservando o histórico
existente e as configurações da Data API.

### Cálculos e persistência

- [x] Rodar `npm run verificar` em cada entrega. Nos novos cálculos, provar os casos acima com fixtures sintéticos em centavos e confrontar totais com a composição e com o CSV ou PDF correspondente quando houver exportação.
- [x] Ensaiar alterações de persistência das tarefas 6, 7 e 8 em branch do Neon quando exigirem migração. Validar RLS, versões anteriores dos registros, repetição da operação e remoção de documentos com provas compartilhadas.

### Visual e acessibilidade

- [x] Na folha de provas, validar 375 e 1280 px nos temas claro e escuro. Rodar `scripts/medir-overflow.py` e `npm run medir:a11y` com o servidor local. Conferir teclado, modo discreto e movimento reduzido. Ao alterar cores, rodar `scripts/medir-contraste.py` e o medidor de daltonismo para gráficos.

### Prova com documentos

- [x] Usar os PDFs já disponibilizados de junho a outubro de 2026 em verificação local autorizada. Selecionar uma conta com extratos contíguos e, quando a cobertura permitir, dois períodos equivalentes. Conferir os números e os atalhos até o documento. Registrar resultados com amostras sintéticas ou anonimizadas no repositório.

A prova local de 05/12 leu 26 PDFs de junho a outubro. Os extratos de
setembro e outubro do Mercado Pago passaram nos critérios de comparação
e continuidade. A variação por categoria fechou em centavos com o total
do Gasto real. Os dados bancários e os valores do ensaio ficaram locais.

## Referências de produto

- Painel configurável e revisão de pendências. [Sure no GitHub](https://github.com/we-promise/sure/pull/3860) · [Notas de versão do Sure](https://github.com/we-promise/sure/releases)
- Conferência por saldo datado e candidatos a vínculo. [Beancount](https://beancount.github.io/docs/balance_assertions_in_beancount/) · [GnuCash](https://www.gnucash.org/docs/v5/C/gnucash-manual/trans-import.html)
- Análise de variação e relatórios configuráveis. [Fava Review](https://github.com/kubauk/fava-review) · [Actual Budget](https://actualbudget.org/docs/reports/custom-reports/)
- Estornos, filtros favoritos e retrospectiva. [Estornos no Actual Budget](https://actualbudget.org/docs/budgeting/returns-and-reimbursements/) · [Filtros no Actual Budget](https://actualbudget.org/docs/transactions/filters/) · [Actual Budget Wrapped](https://github.com/actualbudget/wrapped)
