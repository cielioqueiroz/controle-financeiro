import { normalizar } from '../consulta'

export type TxQuitacaoParcial = {
  date: string
  description: string
  amount_cents: number
  kind: string
  doc_type: string
  document_id: string
  vinculo_document_id?: string | null
}

export type DocParaQuitacao = {
  id: string
  bank: string
  account_id: string | null
  doc_type: string
  /** Na fatura, o vencimento. No extrato, o fim do período. */
  period_end: string | null
  /** O "Total a pagar" da fatura. */
  declared_total: number | null
}

export type FaturaPagaAMenor = {
  faturaId: string
  bank: string
  vencimento: string
  competencia: string
  totalCents: number
  pagoCents: number
  restanteCents: number
  /** De onde veio o pagamento: o registro na fatura seguinte do mesmo
   *  cartão, ou a saída no extrato. */
  fonte: 'fatura' | 'extrato'
}

/** A janela em volta do vencimento é assimétrica. Depois dele, os mesmos
 *  sete dias da 0009. Antes, quinze: pagar adiantado, entre o fechamento e o
 *  vencimento, é comum, e um pagamento adiantado que ficasse de fora faria
 *  o que veio depois parecer o pagamento inteiro. */
const DIAS_ANTES = 15
const DIAS_DEPOIS = 7

function diasAte(de: string, ate: string): number {
  const ms = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)))
  return Math.round((ms(ate) - ms(de)) / 86_400_000)
}

function naJanela(data: string, vencimento: string): boolean {
  const antes = diasAte(data, vencimento)
  return antes <= DIAS_ANTES && antes >= -DIAS_DEPOIS
}

const NOMES_DO_EMISSOR = [
  ['nubank', /\b(?:nubank|nu pagamentos)\b/],
  ['bradesco', /\bbradesco\b/],
  ['bb', /\bbanco do brasil\b/],
  ['sicredi', /\bsicredi\b/],
  ['sicoob', /\bsicoob\b/],
  ['mercadopago', /\bmercado ?pago\b/],
  ['caixa', /\b(?:caixa economica|(?:fatura|cartao) caixa)\b/],
] as const

/** Prefere o pagamento que a fatura seguinte do mesmo cartão registra.
 * No extrato, a descrição precisa identificar um único emissor e o
 * vencimento precisa distinguir uma única fatura desse emissor. O banco
 * da conta que fez a saída não diz quem recebeu o pagamento. */
export function faturasPagasAMenor(txs: TxQuitacaoParcial[], docs: DocParaQuitacao[]): FaturaPagaAMenor[] {
  const porId = new Map(docs.map((d) => [d.id, d]))
  const quitadas = new Set(
    txs.filter((t) => t.kind === 'card_payment' && t.vinculo_document_id).map((t) => t.vinculo_document_id),
  )
  const emAberto = docs.filter(
    (d): d is DocParaQuitacao & { period_end: string; declared_total: number } =>
      d.doc_type === 'fatura' && d.period_end !== null && d.declared_total !== null && d.declared_total > 0
      && !quitadas.has(d.id),
  )
  const pagamentos = txs.filter((t) => t.kind === 'card_payment')
  const doExtrato = pagamentos.flatMap((tx) => {
    if (tx.doc_type !== 'extrato' || tx.vinculo_document_id) return []
    const descricao = normalizar(tx.description)
    const emissores = NOMES_DO_EMISSOR.filter(([, nome]) => nome.test(descricao))
    return emissores.length === 1 ? [{ tx, emissor: emissores[0][0] }] : []
  })

  const achados: FaturaPagaAMenor[] = []
  for (const f of emAberto) {
    const vencimento = f.period_end
    const seguinte = f.account_id === null ? undefined : docs
      .filter((doc) => doc.doc_type === 'fatura' && doc.account_id === f.account_id
        && doc.period_end && doc.period_end > vencimento)
      .sort((a, b) => (a.period_end ?? '').localeCompare(b.period_end ?? ''))[0]
    const naSeguinte = seguinte ? pagamentos.filter((tx) => tx.document_id === seguinte.id
      && tx.doc_type === 'fatura' && naJanela(tx.date, vencimento)) : []
    const fonte = naSeguinte.length > 0 ? 'fatura' : 'extrato'
    const pagos = fonte === 'fatura' ? naSeguinte : doExtrato
      .filter(({ tx, emissor }) => emissor === f.bank && naJanela(tx.date, vencimento)
        && (porId.get(tx.document_id)?.period_end ?? '') >= vencimento
        && emAberto.filter((g) => g.bank === emissor && naJanela(tx.date, g.period_end)).length === 1)
      .map(({ tx }) => tx)

    const pagoCents = pagos.reduce((a, t) => a + Math.abs(t.amount_cents), 0)
    if (pagoCents === 0 || pagoCents >= f.declared_total) continue
    achados.push({
      faturaId: f.id,
      bank: f.bank,
      vencimento,
      competencia: vencimento.slice(0, 7),
      totalCents: f.declared_total,
      pagoCents,
      restanteCents: f.declared_total - pagoCents,
      fonte,
    })
  }
  return achados.sort((a, b) => b.vencimento.localeCompare(a.vencimento))
}
