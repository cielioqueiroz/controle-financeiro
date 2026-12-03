import { describe, expect, it } from 'vitest'
import { conferirParOfx } from './conferir-ofx'
import type { ParseResult, RawTransaction } from './types'

const data = (dia: number) => new Date(2026, 4, dia)
const periodo = { start: data(1), end: data(31) }
const transacao = (dia: number, description: string): RawTransaction => ({
  date: data(dia), description, amountCents: 500, kind: 'compra',
  raw: description, installment: null, card: null, fx: null,
})

function extrato(over: Partial<ParseResult> = {}): ParseResult {
  return {
    transactions: [transacao(3, 'Pão & Mel'), transacao(3, 'Pão & Mel')],
    declaredTotal: null, declaredIncome: 0, declaredExpense: 1000,
    period: periodo, declaredCoverage: periodo,
    account: { bank: 'bradesco', type: 'checking', last4: null, agency: '0111', number: '1234-5', holderName: null },
    forward: { nextCloseDate: null, nextInvoiceBalance: null, totalOpenBalance: null, futureInstallmentsTotal: null },
    ...over,
  }
}

function ofx(over: Partial<ParseResult> = {}): ParseResult {
  const resultado = extrato({
    formato: 'ofx', declaredIncome: null, declaredExpense: null, declaredCoverage: null,
    transactions: [transacao(3, 'PAO & MEL'), transacao(3, 'PAO & MEL')],
    ...over,
  })
  return { ...resultado, account: { ...resultado.account, agency: '111' } }
}

describe('conferência local do par PDF/OFX', () => {
  it('reconhece as ocorrências iguais e o período integral sem expor os dados', () => {
    expect(conferirParOfx(extrato(), ofx())).toEqual({
      status: 'equivalente', recorte: 'integral', pdf: 2, ofx: 2, coincidentes: 2, saldoFinal: 'sem-gabarito',
    })
  })

  it('compara somente o intervalo comum quando os períodos se sobrepõem em parte', () => {
    const pdf = extrato({
      period: { start: data(1), end: data(30) }, declaredCoverage: { start: data(1), end: data(30) },
      transactions: [transacao(3, 'PDF FORA DO INTERVALO'), transacao(18, 'COMUM')],
    })
    const outra = ofx({
      period: { start: data(15), end: data(31) },
      transactions: [transacao(18, 'COMUM'), transacao(31, 'OFX FORA DO INTERVALO')],
    })
    expect(conferirParOfx(pdf, outra)).toEqual({
      status: 'equivalente', recorte: 'sobreposicao', pdf: 1, ofx: 1, coincidentes: 1, saldoFinal: 'sem-gabarito',
    })
  })

  it('confere saldo zero da mesma data de fechamento mesmo na sobreposição', () => {
    const balance = { initial: null, final: 0 }
    const pdf = extrato({ balance })
    const outra = ofx({ balance, period: { start: data(2), end: periodo.end } })

    expect(conferirParOfx(pdf, outra)).toMatchObject({
      status: 'equivalente', recorte: 'sobreposicao', saldoFinal: 'confere',
    })
  })

  it('identifica saldo final divergente mesmo quando todas as transações coincidem', () => {
    const pdf = extrato({ balance: { initial: null, final: 800 } })
    const outra = ofx({ balance: { initial: null, final: 801 } })

    expect(conferirParOfx(pdf, outra)).toEqual({
      status: 'saldos-divergem', recorte: 'integral', pdf: 2, ofx: 2, coincidentes: 2, saldoFinal: 'diverge',
    })
  })

  it('mantém o saldo sem gabarito quando os extratos fecham em datas diferentes', () => {
    const pdf = extrato({ balance: { initial: null, final: 800 } })
    const outra = ofx({
      balance: { initial: null, final: 900 },
      period: { start: periodo.start, end: data(30) },
    })

    expect(conferirParOfx(pdf, outra)).toMatchObject({
      status: 'equivalente', recorte: 'sobreposicao', saldoFinal: 'sem-gabarito',
    })
  })

  it('rejeita multiplicidade diferente de transações financeiramente iguais', () => {
    expect(conferirParOfx(extrato(), ofx({ transactions: [transacao(3, 'PAO & MEL')] }))).toEqual({
      status: 'transacoes-divergem', recorte: 'integral', pdf: 2, ofx: 1, coincidentes: 1, saldoFinal: 'sem-gabarito',
    })
  })

  it('preserva a diferença de data e valor mesmo quando a descrição coincide', () => {
    const outra = ofx({ transactions: [transacao(4, 'PAO & MEL'), { ...transacao(3, 'PAO & MEL'), amountCents: 600 }] })
    expect(conferirParOfx(extrato(), outra)).toEqual({
      status: 'transacoes-divergem', recorte: 'integral', pdf: 2, ofx: 2, coincidentes: 0, saldoFinal: 'sem-gabarito',
    })
  })

  it('não conclui equivalência em um intervalo sem transações', () => {
    expect(conferirParOfx(extrato({ transactions: [], declaredExpense: 0 }), ofx({ transactions: [] }))).toEqual({
      status: 'sem-transacoes', recorte: 'integral', pdf: 0, ofx: 0, coincidentes: 0, saldoFinal: 'sem-gabarito',
    })
  })

  it('recusa conclusões sem uma conta e um período comprovados', () => {
    const pdf = extrato()
    expect(conferirParOfx({ ...pdf, account: { ...pdf.account, number: '5678-9' } }, ofx())).toEqual({
      status: 'conta-diferente',
    })
    expect(conferirParOfx({ ...pdf, declaredCoverage: null }, ofx())).toEqual({ status: 'periodo-pdf-incompleto' })
    expect(conferirParOfx({ ...pdf, declaredExpense: 900 }, ofx())).toEqual({ status: 'pdf-sem-conferencia' })
    expect(conferirParOfx(pdf, ofx({
      period: { start: new Date(2026, 5, 1), end: new Date(2026, 5, 30) },
      transactions: [],
    }))).toEqual({
      status: 'sem-sobreposicao',
    })
  })
})
