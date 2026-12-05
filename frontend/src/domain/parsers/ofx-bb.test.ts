import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { isoLocal } from '../normalize/date'
import { buildLines } from '../pdf/lines'
import type { TextItem } from '../pdf/types'
import { parse } from './index'
import { conferirParOfx } from './conferir-ofx'
import { ExtratoOfxError, lerExtratoOfx, lerExtratoOfxDoBBEmEnsaio } from './ofx'

const documento = JSON.parse(readFileSync('tests/fixtures/bb-extrato.items.json', 'utf8')) as TextItem[]
const pdf = parse(buildLines(documento)).result
const diaOfx = (data: Date) => isoLocal(data).replaceAll('-', '')
const moedaOfx = (cents: number) => (cents / 100).toFixed(2)
const textoXml = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

function ofxSintetico(agencia = pdf.account.agency, variarCentavos = false) {
  const periodo = pdf.period!
  const fimExclusivo = new Date(periodo.end)
  fimExclusivo.setDate(fimExclusivo.getDate() + 1)
  const movimentos = pdf.transactions.map((tx, i) => {
    const valor = -tx.amountCents + (variarCentavos && i === 0 ? 1 : 0)
    return '<STMTTRN>' +
      '<TRNTYPE>' + (valor < 0 ? 'DEBIT' : 'CREDIT') + '</TRNTYPE>' +
      '<DTPOSTED>' + diaOfx(tx.date) + '</DTPOSTED><TRNAMT>' + moedaOfx(valor) + '</TRNAMT>' +
      '<FITID>' + i + '</FITID><MEMO>' + textoXml(tx.description) + '</MEMO></STMTTRN>'
  }).join('')
  return new TextEncoder().encode(
    '<?xml version="1.0" encoding="UTF-8"?>\n<?OFX OFXHEADER="200" VERSION="203"?>\n' +
    '<OFX><BANKMSGSRSV1><STMTTRNRS><STATUS><CODE>0</CODE></STATUS><STMTRS><CURDEF>BRL</CURDEF>' +
    '<BANKACCTFROM><BANKID>001</BANKID><BRANCHID>' + agencia + '</BRANCHID>' +
    '<ACCTID>' + pdf.account.number + '</ACCTID><ACCTTYPE>CHECKING</ACCTTYPE></BANKACCTFROM>' +
    '<BANKTRANLIST><DTSTART>' + diaOfx(periodo.start) + '</DTSTART><DTEND>' + diaOfx(fimExclusivo) +
    '</DTEND>' + movimentos + '</BANKTRANLIST><LEDGERBAL><BALAMT>' + moedaOfx(pdf.balance!.final!) +
    '</BALAMT><DTASOF>' + diaOfx(periodo.end) + '235959</DTASOF></LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>',
  ).buffer
}

it('confere o par sintético do BB somente no ensaio local', () => {
  const bytes = ofxSintetico()
  expect(() => lerExtratoOfx(bytes)).toThrow(ExtratoOfxError)
  const ofx = lerExtratoOfxDoBBEmEnsaio(bytes).result

  expect(conferirParOfx(pdf, ofx)).toEqual({ status: 'fora-do-piloto' })
  expect(pdf.transactions.length).toBeGreaterThan(10)
  expect(conferirParOfx(pdf, ofx, 'bb')).toEqual({
    status: 'equivalente', recorte: 'integral', saldoFinal: 'confere',
    pdf: pdf.transactions.length, ofx: pdf.transactions.length, coincidentes: pdf.transactions.length,
  })
})

it('distingue agência diferente e diferença de um centavo no ensaio do BB', () => {
  const outraConta = lerExtratoOfxDoBBEmEnsaio(ofxSintetico('0999-1')).result
  const outroValor = lerExtratoOfxDoBBEmEnsaio(ofxSintetico(pdf.account.agency, true)).result

  expect(conferirParOfx(pdf, outraConta, 'bb')).toEqual({ status: 'conta-diferente' })
  expect(conferirParOfx(pdf, outroValor, 'bb')).toMatchObject({
    status: 'transacoes-divergem', coincidentes: pdf.transactions.length - 1,
  })
})
