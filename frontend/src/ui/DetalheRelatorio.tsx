import { useEffect, useId, useRef } from 'react'
import type { TransacaoSalva } from '../aplicacao/consultas/historico'
import { BANCOS } from '../domain/banks'
import type { Bank } from '../domain/pdf/detect'
import { nomeExibido } from '../domain/normalize/descricao'
import { useDinheiro } from '../dados/DiscretoProvider'
import { rotuloPeriodo } from '../dados/periodo'
import { useT } from '../i18n/IdiomaProvider'
import { Cartao } from './Cartao'
import { Procedencia } from './Procedencia'
import { LogoBanco } from './LogoBanco'

type Props = {
  titulo: string
  txs: TransacaoSalva[]
  periodo: string
  onFechar: () => void
  onVerDocumento?: (id: string) => void
  /** Quanto cada transação soma ao valor, no sinal dele. Sem ela, o valor é
   *  um gasto e a contribuição é o próprio `amount_cents`. */
  contribuicao?: (tx: TransacaoSalva) => number
  descricao?: string
  rotuloFechar?: string
}

/** Recebe exatamente as transações que compõem o valor clicado, sem refazer
 * o recorte pela URL de mês (um relatório pode atravessar dois anos). */
export function DetalheRelatorio({
  titulo, txs, periodo, onFechar, onVerDocumento, contribuicao = (tx) => tx.amount_cents, descricao, rotuloFechar,
}: Props) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const id = useId()
  const cabecalho = useRef<HTMLHeadingElement>(null)
  useEffect(() => { cabecalho.current?.focus() }, [])
  const documentos = new Map<string, TransacaoSalva[]>()
  for (const tx of txs) {
    const grupo = documentos.get(tx.document_id) ?? []
    grupo.push(tx)
    documentos.set(tx.document_id, grupo)
  }
  return (
    <Cartao aria-labelledby={id} data-prova="detalhe-relatorio">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="rotulo">{t('relatorios.detalheTitulo')}</p>
          <h3 id={id} ref={cabecalho} tabIndex={-1} className="mt-1 break-words text-lg font-semibold">{titulo}</h3>
          <p className="tabular mt-2 text-xl">{dinheiro(txs.reduce((soma, tx) => soma + contribuicao(tx), 0))}</p>
        </div>
        <button type="button" className="acao-painel" onClick={onFechar}>{rotuloFechar ?? t('relatorios.voltarGrafico')}</button>
      </div>
      <Procedencia txs={txs} periodo={periodo} />
      <p className="mb-4 text-sm text-tinta-fraca">{descricao ?? t('relatorios.detalheDescricao')}</p>
      <div className="space-y-3">
        {[...documentos].map(([documento, transacoes]) => {
          const primeira = transacoes[0]
          return (
            <details key={documento} className="group rounded-lg border border-borda">
              <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2.5 hover:bg-afundado group-open:rounded-b-none group-open:bg-afundado [&::-webkit-details-marker]:hidden">
                <span className="flex min-w-0 flex-1 basis-32 items-center gap-2">
                  <LogoBanco bank={primeira.bank} tamanho="xs" />
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-medium">{BANCOS[primeira.bank as Bank]?.nome ?? primeira.bank}</span>{' '}
                    <span className="block text-xs text-tinta-fraca">
                      {t(primeira.doc_type === 'fatura' ? 'doc.fatura' : 'doc.extrato')}{' · '}
                      <time dateTime={primeira.competencia} className="whitespace-nowrap">
                        {rotuloPeriodo('mes', new Date(`${primeira.competencia}-01T12:00:00`))}
                      </time>
                    </span>
                  </span>
                </span>{' '}
                <span className="ms-auto flex min-w-0 items-center gap-2">
                  <span className="tabular break-words text-right text-sm font-medium">
                    {dinheiro(transacoes.reduce((soma, tx) => soma + contribuicao(tx), 0))}
                  </span>
                  <svg aria-hidden viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"
                    className="h-4 w-4 shrink-0 text-tinta-fraca transition-transform group-open:rotate-180 motion-reduce:transition-none">
                    <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              </summary>
              <div className="border-t border-borda px-3">
                {onVerDocumento && <button type="button" className="acao-painel my-3" onClick={() => onVerDocumento(documento)}>
                  {t('relatorios.verDocumento')}
                </button>}
                <ul className="divide-y divide-borda">
                  {transacoes.map((tx) => (
                    <li key={tx.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3 text-sm">
                      <div className="min-w-0 basis-40 flex-1">
                        <time className="tabular text-xs text-tinta-tenue" dateTime={tx.date}>{tx.date.split('-').reverse().join('/')}</time>
                        <p className="break-words">{nomeExibido(tx)}</p>
                        {/* A descrição crua fica à vista aqui: é a vista de auditoria contra o PDF. */}
                        {nomeExibido(tx) !== tx.description && <p className="break-words text-xs text-tinta-fraca">{tx.description}</p>}
                      </div>
                      <span className="tabular whitespace-nowrap">{dinheiro(contribuicao(tx))}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </details>
          )
        })}
      </div>
    </Cartao>
  )
}
