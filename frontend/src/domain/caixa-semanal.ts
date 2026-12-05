import { intervaloDeclarado, type DocParaCobertura } from './cobertura'
import { provasDaTransacao } from './provas-documentos'
import type { DocParaSaldo } from './saldos'

export type TxDoCaixaSemanal = {
  date: string
  amount_cents: number
  account_id?: string | null
  document_id: string
  document_ids?: string[]
}

type ValoresDaSemana = {
  aberturaCents: number | null
  entradaCents: number | null
  saidaCents: number | null
  fechamentoCents: number | null
}

type SemanaObservada = ValoresDaSemana & { inicio: string; fim: string }

export type CaixaSemanalDaConta = {
  accountId: string
  bank: string
  semanas: SemanaObservada[]
}

type Trecho = { inicio: number; fim: number }
type DocumentoDeSaldo = DocParaCobertura & { filename?: string | null }
type SaldoDeclarado = { tipo: 'abertura' | 'fechamento'; data: string; centavos: number }
type Extrato = Trecho & { id: string; nome: string | null; competencia: string; abertura: number | null; fechamento: number | null }
type ExtratoDaComparacao = { id: string; nome: string | null; competencia: string; inicio: string; fim: string; saldo: SaldoDeclarado | null }
type ComparacaoEntreExtratos = { anterior: ExtratoDaComparacao; seguinte: ExtratoDaComparacao } & (
  | { estado: 'confere' | 'diverge'; esperadoCents: number; diferencaCents: number }
  | { estado: 'lacuna'; inicio: string; fim: string }
  | { estado: 'indisponivel' }
)
export type ConferenciaDeSaldoDaConta = { accountId: string; bank: string; comparacoes: ComparacaoEntreExtratos[] }
type CoberturaDaConta = { accountId: string; bank: string; extratos: Extrato[] }
type Fluxo = { entrada: number; saida: number }

const DIA_MS = 86_400_000
const numerarDia = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DIA_MS
const diaIso = (dia: number) => new Date(dia * DIA_MS).toISOString().slice(0, 10)

function trechosContinuos(extratos: Extrato[]): (Trecho & { extratos: Extrato[] })[] {
  const trechos: (Trecho & { extratos: Extrato[] })[] = []
  const ordenados = [...extratos].sort((a, b) =>
    a.inicio - b.inicio || b.fim - a.fim || a.id.localeCompare(b.id))
  for (const extrato of ordenados) {
    const ultimo = trechos.at(-1)
    if (ultimo && extrato.inicio <= ultimo.fim + 1) {
      ultimo.fim = Math.max(ultimo.fim, extrato.fim)
      ultimo.extratos.push(extrato)
    } else {
      trechos.push({ inicio: extrato.inicio, fim: extrato.fim, extratos: [extrato] })
    }
  }
  return trechos
}

function acumularFluxos(trecho: Trecho, fluxos: Map<number, Fluxo>): Map<number, number> {
  const acumulado = new Map<number, number>([[trecho.inicio - 1, 0]])
  let total = 0
  for (let dia = trecho.inicio; dia <= trecho.fim; dia += 1) {
    const fluxo = fluxos.get(dia)
    if (fluxo) total += fluxo.entrada - fluxo.saida
    acumulado.set(dia, total)
  }
  return acumulado
}

function saldosDoTrecho(trecho: Trecho & { extratos: Extrato[] }, fluxos: Map<number, Fluxo>): Map<number, number> {
  const acumulado = acumularFluxos(trecho, fluxos)
  // Cada saldo declarado implica o mesmo saldo inicial se as transações
  // dos extratos contíguos reconciliam. Divergência retira os saldos do trecho.
  const bases = new Set<number>()
  for (const doc of trecho.extratos) {
    if (doc.abertura !== null) bases.add(doc.abertura - (acumulado.get(doc.inicio - 1) ?? 0))
    if (doc.fechamento !== null) bases.add(doc.fechamento - (acumulado.get(doc.fim) ?? 0))
  }
  const [base] = bases
  return bases.size === 1 ? new Map([...acumulado].map(([dia, delta]) => [dia, base + delta])) : new Map()
}

function semanasDoMes(competencia: string): Trecho[] {
  const [ano, mes] = competencia.split('-').map(Number)
  const primeiro = numerarDia(`${competencia}-01`)
  const ultimo = Date.UTC(ano, mes, 0) / DIA_MS
  const semanas: Trecho[] = []
  for (let inicio = primeiro; inicio <= ultimo;) {
    const diaDaSemana = new Date(inicio * DIA_MS).getUTCDay()
    const fim = Math.min(ultimo, inicio + (7 - diaDaSemana) % 7)
    semanas.push({ inicio, fim })
    inicio = fim + 1
  }
  return semanas
}

function agruparExtratos(docs: DocumentoDeSaldo[]): CoberturaDaConta[] {
  const porConta = new Map<string, CoberturaDaConta>()
  for (const doc of docs) {
    if (doc.doc_type !== 'extrato' || !doc.id || !doc.account_id) continue
    const periodo = intervaloDeclarado(doc)
    if (!periodo) continue
    const inicio = numerarDia(periodo.inicio)
    const fim = numerarDia(periodo.fim)
    if (!Number.isFinite(inicio) || !Number.isFinite(fim)) continue
    const chave = `${doc.bank}:${doc.account_id}`
    const conta = porConta.get(chave) ?? { accountId: doc.account_id, bank: doc.bank, extratos: [] }
    conta.extratos.push({
      id: doc.id, nome: doc.filename ?? null, inicio, fim,
      competencia: (doc.period_end ?? periodo.fim).slice(0, 7),
      abertura: doc.start_balance_cents ?? null,
      fechamento: doc.period_end === periodo.fim ? doc.end_balance_cents ?? null : null,
    })
    porConta.set(chave, conta)
  }
  return [...porConta.values()]
}

function fluxosDaConta(accountId: string, txs: TxDoCaixaSemanal[], extratos: Extrato[]): Map<number, Fluxo> {
  const porDocumento = new Map(extratos.map((doc) => [doc.id, doc]))
  const fluxos = new Map<number, Fluxo>()
  for (const tx of txs) {
    if (tx.account_id !== accountId) continue
    const dia = numerarDia(tx.date)
    const comprovada = provasDaTransacao(tx).some((id) => {
      const doc = porDocumento.get(id)
      return doc && doc.inicio <= dia && dia <= doc.fim
    })
    if (!comprovada) continue
    const fluxo = fluxos.get(dia) ?? { entrada: 0, saida: 0 }
    fluxo.entrada += Math.max(0, -tx.amount_cents)
    fluxo.saida += Math.max(0, tx.amount_cents)
    fluxos.set(dia, fluxo)
  }
  return fluxos
}

function saldoDeclarado(extrato: Extrato, preferido: SaldoDeclarado['tipo']): SaldoDeclarado | null {
  const abertura = extrato.abertura === null ? null : {
    tipo: 'abertura' as const, data: diaIso(extrato.inicio), centavos: extrato.abertura,
  }
  const fechamento = extrato.fechamento === null ? null : {
    tipo: 'fechamento' as const, data: diaIso(extrato.fim), centavos: extrato.fechamento,
  }
  return preferido === 'abertura' ? abertura ?? fechamento : fechamento ?? abertura
}

const diaDoSaldo = (saldo: SaldoDeclarado) => numerarDia(saldo.data) - (saldo.tipo === 'abertura' ? 1 : 0)

function compararExtratos(anterior: Extrato, seguinte: Extrato, acumulado?: Map<number, number>): ComparacaoEntreExtratos {
  const saldoAnterior = saldoDeclarado(anterior, 'fechamento')
  const saldoSeguinte = saldoDeclarado(seguinte, 'abertura')
  const evidencias = {
    anterior: {
      id: anterior.id, nome: anterior.nome, competencia: anterior.competencia,
      inicio: diaIso(anterior.inicio), fim: diaIso(anterior.fim), saldo: saldoAnterior,
    },
    seguinte: {
      id: seguinte.id, nome: seguinte.nome, competencia: seguinte.competencia,
      inicio: diaIso(seguinte.inicio), fim: diaIso(seguinte.fim), saldo: saldoSeguinte,
    },
  }
  if (seguinte.inicio > anterior.fim + 1) {
    return { ...evidencias, estado: 'lacuna', inicio: diaIso(anterior.fim + 1), fim: diaIso(seguinte.inicio - 1) }
  }
  if (!saldoAnterior || !saldoSeguinte) return { ...evidencias, estado: 'indisponivel' }

  // O saldo de abertura é o da véspera, antes dos movimentos do primeiro dia.
  // Em sobreposição, o acumulado também permite voltar à data da abertura.
  const diaAnterior = diaDoSaldo(saldoAnterior)
  const diaSeguinte = diaDoSaldo(saldoSeguinte)
  const desde = acumulado?.get(diaAnterior)
  const ate = acumulado?.get(diaSeguinte)
  if (diaAnterior !== diaSeguinte && (desde === undefined || ate === undefined)) {
    return { ...evidencias, estado: 'indisponivel' }
  }

  const esperadoCents = saldoAnterior.centavos + ((ate ?? 0) - (desde ?? 0))
  const diferencaCents = saldoSeguinte.centavos - esperadoCents
  if (!Number.isSafeInteger(esperadoCents) || !Number.isSafeInteger(diferencaCents)) {
    return { ...evidencias, estado: 'indisponivel' }
  }
  return { ...evidencias, estado: diferencaCents === 0 ? 'confere' : 'diverge', esperadoCents, diferencaCents }
}

export function conferirSaldosEntreExtratos(
  txs: TxDoCaixaSemanal[] | null, docs: DocumentoDeSaldo[], competencia?: string,
): ConferenciaDeSaldoDaConta[] {
  return agruparExtratos(docs).flatMap(({ accountId, bank, extratos }) => {
    if (extratos.length < 2) return []
    const fluxos = txs ? fluxosDaConta(accountId, txs, extratos) : null
    const comparacoes: ComparacaoEntreExtratos[] = []
    let anterior: Extrato | undefined

    for (const trecho of trechosContinuos(extratos)) {
      const acumulado = fluxos ? acumularFluxos(trecho, fluxos) : undefined
      for (const seguinte of trecho.extratos) {
        if (anterior && anterior.id !== seguinte.id
          && (!competencia || seguinte.competencia === competencia)) {
          comparacoes.push(compararExtratos(anterior, seguinte, acumulado))
        }
        // Um extrato inteiramente contido no próximo par não reduz a
        // cobertura já demonstrada pelo extrato de período mais longo.
        if (!anterior || seguinte.fim > anterior.fim
          || (seguinte.fim === anterior.fim && anterior.fechamento === null && seguinte.fechamento !== null)) {
          anterior = seguinte
        }
      }
    }
    return comparacoes.length ? [{ accountId, bank, comparacoes }] : []
  })
}

export function caixaSemanal(txs: TxDoCaixaSemanal[], docs: DocParaSaldo[], competencia: string): CaixaSemanalDaConta[] {
  const semanas = semanasDoMes(competencia)
  if (!semanas.length) return []

  return agruparExtratos(docs).flatMap(({ accountId, bank, extratos }) => {
    const trechos = trechosContinuos(extratos)
    const visiveis = trechos.filter((t) => t.fim >= semanas[0].inicio && t.inicio <= semanas.at(-1)!.fim)
    if (!visiveis.length) return []

    const fluxos = fluxosDaConta(accountId, txs, visiveis.flatMap((t) => t.extratos))
    const saldos = new Map(visiveis.flatMap((trecho) => [...saldosDoTrecho(trecho, fluxos)]))

    return [{
      accountId, bank, semanas: semanas.map(({ inicio, fim }): SemanaObservada => {
        const coberta = visiveis.some((t) => t.inicio <= inicio && t.fim >= fim)
        let entradaCents = 0
        let saidaCents = 0
        for (let dia = inicio; coberta && dia <= fim; dia += 1) {
          const fluxo = fluxos.get(dia)
          if (fluxo) {
            entradaCents += fluxo.entrada
            saidaCents += fluxo.saida
          }
        }
        return {
          inicio: diaIso(inicio), fim: diaIso(fim),
          aberturaCents: saldos.get(inicio - 1) ?? null,
          entradaCents: coberta ? entradaCents : null,
          saidaCents: coberta ? saidaCents : null,
          fechamentoCents: saldos.get(fim) ?? null,
        }
      }),
    }]
  })
}
