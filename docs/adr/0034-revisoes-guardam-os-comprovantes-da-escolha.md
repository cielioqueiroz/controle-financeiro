# ADR-0034 — Revisões guardam os comprovantes da escolha

## Contexto

A reconciliação automática exige unicidade nos dois sentidos. Escolher uma
contraparte só alterando a natureza de uma transação deixaria a outra ponta
sem vínculo e perderia a decisão na próxima reconciliação.

## Decisão

- A migração 0021 registra a decisão e as provas das duas pontas em
  revisoes_vinculos. Uma RPC valida a candidatura e o proprietário no Neon.
  A confirmação e o recálculo ocorrem na mesma transação.
- Durante a reconciliação, uma decisão sustentada precede a heurística.
  Desfazer devolve as transações à natureza original. A origem revisada
  permanece fora da heurística até uma nova confirmação, para que uma
  reimportação preserve a decisão da pessoa.
- Os identificadores das provas confirmadas permanecem no registro quando a
  prova é removida. Isso permite mostrar a perda de sustentação e tirar o
  vínculo do cálculo, inclusive quando outro documento preserva a transação.
- A associação de um estorno apresenta o líquido da compra. As duas linhas
  continuam com os valores, categorias e competências que tinham. Múltiplos
  créditos podem apontar para a mesma compra dentro do valor cobrado.
- O candidato a estorno exige a mesma conta, data entre a compra e 365 dias
  depois e coincidência da descrição após tirar marcadores usuais de estorno.
  Em conta corrente, o extrato precisa identificar a devolução na descrição.

## Verificação

O ensaio em branch do Neon compara os vínculos existentes antes e depois.
O script test-revisoes-e-previa-regra.sql usa dados fictícios para testar
candidatos, recarga, reimportação, desfazer, exclusão de uma prova
compartilhada, estornos parciais e isolamento por usuário.
