# ADR-0035 — A prévia de regra usa a versão do histórico

O navegador executa o mesmo motor de categorização que usa na importação.
A migração 0020 oferece uma leitura atômica das transações e das regras
vigentes. Ao confirmar a aplicação, a RPC confere a versão dessa leitura
sob a mesma trava das escritas do usuário. Uma mudança devolve o recorte
atualizado para outra confirmação. A gravação da regra e a atualização
das categorias são atômicas.

O banco marca correções manuais de categoria feitas após a migração.
No histórico anterior, divergências entre a categoria registrada e a que
as regras vigentes produziriam são preservadas. Isso também preserva
categorias de regras antigas que já foram removidas. Uma escolha manual
antiga que coincida com a categoria calculada deixa a mesma evidência de
uma classificação automática.

Salvar a regra para futuras importações continua disponível pelo fluxo
anterior. A prévia e a aplicação ao histórico ficam disponíveis na criação
de regras de consulta.
