import { codigoDoBanco } from '../domain/banks'
import type { Bank } from '../domain/pdf/detect'

export type AlvoDaCobertura = {
  banco: Bank
  tipo: 'extrato' | 'fatura'
  competencia: string
  conta: number | null
}

export function lerAlvoDaCobertura(params: URLSearchParams): AlvoDaCobertura | null {
  const banco = codigoDoBanco(params.get('cobertura') ?? '')
  const tipo = params.get('tipo')
  const competencia = params.get('competencia')
  const conta = Number(params.get('conta'))
  if (banco === 'desconhecido' || (tipo !== 'extrato' && tipo !== 'fatura')
    || !competencia || !/^\d{4}-(0[1-9]|1[0-2])$/.test(competencia)) return null
  return { banco, tipo, competencia, conta: Number.isSafeInteger(conta) && conta > 0 ? conta : null }
}

export function importarPelaCobertura({ banco, tipo, competencia, conta }: AlvoDaCobertura, revisar?: string, fechamento = false) {
  const params = new URLSearchParams({ cobertura: banco, tipo, competencia })
  if (conta !== null) params.set('conta', String(conta))
  if (revisar) params.set('revisar', revisar)
  if (fechamento) params.set('fechamento', '1')
  return `/importar?${params}`
}

export function voltarParaCobertura({ banco, competencia }: AlvoDaCobertura) {
  return `/faturas?${new URLSearchParams({ competencia, bancoAberto: banco })}`
}

export function enderecoDoFechamento(competencia: string) {
  return '/faturas?' + new URLSearchParams({ competencia }) + '#fechamento-do-mes'
}
