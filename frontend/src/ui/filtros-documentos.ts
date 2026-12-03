import { BANCOS, codigoDoBanco } from '../domain/banks'
import type { DocumentoSalvo } from '../aplicacao/consultas/documentos'
import { estadoConferenciaSalva, type EstadoConferenciaSalva } from '../domain/validate/conferencia-salva'

export const rotulosConferenciaSalva = {
  confere: 'carimbo.confere',
  parcial: 'docs.conferenciaParcial',
  'sem-gabarito': 'carimbo.semGabarito',
  'sem-registro': 'docs.conferenciaSemRegistro',
} as const satisfies Record<EstadoConferenciaSalva, string>

const rotulosTipo = { fatura: 'doc.fatura', extrato: 'doc.extrato' } as const

export const camposFiltroDocumentos = {
  banco: { parametro: 'docBanco', rotulo: 'docs.filtroBanco', todos: 'docs.todosBancos', opcoes: BANCOS },
  tipo: { parametro: 'docTipo', rotulo: 'docs.filtroTipo', todos: 'docs.todosTipos', opcoes: rotulosTipo },
  conferencia: { parametro: 'docConferencia', rotulo: 'docs.filtroConferencia', todos: 'docs.todasConferencias', opcoes: rotulosConferenciaSalva },
} as const

export type CampoFiltroDocumentos = keyof typeof camposFiltroDocumentos
export const chavesFiltroDocumentos = Object.keys(camposFiltroDocumentos) as CampoFiltroDocumentos[]
export type FiltrosDocumentos = Partial<Record<CampoFiltroDocumentos, string>>

export function lerFiltrosDocumentos(params: URLSearchParams): FiltrosDocumentos {
  const valores: FiltrosDocumentos = {}
  for (const campo of chavesFiltroDocumentos) {
    const { parametro, opcoes } = camposFiltroDocumentos[campo]
    const valor = params.get(parametro)
    if (valor && Object.hasOwn(opcoes, valor)) valores[campo] = valor
  }
  return valores
}

export function aplicarFiltrosDocumentos(params: URLSearchParams, mudanca: FiltrosDocumentos | null) {
  for (const campo of chavesFiltroDocumentos) {
    if (mudanca !== null && !(campo in mudanca)) continue
    const { parametro } = camposFiltroDocumentos[campo]
    const valor = mudanca?.[campo]
    if (valor) params.set(parametro, valor)
    else params.delete(parametro)
  }
}

export function correspondeAosFiltros(documento: DocumentoSalvo, filtros?: FiltrosDocumentos): boolean {
  return (!filtros?.banco || filtros.banco === codigoDoBanco(documento.bank))
    && (!filtros?.tipo || filtros.tipo === documento.doc_type)
    && (!filtros?.conferencia || filtros.conferencia === estadoConferenciaSalva(documento.conferencia))
}
