import type { Dicionario } from '../i18n/dicionarios/pt'

export type ItemDaImportacao = {
  nome: string
  estado: 'salvo' | 'existente' | 'ignorado' | 'falhou' | 'pendente'
  documentoId?: string
  competencia?: string
  motivo?: keyof Dicionario
}
