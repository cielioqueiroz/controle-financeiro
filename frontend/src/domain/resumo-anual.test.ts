import { expect, it } from 'vitest'
import { resumirAno } from './resumo-anual'

it('distingue falta de documentos de zero comprovado e mantém as provas', () => {
  const extrato = { bank: 'nubank', doc_type: 'extrato', account_id: 'conta' }
  const junho = { ...extrato, id: 'junho', period_start: '2026-06-01', period_end: '2026-06-30' }
  const agosto = { ...extrato, id: 'agosto', period_start: '2026-08-02', period_end: '2026-08-31' }
  const compra = {
    id: 'compra', competencia: '2026-06', date: '2026-06-15', document_id: 'junho',
    kind: 'expense', amount_cents: 12000, category_slug: 'supermercado',
  }
  const estorno = { ...compra, id: 'estorno', amount_cents: -1000, document_ids: ['junho', 'outra-prova'] }
  const julho = { ...extrato, id: 'julho', period_start: '2026-07-01', period_end: '2026-07-31',
    conferencia: { status: 'confere' as const, contagem: 0 } }

  const anual = resumirAno([compra, estorno], [junho, julho, agosto], 2026)
  expect(anual.meses[4]).toMatchObject({ estado: 'ausente', resultadoCents: null })
  expect(anual.meses[5]).toMatchObject({ estado: 'movimentado', resultadoCents: -11000, comprovantes: ['junho', 'outra-prova'] })
  expect(anual.meses[6]).toMatchObject({ estado: 'sem-movimentacao', resultadoCents: 0, comprovantes: ['julho'] })
  expect(anual.meses[7]).toMatchObject({ estado: 'parcial', resultadoCents: null })
  expect(anual.intervalo).toEqual({ inicio: '2026-06', fim: '2026-08' })
  expect(anual.categorias).toMatchObject([{ slug: 'supermercado', totalCents: 11000, comprovantes: ['junho', 'outra-prova'] }])
})
