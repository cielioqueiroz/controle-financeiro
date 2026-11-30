# Comparativos exigem cobertura do período

Data: 2026-11-30

Um extrato que termina no dia 5 dá origem a totais observados naquele mês,
mas não prova o total mensal. Comparar esse valor com um mês inteiro produz
uma variação que pode medir apenas a diferença de cobertura.

## Decisão

- O Painel mensal, Relatórios e Situação financeira pedem extratos
  contínuos do primeiro ao último dia do mês para cada fonte de extrato
  comparada. Extratos contíguos da mesma fonte podem cobrir o período em
  conjunto. A fatura continua na competência do vencimento.
- O recorte anual do Painel compara os dois anos de janeiro até o último
  par de competências comparáveis antes da primeira lacuna. O cabeçalho
  continua somando o ano importado e a legenda informa o alcance da
  comparação.
- A cobertura usa a mesma regra de Dias de fôlego. Documentos sem datas,
  ou cujo período possa ter sido inferido sem registrar sua origem, não
  comprovam a janela. Ver [ADR-0028](./0028-folego-e-quitacao-exigem-evidencia.md).
- Com um período anterior comparável, bases positivas produzem variação
  percentual. Bases zero ou negativas produzem a diferença em reais.
  Isso evita inverter o sentido da variação depois de um estorno líquido.
  Sem período anterior comparável, a variação fica indisponível.
