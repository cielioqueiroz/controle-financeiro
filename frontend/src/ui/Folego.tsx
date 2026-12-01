import { useMemo } from 'react'

import { temaDoBanco } from '../domain/banks'
import { dataLongaDe } from '../domain/normalize/data'
import type { FaturaAberta } from '../domain/aberto'
import type { DocParaSaldo, SaldoConta } from '../domain/saldos'
import { estimarFolego, HISTORICO_MINIMO_DIAS, liquidoCurtoPrazo, type DetalheFolego, type TxFolego } from '../domain/folego'
import { useT } from '../i18n/IdiomaProvider'
import { useDinheiro } from '../dados/DiscretoProvider'

type Props = {
  saldos: SaldoConta[]
  abertos: FaturaAberta[]
  documentos: DocParaSaldo[]
  /** O histórico inteiro, de todos os bancos: o ritmo de gasto não depende
   *  do filtro da tela. */
  txs: TxFolego[]
}

const mensagemFolego = {
  'datas-diferentes': 'folego.datasDiferentes',
  cartoes: 'folego.cartoes',
  cobertura: 'folego.cobertura',
  historico: 'folego.historico',
} as const

const mensagemDetalhe = {
  'saldo-desalinhado': 'folego.saldoDesalinhado',
  extrato: 'folego.extratoPendente',
  ciclo: 'folego.cicloPendente',
  'saldo-a-comprovar': 'folego.saldoAComprovar',
  'saldo-divergente': 'folego.saldoDivergente',
  fechamento: 'folego.fechamentoPendente',
  'total-a-pagar': 'folego.totalAPagarPendente',
  quitacao: 'folego.quitacaoAConferir',
  'transacao-sem-ciclo': 'folego.transacaoSemCiclo',
  'historico-minimo': 'folego.historicoMinimo',
  'sem-gasto': 'folego.semGasto',
} as const

type Traduzir = ReturnType<typeof useT>['t']
type Fonte = Extract<DetalheFolego, { fonte: unknown }>['fonte']

function dataFormatada(data: string): string {
  return dataLongaDe(new Date(`${data}T00:00:00`))
}

function nomeDaFonte(fonte: Fonte, documentos: DocParaSaldo[], saldos: SaldoConta[], t: Traduzir): string {
  const base = `${temaDoBanco(fonte.bank).nome} · ${t(fonte.docType === 'fatura' ? 'doc.fatura' : 'doc.extrato')}`
  if (!fonte.accountId) return `${base} · ${t('cobertura.contaDesconhecida')}`
  const contas = new Set([fonte.accountId])
  for (const doc of documentos) {
    if (doc.account_id && doc.bank === fonte.bank && doc.doc_type === fonte.docType) {
      contas.add(doc.account_id)
    }
  }
  if (fonte.docType === 'extrato') {
    for (const saldo of saldos) {
      if (saldo.accountId && saldo.bank === fonte.bank) contas.add(saldo.accountId)
    }
  }
  if (contas.size === 1) return base
  const n = [...contas].sort((a, b) => a.localeCompare(b)).indexOf(fonte.accountId) + 1
  return `${base} · ${t('cobertura.conta', { n })}`
}

function detalhar(
  detalhes: DetalheFolego[], documentos: DocParaSaldo[], saldos: SaldoConta[], t: Traduzir,
): string[] {
  return [...new Set(detalhes.map((detalhe) => {
    const params: Record<string, string | number> = {}
    if ('fonte' in detalhe) params.conta = nomeDaFonte(detalhe.fonte, documentos, saldos, t)
    if ('inicio' in detalhe) {
      params.inicio = dataFormatada(detalhe.inicio)
      params.fim = dataFormatada(detalhe.fim)
    }
    if ('data' in detalhe) params.data = dataFormatada(detalhe.data)
    if ('referencia' in detalhe) params.referencia = dataFormatada(detalhe.referencia)
    if (detalhe.tipo === 'historico-minimo') params.n = HISTORICO_MINIMO_DIAS
    return t(mensagemDetalhe[detalhe.tipo], params)
  }))]
}

function DetalhesFolego({ linhas }: { linhas: string[] }) {
  const { t } = useT()
  if (linhas.length === 0) return null
  return (
    <>
      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-tinta-fraca">
        {linhas.slice(0, 3).map((linha) => <li key={linha}>{linha}</li>)}
      </ul>
      {linhas.length > 3 && (
        <details className="mt-1 text-xs text-tinta-fraca">
          <summary className="min-h-11 cursor-pointer py-3 text-tinta">{t('folego.maisDetalhes')}</summary>
          <ul className="list-disc space-y-1 pl-4">
            {linhas.slice(3).map((linha) => <li key={linha}>{linha}</li>)}
          </ul>
        </details>
      )}
    </>
  )
}

export function Folego({ saldos, abertos, documentos, txs }: Props) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const liquido = useMemo(() => liquidoCurtoPrazo(saldos, abertos), [saldos, abertos])
  const estimativa = useMemo(() => estimarFolego(saldos, txs, documentos), [saldos, txs, documentos])

  if (!liquido && !estimativa) return null

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {liquido && (
        <div className="rounded-xl border border-carvao-700 bg-afundado px-4 py-3">
          <p className="text-xs uppercase tracking-widest text-tinta-tenue">{t('folego.liquido')}</p>
          <p className={`tabular mt-1 text-lg ${liquido.liquidoCents < 0 ? 'text-falha' : 'text-tinta'}`}>
            {dinheiro(liquido.liquidoCents)}
          </p>
          <p className="text-[11px] text-tinta-tenue">
            {t('folego.liquidoDetalhe', { seu: dinheiro(liquido.seuCents), deve: dinheiro(liquido.deveCents) })}
          </p>
          {liquido.semAberto.length > 0 && (
            <p className="mt-1 text-[11px] text-tinta-tenue">
              {t('folego.semAberto', {
                bancos: liquido.semAberto.map((b) => temaDoBanco(b).nome).join(', '),
              })}
            </p>
          )}
        </div>
      )}
      {estimativa && (
        <div className="rounded-xl border border-carvao-700 bg-afundado px-4 py-3">
          <p className="text-xs uppercase tracking-widest text-tinta-tenue">{t('folego.titulo')}</p>
          {'folego' in estimativa ? (
            <>
              <p className={`tabular mt-1 text-lg ${estimativa.folego.dias === 0 ? 'text-falha' : 'text-tinta'}`}>
                {t(estimativa.folego.dias === 1 ? 'folego.dia1' : 'folego.dias', { n: estimativa.folego.dias })}
              </p>
              <p className="text-xs text-tinta-tenue">
                {t('folego.detalhe', {
                  valor: dinheiro(estimativa.folego.gastoDiarioCents), n: estimativa.folego.janelaDias,
                })}{' '}
                {t('folego.dataBase', { data: dataLongaDe(new Date(`${estimativa.referencia}T00:00:00`)) })}
              </p>
              {estimativa.reservaCartoesCents !== null && (
                <p className="mt-1 text-xs text-tinta-tenue">
                  {t('folego.reservaCartoes', { valor: dinheiro(estimativa.reservaCartoesCents) })}
                </p>
              )}
            </>
          ) : (
            <>
              <p className="mt-1 text-sm font-medium text-tinta">{t('folego.indisponivel')}</p>
              <p className="mt-1 text-xs text-tinta-fraca">{t(mensagemFolego[estimativa.motivo])}</p>
              <DetalhesFolego linhas={detalhar(estimativa.detalhes, documentos, saldos, t)} />
            </>
          )}
        </div>
      )}
    </div>
  )
}
