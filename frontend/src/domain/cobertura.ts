import { BANCOS } from './banks'

export type DocParaCobertura = {
  id?: string
  bank: string
  account_id?: string | null
  doc_type: string
  coverage_start?: string | null
  coverage_end?: string | null
  end_balance_cents?: number | null
  start_balance_cents?: number | null
  period_start?: string | null
  period_end: string | null
}

const DIA_MS = 86_400_000

// O Bradesco pode gravar o intervalo da primeira à última transação
// quando o extrato não declara o período. O histórico não distingue os dois.
const EXTRATOS_COM_PERIODO_DECLARADO = new Set(['bb', 'caixa', 'mercadopago', 'nubank', 'sicredi', 'sicoob'])

type Intervalo = { inicio: string; fim: string }

export function intervaloDeclarado(doc: DocParaCobertura): Intervalo | null {
  if (doc.coverage_start && doc.coverage_end && doc.coverage_start <= doc.coverage_end) {
    return { inicio: doc.coverage_start, fim: doc.coverage_end }
  }
  return doc.doc_type === 'extrato' && doc.period_start && doc.period_end
    && doc.period_start <= doc.period_end && EXTRATOS_COM_PERIODO_DECLARADO.has(doc.bank)
    ? { inicio: doc.period_start, fim: doc.period_end } : null
}

export function deslocarDia(iso: string, dias: number): string {
  return new Date(Date.parse(iso) + dias * DIA_MS).toISOString().slice(0, 10)
}

export function intervalosCobremPeriodo(intervalos: Intervalo[], inicio: string, fim: string): boolean {
  const ordenados = [...intervalos].sort((a, b) => a.inicio.localeCompare(b.inicio))
  let proximoDia = inicio
  for (const intervalo of ordenados) {
    if (intervalo.fim < proximoDia) continue
    if (intervalo.inicio > proximoDia) return false
    if (intervalo.fim >= fim) return true
    proximoDia = deslocarDia(intervalo.fim, 1)
  }
  return false
}

export function extratosCobremPeriodo(documentos: DocParaCobertura[], inicio: string, fim: string): boolean {
  const intervalos = documentos.flatMap((doc) => {
    const intervalo = doc.doc_type === 'extrato' ? intervaloDeclarado(doc) : null
    return intervalo ? [intervalo] : []
  })
  return intervalosCobremPeriodo(intervalos, inicio, fim)
}

/** - `importado`: há documento da fonte nesta competência.
 *  - `faltando`: o mês já acabou, a fonte já tinha sido importada antes, e
 *    não há documento dela aqui.
 *  - `em-curso`: falta, mas o mês ainda não acabou — o documento pode nem
 *    existir ainda.
 *  - `antes`: anterior à primeira importação da fonte; nada a cobrar. */
export type EstadoCobertura = 'importado' | 'faltando' | 'em-curso' | 'antes'

export type CelulaCobertura = {
  competencia: string
  estado: EstadoCobertura
  documentos: number
  dias?: 'integral' | 'parcial' | 'nao-declarados'
}

type ConferenciaEntreExtratos = {
  data: string
  anteriorId: string | undefined
  seguinteId: string | undefined
  fechamentoCents: number | null
  aberturaCents: number | null
  diferencaCents: number | null
}

export type LinhaCobertura = {
  bank: string
  docType: string
  conta: string | null
  celulas: CelulaCobertura[]
  conferencias: ConferenciaEntreExtratos[]
}

export type Cobertura = {
  competencias: string[]
  linhas: LinhaCobertura[]
  /** Células `faltando` na grade visível. */
  faltando: number
}

function deslocar(competencia: string, meses: number): string {
  const [ano, mes] = competencia.split('-').map(Number)
  const i = ano * 12 + mes - 1 + meses
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`
}

const ORDEM_BANCO = new Map(Object.keys(BANCOS).map((b, i) => [b, i]))
const ORDEM_TIPO: Record<string, number> = { fatura: 0, extrato: 1 }

/** Grade fonte × competência: o que foi importado e o que falta.
 *
 *  É a Procedência levada do recorte para o histórico inteiro. A fonte é
 *  conta identificada + tipo de documento; a competência é o mês do
 *  fim do período, inclusive quando o vencimento difere do fechamento.
 *
 *  `hoje` é a competência corrente (`YYYY-MM`), recebida de fora para a
 *  função continuar pura. Uma conta encerrada continua `faltando` até sair
 *  da janela: o histórico não tem como saber que ela fechou. */
export function coberturaDocumentos(
  docs: DocParaCobertura[], hoje: string, meses = 12,
): Cobertura | null {
  const porFonte = new Map<string, DocParaCobertura[]>()
  let ultima = ''
  for (const d of docs) {
    if (!d.period_end) continue
    const competencia = d.period_end.slice(0, 7)
    const chave = `${d.bank}|${d.doc_type}|${d.account_id ?? ''}`
    const documentos = porFonte.get(chave) ?? []
    documentos.push(d)
    porFonte.set(chave, documentos)
    if (competencia > ultima) ultima = competencia
  }
  if (!ultima) return null

  const primeiraGeral = docs.flatMap((d) => {
    if (!d.period_end) return []
    const periodo = d.doc_type === 'extrato' ? intervaloDeclarado(d) : null
    return [(periodo?.inicio ?? d.period_end).slice(0, 7)]
  }).reduce((a, b) => (b < a ? b : a))
  const competencias: string[] = []
  for (let c = ultima, i = 0; i < meses && c >= primeiraGeral; c = deslocar(c, -1), i++) {
    competencias.unshift(c)
  }

  let faltando = 0
  const linhas = [...porFonte.entries()].map(([chave, docsDaConta]) => {
    const [bank, docType, id] = chave.split('|')
    const intervalos = docsDaConta.flatMap((d) => {
      const intervalo = intervaloDeclarado(d)
      return intervalo ? [intervalo] : []
    })
    const primeira = docsDaConta.map((d) => d.period_end!.slice(0, 7)).sort()[0]
    const celulas = competencias.map((competencia): CelulaCobertura => {
      const noMes = docsDaConta.filter((d) => d.period_end?.startsWith(competencia))
      let documentos = noMes.length
      let dias: CelulaCobertura['dias']
      if (docType === 'extrato') {
        const inicio = `${competencia}-01`
        const fim = deslocarDia(`${deslocar(competencia, 1)}-01`, -1)
        const noIntervalo = intervalos.filter((i) => i.inicio <= fim && i.fim >= inicio)
        documentos = docsDaConta.filter((d) => {
          const i = intervaloDeclarado(d)
          return d.period_end?.startsWith(competencia) || (i && i.inicio <= fim && i.fim >= inicio)
        }).length
        if (noIntervalo.length) dias = intervalosCobremPeriodo(noIntervalo, inicio, fim) ? 'integral' : 'parcial'
        else if (documentos > 0) dias = 'nao-declarados'
      }
      const estado: EstadoCobertura = documentos > 0 ? 'importado'
        : competencia < primeira ? 'antes'
          : competencia >= hoje ? 'em-curso'
            : 'faltando'
      if (estado === 'faltando') faltando += 1
      return { competencia, estado, documentos, ...(dias && { dias }) }
    })
    const conferencias = id && docType === 'extrato'
      ? conferirExtratos(docsDaConta, competencias[0]) : []
    return { bank, docType, conta: id || null, celulas, conferencias }
  })

  linhas.sort((a, b) =>
    (ORDEM_BANCO.get(a.bank) ?? 99) - (ORDEM_BANCO.get(b.bank) ?? 99)
    || (ORDEM_TIPO[a.docType] ?? 9) - (ORDEM_TIPO[b.docType] ?? 9)
    || (a.conta ?? '').localeCompare(b.conta ?? ''))

  return { competencias, linhas, faltando }
}

function conferirExtratos(docs: DocParaCobertura[], primeiraCompetencia: string): ConferenciaEntreExtratos[] {
  const declarados = docs.flatMap((doc) => {
    const intervalo = intervaloDeclarado(doc)
    return intervalo ? [{ doc, ...intervalo }] : []
  })
  return declarados.flatMap((seguinte) => {
    if (seguinte.inicio.slice(0, 7) < primeiraCompetencia) return []
    const vespera = deslocarDia(seguinte.inicio, -1)
    const anteriores = declarados.filter((d) => d.fim === vespera)
    if (anteriores.length !== 1 || declarados.filter((d) => d.inicio === seguinte.inicio).length !== 1) return []
    const anterior = anteriores[0].doc
    const fechamentoCents = anterior.period_end === vespera ? anterior.end_balance_cents ?? null : null
    const aberturaCents = seguinte.doc.start_balance_cents ?? null
    const diferenca = fechamentoCents === null || aberturaCents === null ? null : aberturaCents - fechamentoCents
    return [{
      data: seguinte.inicio, anteriorId: anterior.id, seguinteId: seguinte.doc.id,
      fechamentoCents, aberturaCents, diferencaCents: Number.isSafeInteger(diferenca) ? diferenca : null,
    }]
  }).sort((a, b) => b.data.localeCompare(a.data))
}
