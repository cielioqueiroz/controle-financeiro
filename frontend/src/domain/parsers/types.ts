import type { Installment } from '../normalize/installment'
import type { Bank } from '../pdf/detect'

/** Natureza da linha dentro do documento. Distingue o que é gasto real
 *  do que é encargo ou quitação — sem isso os totais mentem. */
export type RawKind =
  /** Compra no cartão ou débito em conta. Com valor negativo é estorno de
   *  fatura: a compra voltando, que abate o gasto — nunca `entrada`. */
  | 'compra'
  /** IOF, anuidade, juros: gasto cuja contraparte é o próprio banco. É gasto
   *  seu — compõe o "Total a pagar" e cai na categoria `taxas`. Separado de
   *  'compra' porque não é consumo, não porque não conte. */
  | 'encargo'
  /** Pagamento de fatura, quitação. Não é despesa nova. */
  | 'pagamento'
  /** Entrada: PIX recebido, rendimento, devolução creditada na conta. */
  | 'entrada'

export type Fx = {
  currency: string
  /** Valor na moeda original, em centavos dessa moeda. */
  amount: number
  /** Cotação usada, em centavos de real por unidade da moeda. */
  rate: number
}

export type RawTransaction = {
  date: Date
  /** Descrição original do banco. Imutável — o `label` do usuário vive
   *  noutro campo. Ver spec, seção "Modelo de dados". */
  description: string
  /** Centavos. Positivo = saiu dinheiro; negativo = entrou. */
  amountCents: number
  installment: Installment | null
  /** Últimos 4 dígitos do cartão, quando a linha traz. */
  card: string | null
  fx: Fx | null
  kind: RawKind
  /** Linha original, para auditoria contra o PDF. */
  raw: string
}

export type AccountHint = {
  bank: Bank
  type: 'checking' | 'credit_card'
  last4: string | null
  agency: string | null
  number: string | null
  holderName: string | null
}

/** Campos prospectivos declarados pela fatura. Alimentam a projeção de
 *  compromisso futuro (fatia 3). Ver spec, seção "Compromisso futuro". */
export type Forward = {
  nextCloseDate: Date | null
  nextInvoiceBalance: number | null
  totalOpenBalance: number | null
  futureInstallmentsTotal: number | null
}

/** Interface comum a todos os parsers. Permite adicionar banco sem
 *  tocar em nada a jusante. */
export type ParseResult = {
  formato?: 'ofx'
  transactions: RawTransaction[]
  /** Gabarito de FATURA: o "Total a pagar" declarado. Null em extrato e
   *  no parser genérico. Ver spec, "Validação". */
  declaredTotal: number | null
  /** Subtotal de compras declarado à parte no resumo da fatura. */
  declaredPurchasesTotal?: number | null
  /** Gabaritos de EXTRATO: total de entradas e de saídas declarados
   *  (magnitude, centavos). O extrato não tem um "total" único — tem os
   *  dois fluxos. Null em fatura. */
  declaredIncome: number | null
  declaredExpense: number | null
  /** Gabarito alternativo de EXTRATO por SALDO: quando o banco não declara
   *  totais de entradas/saídas (ex.: Banco do Brasil), a conferência sai da
   *  progressão saldoInicial→saldoFinal. Centavos, com sinal (credor > 0,
   *  devedor < 0). A abertura pode ser desconhecida quando só há saldo final. */
  balance?: { initial: number | null; final: number } | null
  period: { start: Date; end: Date } | null
  /** A cobertura declarada é distinta da data usada na competência. */
  declaredCoverage?: { start: Date; end: Date } | null
  /** Substitui balance.initial quando o parser usa saldo inferido na conferência. */
  declaredOpeningBalance?: number | null
  account: AccountHint
  forward: Forward
}
