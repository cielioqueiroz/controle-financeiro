import { useId, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDinheiro } from '../dados/DiscretoProvider'
import { importarPelaCobertura, type AlvoDaCobertura } from '../dados/alvo-da-cobertura'
import { rotuloPeriodo } from '../dados/periodo'
import { isoLocal } from '../domain/agrupar'
import { temaDoBanco } from '../domain/banks'
import type { CelulaCobertura } from '../domain/cobertura'
import { competenciasDosDocumentos, documentosPorBanco, type DocumentoDaCompetencia, type DocumentoDoBanco } from '../domain/documentos-por-banco'
import { dataLongaDe } from '../domain/normalize/data'
import { localeAtual } from '../domain/normalize/locale'
import { useT } from '../i18n/IdiomaProvider'
import { LogoBanco } from './LogoBanco'

type Props = {
  documentos: DocumentoDoBanco[]
  competencia?: string | null
  bancoAberto?: string | null
  competencias?: string[]
  onSelecionarCompetencia?: (competencia: string) => void
  onVerDocumento?: (id: string) => void
  className?: string
}

type CoberturaDaConta = Pick<CelulaCobertura, 'estado' | 'dias'>

const classeAtalho = 'inline-flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-md px-2 text-start text-sm font-medium text-marca underline decoration-marca/40 underline-offset-4 hover:decoration-current'

function temLacunaDeCobertura(cobertura: CoberturaDaConta) {
  return cobertura.estado === 'faltando' || cobertura.dias === 'parcial' || cobertura.dias === 'nao-declarados'
}

function SituacaoDaCobertura({ cobertura }: { cobertura: CoberturaDaConta }) {
  const { t } = useT()
  const temLacuna = temLacunaDeCobertura(cobertura)
  const temDocumento = cobertura.estado === 'importado'
  const rotulo = cobertura.dias ? t(`cobertura.dias.${cobertura.dias}`) : t(`cobertura.estado.${cobertura.estado}`)
  const cor = temLacuna ? 'bg-ressalva/10 text-ressalva'
    : temDocumento ? 'bg-confere/10 text-confere' : 'bg-afundado text-tinta-fraca'
  const icone = temLacuna ? 'M8 2.5 14.1 13H1.9L8 2.5ZM8 6.4v2.5m0 1.9v.1'
    : temDocumento ? 'm3.5 8 3 3 6-6' : 'M4 8h8'

  return (
    <p className={`inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium ${cor}`}>
      <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className="size-4 shrink-0">
        <path d={icone} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>{rotulo}</span>
    </p>
  )
}

function mes(competencia: string) {
  return rotuloPeriodo('mes', new Date(`${competencia}-01T12:00:00`))
}

function AtalhoDocumento({ doc, competencia, onVerDocumento }: {
  doc: DocumentoDoBanco
  competencia: string
  onVerDocumento?: Props['onVerDocumento']
}) {
  const { t } = useT()
  if (!doc.id) return null
  const id = doc.id
  const rotulo = t(doc.doc_type === 'fatura' ? 'bancos.abrirFatura' : 'bancos.abrirExtrato')
  const texto = doc.filename ? `${rotulo} · ${doc.filename}` : rotulo
  const conteudo = (
    <>
      <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className="size-4 shrink-0">
        <path d="M4 2.5h5l3 3v8H4zM9 2.5v3h3M6 8h4m-4 2.5h4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="min-w-0">{texto}</span>
    </>
  )
  return onVerDocumento
    ? <button type="button" onClick={() => onVerDocumento(id)} className={classeAtalho}>{conteudo}</button>
    : <Link to={`/faturas?${new URLSearchParams({ documento: id, competencia })}`} className={classeAtalho}>{conteudo}</Link>
}

function DetalheDocumento({ documento, competencia, onVerDocumento, alvo }: {
  documento: DocumentoDaCompetencia<DocumentoDoBanco>
  competencia: string
  onVerDocumento?: Props['onVerDocumento']
  alvo: AlvoDaCobertura
}) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const { doc, data, valorCents } = documento
  const fatura = doc.doc_type === 'fatura'

  return (
    <li className="min-w-0 rounded-lg bg-afundado px-3 pt-2">
      <dl className="space-y-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          <dt className="text-xs text-tinta-fraca">{t(fatura ? 'bancos.vencimento' : 'bancos.fimExtrato')}</dt>
          <dd className="text-xs text-tinta">{data
            ? <time dateTime={data}>{dataLongaDe(new Date(`${data}T12:00:00`))}</time>
            : t('bancos.indisponivel')}</dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          <dt className="text-xs text-tinta-fraca">{t(fatura ? 'bancos.totalFatura' : 'bancos.saldoExtrato')}</dt>
          <dd className="tabular break-words text-base text-tinta">{valorCents == null
            ? t('bancos.indisponivel') : dinheiro(valorCents)}</dd>
        </div>
      </dl>
      {data && !data.startsWith(competencia) && <p className="mt-1 text-xs text-tinta-fraca">{t('bancos.fechamentoForaDaCompetencia')}</p>}
      {doc.id && <div className="mt-2 border-t border-borda [overflow-wrap:anywhere]">
        <AtalhoDocumento doc={doc} competencia={competencia} onVerDocumento={onVerDocumento} />
        {!fatura && !data && <AtalhoRevisao doc={doc} alvo={alvo} />}
      </div>}
    </li>
  )
}

function AtalhoRevisao({ doc, alvo }: { doc: DocumentoDoBanco; alvo: AlvoDaCobertura }) {
  const { t } = useT()
  if (!doc.id || doc.conferencia?.formato === 'ofx') return null
  return <Link to={importarPelaCobertura(alvo, doc.id)} className={classeAtalho}>{t('bancos.revisarPeriodo')}</Link>
}

function DiasSemExtrato({ intervalos }: { intervalos: { inicio: string; fim: string }[] }) {
  const { t } = useT()
  if (intervalos.length === 0) return null
  const data = (dia: string) => <time dateTime={dia}>{dataLongaDe(new Date(`${dia}T12:00:00`))}</time>
  return (
    <div className="text-sm text-tinta-fraca">
      <p className="font-medium">{t('bancos.diasSemExtrato')}</p>
      <ul className="tabular mt-1 space-y-0.5 text-xs">{intervalos.map(({ inicio, fim }) => (
        <li key={inicio}>{data(inicio)}{fim !== inicio && <> – {data(fim)}</>}</li>
      ))}</ul>
    </div>
  )
}

export function CartoesDosBancos({ documentos, competencia, bancoAberto, competencias, onSelecionarCompetencia, onVerDocumento, className }: Props) {
  const { t } = useT()
  const tituloId = useId()
  const [hoje] = useState(() => isoLocal(new Date()).slice(0, 7))
  const mesesDosDocumentos = useMemo(() => competenciasDosDocumentos(documentos, hoje), [documentos, hoje])
  const meses = competencias ?? mesesDosDocumentos
  const ultimaComDocumento = useMemo(() => competenciasDosDocumentos(documentos).at(-1), [documentos])
  const referencia = competencia && (!onSelecionarCompetencia || meses.includes(competencia)) ? competencia : null
  const ativa = referencia
    ?? (ultimaComDocumento && meses.includes(ultimaComDocumento) ? ultimaComDocumento : meses.at(-1))
    ?? hoje
  const grupos = useMemo(() => documentosPorBanco(documentos, ativa, hoje), [documentos, ativa, hoje])
  const bancos = [...grupos].map(([banco, contas]) => ({
    banco, contas, nome: banco === 'desconhecido' ? t('docs.bancoNaoIdentificado') : temaDoBanco(banco).nome,
    contasDaCompetencia: contas.filter(({ cobertura, semCompetencia }) =>
      cobertura?.estado !== 'antes' || semCompetencia.length > 0),
  })).filter(({ contasDaCompetencia }) => contasDaCompetencia.length > 0)
    .sort((a, b) => a.nome.localeCompare(b.nome, localeAtual()))
  if (grupos.size === 0) return null

  return (
    <section aria-labelledby={tituloId} className={className} data-prova="cartoes-bancos">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 id={tituloId} className="font-display text-lg text-tinta">{t('bancos.noHistorico')}</h3>
        {onSelecionarCompetencia && meses.length > 0 ? (
          <label className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm text-tinta-fraca">
            {t('bancos.competencia')}
            <select value={ativa} onChange={(e) => onSelecionarCompetencia(e.target.value)}
              className="min-h-11 max-w-full rounded-lg border border-campo-borda bg-cartao px-2 text-tinta">
              {[...meses].reverse().map((c) => <option key={c} value={c}>{mes(c)}</option>)}
            </select>
          </label>
        ) : (referencia || ultimaComDocumento) && <time dateTime={ativa} className="tabular text-sm text-tinta-fraca">{mes(ativa)}</time>}
      </header>
      {bancos.length === 0 ? <p className="text-sm text-tinta-fraca">{t('bancos.semContasNaCompetencia')}</p>
        : <ul className="grid items-start gap-3 md:grid-cols-2">
        {bancos.map(({ banco, contas, contasDaCompetencia, nome }) => {
          const quantidade = contasDaCompetencia.reduce((total, conta) => total + conta.documentos.length, 0)
          const lacunas = contasDaCompetencia.filter(({ cobertura }) => cobertura && temLacunaDeCobertura(cobertura)).length
          // A numeração usa o histórico inteiro para coincidir com a cobertura de documentos.
          const numeracao = {
            fatura: contas.filter(({ tipo, conta }) => tipo === 'fatura' && conta),
            extrato: contas.filter(({ tipo, conta }) => tipo === 'extrato' && conta),
          }

          return (
            <li key={banco} className="min-w-0">
              <details open={bancoAberto === banco || undefined} className="group rounded-xl border border-t-2 border-borda bg-cartao"
                style={{ borderTopColor: temaDoBanco(banco).accent }}>
                <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-t-xl px-3 py-2.5 hover:bg-afundado [&::-webkit-details-marker]:hidden">
                  <LogoBanco bank={banco} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-base font-semibold leading-snug text-tinta">{nome}</span>{' '}
                    <span className="mt-0.5 block text-xs text-tinta-fraca">
                      {t(quantidade === 1 ? 'docs.contDoc1' : 'docs.contDocs', { n: quantidade })}
                      {lacunas > 0 && <>{' · '}{t(lacunas === 1 ? 'bancos.lacuna1' : 'bancos.lacunaN', { n: lacunas })}</>}
                    </span>
                  </span>
                  <svg aria-hidden viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"
                    className="h-4 w-4 shrink-0 text-tinta-fraca transition-transform group-open:rotate-180 motion-reduce:transition-none">
                    <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </summary>
                <ul className="divide-y divide-borda border-t border-borda px-3">
                  {contasDaCompetencia.map((grupo) => {
                    const { conta, tipo, cobertura, documentos: comprovantes, semCompetencia } = grupo
                    const titulo = t(tipo === 'fatura' ? 'bancos.cartao' : 'bancos.contaCorrente')
                    const numeroConta = conta ? numeracao[tipo].indexOf(grupo) + 1 : null
                    const identificacao = numeroConta === null ? t('cobertura.contaDesconhecida')
                      : t('cobertura.conta', { n: numeroConta })
                    const alvo = { banco, tipo, competencia: ativa, conta: numeroConta }
                    const diasSemExtrato = cobertura?.lacunas ?? []
                    const faltaDocumento = (cobertura?.estado === 'faltando' && semCompetencia.length === 0) || diasSemExtrato.length > 0
                    return (
                      <li key={`${tipo}|${conta ?? ''}`} className="min-w-0 space-y-2 py-3">
                        <h4 className="font-medium text-tinta">{titulo} · {identificacao}</h4>
                        {cobertura && <SituacaoDaCobertura cobertura={cobertura} />}
                        <DiasSemExtrato intervalos={diasSemExtrato} />
                        {faltaDocumento && banco !== 'desconhecido' && (
                          <Link to={importarPelaCobertura(alvo)} className="acao-painel">
                            {t(tipo === 'fatura' ? 'bancos.importarFaturaFaltante' : 'bancos.importarExtratoFaltante')}
                          </Link>
                        )}
                        {comprovantes.length > 0 && <ul className="space-y-2">
                          {comprovantes.map((documento, i) => <DetalheDocumento key={documento.doc.id ?? i}
                            documento={documento} competencia={ativa} onVerDocumento={onVerDocumento} alvo={alvo} />)}
                        </ul>}
                        {semCompetencia.length > 0 && (
                          <div className="text-sm text-tinta-fraca">
                            <p>{t('bancos.semCompetencia')}</p>
                            <ul className="-ms-2 [overflow-wrap:anywhere]">{semCompetencia.map((doc, i) => (
                              <li key={doc.id ?? i}>
                                <AtalhoDocumento doc={doc} competencia={ativa} onVerDocumento={onVerDocumento} />
                                <AtalhoRevisao doc={doc} alvo={alvo} />
                              </li>
                            ))}</ul>
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </details>
            </li>
          )
        })}
      </ul>}
    </section>
  )
}
