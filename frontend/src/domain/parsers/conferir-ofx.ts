import { chaveTransacao } from '../dedupe/hash'
import { isoLocal } from '../normalize/date'
import { validar, type ValidacaoStatus } from '../validate/checksum'
import type { ParseResult } from './types'

type Recorte = { inicio: string; fim: string }

type Resultado = {
  status: 'fora-do-piloto' | 'conta-diferente' | 'periodo-pdf-incompleto'
    | 'periodo-ofx-incompleto' | 'pdf-sem-conferencia' | 'sem-sobreposicao'
} | {
  status: 'equivalente' | 'sem-transacoes' | 'transacoes-divergem' | 'saldos-divergem'
  recorte: 'integral' | 'sobreposicao'
  pdf: number
  ofx: number
  coincidentes: number
  saldoFinal: ValidacaoStatus
}

function dias(periodo: ParseResult['period'] | undefined): Recorte | null {
  if (!periodo) return null
  const inicio = isoLocal(periodo.start)
  const fim = isoLocal(periodo.end)
  return inicio <= fim ? { inicio, fim } : null
}

const contem = ({ inicio, fim }: Recorte, dia: string) => dia >= inicio && dia <= fim

function ocorrencias(extrato: ParseResult, recorte: Recorte, conta: string) {
  const porChave = new Map<string, number>()
  let total = 0
  for (const tx of extrato.transactions) {
    if (!contem(recorte, isoLocal(tx.date))) continue
    const chave = chaveTransacao(tx, conta)
    porChave.set(chave, (porChave.get(chave) ?? 0) + 1)
    total++
  }
  return { porChave, total }
}

/** Compara as ocorrências no recorte comum e os saldos da mesma data.
 *  As chaves e os valores financeiros ficam em memória. */
export function conferirParOfx(pdf: ParseResult, ofx: ParseResult, banco: 'bradesco' | 'bb' = 'bradesco'): Resultado {
  if (pdf.formato === 'ofx' || ofx.formato !== 'ofx'
    || [pdf, ofx].some(({ account }) => account.bank !== banco || account.type !== 'checking')) {
    return { status: 'fora-do-piloto' }
  }
  const { number, agency } = pdf.account
  if (!number || !agency || number !== ofx.account.number || !ofx.account.agency
    || agency.replace(/^0+/, '') !== ofx.account.agency.replace(/^0+/, '')) {
    return { status: 'conta-diferente' }
  }

  const periodoPdf = dias(pdf.period)
  const declarado = dias(pdf.declaredCoverage)
  if (!periodoPdf || !declarado || periodoPdf.inicio !== declarado.inicio || periodoPdf.fim !== declarado.fim
    || pdf.transactions.some((tx) => !contem(periodoPdf, isoLocal(tx.date)))) {
    return { status: 'periodo-pdf-incompleto' }
  }
  const periodoOfx = dias(ofx.period)
  if (!periodoOfx || ofx.transactions.some((tx) => !contem(periodoOfx, isoLocal(tx.date)))) {
    return { status: 'periodo-ofx-incompleto' }
  }
  const temTotais = pdf.declaredIncome !== null && pdf.declaredExpense !== null
  const temSaldos = pdf.declaredOpeningBalance != null && pdf.declaredOpeningBalance === pdf.balance?.initial
  if ((!temTotais && !temSaldos) || validar(pdf).status !== 'confere') {
    return { status: 'pdf-sem-conferencia' }
  }

  const inicio = periodoPdf.inicio > periodoOfx.inicio ? periodoPdf.inicio : periodoOfx.inicio
  const fim = periodoPdf.fim < periodoOfx.fim ? periodoPdf.fim : periodoOfx.fim
  if (inicio > fim) return { status: 'sem-sobreposicao' }

  const noPdf = ocorrencias(pdf, { inicio, fim }, number)
  const noOfx = ocorrencias(ofx, { inicio, fim }, number)
  const saldoPdf = pdf.balance?.final
  const saldoOfx = ofx.balance?.final
  let saldoFinal: ValidacaoStatus = 'sem-gabarito'
  if (periodoPdf.fim === periodoOfx.fim && saldoPdf != null && saldoOfx != null) {
    saldoFinal = saldoPdf === saldoOfx ? 'confere' : 'diverge'
  }

  const totais = {
    saldoFinal,
    pdf: noPdf.total,
    ofx: noOfx.total,
    coincidentes: 0,
    recorte: periodoPdf.inicio === periodoOfx.inicio && periodoPdf.fim === periodoOfx.fim ? 'integral' as const : 'sobreposicao' as const,
  }
  for (const [chave, quantidade] of noPdf.porChave) {
    totais.coincidentes += Math.min(quantidade, noOfx.porChave.get(chave) ?? 0)
  }
  if (totais.pdf === 0 && totais.ofx === 0) return { status: 'sem-transacoes', ...totais }
  if (totais.coincidentes !== totais.pdf || totais.coincidentes !== totais.ofx) {
    return { status: 'transacoes-divergem', ...totais }
  }
  return { status: saldoFinal === 'diverge' ? 'saldos-divergem' : 'equivalente', ...totais }
}
