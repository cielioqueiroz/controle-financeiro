# Cobertura declarada e fechamento do cartão

Data 2026-11-30

A competência da fatura continua ligada ao vencimento. O intervalo de
consumo vem do período vigente declarado pelo Nubank ou da combinação
do período de consumo com a data de fechamento declarada pelo Mercado
Pago. O Bradesco só comprova cobertura de extrato quando o cabeçalho
declara o intervalo.

As datas declaradas e o saldo inicial comprovado integram a evidência
da conferência original. A RPC já grava esse JSON inteiro na mesma
transação, e os campos são opcionais. Isso preserva a leitura de documentos
anteriores e dispensa mudanças no banco. A conferência também identifica
o fechamento usado no cálculo quando o total da fatura confere.

A grade agrupa por conta e tipo de documento. Extratos da mesma conta
com datas contíguas permitem comparar o saldo final com o inicial
declarado. A ausência de uma das cifras fica visível. O caixa semanal
usa os extratos da conta e pode calcular saldos a partir da abertura ou
do fechamento quando a cobertura e as transações sustentam a conta.

Dias de fôlego exige saldos alinhados e cobertura contínua entre 30 e 90
dias. Para cartões, reserva o total a pagar das faturas conferidas cujo
fechamento coincide com a data-base. Quitações com valor ou procedência
ambíguos mantêm a estimativa indisponível. A cobrança de uma parcela
cuja data original antecede o ciclo entra no fechamento da sua fatura.

O legado mantém os períodos comprováveis pela forma de leitura do extrato.
As novas evidências são gravadas em novas importações. A deduplicação
preserva o documento original se o mesmo PDF for importado de novo.

## Cartões por competência em 2026-12-02

Faturas, Painel mensal e Relatórios compartilham o recorte por banco, conta
e tipo de documento. Um extrato que cruza meses comprova os dias que cobre
em cada mês. O valor do saldo aparece na competência da data comprovada
do fechamento, quando ela coincide com a data associada ao saldo gravado.
Assim, cada saldo mantém sua própria data e o atalho ao extrato, e um
documento que só cobre parte do mês continua acessível mesmo quando o saldo
está indisponível naquele recorte. Contas são numeradas dentro de cada banco
e tipo, seguindo a mesma ordem da grade de cobertura.
