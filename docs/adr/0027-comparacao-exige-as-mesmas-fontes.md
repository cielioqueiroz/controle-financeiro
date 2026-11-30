# Comparação exige as mesmas fontes

Data: 2026-11-30

Um extrato ausente de uma segunda conta do mesmo banco pode reduzir o gasto
real aparente. A presença de transações em todos os meses não identifica a
conta que deixou de contribuir.

## Decisão

- O comparativo mensal do Painel e as janelas de Relatórios e Situação
  financeira exigem as mesmas fontes. Uma fonte é identificada pelo banco,
  tipo de documento e conta, quando o identificador existe. Um extrato
  importado sem transações também identifica a fonte da competência.
- O fim da janela continua sendo avaliado por banco e tipo de documento.
  Quando uma conta é substituída por outra do mesmo banco e tipo, os totais
  mensais seguem visíveis e a variação fica indisponível.
- A interface informa se faltam meses com transações ou se as fontes variam.
  Quando a origem antiga só informa banco e tipo, esse é o nível de
  identificação disponível para comparar as competências.

## Limite

As fontes registradas sustentam a comparação entre meses. Essa regra não
garante que todas as contas da pessoa foram importadas nem que os documentos
cobrem todos os dias. Nas faturas, o fim persistido é o vencimento
([ADR-0001](./0001-competencia-e-o-mes-do-vencimento.md)).
