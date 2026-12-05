import { expect, it } from 'vitest'
import { criarRegraConsulta } from './regras'
import { previaDaRegra, type TransacaoDaRegra } from './previa-regra'

it('usa a categoria-base, a prioridade vigente e preserva correções manuais', () => {
  const regra = criarRegraConsulta('posto cat:combustivel >100', 'viagem')
  const linha: TransacaoDaRegra = {
    id: 'a', description: 'AUTO POSTO EXEMPLO', bank: 'nubank', date: '2026-10-10',
    kind: 'expense', amount_cents: 15000, category_slug: 'combustivel', categoria_manual: false,
  }
  const previa = previaDaRegra(regra, [], [
    linha,
    { ...linha, id: 'b', categoria_manual: true },
    { ...linha, id: 'c', category_slug: 'servicos' },
    { ...linha, id: 'd', amount_cents: 10000 },
  ])
  expect(previa.afetadas.map((tx) => tx.id)).toEqual(['a'])
  expect(previa.preservadas.map((tx) => tx.id)).toEqual(['b', 'c'])
  expect(previaDaRegra(regra, [{ ...regra, prioridade: 1100, padrao: 'auto posto', categoria: 'servicos' }], [linha]).afetadas).toEqual([])
})
