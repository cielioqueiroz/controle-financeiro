# Fôlego e quitação exigem evidência

Data: 2026-11-30

## Dias de fôlego

A [ADR-0030](./0030-cobertura-declarada-e-fechamento.md) amplia a estimativa
para cartões quando os documentos comprovam a cobertura e o fechamento.

A estimativa usa saldos da mesma data e extratos que cubram integralmente a
janela de cada conta. O cartão explica o bloqueio ao encontrar cobertura
parcial, datas diferentes ou falta de histórico. O cálculo observa o gasto
real entre 30 e 90 dias e assume que não haverá novas entradas.

O vencimento de uma fatura é a competência do documento. Ele não prova o fim
do período de compras nem o valor devido na mesma data do saldo. Uma fatura
recente ou um pagamento de cartão na janela impede a estimativa enquanto
essas informações não estiverem disponíveis. Os valores de saldo e em aberto
que os documentos declaram continuam disponíveis por conta.

O Bradesco pode derivar o período do extrato das datas das transações. Como o
histórico persistido não registra qual foi a origem do período, esse extrato
não serve de prova de cobertura diária. Um campo próprio para a origem do
período poderá habilitar esses documentos.

## Quitação parcial

O alerta prefere a fatura importada seguinte do mesmo cartão. Um pagamento no
extrato só sustenta o alerta quando a descrição identifica um único emissor e
há uma única fatura candidata desse emissor na janela. A interface informa
quanto ficou sem pagamento confirmado pelos documentos. Esse cálculo é uma
leitura local e não grava vínculos.
