import { intervaloDeclarado } from './cobertura'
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
type Extrato = Trecho & { id: string; abertura: number | null; fechamento: number | null }
type CoberturaDaConta = { bank: string; extratos: Extrato[] }
type Fluxo = { entrada: number; saida: number }

const DIA_MS = 86_400_000
const numerarDia = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DIA_MS
const diaIso = (dia: number) => new Date(dia * DIA_MS).toISOString().slice(0, 10)

function trechosContinuos(extratos: Extrato[]): (Trecho & { extratos: Extrato[] })[] {
  const trechos: (Trecho & { extratos: Extrato[] })[] = []
  for (const extrato of [...extratos].sort((a, b) => a.inicio - b.inicio)) {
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

function saldosDoTrecho(trecho: Trecho & { extratos: Extrato[] }, fluxos: Map<number, Fluxo>): Map<number, number> {
  const acumulado = new Map<number, number>([[trecho.inicio - 1, 0]])
  let total = 0
  for (let dia = trecho.inicio; dia <= trecho.fim; dia += 1) {
    const fluxo = fluxos.get(dia)
    if (fluxo) total += fluxo.entrada - fluxo.saida
    acumulado.set(dia, total)
  }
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

export function caixaSemanal(txs: TxDoCaixaSemanal[], docs: DocParaSaldo[], competencia: string): CaixaSemanalDaConta[] {
  const semanas = semanasDoMes(competencia)
  if (!semanas.length) return []
  const porConta = new Map<string, CoberturaDaConta>()
  for (const doc of docs) {
    if (doc.doc_type !== 'extrato' || !doc.id || !doc.account_id) continue
    const periodo = intervaloDeclarado(doc)
    if (!periodo) continue
    const conta = porConta.get(doc.account_id) ?? { bank: doc.bank, extratos: [] }
    conta.extratos.push({
      id: doc.id,
      inicio: numerarDia(periodo.inicio),
      fim: numerarDia(periodo.fim),
      abertura: doc.start_balance_cents ?? null,
      fechamento: doc.period_end === periodo.fim ? doc.end_balance_cents : null,
    })
    porConta.set(doc.account_id, conta)
  }

  return [...porConta].flatMap(([accountId, { bank, extratos }]) => {
    const trechos = trechosContinuos(extratos)
    const visiveis = trechos.filter((t) => t.fim >= semanas[0].inicio && t.inicio <= semanas.at(-1)!.fim)
    if (!visiveis.length) return []

    const porDocumento = new Map(visiveis.flatMap((t) => t.extratos.map((doc) => [doc.id, doc] as const)))
    const fluxos = new Map<number, Fluxo>()
    for (const tx of txs) {
      if (tx.account_id !== accountId) continue
      const dia = numerarDia(tx.date)
      const comprovada = (tx.document_ids ?? [tx.document_id]).some((id) => {
        const doc = porDocumento.get(id)
        return doc && doc.inicio <= dia && dia <= doc.fim
      })
      if (!comprovada) continue
      const fluxo = fluxos.get(dia) ?? { entrada: 0, saida: 0 }
      fluxo.entrada += Math.max(0, -tx.amount_cents)
      fluxo.saida += Math.max(0, tx.amount_cents)
      fluxos.set(dia, fluxo)
    }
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
