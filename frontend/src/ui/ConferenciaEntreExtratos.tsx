import type { Ref } from 'react'
import { Link } from 'react-router-dom'
import { useDinheiro } from '../dados/DiscretoProvider'
import { temaDoBanco } from '../domain/banks'
import type { ConferenciaDeSaldoDaConta } from '../domain/caixa-semanal'
import { dataLongaDe } from '../domain/normalize/data'
import { useT } from '../i18n/IdiomaProvider'
import { LogoBanco } from './LogoBanco'

type Props = {
  contas: ConferenciaDeSaldoDaConta[]
  onVerDocumento?: (id: string) => void
  className?: string
  painelRef?: Ref<HTMLDetailsElement>
}

type Extrato = ConferenciaDeSaldoDaConta['comparacoes'][number]['anterior']

const formatarData = (iso: string) => dataLongaDe(new Date(`${iso}T12:00:00`))
const classeAtalho = 'inline-flex min-h-11 max-w-full items-center rounded-md text-sm font-medium text-marca underline underline-offset-4'

function ProvaDeSaldo({ extrato, anterior, onVerDocumento }: {
  extrato: Extrato; anterior?: boolean; onVerDocumento?: Props['onVerDocumento']
}) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const { id, nome, inicio, fim, saldo } = extrato
  const rotulo = t(anterior ? 'cobertura.conferenciaAnterior' : 'cobertura.conferenciaSeguinte')
  return (
    <div className="min-w-0 rounded-lg border border-borda bg-afundado px-3 py-2">
      {nome && <p className="wrap-anywhere text-sm font-medium text-tinta">{nome}</p>}
      <p className="text-xs text-tinta-fraca">
        {t('cobertura.conferenciaFaixa', { inicio: formatarData(inicio), fim: formatarData(fim) })}
      </p>
      {saldo ? (
        <dl className="mt-2">
          <dt className="text-xs text-tinta-fraca">
            {t(saldo.tipo === 'abertura' ? 'cobertura.conferenciaAbertura' : 'cobertura.conferenciaFechamento', {
              data: formatarData(saldo.data),
            })}
          </dt>
          <dd className="tabular wrap-break-word text-sm text-tinta">{dinheiro(saldo.centavos)}</dd>
        </dl>
      ) : <p className="mt-2 text-sm text-tinta-fraca">{t('cobertura.conferenciaSaldoAusente')}</p>}
      {onVerDocumento
        ? <button type="button" className={classeAtalho} onClick={() => onVerDocumento(id)}>{rotulo}</button>
        : <Link className={classeAtalho} to={`/faturas?${new URLSearchParams({ documento: id, competencia: extrato.competencia })}`}>{rotulo}</Link>}
    </div>
  )
}

export function ConferenciaEntreExtratos({ contas, onVerDocumento, className, painelRef }: Props) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  if (contas.length === 0) return null

  return (
    <details ref={painelRef} className={className} data-prova="conferencia-entre-extratos">
      <summary className="min-h-11 cursor-pointer py-3 font-display text-lg text-tinta">{t('cobertura.conferenciaTitulo')}</summary>
      <p className="mb-3 text-sm text-tinta-fraca">{t('cobertura.conferenciaDescricao')}</p>
      {contas.map(({ accountId, bank, comparacoes }, i) => (
        <div key={`${bank}:${accountId}`} className="mt-4 pb-4">
          <p className="flex items-center gap-2 text-sm font-medium text-tinta">
            <LogoBanco bank={bank} tamanho="sm" />
            {temaDoBanco(bank).nome} · {t('cobertura.conta', { n: i + 1 })}
          </p>
          <ul className="mt-2 space-y-3">
            {comparacoes.map((c) => (
              <li key={`${c.anterior.id}:${c.seguinte.id}`} className="min-w-0 rounded-xl border border-borda px-3 py-3">
                <p className={`text-sm font-semibold ${c.estado === 'confere' ? 'text-confere' : 'text-tinta'}`}>
                  {c.estado === 'confere' ? t('cobertura.conferenciaConfere')
                    : c.estado === 'diverge' ? t('cobertura.conferenciaDiferenca', { valor: dinheiro(c.diferencaCents) })
                      : c.estado === 'lacuna' ? t('cobertura.conferenciaSemCobertura', {
                        inicio: formatarData(c.inicio), fim: formatarData(c.fim),
                      }) : t('cobertura.conferenciaSemSaldo')}
                </p>
                {c.estado === 'diverge' && (
                  <p className="mt-1 text-sm text-tinta-fraca">
                    {t('cobertura.conferenciaEsperado')} <span className="tabular text-tinta">{dinheiro(c.esperadoCents)}</span>
                  </p>
                )}
                <div className="mt-2 grid min-w-0 gap-2 sm:grid-cols-2">
                  <ProvaDeSaldo extrato={c.anterior} anterior onVerDocumento={onVerDocumento} />
                  <ProvaDeSaldo extrato={c.seguinte} onVerDocumento={onVerDocumento} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </details>
  )
}
