import { conferirSaldosEntreExtratos, type TxDoCaixaSemanal } from './caixa-semanal'
import { intervaloDeclarado } from './cobertura'
import { documentosPorBanco, type DocumentoDoBanco } from './documentos-por-banco'
import { faturasPagasAMenor, type TxQuitacaoParcial } from './link/quitacao-parcial'
import { quitacoesSemFatura } from './link/quitacao-sem-fatura'
import type { Bank } from './pdf/detect'

export type MovimentoDoFechamento = TxDoCaixaSemanal & Omit<TxQuitacaoParcial, 'doc_type'> & {
  doc_type?: string
  competencia?: string
}

type Pendencia =
  | { motivo: 'faltando' | 'saldo-diverge' }
  | { motivo: 'dias-faltando'; dias: { inicio: string; fim: string }[] }
  | { motivo: 'periodo-indefinido' | 'pagamento-parcial' | 'quitacao-sem-vinculo'; documento: DocumentoDoBanco & { id: string } }

export type GrupoDoFechamento = {
  banco: Bank
  conta: string | null
  numeroConta: number | null
  tipo: 'extrato' | 'fatura'
  itens: Pendencia[]
}

export function fecharCompetencia(
  documentos: DocumentoDoBanco[], transacoes: MovimentoDoFechamento[], competencia: string, hoje: string,
) {
  const conferencias = conferirSaldosEntreExtratos(transacoes, documentos, competencia)
  const contasComDiferenca = new Set(conferencias.filter((c) => c.comparacoes.some((p) => p.estado === 'diverge'))
    .map((c) => `${c.bank}:${c.accountId}`))
  const documentosPorId = new Map(documentos.flatMap((d) => d.id ? [[d.id, d] as const] : []))
  const pagamentos = transacoes.filter((tx) => tx.kind === 'card_payment')
    .map((tx) => ({ ...tx, doc_type: tx.doc_type ?? documentosPorId.get(tx.document_id)?.doc_type ?? '' }))
  const parciais = new Set(faturasPagasAMenor(pagamentos, documentos.flatMap((doc) => doc.id ? [{
    ...doc, id: doc.id, account_id: doc.account_id ?? null, declared_total: doc.declared_total ?? null,
  }] : [])).filter((f) => f.competencia === competencia).map((f) => f.faturaId))
  const quitacoesSemVinculo = new Set(pagamentos.filter((p) => (p.competencia ?? documentosPorId.get(p.document_id)?.period_end?.slice(0, 7)
    ?? p.date.slice(0, 7)) === competencia && quitacoesSemFatura([p]).contagem > 0).map((p) => p.document_id))
  const grupos: GrupoDoFechamento[] = []
  let fontesNoMes = 0
  let fontesComCobertura = 0

  for (const [banco, contas] of documentosPorBanco(documentos, competencia, hoje)) {
    const numeros = { extrato: 0, fatura: 0 }
    for (const { conta, tipo, cobertura, documentos: doMes, semCompetencia } of contas) {
      const numeroConta = conta ? ++numeros[tipo] : null
      const itens: Pendencia[] = []
      if (cobertura?.estado === 'importado') {
        fontesNoMes += 1
        if (tipo === 'fatura' || cobertura.dias === 'integral') fontesComCobertura += 1
      }
      if (cobertura?.estado === 'em-curso') fontesNoMes += 1
      if (banco !== 'desconhecido' && semCompetencia.length === 0) {
        if (cobertura?.estado === 'faltando') itens.push({ motivo: 'faltando' })
        if (cobertura?.lacunas.length) itens.push({ motivo: 'dias-faltando', dias: cobertura.lacunas })
      }
      if (tipo === 'extrato' && conta && contasComDiferenca.has(`${banco}:${conta}`)) {
        itens.push({ motivo: 'saldo-diverge' })
      }
      const vistos = new Set<string>()
      for (const d of [...semCompetencia, ...doMes.map(({ doc }) => doc)]) {
        if (!d.id || vistos.has(d.id)) continue
        vistos.add(d.id)
        const documento = { ...d, id: d.id }
        if (!d.period_end || (tipo === 'extrato' && !intervaloDeclarado(d))) {
          itens.push({ motivo: 'periodo-indefinido', documento })
        } else if (parciais.has(d.id)) {
          itens.push({ motivo: 'pagamento-parcial', documento })
        } else if (quitacoesSemVinculo.has(d.id)) {
          itens.push({ motivo: 'quitacao-sem-vinculo', documento })
        }
      }
      if (itens.length) grupos.push({ banco, conta, numeroConta, tipo, itens })
    }
  }

  return {
    grupos, conferencias,
    comBase: fontesNoMes > 0 && fontesNoMes === fontesComCobertura,
    total: grupos.reduce((total, g) => total + g.itens.length, 0),
  }
}
