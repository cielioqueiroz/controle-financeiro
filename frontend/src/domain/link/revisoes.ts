export type TipoRevisao = 'transferencia' | 'quitacao' | 'estorno'
export type CandidatoDeRevisao = { tipo: TipoRevisao; origem: string; destino: string; cabe: boolean }
export type EscolhaDeRevisao = {
  id: string
  tipo: TipoRevisao
  origem: string
  contraparte: string | null
  prova_origem: string
  prova_destino: string
  competencia: string
  sustentada: boolean
}

type Transacao = { id: string; amount_cents: number; kind: string; competencia: string }

export function efeitoDoVinculo(transacoes: Transacao[]) {
  const porCompetencia = new Map<string, number>()
  for (const tx of transacoes) {
    if (tx.kind !== 'expense' && tx.kind !== 'income') continue
    const efeito = tx.kind === 'income' ? -Math.abs(tx.amount_cents) : tx.amount_cents
    porCompetencia.set(tx.competencia, (porCompetencia.get(tx.competencia) ?? 0) + efeito)
  }
  return [...porCompetencia]
}

export function resumoDosEstornos(compra: Transacao, creditos: Transacao[]) {
  const unicos = [...new Map(creditos.map((tx) => [tx.id, tx])).values()]
  const devolvidoCents = unicos.reduce((soma, tx) => soma - tx.amount_cents, 0)
  return { cobradoCents: compra.amount_cents, devolvidoCents, liquidoCents: compra.amount_cents - devolvidoCents }
}
