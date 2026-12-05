import { mesclarRegras } from './aprendizado'
import { casaRegra, categoriaDe, REGRAS_GLOBAIS, type Regra } from './regras'
import type { RawTransaction } from '../parsers/types'

export type TransacaoDaRegra = {
  id: string
  description: string
  bank: string
  date: string
  kind: string
  amount_cents: number
  category_slug: string | null
  categoria_manual: boolean
}

export function previaDaRegra(regra: Regra, regras: Regra[], transacoes: TransacaoDaRegra[]) {
  const anteriores = mesclarRegras(regras, REGRAS_GLOBAIS)
  const novas = mesclarRegras([regra, ...regras], REGRAS_GLOBAIS)
  const afetadas: TransacaoDaRegra[] = []
  const preservadas: TransacaoDaRegra[] = []
  for (const tx of transacoes) {
    const linha: RawTransaction = {
      description: tx.description, amountCents: tx.amount_cents,
      kind: tx.kind === 'income' ? 'entrada' : tx.kind === 'card_payment' ? 'pagamento' : 'compra',
      date: new Date(`${tx.date}T12:00:00`), installment: null, card: null, fx: null, raw: '',
    }
    const contexto = { bank: tx.bank }
    const atual = tx.category_slug ?? 'outros'
    if (atual === regra.categoria || !casaRegra(regra, tx.description, {
      ...contexto, amountCents: tx.amount_cents, categoriaBase: categoriaDe(linha, REGRAS_GLOBAIS, contexto),
    })) continue
    if (categoriaDe(linha, novas, contexto) !== regra.categoria) continue
    if (tx.categoria_manual || categoriaDe(linha, anteriores, contexto) !== atual) preservadas.push(tx)
    else afetadas.push(tx)
  }
  return { afetadas, preservadas }
}
