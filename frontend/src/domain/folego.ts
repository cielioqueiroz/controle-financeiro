import { extratosCobremPeriodo, intervaloDeclarado, intervalosCobremPeriodo } from './cobertura'
import type { TxAgrupavel } from './agrupar'
import type { FaturaAberta } from './aberto'
import { resumirSaldos, type DocParaSaldo, type SaldoConta } from './saldos'

/** Quantos dias de gasto real a média recente cobre. */
export const JANELA_FOLEGO_DIAS = 90
/** Abaixo disto, a média diz mais sobre o mês importado do que sobre o ritmo. */
export const HISTORICO_MINIMO_DIAS = 30

export type Folego = {
  /** Dias de histórico na média: 90, ou menos se o histórico for mais curto. */
  janelaDias: number
  gastoDiarioCents: number
  dias: number
}

const DIA_MS = 86_400_000

function emDias(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / DIA_MS
}

/** Dias de fôlego: quantos dias o saldo de hoje dura no ritmo de gasto real
 *  dos últimos 90 dias, contados até a data do saldo.
 *
 *  Pela data real, não pela competência: a pergunta é sobre dias. A janela
 *  começa na transação mais antiga quando o histórico tem menos de 90 dias —
 *  dividir por 90 dias que ninguém importou faria o gasto parecer menor e o
 *  fôlego, maior. Com menos de 30 dias de histórico, ou sem gasto, cala. */
export function diasDeFolego(saldoCents: number, referencia: string, txs: TxAgrupavel[]): Folego | null {
  const fim = emDias(referencia)
  let maisAntiga = Infinity
  for (const t of txs) maisAntiga = Math.min(maisAntiga, emDias(t.date))
  const inicio = Math.max(fim - (JANELA_FOLEGO_DIAS - 1), maisAntiga)

  const janelaDias = fim - inicio + 1
  if (!(janelaDias >= HISTORICO_MINIMO_DIAS)) return null

  let gastoCents = 0
  for (const t of txs) {
    if (t.kind !== 'expense') continue
    const dia = emDias(t.date)
    if (dia >= inicio && dia <= fim) gastoCents += t.amount_cents
  }
  if (gastoCents <= 0) return null

  const gastoDiario = gastoCents / janelaDias
  return {
    janelaDias,
    gastoDiarioCents: Math.round(gastoDiario),
    dias: saldoCents <= 0 ? 0 : Math.floor(saldoCents / gastoDiario),
  }
}

export type TxFolego = TxAgrupavel & {
  account_id?: string | null
  doc_type?: string
  document_id?: string
  installment?: { current: number; total: number } | null
  vinculo_document_id?: string | null
}

type EstimativaFolego =
  | { referencia: string; folego: Folego; reservaCartoesCents: number | null }
  | { motivo: 'datas-diferentes' | 'cartoes' | 'cobertura' | 'historico' }

export function estimarFolego(
  saldos: SaldoConta[], txs: TxFolego[], documentos: DocParaSaldo[],
): EstimativaFolego | null {
  const { totalCents, datasDiferentes } = resumirSaldos(saldos)
  if (totalCents === null) return null
  if (datasDiferentes) return { motivo: 'datas-diferentes' }

  const referencia = saldos[0].date
  const faturas = documentos.filter((doc) => doc.doc_type === 'fatura')
  const faturaPorId = new Map(faturas.map((fatura) => [fatura.id, fatura]))
  const txsDatadas = txs.flatMap((tx) => {
    if (tx.doc_type !== 'fatura' || !tx.document_id) return [tx]
    const fatura = faturaPorId.get(tx.document_id)
    const intervalo = fatura && intervaloDeclarado(fatura)
    if (!intervalo) return [tx]
    if (intervalo.fim > referencia) {
      // Uma compra da próxima fatura já datada nesta janela pode alterar o
      // que ficou devido. Mantê-la na janela exige a prova do ciclo abaixo.
      return tx.kind === 'expense' && tx.date >= intervalo.inicio && tx.date <= referencia ? [tx] : []
    }
    // A data de compra pode se repetir em todas as parcelas. O fechamento
    // do ciclo situa no tempo a cobrança que veio daquela fatura.
    if (tx.installment && tx.date < intervalo.inicio) return [{ ...tx, date: intervalo.fim }]
    return [tx]
  })
  const folego = diasDeFolego(totalCents, referencia, txsDatadas)
  if (!folego) return { motivo: 'historico' }

  const fim = emDias(referencia)
  const inicio = fim - folego.janelaDias + 1
  const inicioIso = new Date(inicio * DIA_MS).toISOString().slice(0, 10)
  const txsDaJanela = txsDatadas.filter((tx) => tx.date >= inicioIso && tx.date <= referencia)
  const faturasDaJanela = faturas.filter((doc) => {
    const intervalo = intervaloDeclarado(doc)
    return intervalo ? intervalo.fim >= inicioIso && intervalo.fim <= referencia
      : doc.period_end === null || doc.period_end >= inicioIso
  })
  const reservaCartoesCents = faturasDaJanela.length
    ? reservaDosCartoes(faturasDaJanela, inicioIso, referencia) : null
  const idsDasFaturas = new Set(faturasDaJanela.map((fatura) => fatura.id))
  const contasNaJanela = new Set(faturasDaJanela.map((fatura) => fatura.account_id))
  const contaSemFaturaRecente = faturas.some((fatura) => {
    const intervalo = intervaloDeclarado(fatura)
    return !contasNaJanela.has(fatura.account_id) && (!intervalo || intervalo.inicio <= referencia)
  })
  if (contaSemFaturaRecente || (faturasDaJanela.length > 0 && reservaCartoesCents === null)
    || txsDaJanela.some((tx) => {
      if (tx.doc_type === 'fatura') {
        return !tx.document_id || !idsDasFaturas.has(tx.document_id)
          || tx.account_id !== faturaPorId.get(tx.document_id)?.account_id
      }
      if (tx.kind !== 'card_payment') return false
      // A quitação do ciclo que acaba nesta data pode já estar no total a
      // pagar. A ordem entre os dois documentos é desconhecida.
      const faturaPaga = tx.vinculo_document_id && faturaPorId.get(tx.vinculo_document_id)
      const periodoPago = faturaPaga ? intervaloDeclarado(faturaPaga) : null
      return reservaCartoesCents === null || !periodoPago || periodoPago.fim >= referencia
    })) {
    return { motivo: 'cartoes' }
  }

  const contasComSaldo = new Set(saldos.map((saldo) => saldo.accountId))
  const extratos = documentos.filter((doc) =>
    doc.doc_type === 'extrato'
    && (!doc.period_end || emDias(doc.period_end) >= inicio)
    && (!doc.period_start || emDias(doc.period_start) <= fim),
  )
  if (contasComSaldo.has(null)
    || txsDaJanela.some((tx) => tx.kind === 'expense' && tx.doc_type !== 'fatura' && !contasComSaldo.has(tx.account_id ?? null))
    || extratos.some((doc) => !contasComSaldo.has(doc.account_id))
    || saldos.some((saldo) => {
      const daConta = extratos.filter((doc) => doc.account_id === saldo.accountId)
      return !extratosCobremPeriodo(daConta, inicioIso, referencia)
        || daConta.some((doc) => doc.period_end === referencia && doc.end_balance_cents != null
          && doc.end_balance_cents !== saldo.balanceCents)
    })) {
    return { motivo: 'cobertura' }
  }

  const ajustado = reservaCartoesCents === null
    ? folego : diasDeFolego(totalCents - reservaCartoesCents, referencia, txsDatadas)
  return ajustado && { referencia, folego: ajustado, reservaCartoesCents }
}

function reservaDosCartoes(faturas: DocParaSaldo[], inicio: string, referencia: string): number | null {
  const porConta = new Map<string, DocParaSaldo[]>()
  for (const fatura of faturas) {
    if (!fatura.id || !fatura.account_id) return null
    const daConta = porConta.get(fatura.account_id) ?? []
    daConta.push(fatura)
    porConta.set(fatura.account_id, daConta)
  }

  let reserva = 0
  for (const daConta of porConta.values()) {
    const intervalos = []
    const fechamento = []
    for (const fatura of daConta) {
      const intervalo = intervaloDeclarado(fatura)
      if (!intervalo || !fatura.fechamento_conferido) return null
      intervalos.push(intervalo)
      if (intervalo.fim === referencia) fechamento.push(fatura)
    }
    if (!intervalosCobremPeriodo(intervalos, inicio, referencia) || fechamento.length !== 1) return null
    const total = fechamento[0].declared_total
    if (total == null || !Number.isSafeInteger(total)) return null
    reserva += Math.max(0, total)
  }
  return Number.isSafeInteger(reserva) ? reserva : null
}

export type Liquido = {
  /** Soma dos saldos das contas correntes. */
  seuCents: number
  /** Soma do em aberto declarado pelos cartões. */
  deveCents: number
  liquidoCents: number
  /** Bancos de cartões que só declaram parcelas futuras e ficaram de fora. */
  semAberto: string[]
}

/** Líquido de curto prazo: o que está nas contas menos o que os cartões já
 *  cobram no ciclo em aberto. Parcelas futuras não entram — não vencem agora.
 *  Sem saldo, ou sem nenhum em aberto declarado, cala: a conta seria só o
 *  saldo, repetido. */
export function liquidoCurtoPrazo(saldos: SaldoConta[], abertos: FaturaAberta[]): Liquido | null {
  const comAberto = abertos.filter((a) => a.abertoCents != null)
  if (saldos.length === 0 || comAberto.length === 0) return null
  const seuCents = saldos.reduce((total, s) => total + s.balanceCents, 0)
  const deveCents = comAberto.reduce((total, a) => total + a.abertoCents!, 0)
  return {
    seuCents,
    deveCents,
    liquidoCents: seuCents - deveCents,
    semAberto: abertos.filter((a) => a.abertoCents == null).map((a) => a.bank),
  }
}
