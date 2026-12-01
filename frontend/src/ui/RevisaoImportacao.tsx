import { useId, useState } from 'react'
import type { EstadoDocumentoRevisao, ResultadoPrepararRevisao } from '../aplicacao/comandos/importacao'
import { useDinheiro } from '../dados/DiscretoProvider'
import { dataLongaDe } from '../domain/normalize/data'
import { useT } from '../i18n/IdiomaProvider'
import type { Dicionario } from '../i18n/dicionarios/pt'
import { chaveDeErro } from '../lib/erro-usuario'

type Props = {
  preparar: () => Promise<ResultadoPrepararRevisao>
  aoRevisar: () => void
  desabilitada: boolean
}

const avisoPorMotivo = {
  'documento-nao-encontrado': 'revisao.original',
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

export function RevisaoImportacao({ preparar, aoRevisar, desabilitada }: Props) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const id = useId()
  const [resultado, setResultado] = useState<ResultadoPrepararRevisao | { status: 'revisado' } | null>(null)
  const [ocupada, setOcupada] = useState<'preparando' | 'confirmando' | null>(null)
  const [erro, setErro] = useState<keyof Dicionario | null>(null)

  const previa = resultado?.status === 'previa' ? resultado : null
  const aplicou = resultado?.status === 'revisado'
  const estadoBloqueado = desabilitada || ocupada !== null

  async function comparar() {
    setOcupada('preparando')
    setErro(null)
    setResultado(null)
    try {
      setResultado(await preparar())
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

  const totalMudancas = previa ? previa.datasCorrigidas + previa.transacoesIncluidas + previa.transacoesAssociadas : 0

  return (
    <section aria-labelledby={id} className="border-y border-carvao-800 bg-carvao-950/35 px-5 py-5 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <div className="max-w-lg">
          <h2 id={id} className="font-semibold text-tinta">{t('revisao.titulo')}</h2>
          <p className="mt-1 text-sm text-tinta-fraca">{t('revisao.ajuda')}</p>
        </div>
        {!previa && !aplicou && (
          <button type="button" disabled={estadoBloqueado} onClick={comparar} className={botao}>
            {ocupada === 'preparando' ? t('revisao.comparando') : t('revisao.comparar')}
          </button>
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
          {previa.evidenciaAtualizada && (
            <p className="text-sm text-tinta-fraca">{t('revisao.evidencia')}</p>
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
