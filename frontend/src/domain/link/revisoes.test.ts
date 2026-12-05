import { expect, it } from 'vitest'
import { efeitoDoVinculo, resumoDosEstornos } from './revisoes'

it('mostra separadamente o efeito quando as pontas pertencem a competências diferentes', () => {
  const pix = { id: 'pix', amount_cents: 2300, kind: 'expense', competencia: '2026-09' }
  expect(efeitoDoVinculo([pix, { ...pix, id: 'credito', amount_cents: -2300, kind: 'income', competencia: '2026-10' }]))
    .toEqual([['2026-09', 2300], ['2026-10', -2300]])
})

it('soma devoluções parciais, incluindo o mesmo estorno com provas compartilhadas uma vez', () => {
  const compra = { id: 'compra', amount_cents: 12000, kind: 'expense', competencia: '2026-09' }
  const parcial = { ...compra, id: 'parcial', amount_cents: -3000, competencia: '2026-10' }
  expect(resumoDosEstornos(compra, [parcial, parcial, { ...parcial, id: 'parcial-2', amount_cents: -1000 }]))
    .toEqual({ cobradoCents: 12000, devolvidoCents: 4000, liquidoCents: 8000 })
})
