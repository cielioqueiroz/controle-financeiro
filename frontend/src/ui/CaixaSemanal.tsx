import { useId } from 'react'
import { useDinheiro } from '../dados/DiscretoProvider'
import { temaDoBanco } from '../domain/banks'
import type { CaixaSemanalDaConta } from '../domain/caixa-semanal'
import { localeAtual } from '../domain/normalize/locale'
import { useT } from '../i18n/IdiomaProvider'
import { Cartao } from './Cartao'
import { LogoBanco } from './LogoBanco'
import { ComprovantesDoRecorte } from './ComprovantesDoRecorte'
import type { DocDoPainel } from '../aplicacao/consultas/historico'

function dataDe(iso: string): Date {
  const [ano, mes, dia] = iso.split('-').map(Number)
  return new Date(ano, mes - 1, dia)
}

export function CaixaSemanal({ contas, competencia, documentos = [] }: {
  contas: CaixaSemanalDaConta[]
  competencia: string
  documentos?: DocDoPainel[]
}) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const titulo = useId()
  const formatoMes = new Intl.DateTimeFormat(localeAtual(), { month: 'long', year: 'numeric' })
  const formatoDia = new Intl.DateTimeFormat(localeAtual(), { day: 'numeric', month: 'short' })

  return (
    <Cartao aria-labelledby={titulo} data-prova="caixa-semanal">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={titulo} className="rotulo">{t('leituras.caixa')}</h3>
        {competencia && <span className="text-xs text-tinta-tenue">{formatoMes.format(dataDe(`${competencia}-01`))}</span>}
      </div>
      <p className="mt-1 text-sm text-tinta-fraca">{t(contas.length ? 'leituras.escopoCaixa' : 'caixa.semDados')}</p>
      <div className="space-y-5">
        {contas.map(({ accountId, bank, semanas }, i) => (
          <article key={accountId} className="mt-4 min-w-0">
            <h4 className="flex items-center gap-2 text-sm text-tinta">
              <LogoBanco bank={bank} tamanho="sm" /> {temaDoBanco(bank).nome}
              <span className="text-xs text-tinta-fraca">{t('saldoImportado.conta', { n: i + 1 })}</span>
            </h4>
            <ComprovantesDoRecorte documentos={documentos.filter((doc) => doc.account_id === accountId)} />
            <ul className="mt-2 divide-y divide-carvao-800 rounded-lg border border-carvao-700 bg-afundado">
              {semanas.map(({ inicio, fim, aberturaCents, entradaCents, saidaCents, fechamentoCents }) => (
                <li key={inicio} className="grid gap-2 px-3 py-3 lg:grid-cols-[minmax(6rem,0.9fr)_minmax(0,3fr)]">
                  <div className="text-xs text-tinta-fraca">
                    <p>{formatoDia.formatRange(dataDe(inicio), dataDe(fim))}</p>
                    {entradaCents === null && <p className="mt-1">{t('caixa.semCobertura')}</p>}
                    {entradaCents !== null && aberturaCents === null && fechamentoCents === null && (
                      <p className="mt-1">{t('caixa.saldoIndisponivel')}</p>
                    )}
                  </div>
                  <dl className="grid grid-cols-2 gap-2 2xl:grid-cols-4">
                    {([
                      ['caixa.abertura', aberturaCents],
                      ['caixa.entrada', entradaCents],
                      ['caixa.saida', saidaCents],
                      ['caixa.fechamento', fechamentoCents],
                    ] as const).map(([rotulo, valor]) => (
                      <div key={rotulo}>
                        <dt className="text-xs text-tinta-tenue">{t(rotulo)}</dt>
                        <dd className="tabular wrap-break-word text-sm text-tinta">{valor === null ? '—' : dinheiro(valor)}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </Cartao>
  )
}
