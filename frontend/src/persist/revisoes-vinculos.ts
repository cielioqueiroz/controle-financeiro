import type { CandidatoDeRevisao, EscolhaDeRevisao, TipoRevisao } from '../domain/link/revisoes'
import { obterNeon } from '../lib/neon'

export type RevisoesVinculosLidas = { candidatos: CandidatoDeRevisao[]; escolhas: EscolhaDeRevisao[] }

export async function lerRevisoesVinculos(competencia: string | null, transacao: string | null): Promise<RevisoesVinculosLidas> {
  const neon = await obterNeon()
  if (!neon) return { candidatos: [], escolhas: [] }
  const { data, error } = await neon.rpc('ler_revisoes_vinculos', { p_competencia: competencia, p_transacao: transacao })
  if (error) throw error
  if (!Array.isArray(data?.candidatos) || !Array.isArray(data?.escolhas)) throw new Error('Revisões indisponíveis')
  return { candidatos: data.candidatos, escolhas: data.escolhas }
}

export async function confirmarRevisaoVinculo(tipo: TipoRevisao, origem: string, destino: string): Promise<void> {
  const neon = await obterNeon()
  if (!neon) throw new Error('Persistência indisponível')
  const { data, error } = await neon.rpc('confirmar_revisao_vinculo', { p_tipo: tipo, p_origem: origem, p_destino: destino })
  if (error) throw error
  if (typeof data !== 'string') throw new Error('Vínculo sem confirmação')
}

export async function desfazerRevisaoVinculo(id: string): Promise<void> {
  const neon = await obterNeon()
  if (!neon) throw new Error('Persistência indisponível')
  const { error } = await neon.rpc('desfazer_revisao_vinculo', { p_id: id })
  if (error) throw error
}
