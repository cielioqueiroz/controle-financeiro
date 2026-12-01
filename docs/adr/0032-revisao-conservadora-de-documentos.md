# Revisão de um documento com o PDF original

Data 2026-12-01

Um PDF relido pode comprovar datas, saldo ou transações que o parser anterior
deixou incompletos. A importação normal continua deduplicando. Na aba Importar,
“Comparar com o histórico” localiza o documento pelos bytes do PDF original e
mostra datas, saldo, contagem e alterações antes de qualquer gravação.

A RPC da migração 0017 usa a identidade da sessão e a mesma trava da importação.
O identificador da prévia inclui o estado lido e a revisão calculada. Aplicar
recalcula o plano sob a trava e recusa uma prévia que ficou desatualizada.
O arquivo original continua no navegador.

Uma transação existente conserva seu ID, descrição, valor, categoria, rótulo e
decisões manuais. A revisão só ajusta uma data quando o PDF e a transação
gravada têm uma correspondência inequívoca. Transações novas exigem gabarito
suficiente, e transações já comprovadas podem ganhar outra relação documental.
Se a data de uma transação compartilhada mudaria, ou se houver ambiguidade
sobre quais linhas correspondem, a revisão é bloqueada. Os gatilhos existentes
recalculam os vínculos automáticos.

`scripts/test-revisao-de-documento.sql` exercita os dois passos, o isolamento
da sessão e a preservação de dados. A migração só habilita a operação. Cada
documento precisa ser comparado e confirmado na interface.

O atalho em Faturas abre a revisão com o ID do documento selecionado. A
migração 0019 confere esse ID e a identidade do PDF na mesma trava da
migração 0017. Ela acrescenta à prévia a cobertura, o saldo inicial e as
datas de fechamento em comparação com a evidência anterior. A confirmação
usa ainda o token e a RPC de escrita da migração 0017.
