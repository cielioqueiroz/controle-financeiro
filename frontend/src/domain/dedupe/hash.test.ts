import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { chaveTransacao, hashConteudoDocumento, hashDocumento } from './hash'
import type { ParseResult } from '../parsers/types'
import type { DocKind } from '../pdf/detect'

const kind: DocKind = { bank: 'nubank', docType: 'fatura' }

const resultado = (descricao = 'PAG*LOJA') : ParseResult => ({
  transactions: [{
    date: new Date(2026, 7, 10),
    description: descricao,
    amountCents: 1234,
    installment: null,
    card: null,
    fx: null,
    kind: 'compra',
    raw: `${descricao} 12,34`,
  }],
  declaredTotal: 1234,
  declaredIncome: null,
  declaredExpense: null,
  period: { start: new Date(2026, 6, 18), end: new Date(2026, 7, 17) },
  account: { bank: 'nubank', type: 'credit_card', last4: '1234', agency: null, number: null, holderName: 'Titular' },
  forward: { nextCloseDate: null, nextInvoiceBalance: null, totalOpenBalance: null, futureInstallmentsTotal: null },
})

describe('identidade de Documento', () => {
  it('preserva a identidade e o dia da cobrança entre fusos', () => {
    const programa = `
      import { readFileSync } from 'node:fs'
      import { buildLines } from './src/domain/pdf/lines.ts'
      import { parseNubankFatura } from './src/domain/parsers/nubank-fatura.ts'
      import { chaveTransacao, hashConteudoDocumento, hashesLegadosDoDocumento } from './src/domain/dedupe/hash.ts'
      const documento = parseNubankFatura(buildLines(JSON.parse(readFileSync('tests/fixtures/nubank-fatura.items.json','utf8'))))
      console.log(JSON.stringify([
        await hashConteudoDocumento(documento, { bank: 'nubank', docType: 'fatura' }),
        chaveTransacao(documento.transactions[0], 'cartao'),
        (await hashesLegadosDoDocumento(documento, { bank: 'nubank', docType: 'fatura' }))
          .includes('87496e1b7f7a0378bcbd23818375c2095142a5f618d48d79878ae788696d7c66'),
      ]))
    `
    const ler = (TZ: string) => execFileSync(process.execPath,
      ['--import', 'tsx', '--input-type=module', '-e', programa],
      { env: { ...process.env, TZ }, encoding: 'utf8' }).trim()

    const brasil = ler('America/Sao_Paulo')
    expect(ler('Europe/Lisbon')).toBe(brasil)
    expect(ler('UTC')).toBe(brasil)
    expect(JSON.parse(brasil)[2]).toBe(true)
  })

  it('ignora nome do PDF, metadados e espaçamento da descrição', async () => {
    const primeiro = await hashConteudoDocumento(resultado('PAG*LOJA'), kind)
    const exportadoDeNovo = await hashConteudoDocumento(resultado('  PAG*LOJA   '), kind)
    expect(exportadoDeNovo).toBe(primeiro)
  })

  it('não confunde Documentos com conteúdo financeiro diferente', async () => {
    expect(await hashConteudoDocumento(resultado('PAG*OUTRA'), kind)).not.toBe(
      await hashConteudoDocumento(resultado('PAG*LOJA'), kind),
    )
  })

  it('mantém o hash bruto independente do hash de conteúdo', async () => {
    expect(await hashDocumento(new TextEncoder().encode('a').buffer)).not.toBe(
      await hashDocumento(new TextEncoder().encode('b').buffer),
    )
  })
})

describe('identidade da cobrança parcelada', () => {
  it('distingue parcelas diferentes com a mesma data original, valor e estabelecimento', () => {
    const terceira = { ...resultado().transactions[0], installment: { current: 3, total: 4 } }
    const quarta = { ...terceira, installment: { current: 4, total: 4 } }
    expect(chaveTransacao(terceira, 'cartao')).not.toBe(chaveTransacao(quarta, 'cartao'))
  })

  it('mantém a mesma identidade ao reimportar a mesma parcela', () => {
    const parcela = { ...resultado().transactions[0], installment: { current: 3, total: 4 } }
    const copia = { ...parcela, installment: { ...parcela.installment } }
    expect(chaveTransacao(parcela, 'cartao')).toBe(chaveTransacao(copia, 'cartao'))
  })
})
