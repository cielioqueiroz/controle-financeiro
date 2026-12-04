import { useId, useRef, useState } from 'react'
import type { EstadoDocumentoRevisao, ResultadoPrepararRevisao } from '../aplicacao/comandos/importacao'
import { useDinheiro } from '../dados/DiscretoProvider'
import { dataLongaDe } from '../domain/normalize/data'
import { useT } from '../i18n/IdiomaProvider'
import type { Dicionario } from '../i18n/dicionarios/pt'
import { chaveDeErro } from '../lib/erro-usuario'

type Props = {
  aoRevisar: () => void
  desabilitada: boolean
} & (
  | { preparar: () => Promise<ResultadoPrepararRevisao>; prepararArquivo?: never }
  | { preparar?: never; prepararArquivo: (arquivo: File) => Promise<ResultadoPrepararRevisao> }
)

const avisoPorMotivo = {
  'documento-nao-encontrado': 'revisao.original',
  'pdf-diferente': 'revisao.pdfDiferente',
  'conta-diferente': 'revisao.conta',
  'conferencia-insuficiente': 'revisao.conferencia',
  'correspondencia-ambigua': 'revisao.ambigua',
  'transacao-compartilhada': 'revisao.compartilhada',
  'documento-equivalente': 'revisao.equivalente',
  'previa-desatualizada': 'revisao.desatualizada',
  'sem-mudancas': 'revisao.semMudancas',
} satisfies Record<Extract<ResultadoPrepararRevisao, { status: 'indisponivel' }>['motivo'], keyof Dicionario>

const rotuloMudanca = {
  data: 'revisao.data',
  incluida: 'revisao.incluida',
  associada: 'revisao.associada',
} as const

const mostrarData = (data: string) => dataLongaDe(new Date(`${data}T00:00:00`))
const botao = 'inline-flex min-h-11 items-center justify-center rounded-lg border border-carvao-700 px-4 py-2 text-sm font-medium text-tinta transition-colors hover:bg-carvao-800 disabled:opacity-50'

export function RevisaoImportacao({ preparar, prepararArquivo, aoRevisar, desabilitada }: Props) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [resultado, setResultado] = useState<ResultadoPrepararRevisao | { status: 'revisado' } | null>(null)
  const [ocupada, setOcupada] = useState<'preparando' | 'confirmando' | null>(null)
  const [erro, setErro] = useState<keyof Dicionario | null>(null)

  const previa = resultado?.status === 'previa' ? resultado : null
  const aplicou = resultado?.status === 'revisado'
  const estadoBloqueado = desabilitada || ocupada !== null

  async function comparar(preparacao: () => Promise<ResultadoPrepararRevisao>) {
    setOcupada('preparando')
    setErro(null)
    setResultado(null)
    try {
      setResultado(await preparacao())
    } catch (err) {
      setErro(chaveDeErro(err, 'revisao.falhaComparar', 'importacao'))
    } finally {
      setOcupada(null)
    }
  }

  async function confirmar() {
    if (!previa) return
    setOcupada('confirmando')
    setErro(null)
    try {
      const salvo = await previa.confirmar()
      setResultado(salvo)
      if (salvo.status === 'revisado') aoRevisar()
    } catch (err) {
      setResultado(null)
      setErro(chaveDeErro(err, 'revisao.falhaAplicar', 'importacao'))
    } finally {
      setOcupada(null)
    }
  }

  const resumoMudancas = [
    { rotulo: 'revisao.novasTransacoes', n: previa?.transacoesIncluidas ?? 0 },
    { rotulo: 'revisao.novasProvas', n: previa?.transacoesAssociadas ?? 0 },
    { rotulo: 'revisao.datasAjustadas', n: previa?.datasCorrigidas ?? 0 },
  ] as const
  const totalMudancas = resumoMudancas.reduce((soma, item) => soma + item.n, 0)

  return (
    <section aria-labelledby={id} className={`${prepararArquivo ? 'rounded-xl border' : 'border-y'} border-carvao-800 bg-carvao-950/35 px-5 py-5 sm:px-8`}>
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <div className="max-w-lg">
          <h2 id={id} className="font-semibold text-tinta">{t('revisao.titulo')}</h2>
          <p className="mt-1 text-sm text-tinta-fraca">{t('revisao.ajuda')}</p>
        </div>
        {!previa && !aplicou && (
          <button type="button" disabled={estadoBloqueado}
            onClick={() => preparar ? void comparar(preparar) : input.current?.click()} className={botao}>
            {t(ocupada === 'preparando' ? 'revisao.comparando' : prepararArquivo ? 'revisao.escolherPdf' : 'revisao.comparar')}
          </button>
        )}
        {prepararArquivo && (
          <input ref={input} type="file" accept="application/pdf,.pdf" className="hidden"
            onChange={(e) => {
              const arquivo = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (arquivo && !estadoBloqueado) void comparar(() => prepararArquivo(arquivo))
            }} />
        )}
      </div>
      <div role="status" className="text-sm text-tinta-fraca">
        {erro && <p className="mt-3">{t(erro)}</p>}
        {resultado?.status === 'indisponivel' && <p className="mt-3">{t(avisoPorMotivo[resultado.motivo])}</p>}
        {aplicou && <p className="mt-3 font-medium text-confere">{t('revisao.salvo')}</p>}
      </div>
      {previa && (
        <div className="mt-4 grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <EstadoDocumento titulo={t('revisao.antes')} estado={previa.antes} />
            <EstadoDocumento titulo={t('revisao.depois')} estado={previa.depois} />
          </div>
          <MudancasEvidencia antes={previa.antes} depois={previa.depois} evidenciaAtualizada={previa.evidenciaAtualizada} />
          {totalMudancas > 0 && (
            <dl className="flex flex-wrap gap-x-6 gap-y-3 rounded-lg border border-borda bg-afundado px-4 py-3">
              {resumoMudancas.filter(({ n }) => n > 0).map(({ rotulo, n }) => (
                <div className="min-w-0" key={rotulo}>
                  <dt className="text-xs text-tinta-fraca">{t(rotulo)}</dt>
                  <dd className="tabular text-lg font-medium text-tinta">{n}</dd>
                </div>
              ))}
            </dl>
          )}
          {totalMudancas > 0 && (
            <details className="rounded-lg border border-carvao-800 px-3 py-2 text-sm">
              <summary className="cursor-pointer font-medium text-tinta">
                {t('revisao.mudancas', { n: totalMudancas })}
              </summary>
              <ul className="mt-2 divide-y divide-carvao-800">
                {previa.mudancas.map((m, i) => (
                  <li key={i} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2">
                    <div className="min-w-0 max-w-full">
                      <p className="wrap-break-word text-tinta">{m.descricao}</p>
                      <p className="text-xs text-tinta-fraca">
                        {t(rotuloMudanca[m.tipo])}
                        {m.dataAnterior && ` · ${mostrarData(m.dataAnterior)} →`}
                        {` ${mostrarData(m.data)}`}
                      </p>
                    </div>
                    <span className="tabular text-tinta">{dinheiro(m.valorCents)}</span>
                  </li>
                ))}
              </ul>
              {totalMudancas > previa.mudancas.length && (
                <p className="mt-2 text-xs text-tinta-fraca">
                  {t('revisao.limite', { n: previa.mudancas.length, total: totalMudancas })}
                </p>
              )}
            </details>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={estadoBloqueado} onClick={confirmar} className={botao}>
              {ocupada === 'confirmando' ? t('geral.salvando') : t('revisao.aplicar')}
            </button>
            <button type="button" disabled={estadoBloqueado} onClick={() => setResultado(null)} className={botao}>
              {t('revisao.cancelar')}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

function MudancasEvidencia({ antes, depois, evidenciaAtualizada }: {
  antes: EstadoDocumentoRevisao
  depois: EstadoDocumentoRevisao
  evidenciaAtualizada: boolean
}) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const cobertura = ({ evidencia }: EstadoDocumentoRevisao) => evidencia?.coverage_start && evidencia.coverage_end
    ? `${mostrarData(evidencia.coverage_start)} — ${mostrarData(evidencia.coverage_end)}`
    : undefined
  const fechamento = ({ evidencia }: EstadoDocumentoRevisao) => evidencia?.fechamento_conferido && evidencia.coverage_end
    ? mostrarData(evidencia.coverage_end) : undefined
  const saldoInicial = ({ evidencia }: EstadoDocumentoRevisao) => evidencia?.start_balance_cents
  const proximo = ({ proximoFechamento }: EstadoDocumentoRevisao) => proximoFechamento && mostrarData(proximoFechamento)
  const conferencia = ({ statusConferencia }: EstadoDocumentoRevisao) => statusConferencia
    && t(statusConferencia === 'confere' ? 'carimbo.confere' : 'carimbo.semGabarito')
  const campos = [
    { chave: 'revisao.cobertura', de: cobertura(antes), para: cobertura(depois) },
    { chave: 'revisao.fechamento', de: fechamento(antes), para: fechamento(depois) },
    { chave: 'revisao.saldoInicial', de: saldoInicial(antes), para: saldoInicial(depois) },
    { chave: 'revisao.proximoFechamento', de: proximo(antes), para: proximo(depois) },
    { chave: 'revisao.statusConferencia', de: conferencia(antes), para: conferencia(depois) },
  ] as const
  const alterados = campos.filter(({ de, para }) => de !== para)
  const valor = (v: string | number | undefined) => typeof v === 'number' ? dinheiro(v) : (v ?? t('revisao.indisponivel'))
  if (alterados.length === 0) {
    return evidenciaAtualizada ? <p className="text-sm text-tinta-fraca">{t('revisao.evidencia')}</p> : null
  }

  return (
    <div className="rounded-lg border border-carvao-800 px-4 py-3">
      <h3 className="text-sm font-semibold text-tinta">{t('revisao.evidenciasAlteradas')}</h3>
      <dl className="mt-2 space-y-2 text-sm">
        {alterados.map(({ chave, de, para }) => (
          <div key={chave}>
            <dt className="text-tinta-fraca">{t(chave)}</dt>
            <dd className="tabular text-tinta">{valor(de)} → <strong>{valor(para)}</strong></dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function EstadoDocumento({ titulo, estado }: { titulo: string; estado: EstadoDocumentoRevisao }) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const semValor = t('revisao.indisponivel')
  const { periodoInicio, periodoFim, saldoFinalCents, transacoes } = estado
  const periodo = periodoInicio && periodoFim
    ? `${mostrarData(periodoInicio)} — ${mostrarData(periodoFim)}`
    : (periodoFim && mostrarData(periodoFim)) || (periodoInicio && mostrarData(periodoInicio)) || semValor

  return (
    <div className="rounded-lg border border-carvao-800 bg-carvao-900 px-4 py-3">
      <h3 className="text-sm font-semibold text-tinta">{titulo}</h3>
      <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
        <dt className="text-tinta-fraca">{t('revisao.periodo')}</dt>
        <dd className="text-right text-tinta">{periodo}</dd>
        <dt className="text-tinta-fraca">{t('revisao.saldo')}</dt>
        <dd className="tabular text-right text-tinta">{saldoFinalCents === null ? semValor : dinheiro(saldoFinalCents)}</dd>
        <dt className="text-tinta-fraca">{t('revisao.transacoes')}</dt>
        <dd className="tabular text-right text-tinta">{transacoes}</dd>
      </dl>
    </div>
  )
}
