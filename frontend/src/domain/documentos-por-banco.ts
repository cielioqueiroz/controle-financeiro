import { codigoDoBanco } from './banks'
import { competenciasEntre, coberturaDaCompetencia, intervaloDeclarado, type DocParaCobertura } from './cobertura'
import type { Bank, DocType } from './pdf/detect'

type TipoDocumento = Exclude<DocType, 'desconhecido'>

export type DocumentoDoBanco = DocParaCobertura & {
  declared_total?: number | null
  filename?: string | null
  conferencia?: { formato?: 'ofx' } | null
  imported_at?: string
}

export type DocumentoDaCompetencia<T> = { doc: T; data: string | null; valorCents: number | null }

type ContaDoBanco<T> = {
  conta: string | null
  tipo: TipoDocumento
  cobertura: Omit<ReturnType<typeof coberturaDaCompetencia>, 'documentos'> | null
  documentos: DocumentoDaCompetencia<T>[]
  semCompetencia: T[]
}

export function competenciasDosDocumentos(docs: DocumentoDoBanco[], ate?: string): string[] {
  let primeira = ''
  let ultima = ''
  for (const doc of docs) {
    if (!doc.period_end || (doc.doc_type !== 'extrato' && doc.doc_type !== 'fatura')) continue
    const inicio = doc.doc_type === 'extrato' ? intervaloDeclarado(doc)?.inicio ?? doc.period_end : doc.period_end
    const mes = inicio.slice(0, 7)
    const fim = doc.period_end.slice(0, 7)
    if (!primeira || mes < primeira) primeira = mes
    if (fim > ultima) ultima = fim
  }
  if (!primeira) return []
  return competenciasEntre(primeira, ate && ate > ultima ? ate : ultima)
}

export function documentosPorBanco<T extends DocumentoDoBanco>(docs: T[], competencia: string, hoje: string) {
  const porConta = new Map<string, { banco: Bank; conta: string | null; tipo: TipoDocumento; docs: T[] }>()
  for (const doc of docs) {
    const tipo = doc.doc_type
    if (tipo !== 'fatura' && tipo !== 'extrato') continue
    const banco = codigoDoBanco(doc.bank)
    const conta = doc.account_id ?? null
    const chave = `${banco}|${tipo}|${conta ?? ''}`
    const grupo = porConta.get(chave) ?? { banco, conta, tipo, docs: [] }
    grupo.docs.push(doc)
    porConta.set(chave, grupo)
  }

  const bancos = new Map<Bank, ContaDoBanco<T>[]>()
  for (const { banco, conta, tipo, docs: daConta } of porConta.values()) {
    const datados = daConta.filter((doc) => doc.period_end)
    const semCompetencia = daConta.filter((doc) => !doc.period_end)
    const { documentos, lacunas, ...cobertura } = coberturaDaCompetencia(datados, competencia, hoje)
    const contas = bancos.get(banco) ?? []
    contas.push({
      conta, tipo,
      cobertura: datados.length > 0 ? { ...cobertura, lacunas: semCompetencia.length === 0 ? lacunas : [] } : null,
      documentos: documentos.map((doc) => valorDoDocumento(doc, competencia))
        .sort((a, b) => (b.data ?? '').localeCompare(a.data ?? '')
          || Date.parse(b.doc.imported_at ?? '') - Date.parse(a.doc.imported_at ?? '') || (a.doc.id ?? '').localeCompare(b.doc.id ?? '')),
      semCompetencia,
    })
    bancos.set(banco, contas)
  }
  for (const contas of bancos.values()) {
    contas.sort((a, b) => b.tipo.localeCompare(a.tipo) || (a.conta ?? '').localeCompare(b.conta ?? ''))
  }
  return bancos
}

function valorDoDocumento<T extends DocumentoDoBanco>(doc: T, competencia: string): DocumentoDaCompetencia<T> {
  if (doc.doc_type === 'fatura') return { doc, data: doc.period_end, valorCents: doc.declared_total ?? null }

  const data = intervaloDeclarado(doc)?.fim ?? null
  // Um extrato pode cobrir este mês e fechar no seguinte. Seu saldo pertence ao fechamento.
  const saldoDatado = data && doc.period_end === data && data.startsWith(competencia)
  return { doc, data, valorCents: saldoDatado ? doc.end_balance_cents ?? null : null }
}
