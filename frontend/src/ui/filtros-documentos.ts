import { BANCOS } from '../domain/banks'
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

export function bancoDoDocumento(documento: DocumentoSalvo): string {
  return Object.hasOwn(BANCOS, documento.bank) ? documento.bank : 'desconhecido'
}

export function correspondeAosFiltros(documento: DocumentoSalvo, filtros?: FiltrosDocumentos): boolean {
  return (!filtros?.banco || filtros.banco === bancoDoDocumento(documento))
    && (!filtros?.tipo || filtros.tipo === documento.doc_type)
    && (!filtros?.conferencia || filtros.conferencia === estadoConferenciaSalva(documento.conferencia))
}
