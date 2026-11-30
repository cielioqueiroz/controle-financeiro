import { describe, expect, it } from 'vitest'
import { caixaSemanal, type TxDoCaixaSemanal } from './caixa-semanal'
import type { DocParaSaldo } from './saldos'

function extrato(id: string, inicio: string, fim: string, campos: Partial<DocParaSaldo> = {}): DocParaSaldo {
  return {
    id, account_id: 'cc', bank: 'nubank', doc_type: 'extrato',
    period_start: inicio, period_end: fim, coverage_start: inicio, coverage_end: fim,
    end_balance_cents: null, ...campos,
  }
}

function tx(date: string, amount_cents: number, document_id: string, document_ids?: string[]): TxDoCaixaSemanal {
  return { date, amount_cents, document_id, document_ids, account_id: 'cc' }
}

describe('caixa semanal observado', () => {
  it('soma uma vez cada transação comprovada por extrato e distingue a semana sem cobertura', () => {
    const docs = [
      extrato('a', '2026-06-01', '2026-06-07', { start_balance_cents: 10000, end_balance_cents: 15000 }),
      extrato('b', '2026-06-06', '2026-06-14', { end_balance_cents: 15000 }),
      { ...extrato('cartao', '2026-06-01', '2026-06-30'), doc_type: 'fatura' },
    ]
    const movimentos = [
      tx('2026-06-02', -7000, 'a'),
      tx('2026-06-06', 2000, 'a', ['a', 'b']),
      tx('2026-06-06', 5000, 'cartao'),
    ]
    const conta = caixaSemanal(movimentos, docs, '2026-06')[0]
    expect(conta.semanas[0]).toMatchObject({
      inicio: '2026-06-01', fim: '2026-06-07', aberturaCents: 10000,
      entradaCents: 7000, saidaCents: 2000, fechamentoCents: 15000,
    })
    expect(conta.semanas[1]).toMatchObject({
      aberturaCents: 15000, entradaCents: 0, saidaCents: 0, fechamentoCents: 15000,
    })
    expect(conta.semanas[2]).toMatchObject({
      aberturaCents: 15000, entradaCents: null, saidaCents: null, fechamentoCents: null,
    })
  })

  it('reconcilia a abertura com o fechamento declarado através de extratos contíguos', () => {
    const docs = [
      extrato('a', '2026-06-01', '2026-06-03'),
      extrato('b', '2026-06-04', '2026-06-07', { end_balance_cents: 15000 }),
    ]
    const conta = caixaSemanal([tx('2026-06-04', -5000, 'b')], docs, '2026-06')[0]
    expect(conta.semanas[0]).toMatchObject({
      aberturaCents: 10000, entradaCents: 5000, saidaCents: 0, fechamentoCents: 15000,
    })
  })

  it('preserva fluxos e deixa os saldos indisponíveis quando os valores declarados divergem', () => {
    const docs = [extrato('a', '2026-06-01', '2026-06-07', {
      start_balance_cents: 10000, end_balance_cents: 15500,
    })]
    const conta = caixaSemanal([tx('2026-06-02', -5000, 'a')], docs, '2026-06')[0]
    expect(conta.semanas[0]).toMatchObject({
      aberturaCents: null, entradaCents: 5000, saidaCents: 0, fechamentoCents: null,
    })
  })

  it('mostra saldos comprovados em semanas com lacunas, sem somar contas', () => {
    const docs = [
      extrato('a', '2026-06-01', '2026-06-03', { start_balance_cents: 10000 }),
      extrato('b', '2026-06-05', '2026-06-07', { end_balance_cents: 14000 }),
      extrato('c', '2026-06-04', '2026-06-07', { account_id: 'outra-conta' }),
    ]
    const contas = caixaSemanal([], docs, '2026-06')
    expect(contas).toHaveLength(2)
    expect(contas[0].semanas[0]).toMatchObject({
      aberturaCents: 10000, entradaCents: null, saidaCents: null, fechamentoCents: 14000,
    })
    expect(contas[1].semanas[0].entradaCents).toBeNull()
  })

  it('limita as semanas de borda às datas do mês escolhido', () => {
    const docs = [extrato('a', '2026-06-29', '2026-07-31', { end_balance_cents: 0 })]
    const conta = caixaSemanal([], docs, '2026-07')[0]
    expect(conta.semanas[0]).toMatchObject({ inicio: '2026-07-01', fim: '2026-07-05', aberturaCents: 0 })
    expect(conta.semanas.at(-1)).toMatchObject({ inicio: '2026-07-27', fim: '2026-07-31', fechamentoCents: 0 })
  })

  it('não infere cobertura de extrato legado do Bradesco pelas datas gravadas', () => {
    const doc = extrato('antigo', '2026-06-01', '2026-06-07', {
      bank: 'bradesco', coverage_start: undefined, coverage_end: undefined,
      end_balance_cents: 10000,
    })
    expect(caixaSemanal([], [doc], '2026-06')).toEqual([])
  })
})
