import { describe, expect, it } from 'vitest'
import { composicaoDoNumero, type TxAgrupavel } from './agrupar'
import { variacaoGastoPorCategoria } from './variacao-gasto'

function tx(id: string, category_slug: string | null, amount_cents: number, kind = 'expense') {
  return {
    id, category_slug, amount_cents, kind, date: '2026-09-01', competencia: '2026-09',
    document_id: 'doc-1', document_ids: ['doc-1', 'doc-2'],
  } satisfies TxAgrupavel & { id: string; document_id: string; document_ids: string[] }
}

describe('variação do Gasto real por categoria', () => {
  it('fecha com a composição em centavos e mantém as provas sem duplicar a transação', () => {
    const mercado = tx('mercado', 'supermercado', 20000)
    const estorno = tx('estorno', 'supermercado', -2000)
    const atual = [
      mercado, estorno, tx('divida', 'dividas', 2001), tx('residual', null, -2001),
      tx('quitacao', null, 50000, 'card_payment'), tx('transferencia', null, 10000, 'internal_transfer'),
      tx('entrada', null, -80000, 'income'),
    ]
    const anterior = [tx('transporte', 'transporte', 6000)]

    const variacao = variacaoGastoPorCategoria(atual, anterior)

    expect(variacao.categorias.map(({ slug, diferencaCents }) => ({ slug, diferencaCents }))).toEqual([
      { slug: 'supermercado', diferencaCents: 18000 },
      { slug: 'transporte', diferencaCents: -6000 },
      { slug: 'dividas', diferencaCents: 2001 },
      { slug: 'outros', diferencaCents: -2001 },
    ])
    expect(variacao.categorias[0].atual.itens).toEqual([mercado, estorno])
    expect(variacao.categorias[0].anterior.itens).toEqual([])
    expect(variacao.categorias[1].atual.itens).toEqual([])
    expect(variacao.diferencaCents).toBe(12000)
    expect(variacao.diferencaCents)
      .toBe(composicaoDoNumero(atual, 'gasto').totalCents - composicaoDoNumero(anterior, 'gasto').totalCents)
  })

  it('conserva categorias sem variação e seus dois recortes', () => {
    const atual = tx('atual', 'supermercado', 1100)
    const anterior = tx('anterior', 'supermercado', 1100)
    const { categorias, diferencaCents } = variacaoGastoPorCategoria([atual], [anterior])

    expect(diferencaCents).toBe(0)
    expect(categorias[0]).toMatchObject({
      slug: 'supermercado', diferencaCents: 0, atual: { itens: [atual] }, anterior: { itens: [anterior] },
    })
  })
})
