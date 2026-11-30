import { projecaoFutura, type ItemFuturo, type TxParcela } from './agrupar'
import { intervaloDeclarado, type DocParaCobertura } from './cobertura'
import { alertasDe, competenciaMaisRecente, detectarRecorrencias, identificarRecorrencia, type TxRecorrente } from './recorrencias'

/** O calendário do próximo mês: o que deve cair, dia a dia.
 *
 *  Item 2.6 da auditoria de 30/10. É projeção, como o compromisso futuro:
 *  nunca é gravado, sai inteiro do histórico importado e se refaz a cada
 *  documento novo. Junta as duas previsões que o app já sabe fazer — as
 *  recorrências, no dia em que costumam cair, e as parcelas, no vencimento
 *  da fatura que as cobra.
 *
 *  Puro: sem React, sem rede. */

export type TxCalendario = TxRecorrente & TxParcela & { doc_type?: string }

export type DocVencimento = DocParaCobertura & { id?: string; account_id?: string | null }

type Evidencia = {
  status: 'encontrado' | 'valor-diferente' | 'nao-encontrado' | 'sem-documento'
  documentoIds?: string[]
  valorEncontradoCents?: number
}

export type ItemDoDia =
  | {
      tipo: 'recorrencia'
      chave: string
      descricao: string
      sentido: 'saida' | 'entrada'
      diaTipico: number
      valorCents: number
      /** `variavel`: luz, água — o valor é a mediana, não uma promessa. */
      variacao: 'fixo' | 'variavel'
      /** Só quando o valor mudou (o alerta `valor-mudou`): `valorCents` é o
       *  último valor, e este é o de antes. */
      valorAnteriorCents?: number
    } & Partial<Evidencia>
  | {
      tipo: 'parcelas'
      bank: string
      accountId?: string | null
      valorCents: number
      parcelas: ItemFuturo[]
    }

/** `dia: null` reúne o que não tem dia conhecido: as parcelas de um cartão
 *  cuja fatura nunca foi importada. Fica no fim. */
export type DiaDoCalendario = { dia: number | null; itens: ItemDoDia[] }

export type CalendarioDoMes = {
  competencia: string // YYYY-MM
  dias: DiaDoCalendario[]
  saidaCents: number
  entradaCents: number
  modo?: 'conferencia'
}

/** Quantos meses a recorrência pode ter faltado e ainda entrar. Um: a
 *  competência mais recente costuma ser a da fatura, que vence no mês
 *  seguinte ao último extrato, e o aluguel e o salário ainda não chegaram
 *  nela. Dois já é o alerta de "sumiu" falando (`alertasDe`). */
const ATRASO_TOLERADO = 1

function somarMeses(comp: string, k: number): string {
  const [y, m] = comp.split('-').map(Number)
  const d = new Date(y, m - 1 + k, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function mesesEntre(a: string, b: string): number {
  const [ay, am] = a.split('-').map(Number)
  const [by, bm] = b.split('-').map(Number)
  return (by - ay) * 12 + (bm - am)
}

function diasNoMes(comp: string): number {
  const [y, m] = comp.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

/** O dia de vencimento de cada cartão, pela fatura mais recente dele. */
function vencimentoPorConta(docs: DocVencimento[]): Map<string, number> {
  const ultima = new Map<string, string>()
  for (const d of docs) {
    if (d.doc_type !== 'fatura' || !d.period_end) continue
    const conta = d.account_id ?? `${d.bank}:sem-conta`
    const atual = ultima.get(conta)
    if (!atual || d.period_end > atual) ultima.set(conta, d.period_end)
  }
  return new Map([...ultima].map(([conta, fim]) => [conta, Number(fim.slice(8, 10))]))
}

function competenciaComDocumento(txs: TxCalendario[], docs: DocVencimento[]): string | null {
  return docs.reduce<string | null>((ultimo, doc) => {
    const competencia = doc.period_end?.slice(0, 7)
    return competencia && (!ultimo || competencia > ultimo) ? competencia : ultimo
  }, competenciaMaisRecente(txs))
}

/** O mês seguinte à competência mais recente com dado — a mesma régua dos
 *  alertas de recorrência, e não o relógio: o calendário de quem importou
 *  até agosto é o de setembro, em qualquer dia em que for aberto.
 *
 *  Recorrência no dia típico (o 31 vira o último dia de um mês curto), com
 *  o valor típico — ou o último, quando o alerta diz que ele mudou;
 *  parcelas somadas por cartão, no dia de vencimento da última fatura dele.
 *  Recorrência exclui parcela (`detectarRecorrencias`), então nada aparece
 *  duas vezes. Sem nada previsto, devolve `null`. */
export function calendarioDoProximoMes(txs: TxCalendario[], docs: DocVencimento[]): CalendarioDoMes | null {
  const atual = competenciaComDocumento(txs, docs)
  return atual ? projetarCalendario(txs, docs, somarMeses(atual, 1)) : null
}

function projetarCalendario(txs: TxCalendario[], docs: DocVencimento[], competencia: string): CalendarioDoMes | null {
  const atual = somarMeses(competencia, -1)
  const ultimoDia = diasNoMes(competencia)

  const porDia = new Map<number | null, ItemDoDia[]>()
  const adicionar = (dia: number | null, item: ItemDoDia) => {
    const itens = porDia.get(dia)
    if (itens) itens.push(item)
    else porDia.set(dia, [item])
  }
  let saidaCents = 0
  let entradaCents = 0

  const recorrencias = detectarRecorrencias(txs)
  // O valor que mudou é o do alerta, e não uma régua própria: o calendário
  // não pode prever o valor novo de uma conta que a tela de alertas diz não
  // ter mudado. Pela mediana, um reajuste só apareceria depois de se repetir.
  const mudancas = new Map<string, { deCents: number; paraCents: number }>()
  for (const a of alertasDe(recorrencias, atual)) {
    if (a.tipo === 'valor-mudou') mudancas.set(`${a.origem}|${a.chave}`, a)
  }

  for (const r of recorrencias) {
    if (r.cadencia === 'anual') {
      if (somarMeses(r.ultimaCompetencia, 12) !== competencia) continue
    } else if (mesesEntre(r.ultimaCompetencia, atual) > ATRASO_TOLERADO) continue
    const chave = `${r.tipo}|${r.chave}`
    // Só com uma cobrança no último mês: com duas (salário e férias) o
    // alerta acusa a soma, e a soma não é o valor de um mês.
    const mudanca = r.ocorrenciasNaUltima === 1 ? mudancas.get(chave) : undefined
    const valorCents = mudanca ? mudanca.paraCents : r.valorTipicoCents
    adicionar(Math.min(r.diaTipico, ultimoDia), {
      tipo: 'recorrencia',
      chave,
      descricao: r.descricao,
      sentido: r.tipo,
      diaTipico: r.diaTipico,
      valorCents,
      variacao: r.variacao,
      ...(mudanca && { valorAnteriorCents: mudanca.deCents }),
    })
    if (r.tipo === 'entrada') entradaCents += valorCents
    else saidaCents += valorCents
  }

  const vencimentos = vencimentoPorConta(docs)
  const mes = projecaoFutura(txs).find((m) => m.competencia === competencia)
  type ParcelasDaConta = {
    bank: string
    accountId: string | null
    totalCents: number
    parcelas: ItemFuturo[]
  }
  const porConta = new Map<string, ParcelasDaConta>()
  for (const parcela of mes?.itens ?? []) {
    const conta = parcela.accountId ?? `${parcela.bank}:sem-conta`
    const grupo: ParcelasDaConta = porConta.get(conta) ?? {
      bank: parcela.bank,
      accountId: parcela.accountId ?? null,
      totalCents: 0,
      parcelas: [],
    }
    grupo.totalCents += parcela.amountCents
    grupo.parcelas.push(parcela)
    porConta.set(conta, grupo)
  }
  for (const [conta, { bank, accountId, totalCents, parcelas }] of porConta) {
    const dia = vencimentos.get(conta)
    adicionar(dia === undefined ? null : Math.min(dia, ultimoDia), {
      tipo: 'parcelas',
      bank,
      accountId,
      valorCents: totalCents,
      parcelas,
    })
    saidaCents += totalCents
  }

  if (porDia.size === 0) return null
  const dias = [...porDia]
    .map(([dia, itens]) => ({ dia, itens: itens.sort((a, b) => b.valorCents - a.valorCents) }))
    .sort((a, b) => (a.dia ?? Infinity) - (b.dia ?? Infinity))
  return { competencia, dias, saidaCents, entradaCents }
}

const competenciaDaOcorrencia = (tx: TxCalendario) =>
  tx.doc_type === 'extrato' ? tx.date.slice(0, 7) : tx.competencia

function evidenciasDaRecorrencia(
  anteriores: TxCalendario[], observadas: TxCalendario[], docs: DocVencimento[],
  competencia: string, dia: number, valorCents: number,
): Evidencia {
  const ultimaCompetencia = competenciaMaisRecente(anteriores)
  const ultimas = anteriores.filter((tx) => tx.competencia === ultimaCompetencia)
  const [referencia] = ultimas
  if (!referencia?.account_id || !['extrato', 'fatura'].includes(referencia.doc_type ?? '')) {
    return { status: 'sem-documento' }
  }
  const daMesmaFonte = (item: Pick<DocVencimento, 'account_id' | 'bank'> & { doc_type?: string }) =>
    item.account_id === referencia.account_id && item.bank === referencia.bank && item.doc_type === referencia.doc_type
  if (!ultimas.every(daMesmaFonte)) return { status: 'sem-documento' }

  const documentos = docs.filter((doc) => doc.id && daMesmaFonte(doc)
    && (doc.doc_type !== 'fatura' || doc.period_end?.startsWith(competencia)))
  const encontrados = observadas.filter(daMesmaFonte).flatMap((tx) => {
    const ids = tx.document_ids ?? (tx.document_id ? [tx.document_id] : [])
    const prova = documentos.find((doc) => doc.id && ids.includes(doc.id))?.id ?? tx.document_id
    return prova ? [{ prova, valorCents: Math.abs(tx.amount_cents) }] : []
  })
  if (encontrados.length) {
    const valorEncontradoCents = encontrados.reduce((total, item) => total + item.valorCents, 0)
    return {
      status: valorEncontradoCents === valorCents ? 'encontrado' : 'valor-diferente',
      valorEncontradoCents, documentoIds: [...new Set(encontrados.map((item) => item.prova))],
    }
  }

  // Numa fatura, o dia típico da compra pode ser de um mês anterior ao
  // vencimento. Só um ciclo declarado que cobre essa data comprova a ausência.
  const mesesAteVencimento = mesesEntre(referencia.date.slice(0, 7), referencia.competencia)
  const mesDaOcorrencia = somarMeses(competencia, -mesesAteVencimento)
  const diaEsperado = Math.min(dia, diasNoMes(mesDaOcorrencia))
  const dataEsperada = `${mesDaOcorrencia}-${String(diaEsperado).padStart(2, '0')}`
  const prova = documentos.find((doc) => {
    const intervalo = intervaloDeclarado(doc)
    return intervalo && intervalo.inicio <= dataEsperada && dataEsperada <= intervalo.fim
  })
  return prova?.id ? { status: 'nao-encontrado', documentoIds: [prova.id] } : { status: 'sem-documento' }
}

export function conferenciaDoCalendario(
  txs: TxCalendario[], docs: DocVencimento[], competencia = competenciaComDocumento(txs, docs),
): CalendarioDoMes | null {
  if (!competencia) return null
  const historico = txs.filter((tx) => competenciaDaOcorrencia(tx) < competencia)
    .map((tx) => ({ ...tx, competencia: competenciaDaOcorrencia(tx) }))
  const docsAnteriores = docs.filter((doc) => doc.period_end && doc.period_end.slice(0, 7) < competencia)
  const projecao = projetarCalendario(historico, docsAnteriores, competencia)
  if (!projecao) return null

  const ocorrencias = new Map<string, { anteriores: TxCalendario[]; observadas: TxCalendario[] }>()
  for (const tx of historico) {
    const identidade = identificarRecorrencia(tx)
    if (!identidade) continue
    const serie = ocorrencias.get(identidade.id) ?? { anteriores: [], observadas: [] }
    serie.anteriores.push(tx)
    ocorrencias.set(identidade.id, serie)
  }
  for (const tx of txs) {
    if (competenciaDaOcorrencia(tx) !== competencia) continue
    const identidade = identificarRecorrencia(tx)
    if (identidade) ocorrencias.get(identidade.id)?.observadas.push(tx)
  }

  const dias = projecao.dias.flatMap(({ dia, itens }) => {
    if (dia === null) return []
    const conferidos = itens.flatMap((item) => {
      if (item.tipo !== 'recorrencia') return []
      const ocorrencia = ocorrencias.get(item.chave)
      const evidencia = ocorrencia ? evidenciasDaRecorrencia(
        ocorrencia.anteriores, ocorrencia.observadas, docs, competencia, item.diaTipico, item.valorCents,
      ) : { status: 'sem-documento' as const }
      return [{ ...item, ...evidencia }]
    })
    return conferidos.length ? [{ dia, itens: conferidos }] : []
  })
  if (!dias.length) return null
  const itens = dias.flatMap((dia) => dia.itens)
  const entradaCents = itens.reduce((total, item) => total + (item.sentido === 'entrada' ? item.valorCents : 0), 0)
  const saidaCents = itens.reduce((total, item) => total + (item.sentido === 'saida' ? item.valorCents : 0), 0)
  return { competencia, dias, modo: 'conferencia', entradaCents, saidaCents }
}
