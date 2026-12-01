import { obterNeon } from '../lib/neon'
import type { Regra } from '../domain/categorize/regras'
import type { ParseResult } from '../domain/parsers/types'
import type { DocKind } from '../domain/pdf/detect'
import { validar } from '../domain/validate/checksum'
import { lerEvidenciaDocumento, type ConferenciaSalva, type EvidenciaDocumento } from '../domain/validate/conferencia-salva'
import { prepararDocumento } from './salvar'

const MOTIVOS = [
  'documento-nao-encontrado',
  'pdf-diferente',
  'conta-diferente',
  'conferencia-insuficiente',
  'correspondencia-ambigua',
  'transacao-compartilhada',
  'documento-equivalente',
  'previa-desatualizada',
  'sem-mudancas',
] as const

type Motivo = typeof MOTIVOS[number]
type Indisponivel = { status: 'indisponivel'; motivo: Motivo }

export type EstadoDocumentoRevisao = {
  periodoInicio: string | null
  periodoFim: string | null
  saldoFinalCents: number | null
  transacoes: number
  evidencia?: EvidenciaDocumento
  proximoFechamento?: string
  statusConferencia?: ConferenciaSalva['status']
}

type Mudanca = {
  tipo: 'data' | 'incluida' | 'associada'
  dataAnterior: string | null
  data: string
  descricao: string
  valorCents: number
}

type Contagens = {
  documentId: string
  datasCorrigidas: number
  transacoesIncluidas: number
  transacoesAssociadas: number
}

type PreviaRecebida = Contagens & {
  status: 'previa'
  revisao: string
  antes: EstadoDocumentoRevisao
  depois: EstadoDocumentoRevisao
  evidenciaAtualizada: boolean
  mudancas: Mudanca[]
}

type ResultadoConfirmar = Indisponivel | (Contagens & { status: 'revisado' })
export type ResultadoPrepararRevisao = Indisponivel | (Omit<PreviaRecebida, 'revisao'> & {
  confirmar: () => Promise<ResultadoConfirmar>
})

export async function prepararRevisaoDocumento(
  result: ParseResult,
  kind: DocKind,
  bytes: ArrayBuffer,
  nome: string,
  regras: Regra[],
  documentoEsperado: string | null = null,
): Promise<ResultadoPrepararRevisao> {
  if (result.formato === 'ofx' || validar(result).status !== 'confere') {
    return { status: 'indisponivel', motivo: 'conferencia-insuficiente' }
  }
  const neon = await obterNeon()
  if (!neon) throw new Error('Sem conexão.')
  const documento = await prepararDocumento(neon, result, kind, bytes, nome, regras)
  const solicitar = async (p_revisao: string | null) => {
    const { data, error } = p_revisao === null
      ? await neon.rpc('prever_revisao_documento', { ...documento, p_documento_esperado: documentoEsperado })
      : await neon.rpc('revisar_documento_atomico', { ...documento, p_revisao })
    if (error) {
      if (error.code === 'PGRST202' || error.code === '42883') throw new Error('Gravação atômica indisponível')
      throw new Error(error.message)
    }
    return lerResultadoRevisao(data)
  }
  const previa = await solicitar(null)
  if (previa.status === 'indisponivel') return previa
  if (previa.status !== 'previa') throw new Error('Resposta de revisão incompleta')
  if (documentoEsperado !== null && previa.documentId !== documentoEsperado) {
    return { status: 'indisponivel', motivo: 'pdf-diferente' }
  }
  const { revisao, ...detalhes } = previa
  return {
    ...detalhes,
    confirmar: async () => {
      const resultado = await solicitar(revisao)
      if (resultado.status === 'previa') throw new Error('Resposta de revisão incompleta')
      return resultado
    },
  }
}

const inteiro = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v)
const quantidade = (v: unknown): v is number => inteiro(v) && v >= 0
const objeto = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const dataIso = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v

function lerEstado(valor: unknown): EstadoDocumentoRevisao | null {
  if (!objeto(valor)) return null
  const { periodoInicio, periodoFim, saldoFinalCents, transacoes, proximoFechamento, statusConferencia } = valor
  if (!(periodoInicio === null || dataIso(periodoInicio)) || !(periodoFim === null || dataIso(periodoFim))
    || !(saldoFinalCents === null || inteiro(saldoFinalCents)) || !quantidade(transacoes)) return null
  const evidencia = lerEvidenciaDocumento(valor.evidencia)
  return {
    periodoInicio, periodoFim, saldoFinalCents, transacoes,
    ...(evidencia && { evidencia }),
    ...(dataIso(proximoFechamento) && { proximoFechamento }),
    ...((statusConferencia === 'confere' || statusConferencia === 'sem-gabarito') && { statusConferencia }),
  }
}

function lerMudanca(valor: unknown): Mudanca | null {
  if (!objeto(valor)) return null
  const { tipo, dataAnterior, data, descricao, valorCents } = valor
  if ((tipo !== 'data' && tipo !== 'incluida' && tipo !== 'associada')
    || !(dataAnterior === null || dataIso(dataAnterior)) || !dataIso(data)
    || typeof descricao !== 'string' || !inteiro(valorCents)) return null
  return { tipo, dataAnterior, data, descricao, valorCents }
}

function lerResultadoRevisao(valor: unknown): PreviaRecebida | ResultadoConfirmar {
  if (objeto(valor)) {
    const { status, documentId, datasCorrigidas, transacoesIncluidas, transacoesAssociadas } = valor
    if (status === 'indisponivel') {
      const motivo = MOTIVOS.find((m) => m === valor.motivo)
      if (motivo) return { status, motivo }
    }
    if (typeof documentId === 'string' && documentId && quantidade(datasCorrigidas)
      && quantidade(transacoesIncluidas) && quantidade(transacoesAssociadas)) {
      const contagens = { documentId, datasCorrigidas, transacoesIncluidas, transacoesAssociadas }
      if (status === 'revisado') return { status, ...contagens }
      const { revisao, evidenciaAtualizada } = valor
      const antes = lerEstado(valor.antes)
      const depois = lerEstado(valor.depois)
      if (status === 'previa' && typeof revisao === 'string' && /^[0-9a-f]{64}$/.test(revisao)
        && antes && depois && typeof evidenciaAtualizada === 'boolean' && Array.isArray(valor.mudancas)) {
        const mudancas = valor.mudancas.map(lerMudanca)
        const total = datasCorrigidas + transacoesIncluidas + transacoesAssociadas
        if (mudancas.length === Math.min(total, 100) && mudancas.every((m) => m !== null)) {
          return { status, ...contagens, revisao, antes, depois, evidenciaAtualizada, mudancas }
        }
      }
    }
  }
  throw new Error('Resposta de revisão incompleta')
}
