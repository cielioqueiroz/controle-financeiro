import type { ParseResult, RawTransaction } from '../parsers/types'
import type { DocKind } from '../pdf/detect'
import { normalizeMerchant } from '../normalize/merchant'
import { isoLocal } from '../normalize/date'

/** SHA-256 em hex. Usa Web Crypto (disponível no navegador e no Node 20+). */
export async function sha256(data: ArrayBuffer | string): Promise<string> {
  const buffer =
    typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data)
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/** Hash do arquivo inteiro. Barra reimportação do mesmo PDF, de graça e
 *  sem falso positivo (ver spec, "Duplicatas / Documento"). */
export function hashDocumento(bytes: ArrayBuffer): Promise<string> {
  return sha256(bytes)
}

/**
 * Identidade do conteúdo financeiro do Documento. O PDF exportado de novo
 * pode mudar metadados, IDs internos e a ordem dos objetos sem mudar o que o
 * banco declarou. Esses detalhes não podem fazer o mesmo Documento parecer
 * novo; por isso a impressão usa somente o resultado estruturado do parser.
 */
export function hashConteudoDocumento(result: ParseResult, kind: DocKind): Promise<string> {
  const conteudo = conteudoDoDocumento(result, kind, false)
  return sha256(JSON.stringify({
    versao: 2,
    ...conteudo,
    forward: { ...result.forward, nextCloseDate: result.forward.nextCloseDate && isoLocal(result.forward.nextCloseDate) },
  }))
}

export async function hashesLegadosDoDocumento(result: ParseResult, kind: DocKind): Promise<string[]> {
  const { transactions, ...conteudo } = conteudoDoDocumento(result, kind, true)
  const fechamento = result.forward.nextCloseDate
  // A versão anterior convertia o fechamento inteiro para UTC. As variantes
  // recuperam hashes com o mesmo dia civil, inclusive Brasil com horário de
  // verão e importações em UTC. Datas legadas deslocadas não provam igualdade.
  const dia = fechamento && isoLocal(fechamento)
  const horarios = dia ? new Set([
    dia + 'T03:00:00.000Z',
    dia + 'T02:00:00.000Z',
    dia + 'T00:00:00.000Z',
    ...(fechamento && fechamento.toISOString().startsWith(dia) ? [fechamento.toISOString()] : []),
  ]) : [null]
  return Promise.all([...horarios].map((nextCloseDate) => sha256(JSON.stringify({
    ...conteudo,
    forward: { ...result.forward, nextCloseDate },
    transactions,
  }))))
}

function conteudoDoDocumento(result: ParseResult, kind: DocKind, legado: boolean) {
  const transacoes = result.transactions
    .map((tx) => ({
      date: isoLocal(tx.date),
      description: textoEstavel(tx.description),
      amountCents: tx.amountCents,
      installment: tx.installment,
      fx: tx.fx,
    }))
    .map((transacao) => ({ transacao, chave: JSON.stringify(transacao) }))
    .sort((a, b) => {
      if (legado) return a.chave.localeCompare(b.chave)
      if (a.chave === b.chave) return 0
      return a.chave < b.chave ? -1 : 1
    })

  return {
    bank: kind.bank,
    docType: kind.docType,
    period: result.period ? { start: isoLocal(result.period.start), end: isoLocal(result.period.end) } : null,
    account: {
      type: result.account.type,
      last4: result.account.last4,
      agency: result.account.agency,
      number: result.account.number,
    },
    declaredTotal: result.declaredTotal,
    declaredIncome: result.declaredIncome,
    declaredExpense: result.declaredExpense,
    // O parser antigo do Nubank serializava abertura desconhecida como zero.
    balance: legado && result.account.bank === 'nubank' && result.balance?.initial === null
      ? { initial: 0, final: result.balance.final } : result.balance ?? null,
    transactions: transacoes.map(({ transacao }) => transacao),
  }
}

const textoEstavel = (text: string): string => text.trim().replace(/\s+/g, ' ')

/** Identidade usada nas importações antigas e nas transações sem parcela. */
export function chaveTransacaoLegada(tx: RawTransaction, accountKey: string): string {
  const dia = isoLocal(tx.date)
  const merchant = normalizeMerchant(tx.description)
  return `${accountKey}|${dia}|${tx.amountCents}|${merchant}`
}


/** A data original da compra pode se repetir nas próximas faturas.
 *  O número da parcela distingue cobranças que repetem data e valor. */
export function chaveTransacao(tx: RawTransaction, accountKey: string): string {
  const base = chaveTransacaoLegada(tx, accountKey)
  if (!tx.installment) return base
  return JSON.stringify([base, tx.installment.current, tx.installment.total])
}
