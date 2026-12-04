import { conferenciaParcial, type ComparacaoGabarito } from './checksum'

export type EvidenciaDocumento = {
  coverage_start?: string
  coverage_end?: string
  start_balance_cents?: number
  fechamento_conferido?: boolean
}

export type ConferenciaSalva = {
  formato?: 'ofx'
  versao: 1
  status: 'confere' | 'sem-gabarito'
  contagem: number
  comparacoes: ComparacaoGabarito[]
  evidencia?: EvidenciaDocumento
}

export type EstadoConferenciaSalva = ConferenciaSalva['status'] | 'parcial' | 'sem-registro'

export function estadoConferenciaSalva(conferencia: ConferenciaSalva | null | undefined): EstadoConferenciaSalva {
  if (!conferencia) return 'sem-registro'
  return conferenciaParcial(conferencia.comparacoes) ? 'parcial' : conferencia.status
}

/** Quantidade lida na importação acima das transações que ainda têm essa prova. */
export function diferencaDaContagemOriginal(conferencia: ConferenciaSalva | null | undefined, vinculadas: number | null): number {
  return conferencia && vinculadas !== null ? Math.max(0, conferencia.contagem - vinculadas) : 0
}

const objeto = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

const inteiro = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v)

function dataIso(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const t = Date.parse(v)
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v
}

export function lerEvidenciaDocumento(value: unknown): EvidenciaDocumento | undefined {
  if (!objeto(value)) return undefined
  const { coverage_start, coverage_end, start_balance_cents, fechamento_conferido } = value
  const evidencia: EvidenciaDocumento = {}
  if (dataIso(coverage_start) && dataIso(coverage_end) && coverage_start <= coverage_end) {
    evidencia.coverage_start = coverage_start
    evidencia.coverage_end = coverage_end
    if (fechamento_conferido === true) evidencia.fechamento_conferido = true
  }
  if (inteiro(start_balance_cents)) evidencia.start_balance_cents = start_balance_cents
  return Object.keys(evidencia).length ? evidencia : undefined
}

/** JSON do banco não é um tipo TypeScript. Só uma fotografia íntegra pode
 * sustentar o estado "confere"; legado ou versão desconhecida fica ausente. */
export function lerConferenciaSalva(valor: unknown): ConferenciaSalva | null {
  if (!objeto(valor) || valor.versao !== 1 || !inteiro(valor.contagem) || valor.contagem < 0
    || (valor.status !== 'confere' && valor.status !== 'sem-gabarito')
    || !Array.isArray(valor.comparacoes)) return null

  const comparacoes: ComparacaoGabarito[] = []
  const criterios = new Set<string>()
  for (const c of valor.comparacoes as unknown[]) {
    if (!objeto(c) || (c.criterio !== 'entradas' && c.criterio !== 'saidas'
      && c.criterio !== 'variacao-saldo' && c.criterio !== 'total-fatura')
      || criterios.has(c.criterio) || !inteiro(c.gabaritoCents) || !inteiro(c.extraidoCents)
      || !inteiro(c.diferencaCents) || c.extraidoCents - c.gabaritoCents !== c.diferencaCents
      || c.diferencaCents !== 0) return null
    criterios.add(c.criterio)
    comparacoes.push({ criterio: c.criterio, gabaritoCents: c.gabaritoCents,
      extraidoCents: c.extraidoCents, diferencaCents: c.diferencaCents })
  }
  if ((valor.status === 'confere') !== (comparacoes.length > 0)) return null
  const evidencia = lerEvidenciaDocumento(valor.evidencia)
  if (evidencia?.fechamento_conferido && !criterios.has('total-fatura')) {
    delete evidencia.fechamento_conferido
  }
  return {
    versao: 1, status: valor.status, contagem: valor.contagem, comparacoes,
    ...(valor.formato === 'ofx' && { formato: valor.formato }),
    ...(evidencia && { evidencia }),
  }
}
