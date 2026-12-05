import type { Regra } from '../domain/categorize/regras'
import type { TransacaoDaRegra } from '../domain/categorize/previa-regra'
import { obterNeon } from '../lib/neon'

export type RecorteParaRegra = { versao: string; transacoes: TransacaoDaRegra[]; regras: Regra[] }

function recorteDe(data: unknown): RecorteParaRegra {
  if (!data || typeof data !== 'object') throw new Error('Prévia de regra indisponível')
  const recorte = data as Partial<RecorteParaRegra>
  if (typeof recorte.versao !== 'string' || !Array.isArray(recorte.transacoes) || !Array.isArray(recorte.regras)) {
    throw new Error('Prévia de regra incompleta')
  }
  return { versao: recorte.versao, transacoes: recorte.transacoes, regras: recorte.regras }
}

export async function carregarRecorteParaRegra(): Promise<RecorteParaRegra> {
  const neon = await obterNeon()
  if (!neon) throw new Error('Persistência indisponível')
  const { data, error } = await neon.rpc('recorte_para_regra')
  if (error) throw error
  return recorteDe(data)
}

export async function aplicarRegraAoHistorico(regra: Regra, versao: string, ids: string[]): Promise<RecorteParaRegra | null> {
  const neon = await obterNeon()
  if (!neon) throw new Error('Persistência indisponível')
  const { data, error } = await neon.rpc('aplicar_regra_ao_historico', {
    p_regra: { padrao: regra.padrao, categoria: regra.categoria, match_type: regra.tipo, prioridade: regra.prioridade },
    p_versao: versao,
    p_ids: ids,
  })
  if (error) throw error
  if (data?.mudou === true) return recorteDe(data.recorte)
  if (data?.mudou === false && data.total === ids.length) return null
  throw new Error('Aplicação de regra sem confirmação')
}
