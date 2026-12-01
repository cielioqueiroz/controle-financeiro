import { deslocarDia, intervaloDeclarado, intervalosCobremPeriodo } from './cobertura'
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
  const inicio = inicioDaJanela(fim, txs)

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

function inicioDaJanela(fim: number, txs: TxAgrupavel[]): number {
  let maisAntiga = Infinity
  for (const t of txs) maisAntiga = Math.min(maisAntiga, emDias(t.date))
  return Math.max(fim - (JANELA_FOLEGO_DIAS - 1), maisAntiga)
}

export type TxFolego = TxAgrupavel & {
  id?: string
  bank?: string
  account_id?: string | null
  doc_type?: string
  document_id?: string
  installment?: { current: number; total: number } | null
  vinculo_document_id?: string | null
}

type FonteFolego = {
  accountId: string | null
  bank: string
  docType: 'extrato' | 'fatura'
}

type Intervalo = { inicio: string; fim: string }

export type DetalheFolego = (
  | { tipo: 'saldo-desalinhado'; fonte: FonteFolego; data: string; referencia: string }
  | ({ tipo: 'extrato' | 'ciclo'; fonte: FonteFolego } & Intervalo)
  | { tipo: 'saldo-a-comprovar' | 'saldo-divergente' | 'fechamento' | 'total-a-pagar' | 'quitacao' | 'transacao-sem-ciclo'; fonte: FonteFolego; data: string }
  | ({ tipo: 'historico-minimo' | 'sem-gasto' } & Intervalo)
) & { documentoId?: string; transacaoId?: string; conferirHistorico?: boolean }

type EstimativaFolego =
  | { referencia: string; folego: Folego; reservaCartoesCents: number | null }
  | { motivo: 'datas-diferentes' | 'cartoes' | 'cobertura' | 'historico'; detalhes: DetalheFolego[] }

function fonteDoDocumento(doc: DocParaSaldo): FonteFolego {
  return { accountId: doc.account_id, bank: doc.bank, docType: doc.doc_type === 'fatura' ? 'fatura' : 'extrato' }
}

function fonteDoSaldo(saldo: SaldoConta): FonteFolego {
  return { accountId: saldo.accountId, bank: saldo.bank, docType: 'extrato' }
}

function fonteDaTransacao(tx: TxFolego, documentos: Map<string | undefined, DocParaSaldo>): FonteFolego {
  const doc = tx.document_id ? documentos.get(tx.document_id) : undefined
  return {
    accountId: tx.account_id ?? null,
    bank: tx.bank ?? doc?.bank ?? 'desconhecido',
    docType: tx.doc_type === 'fatura' ? 'fatura' : 'extrato',
  }
}

function detalhesUnicos(detalhes: DetalheFolego[]): DetalheFolego[] {
  return [...new Map(detalhes.map((detalhe) => [JSON.stringify(detalhe), detalhe])).values()]
}

function lacunasNoPeriodo(intervalos: Intervalo[], inicio: string, fim: string): Intervalo[] {
  const lacunas: Intervalo[] = []
  let anteriorEstavaCoberto = true
  for (let dia = inicio; dia <= fim; dia = deslocarDia(dia, 1)) {
    const coberto = intervalos.some((intervalo) => intervalo.inicio <= dia && intervalo.fim >= dia)
    if (!coberto) {
      if (anteriorEstavaCoberto) lacunas.push({ inicio: dia, fim: dia })
      else lacunas[lacunas.length - 1].fim = dia
    }
    anteriorEstavaCoberto = coberto
  }
  return lacunas
}

export function estimarFolego(
  saldos: SaldoConta[], txs: TxFolego[], documentos: DocParaSaldo[],
): EstimativaFolego | null {
  const { totalCents, datasDiferentes } = resumirSaldos(saldos)
  if (totalCents === null) return null
  if (datasDiferentes) {
    const referencia = saldos.map((saldo) => saldo.date).reduce((a, b) => a > b ? a : b)
    return {
      motivo: 'datas-diferentes',
      detalhes: saldos.filter((saldo) => saldo.date !== referencia).map((saldo) => ({
        tipo: 'saldo-desalinhado', fonte: fonteDoSaldo(saldo), data: saldo.date, referencia,
        documentoId: saldo.documentId,
      })),
    }
  }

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
  if (!folego) {
    const inicioMinimo = deslocarDia(referencia, 1 - HISTORICO_MINIMO_DIAS)
    const inicio = inicioDaJanela(emDias(referencia), txsDatadas)
    const detalhe: DetalheFolego = inicio > emDias(inicioMinimo) || !Number.isFinite(inicio)
      ? { tipo: 'historico-minimo', inicio: inicioMinimo, fim: referencia }
      : { tipo: 'sem-gasto', inicio: new Date(inicio * DIA_MS).toISOString().slice(0, 10), fim: referencia }
    return { motivo: 'historico', detalhes: [detalhe] }
  }

  const fim = emDias(referencia)
  const inicio = fim - folego.janelaDias + 1
  const inicioIso = new Date(inicio * DIA_MS).toISOString().slice(0, 10)
  const txsDaJanela = txsDatadas.filter((tx) => tx.date >= inicioIso && tx.date <= referencia)
  const faturasDaJanela = faturas.filter((doc) => {
    const intervalo = intervaloDeclarado(doc)
    return intervalo ? intervalo.fim >= inicioIso && intervalo.fim <= referencia
      : doc.period_end === null || doc.period_end >= inicioIso
  })
  const reserva = reservaDosCartoes(faturasDaJanela, inicioIso, referencia)
  const reservaCartoesCents = faturasDaJanela.length ? reserva.valor : null
  const contasNaJanela = new Set(faturasDaJanela.map((fatura) => fatura.account_id))
  const documentosPorId = new Map(documentos.filter((doc) => doc.id).map((doc) => [doc.id, doc]))
  const detalhesCartoes = reserva.detalhes
  for (const fatura of faturas) {
    const intervalo = intervaloDeclarado(fatura)
    if (!contasNaJanela.has(fatura.account_id) && (!intervalo || intervalo.inicio <= referencia)) {
      detalhesCartoes.push({ tipo: 'fechamento', fonte: fonteDoDocumento(fatura), data: referencia })
    }
  }
  const idsDasFaturas = new Set(faturasDaJanela.map((fatura) => fatura.id))
  for (const tx of txsDaJanela) {
    if (tx.doc_type === 'fatura') {
      if (!tx.document_id || !idsDasFaturas.has(tx.document_id)
        || tx.account_id !== faturaPorId.get(tx.document_id)?.account_id) {
        detalhesCartoes.push({
          tipo: 'transacao-sem-ciclo', fonte: fonteDaTransacao(tx, documentosPorId), data: tx.date,
          documentoId: tx.document_id && faturaPorId.has(tx.document_id) ? tx.document_id : undefined,
          transacaoId: tx.id,
        })
      }
      continue
    }
    if (tx.kind !== 'card_payment') continue
    // A quitação na data do fechamento pode já constar no total a pagar.
    const faturaPaga = tx.vinculo_document_id && faturaPorId.get(tx.vinculo_document_id)
    const periodoPago = faturaPaga ? intervaloDeclarado(faturaPaga) : null
    if (reservaCartoesCents === null || !periodoPago || periodoPago.fim >= referencia) {
      detalhesCartoes.push({
        tipo: 'quitacao', fonte: fonteDaTransacao(tx, documentosPorId), data: tx.date, transacaoId: tx.id,
      })
    }
  }
  if (detalhesCartoes.length || (faturasDaJanela.length && reservaCartoesCents === null)) {
    return { motivo: 'cartoes', detalhes: detalhesUnicos(detalhesCartoes) }
  }

  const contasComSaldo = new Set(saldos.map((saldo) => saldo.accountId))
  const extratos = documentos.filter((doc) =>
    doc.doc_type === 'extrato'
    && (!doc.period_end || emDias(doc.period_end) >= inicio)
    && (!doc.period_start || emDias(doc.period_start) <= fim),
  )
  const detalhesExtratos: DetalheFolego[] = []
  for (const tx of txsDaJanela) {
    if (tx.kind === 'expense' && tx.doc_type !== 'fatura' && !contasComSaldo.has(tx.account_id ?? null)) {
      detalhesExtratos.push({
        tipo: 'saldo-a-comprovar', fonte: fonteDaTransacao(tx, documentosPorId), data: referencia,
        documentoId: tx.document_id && documentosPorId.has(tx.document_id) ? tx.document_id : undefined,
      })
    }
  }
  for (const extrato of extratos) {
    if (!contasComSaldo.has(extrato.account_id)) {
      detalhesExtratos.push({
        tipo: 'saldo-a-comprovar', fonte: fonteDoDocumento(extrato), data: referencia, documentoId: extrato.id,
      })
    }
  }
  for (const saldo of saldos) {
    const fonte = fonteDoSaldo(saldo)
    if (saldo.accountId === null) {
      detalhesExtratos.push({ tipo: 'saldo-a-comprovar', fonte, data: referencia, documentoId: saldo.documentId })
    }
    const daConta = extratos.filter((doc) => doc.account_id === saldo.accountId)
    const intervalos = daConta.flatMap((doc) => intervaloDeclarado(doc) ?? [])
    if (!intervalosCobremPeriodo(intervalos, inicioIso, referencia)) {
      for (const lacuna of lacunasNoPeriodo(intervalos, inicioIso, referencia)) {
        detalhesExtratos.push({ tipo: 'extrato', fonte, ...lacuna })
      }
    }
    const divergentes = daConta.filter((doc) => doc.period_end === referencia && doc.end_balance_cents != null
      && doc.end_balance_cents !== saldo.balanceCents)
    if (divergentes.length) {
      detalhesExtratos.push({
        tipo: 'saldo-divergente', fonte, data: referencia,
        documentoId: divergentes.length === 1 ? divergentes[0].id : undefined,
      })
    }
  }
  if (detalhesExtratos.length) {
    return { motivo: 'cobertura', detalhes: detalhesUnicos(detalhesExtratos) }
  }

  const ajustado = reservaCartoesCents === null
    ? folego : diasDeFolego(totalCents - reservaCartoesCents, referencia, txsDatadas)
  return ajustado && { referencia, folego: ajustado, reservaCartoesCents }
}

function reservaDosCartoes(
  faturas: DocParaSaldo[], inicio: string, referencia: string,
): { valor: number | null; detalhes: DetalheFolego[] } {
  const porConta = new Map<string, DocParaSaldo[]>()
  const detalhes: DetalheFolego[] = []
  for (const fatura of faturas) {
    if (!fatura.id || !fatura.account_id) {
      detalhes.push({ tipo: 'fechamento', fonte: fonteDoDocumento(fatura), data: referencia, documentoId: fatura.id })
      continue
    }
    const daConta = porConta.get(fatura.account_id) ?? []
    daConta.push(fatura)
    porConta.set(fatura.account_id, daConta)
  }

  let reserva = 0
  for (const daConta of porConta.values()) {
    const fonte = fonteDoDocumento(daConta[0])
    const intervalos: Intervalo[] = []
    const fechamento = []
    let faltaConferirFechamento = false
    for (const fatura of daConta) {
      const intervalo = intervaloDeclarado(fatura)
      if (!intervalo || !fatura.fechamento_conferido) {
        const data = intervalo?.fim ?? referencia
        if (data === referencia) faltaConferirFechamento = true
        detalhes.push({ tipo: 'fechamento', fonte, data, documentoId: fatura.id })
        continue
      }
      intervalos.push(intervalo)
      if (intervalo.fim === referencia) fechamento.push(fatura)
    }
    if (!intervalosCobremPeriodo(intervalos, inicio, referencia)) {
      for (const lacuna of lacunasNoPeriodo(intervalos, inicio, referencia)) {
        detalhes.push({ tipo: 'ciclo', fonte, ...lacuna })
      }
    }
    if (fechamento.length !== 1) {
      if (fechamento.length > 1 || !faltaConferirFechamento) {
        detalhes.push({
          tipo: 'fechamento', fonte, data: referencia, conferirHistorico: fechamento.length > 1 || undefined,
        })
      }
      continue
    }
    const total = fechamento[0].declared_total
    if (total == null || !Number.isSafeInteger(total)) {
      detalhes.push({ tipo: 'total-a-pagar', fonte, data: referencia, documentoId: fechamento[0].id })
      continue
    }
    reserva += Math.max(0, total)
  }
  return { valor: detalhes.length === 0 && Number.isSafeInteger(reserva) ? reserva : null, detalhes }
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
