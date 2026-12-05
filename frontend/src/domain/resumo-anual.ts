import { composicaoDoNumero, type TxAgrupavel } from './agrupar'
import { competenciasEntre, coberturaDaCompetencia, type DocParaCobertura } from './cobertura'
import { provasDaTransacao } from './provas-documentos'

type Documento = DocParaCobertura & {
  id: string
  conferencia?: { status: 'confere' | 'sem-gabarito'; contagem: number } | null
}
type Transacao = TxAgrupavel & Parameters<typeof provasDaTransacao>[0]
type EstadoDoMes = 'ausente' | 'parcial' | 'sem-movimentacao' | 'movimentado'

export function resumirAno<T extends Transacao>(txs: T[], documentos: Documento[], ano: number) {
  const competencias = competenciasEntre(`${ano}-01`, `${ano}-12`)
  const transacoes = txs.filter((tx) => tx.competencia.startsWith(`${ano}-`))
  const fontes = new Map<string, Documento[]>()
  for (const doc of documentos) {
    if (doc.doc_type !== 'extrato' && doc.doc_type !== 'fatura') continue
    const chave = JSON.stringify([doc.bank, doc.doc_type, doc.account_id ?? null])
    const encontrados = fontes.get(chave) ?? []
    encontrados.push(doc)
    fontes.set(chave, encontrados)
  }
  const cobertura = [...fontes.values()].map((docs) => ({
    bank: docs[0].bank, tipo: docs[0].doc_type, conta: docs[0].account_id ?? null,
    meses: competencias.map((competencia) => coberturaDaCompetencia(docs, competencia, `${ano + 1}-01`)),
  })).filter((fonte) => fonte.meses.some((mes) => mes.documentos.length > 0))

  const linhasPorDocumento = new Map<string, T[]>()
  for (const tx of txs) {
    for (const id of new Set(provasDaTransacao(tx))) {
      const linhas = linhasPorDocumento.get(id) ?? []
      linhas.push(tx)
      linhasPorDocumento.set(id, linhas)
    }
  }

  const meses = competencias.map((competencia, i) => {
    const movimento = transacoes.filter((tx) => tx.competencia === competencia)
    const docsDoMes = cobertura.flatMap((fonte) => fonte.meses[i].documentos)
    const provasDoMes = docsDoMes.map((doc) => doc.id)
    const integral = cobertura.length > 0 && cobertura.every((fonte) => fonte.meses[i].documentos.length > 0
      && (fonte.tipo === 'fatura' || fonte.meses[i].dias === 'integral'))
    const ausenciaComprovada = integral && docsDoMes.every((doc) => {
      const linhas = linhasPorDocumento.get(doc.id) ?? []
      return doc.conferencia?.status === 'confere' && doc.conferencia.contagem === linhas.length
        && (doc.doc_type === 'fatura' ? linhas.length === 0 : linhas.every((tx) => !tx.date.startsWith(competencia)))
    })
    const estado: EstadoDoMes = movimento.length ? 'movimentado' : ausenciaComprovada ? 'sem-movimentacao'
      : provasDoMes.length ? 'parcial' : 'ausente'
    const comprovantes = [...new Set([...provasDoMes, ...movimento.flatMap(provasDaTransacao)])]
    return {
      competencia, estado, comprovantes, coberturaIntegral: integral,
      resultadoCents: movimento.length || ausenciaComprovada ? composicaoDoNumero(movimento, 'resultado').totalCents : null,
    }
  })

  const gastos = composicaoDoNumero(transacoes, 'gasto')
  const porCategoria = new Map<string, { slug: string; totalCents: number; comprovantes: Set<string> }>()
  for (const tx of gastos.itens) {
    const slug = tx.category_slug ?? 'outros'
    const linha = porCategoria.get(slug) ?? { slug, totalCents: 0, comprovantes: new Set<string>() }
    linha.totalCents += gastos.contribuicao(tx)
    for (const id of provasDaTransacao(tx)) linha.comprovantes.add(id)
    porCategoria.set(slug, linha)
  }
  const categorias = [...porCategoria.values()]
    .sort((a, b) => b.totalCents - a.totalCents || a.slug.localeCompare(b.slug))
    .map((categoria) => ({ ...categoria, comprovantes: [...categoria.comprovantes] }))
  const documentados = meses.filter((mes) => mes.estado !== 'ausente')
  const intervalo = documentados.length
    ? { inicio: documentados[0].competencia, fim: documentados[documentados.length - 1].competencia }
    : null
  return { meses, cobertura, categorias, intervalo }
}
