import { taxasFinanceiras } from './trajetoria'
import { agregar, type Resumo, type TxAgrupavel } from './agrupar'

export type JanelaRelatorio = 3 | 6 | 12
export type ComparacaoRelatorio = 'disponivel' | 'meses-insuficientes' | 'fontes-diferentes'

export type MesRelatorio<T> = {
  competencia: string
  transacoes: T[]
  resumo: Resumo | null
}

export type PeriodoRelatorio<T> = {
  inicio: string
  fim: string
  meses: MesRelatorio<T>[]
  transacoes: T[]
  resumo: Resumo | null
  mesesComDados: number
}

function deslocarCompetencia(competencia: string, deslocamento: number): string {
  const [ano, mes] = competencia.split('-').map(Number)
  const indice = ano * 12 + mes - 1 + deslocamento
  return `${Math.floor(indice / 12)}-${String(((indice % 12) + 12) % 12 + 1).padStart(2, '0')}`
}

function periodo<T extends TxAgrupavel>(
  porCompetencia: Map<string, T[]>, fim: string, janela: JanelaRelatorio,
): PeriodoRelatorio<T> {
  const meses = Array.from({ length: janela }, (_, i) => {
    const competencia = deslocarCompetencia(fim, i - janela + 1)
    const transacoes = porCompetencia.get(competencia) ?? []
    return { competencia, transacoes, resumo: transacoes.length ? agregar(transacoes) : null }
  })
  const transacoes = meses.flatMap((mes) => mes.transacoes)
  return {
    inicio: meses[0].competencia,
    fim,
    meses,
    transacoes,
    resumo: transacoes.length ? agregar(transacoes) : null,
    mesesComDados: meses.filter((mes) => mes.resumo !== null).length,
  }
}

function taxaEconomia(resumo: Resumo | null): number | null {
  if (!resumo || resumo.entradasCents <= 0) return null
  return taxasFinanceiras(resumo.entradasCents, resumo.gastoCents).economiaPct
}

/** Banco e tipo de documento: a fonte de que uma competência depende. */
export type FonteDocumento = { bank: string; docType: string }

export type CompetenciaForaDaJanela = { competencia: string; faltam: FonteDocumento[] }

type OrigemDocumento = { bank?: string; doc_type?: string; account_id?: string | null }
type TxRelatorio = TxAgrupavel & OrigemDocumento

/** Um documento importado, pelo mês em que conta: o do `period_end` — que
 *  na fatura é o vencimento —, a mesma régua da competência da transação. */
export type DocDaJanela = {
  bank: string
  doc_type: string
  account_id?: string | null
  period_end: string | null
}

function chaveFonte({ bank, doc_type, account_id }: OrigemDocumento, porConta: boolean): string | null {
  if (!bank || !doc_type) return null
  return porConta && account_id ? `${bank}|${doc_type}|${account_id}` : `${bank}|${doc_type}`
}

function fontesDaCompetencia(
  transacoes: TxRelatorio[], documentos: DocDaJanela[], competencia: string, porConta = true,
): Set<string> {
  return new Set([
    ...transacoes,
    ...documentos.filter((d) => d.period_end?.slice(0, 7) === competencia),
  ].map((origem) => chaveFonte(origem, porConta)).filter((f): f is string => f !== null))
}

function mesmasFontes(atuais: Set<string>, anteriores: Set<string>): boolean {
  return atuais.size === anteriores.size && [...atuais].every((fonte) => anteriores.has(fonte))
}

export function competenciasComMesmasFontes(
  atual: { competencia: string; transacoes: TxRelatorio[] },
  anterior: { competencia: string; transacoes: TxRelatorio[] },
  documentos: DocDaJanela[],
): boolean {
  return mesmasFontes(
    fontesDaCompetencia(atual.transacoes, documentos, atual.competencia),
    fontesDaCompetencia(anterior.transacoes, documentos, anterior.competencia),
  )
}

function mesmasFontesEmTodosOsMeses(
  [primeiro, ...demais]: MesRelatorio<TxRelatorio>[], documentos: DocDaJanela[],
): boolean {
  const fontes = fontesDaCompetencia(primeiro.transacoes, documentos, primeiro.competencia)
  return demais.every((mes) => mesmasFontes(fontes, fontesDaCompetencia(mes.transacoes, documentos, mes.competencia)))
}

/** As competências do fim do histórico que não podem fechar a janela.
 *
 *  A fatura conta no mês do vencimento (ADR-0001), e a última importada
 *  costuma vencer no mês seguinte ao último extrato. Esse mês tem o gasto do
 *  cartão e não tem as entradas. Se fechasse a janela, a taxa de economia
 *  despencaria sem nada ter mudado.
 *
 *  A régua é o mês imediatamente anterior: falta no último uma fonte que o
 *  anterior tinha, o último sai e o teste se repete um mês antes. Uma conta
 *  encerrada atrasa a janela só até o mês seguinte chegar, porque aí o
 *  anterior também já não a tem. Através de uma lacuna de calendário não há
 *  com que comparar, e nada sai.
 *
 *  A fonte está presente quando há transação dela OU documento dela
 *  importado no mês: o extrato de uma conta parada não tem transação
 *  nenhuma, e em 03/11/2026 isso tirou outubro inteiro da janela. O fim da
 *  janela continua olhando banco e tipo. Uma troca de conta dentro do mesmo
 *  banco invalida a comparação sem tirar os dados do mês do relatório. */
function competenciasForaDaJanela<T extends TxRelatorio>(
  porCompetencia: Map<string, T[]>, ordenadas: string[], documentos: DocDaJanela[],
): CompetenciaForaDaJanela[] {
  const fora: CompetenciaForaDaJanela[] = []
  for (let i = ordenadas.length - 1; i > 0; i--) {
    const competencia = ordenadas[i]
    const anterior = ordenadas[i - 1]
    if (anterior !== deslocarCompetencia(competencia, -1)) break
    const presentes = fontesDaCompetencia(porCompetencia.get(competencia) ?? [], documentos, competencia, false)
    const faltam = [...fontesDaCompetencia(porCompetencia.get(anterior) ?? [], documentos, anterior, false)].filter((f) => !presentes.has(f)).sort()
    if (faltam.length === 0) break
    fora.push({
      competencia,
      faltam: faltam.map((f) => {
        const [bank, docType] = f.split('|')
        return { bank, docType }
      }),
    })
  }
  return fora
}

/** Presença de transações permite comparar durações iguais, mas não prova
 * que todos os documentos de cada conta foram importados. O que o histórico
 * consegue provar — a fonte que sumiu no último mês — fica fora da janela e
 * volta em `foraDaJanela`, para a tela dizer o que falta importar. */
export function analisarRelatorio<T extends TxRelatorio>(historico: T[], janela: JanelaRelatorio, documentos: DocDaJanela[] = []) {
  if (historico.length === 0) return null
  const porCompetencia = new Map<string, T[]>()
  for (const tx of historico) {
    const transacoes = porCompetencia.get(tx.competencia) ?? []
    transacoes.push(tx)
    porCompetencia.set(tx.competencia, transacoes)
  }
  const ordenadas = [...porCompetencia.keys()].sort()
  const foraDaJanela = competenciasForaDaJanela(porCompetencia, ordenadas, documentos)
  const fim = ordenadas[ordenadas.length - 1 - foraDaJanela.length]
  const atual = periodo(porCompetencia, fim, janela)
  const anterior = periodo(porCompetencia, deslocarCompetencia(fim, -janela), janela)
  const mesesSuficientes = atual.mesesComDados === janela && anterior.mesesComDados === janela
  const comparacao: ComparacaoRelatorio = !mesesSuficientes ? 'meses-insuficientes'
    : mesmasFontesEmTodosOsMeses([...anterior.meses, ...atual.meses], documentos) ? 'disponivel' : 'fontes-diferentes'
  const comparavel = comparacao === 'disponivel'
  const gastoAnterior = anterior.resumo?.gastoCents ?? null
  return {
    atual,
    anterior,
    foraDaJanela,
    comparacao,
    comparavel,
    variacaoGastoPct: comparavel && gastoAnterior !== null && gastoAnterior > 0
      ? ((atual.resumo!.gastoCents - gastoAnterior) / gastoAnterior) * 100
      : null,
    taxaEconomiaAtualPct: taxaEconomia(atual.resumo),
    taxaEconomiaAnteriorPct: comparavel ? taxaEconomia(anterior.resumo) : null,
  }
}
