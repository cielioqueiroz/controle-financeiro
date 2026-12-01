# A importação usa datas civis

Data 2026-12-01

O PDF declara dias de calendário. Na gravação e na identidade das transações,
a data lida é formatada como YYYY-MM-DD a partir do calendário local. Converter
meia-noite para UTC podia voltar um dia. A identidade de conteúdo também
incluía o horário UTC do próximo fechamento, mesmo quando o dia gravado
coincidia.

A migração 0016 acrescenta a identidade de conteúdo v2 por usuário. A RPC
consulta arquivo, identidade v2 e candidatos legados no mesmo bloqueio que
protege a importação atômica. O hash de compatibilidade da versão anterior
continua preenchido para abas que ainda usam a versão publicada anterior.
Os candidatos cobrem datas civis coincidentes, incluindo as representações
do fechamento em UTC e no horário de Brasília com e sem horário de verão. Caso o histórico contenha datas deslocadas, a igualdade automática
ainda pode ser comprovada pelo arquivo original. A correção dessas datas
antigas exige o documento original e uma revisão separada. Nenhuma linha
histórica muda com a migração.

Saldo final pode ser declarado sem saldo inicial. Nesse caso, a conferência
usa os totais disponíveis. Se o banco informar um único fluxo e a variação
do saldo estiver disponível, ambos entram na conferência. Quando a prova só
cobre um fluxo, a tela indica conferência parcial. O zero explícito vale
como gabarito.

A migração precisa entrar antes da nova versão do frontend. O roteiro
`scripts/test-datas-civis.sql` verifica o legado, a versão 2, a coexistência
com abas antigas e o escopo por usuário.
