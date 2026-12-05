import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { importarPelaCobertura } from '../dados/alvo-da-cobertura'
import { rotuloPeriodo } from '../dados/periodo'
import { temaDoBanco } from '../domain/banks'
import type { fecharCompetencia, GrupoDoFechamento } from '../domain/fechamento-do-mes'
import { dataLongaDe } from '../domain/normalize/data'
import { useT } from '../i18n/IdiomaProvider'
import { LogoBanco } from './LogoBanco'

type Props = {
  competencia: string
  fechamento: ReturnType<typeof fecharCompetencia> | null
  onVerDocumento: (id: string) => void
  onVerConferencia: () => void
  revisao?: ReactNode
}

const data = (iso: string) => dataLongaDe(new Date(`${iso}T12:00:00`))
const acao = 'inline-flex min-h-11 items-center rounded-md text-start text-sm font-medium text-marca underline underline-offset-4'

function PendenciaDoMes({ item, grupo, competencia, onVerDocumento, onVerConferencia }: {
  item: GrupoDoFechamento['itens'][number]
  grupo: GrupoDoFechamento
} & Pick<Props, 'competencia' | 'onVerDocumento' | 'onVerConferencia'>) {
  const { t } = useT()
  const { tipo, banco, numeroConta } = grupo
  const alvo = { banco, tipo, conta: numeroConta, competencia }
  const documento = 'documento' in item ? item.documento : null
  const podeRevisar = item.motivo === 'periodo-indefinido' && documento?.conferencia?.formato !== 'ofx'
  const motivo = item.motivo === 'faltando'
    ? t(tipo === 'extrato' ? 'fechamento.extrato-faltando' : 'fechamento.fatura-faltando')
    : t(`fechamento.${item.motivo}`)
  return (
    <li className="min-w-0 rounded-lg border border-borda bg-afundado px-3 py-2">
      <p className="text-sm font-medium text-tinta">{motivo}</p>
      {documento?.filename && <p className="mt-1 wrap-anywhere text-xs text-tinta-fraca">{documento.filename}</p>}
      {item.motivo === 'dias-faltando' && (
        <ul className="mt-1 space-y-0.5 text-xs text-tinta-fraca">
          {item.dias.map(({ inicio, fim }) => <li key={inicio}>{inicio === fim ? data(inicio) : `${data(inicio)} – ${data(fim)}`}</li>)}
        </ul>
      )}
      {item.motivo === 'faltando' || item.motivo === 'dias-faltando'
        ? <Link className={acao} to={importarPelaCobertura(alvo, undefined, true)}>{t('fechamento.importar')}</Link>
        : item.motivo === 'saldo-diverge'
          ? <button type="button" className={acao} onClick={onVerConferencia}>{t('fechamento.verConferencia')}</button>
          : documento && (podeRevisar
            ? <Link className={acao} to={banco === 'desconhecido'
              ? `/importar?${new URLSearchParams({ revisar: documento.id, competencia, fechamento: '1' })}`
              : importarPelaCobertura(alvo, documento.id, true)}>{t('revisao.atalho')}</Link>
            : <button type="button" className={acao} onClick={() => onVerDocumento(documento.id)}>{t('relatorios.verDocumento')}</button>)}
    </li>
  )
}

export function FechamentoDoMes({ competencia, fechamento, onVerDocumento, onVerConferencia, revisao }: Props) {
  const { t } = useT()
  const titulo = useRef<HTMLHeadingElement>(null)
  const { hash, key } = useLocation()
  useEffect(() => {
    if (hash === '#fechamento-do-mes') titulo.current?.focus()
  }, [hash, key])

  return (
    <section aria-labelledby="fechamento-do-mes" className="border-b border-borda px-4 py-4 sm:px-6" data-prova="fechamento-do-mes">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 id="fechamento-do-mes" tabIndex={-1} ref={titulo} className="font-display text-xl text-tinta">{t('fechamento.titulo')}</h3>
        <time dateTime={competencia} className="tabular text-xs text-tinta-fraca">
          {rotuloPeriodo('mes', new Date(`${competencia}-01T12:00:00`))}
        </time>
      </div>
      {!fechamento || fechamento.total === 0 ? (
        <p role="status" className="mt-1 text-sm text-tinta-fraca">{t(!fechamento ? 'fechamento.indisponivel'
          : fechamento.comBase ? revisao ? 'reverVinculo.documentosEmDia' : 'fechamento.semPendencias' : 'fechamento.semBase')}</p>
      ) : (
        <div className="mt-3 space-y-4">
          {fechamento.grupos.map((grupo) => (
            <div key={`${grupo.banco}:${grupo.tipo}:${grupo.conta ?? ''}`}>
              <h4 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-tinta">
                <LogoBanco bank={grupo.banco} tamanho="sm" />
                {temaDoBanco(grupo.banco).nome} · {t(grupo.tipo === 'extrato' ? 'doc.extrato' : 'doc.fatura')}
                {grupo.numeroConta !== null && <> · {t('cobertura.conta', { n: grupo.numeroConta })}</>}
              </h4>
              <ul className="mt-2 grid items-start gap-2 sm:grid-cols-2">
                {grupo.itens.map((item) => (
                  <PendenciaDoMes key={`${item.motivo}:${'documento' in item ? item.documento.id : ''}`}
                    item={item} grupo={grupo} competencia={competencia} onVerDocumento={onVerDocumento} onVerConferencia={onVerConferencia} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {revisao}
    </section>
  )
}
