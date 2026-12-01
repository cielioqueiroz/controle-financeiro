import { describe, expect, it } from 'vitest'
import { chaveTransacao } from '../dedupe/hash'
import { isoLocal } from '../normalize/date'
import { buildLines } from '../pdf/lines'
import { parse } from './index'
import { lerExtratoOfx } from './ofx'
import { validar } from '../validate/checksum'

const sgml = (linhas: string, fim = '20260601000000[-3:BRT]') => `OFXHEADER:100
DATA:OFXSGML
VERSION:102
SECURITY:NONE
ENCODING:USASCII
CHARSET:1252

<OFX><SIGNONMSGSRSV1><SONRS><STATUS><CODE>0<SEVERITY>INFO</STATUS></SONRS></SIGNONMSGSRSV1>
<BANKMSGSRSV1><STMTTRNRS><TRNUID>1<STATUS><CODE>0<SEVERITY>INFO</STATUS>
<STMTRS><CURDEF>BRL
<BANKACCTFROM><BANKID>0237<BRANCHID>111<ACCTID>1234-5<ACCTTYPE>CHECKING</BANKACCTFROM>
<BANKTRANLIST><DTSTART>20260501000000[-3:BRT]<DTEND>${fim}${linhas}</BANKTRANLIST>
<LEDGERBAL><BALAMT>10.00<DTASOF>20260531235959[-3:BRT]</LEDGERBAL>
</STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`
const transacao = (id: string, valor = '-5.00', descricao = 'PÃO &amp; MEL') =>
  `<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20260503235959[-3:BRT]<TRNAMT>${valor}<FITID>${id}<MEMO>${descricao}</STMTTRN>`
const ler = (ofx: string) => lerExtratoOfx(Uint8Array.from(ofx, (c) => c.charCodeAt(0)).buffer)

describe('OFX piloto', () => {
  it('lê SGML do Bradesco em BRL e conserva dias, sinal, centavos e ocorrências distintas', () => {
    const { kind, result } = ler(sgml(transacao('1') + transacao('2') + transacao('3', '15.00', 'PIX RECEBIDO')))
    expect(kind).toEqual({ bank: 'bradesco', docType: 'extrato' })
    expect(result.account).toMatchObject({ number: '1234-5', agency: '111', type: 'checking' })
    expect(result.formato).toBe('ofx')
    expect(result.transactions.map((tx) => [isoLocal(tx.date), tx.amountCents, tx.description])).toEqual([
      ['2026-05-03', 500, 'PÃO & MEL'],
      ['2026-05-03', 500, 'PÃO & MEL'],
      ['2026-05-03', -1500, 'PIX RECEBIDO'],
    ])
    expect(result.period && isoLocal(result.period.end)).toBe('2026-05-31')
    expect(result.declaredCoverage).toBeNull()
    expect(result.balance).toEqual({ initial: null, final: 1000 })
    expect(validar(result).status).toBe('sem-gabarito')
  })

  it('lê XML 2.x em UTF-8 sem depender do navegador para interpretar entidades', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?OFX OFXHEADER="200" VERSION="203"?>
<OFX><BANKMSGSRSV1><STMTTRNRS><STATUS><CODE>0</CODE></STATUS>
<STMTRS><CURDEF>BRL</CURDEF><BANKACCTFROM><BANKID>237</BANKID><BRANCHID>111</BRANCHID>
<ACCTID>1234-5</ACCTID><ACCTTYPE>CHECKING</ACCTTYPE></BANKACCTFROM>
<BANKTRANLIST><DTSTART>20260501</DTSTART><DTEND>20260601</DTEND>
<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20260503</DTPOSTED><TRNAMT>-0.01</TRNAMT>
<FITID>1</FITID><NAME>Café</NAME><MEMO>TORRA &amp; CANELA</MEMO></STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`
    const { result } = lerExtratoOfx(new TextEncoder().encode(xml).buffer)
    expect(result.transactions[0]).toMatchObject({ amountCents: 1, description: 'Café TORRA & CANELA' })
    expect(result.account.number).toBe('1234-5')
  })

  it.each([
    ['outra moeda', (s: string) => s.replace('<CURDEF>BRL', '<CURDEF>USD')],
    ['outro banco', (s: string) => s.replace('<BANKID>0237', '<BANKID>001')],
    ['poupança', (s: string) => s.replace('<ACCTTYPE>CHECKING', '<ACCTTYPE>SAVINGS')],
    ['agência ausente', (s: string) => s.replace('<BRANCHID>111', '')],
    ['data inválida', (s: string) => s.replace('20260503', '20260532')],
    ['fim exclusivo', (s: string) => s.replace('20260503', '20260601')],
    ['mais de dois decimais', (s: string) => s.replace('-5.00', '-5.001')],
    ['estouro de centavos', (s: string) => s.replace('-5.00', '-90071992547410.00')],
    ['extrato truncado', (s: string) => s.replace('</STMTTRN>', '')],
    ['status de erro', (s: string) => s.replace('<CODE>0', '<CODE>2000')],
    ['correção sem a origem', (s: string) => s.replace('<FITID>1', '<FITID>1<CORRECTFITID>0<CORRECTACTION>REPLACE')],
    ['moeda adicional na transação', (s: string) => s.replace('<FITID>1', '<FITID>1<CURRENCY><CURRATE>1.0<CURSYM>USD</CURRENCY>')],
    ['declaração externa', (s: string) => s.replace('<OFX>', '<!DOCTYPE OFX SYSTEM "dados"><OFX>')],
  ])('recusa %s', (_, transformar) => {
    expect(() => ler(transformar(sgml(transacao('1'))))).toThrow()
  })

  it('recusa lançamentos repetidos com o mesmo identificador do banco', () => {
    expect(() => ler(sgml(transacao('1') + transacao('1')))).toThrow()
  })

  it('produz as mesmas identidades em um par sintético OFX e extrato PDF', () => {
    const item = (text: string, x: number, y: number, width: number) => ({ text, x, y, width, height: 9, page: 1 })
    const pdf = parse(buildLines([
      item('Bradesco Celular', 46, 730, 110),
      item('Extrato de: Agência: 111 | Conta: 1234-5 | Movimentação entre: 01/05/2026 e 31/05/2026', 46, 700, 440),
      item('03/05/2026', 46, 660, 36), item('PAO & MEL', 110, 660, 60),
      item('5,00', 468, 660, 22), item('15,00', 529, 660, 22),
      item('03/05/2026', 46, 640, 36), item('PAO & MEL', 110, 640, 60),
      item('5,00', 468, 640, 22), item('10,00', 529, 640, 22),
      item('Total', 46, 610, 25), item('0,00', 405, 610, 22), item('10,00', 468, 610, 22),
    ]))
    const ofx = ler(sgml(transacao('1') + transacao('2')))
    expect(pdf.kind).toEqual(ofx.kind)
    expect(pdf.result.account).toEqual(ofx.result.account)
    expect(pdf.result.transactions).toHaveLength(2)
    const mesmasChaves = (r: typeof ofx) => r.result.transactions.map((tx) =>
      chaveTransacao(tx, `${r.kind.bank}-${r.kind.docType}-${r.result.account.number}`))
    expect(mesmasChaves(ofx)).toEqual(mesmasChaves(pdf))
  })
})
