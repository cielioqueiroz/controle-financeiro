export type SaldoConta = {
  documentId?: string
  accountId: string | null
  bank: string
  balanceCents: number
  date: string
}

export type DocParaSaldo = {
  id?: string
  bank: string
  account_id: string | null
  doc_type: string
  period_start?: string | null
  period_end: string | null
  end_balance_cents: number | null
  start_balance_cents?: number | null
  coverage_start?: string | null
  coverage_end?: string | null
  fechamento_conferido?: boolean
  declared_total?: number | null
}

/** Saldo atual por conta: para cada conta com ao menos um extrato que traga
 *  saldo, vence o extrato de maior `period_end`. Fatura e documento sem saldo
 *  (ou sem data) são ignorados. Puro — testável sem banco. */
export function saldosPorConta(docs: DocParaSaldo[]): SaldoConta[] {
  const porConta = new Map<string, SaldoConta & { _pe: string }>()
  for (const d of docs) {
    if (d.doc_type !== 'extrato') continue
    if (d.end_balance_cents == null || d.period_end == null) continue
    // Sem account_id (documento antigo), agrupa por banco para não colidir.
    const chave = d.account_id ?? `${d.bank}:sem-conta`
    const atual = porConta.get(chave)
    if (!atual || d.period_end > atual._pe) {
      porConta.set(chave, {
        documentId: d.id,
        accountId: d.account_id,
        bank: d.bank,
        balanceCents: d.end_balance_cents,
        date: d.period_end,
        _pe: d.period_end,
      })
    }
  }
  return [...porConta.values()].map(({ _pe, ...s }) => s)
}

export function resumirSaldos(saldos: SaldoConta[]) {
  return {
    totalCents: saldos.length ? saldos.reduce((total, conta) => total + conta.balanceCents, 0) : null,
    datasDiferentes: new Set(saldos.map((conta) => conta.date)).size > 1,
  }
}
