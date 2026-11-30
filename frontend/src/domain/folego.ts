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

export type TxFolego = TxAgrupavel & { account_id?: string | null; doc_type?: string }

type EstimativaFolego =
  | { referencia: string; folego: Folego }
  | { motivo: 'datas-diferentes' | 'cartoes' | 'cobertura' | 'historico' }

// Bradesco pode preencher o período a partir da primeira e da última
// transação. Os documentos antigos não distinguem esse caso do cabeçalho.
const EXTRATOS_COM_PERIODO_DECLARADO = new Set(['bb', 'caixa', 'mercadopago', 'nubank', 'sicredi', 'sicoob'])

function cobrePeriodo(documentos: DocParaSaldo[], inicio: number, fim: number): boolean {
  const intervalos = documentos.flatMap((doc) =>
    doc.period_start && doc.period_end && EXTRATOS_COM_PERIODO_DECLARADO.has(doc.bank)
      ? [{ inicio: emDias(doc.period_start), fim: emDias(doc.period_end) }] : [],
  ).sort((a, b) => a.inicio - b.inicio)

  let proximoDia = inicio
  for (const intervalo of intervalos) {
    if (intervalo.fim < proximoDia) continue
    if (intervalo.inicio > proximoDia) return false
    proximoDia = intervalo.fim + 1
    if (proximoDia > fim) return true
  }
  return false
}

export function estimarFolego(
  saldos: SaldoConta[], txs: TxFolego[], documentos: DocParaSaldo[],
): EstimativaFolego | null {
  const { totalCents, datasDiferentes } = resumirSaldos(saldos)
  if (totalCents === null) return null
  if (datasDiferentes) return { motivo: 'datas-diferentes' }

  const referencia = saldos[0].date
  const folego = diasDeFolego(totalCents, referencia, txs)
  if (!folego) return { motivo: 'historico' }

  const fim = emDias(referencia)
  const inicio = fim - folego.janelaDias + 1
  const txsDaJanela = txs.filter((tx) => {
    const dia = emDias(tx.date)
    return dia >= inicio && dia <= fim
  })
  // O vencimento das faturas não comprova quando termina o período de
  // compras nem quanto falta pagar na data do saldo.
  if (documentos.some((doc) =>
    doc.doc_type === 'fatura' && (doc.period_end === null || emDias(doc.period_end) >= inicio),
  ) || txsDaJanela.some((tx) => tx.kind === 'card_payment' || tx.doc_type === 'fatura')) {
    return { motivo: 'cartoes' }
  }

  const contasComSaldo = new Set(saldos.map((saldo) => saldo.accountId))
  const extratos = documentos.filter((doc) =>
    doc.doc_type === 'extrato'
    && (!doc.period_end || emDias(doc.period_end) >= inicio)
    && (!doc.period_start || emDias(doc.period_start) <= fim),
  )
  if (contasComSaldo.has(null)
    || txsDaJanela.some((tx) => tx.kind === 'expense' && !contasComSaldo.has(tx.account_id ?? null))
    || extratos.some((doc) => !contasComSaldo.has(doc.account_id))
    || saldos.some((saldo) => !cobrePeriodo(extratos.filter((doc) => doc.account_id === saldo.accountId), inicio, fim))) {
    return { motivo: 'cobertura' }
  }

  return { referencia, folego }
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
