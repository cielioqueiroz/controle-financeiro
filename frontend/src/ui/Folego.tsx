import { useMemo } from 'react'

import { BANCOS } from '../domain/banks'
import type { Bank } from '../domain/pdf/detect'
import { dataLongaDe } from '../domain/normalize/data'
import type { FaturaAberta } from '../domain/aberto'
import type { DocParaSaldo, SaldoConta } from '../domain/saldos'
import { estimarFolego, liquidoCurtoPrazo, type TxFolego } from '../domain/folego'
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
                bancos: liquido.semAberto.map((b) => (BANCOS[b as Bank] ?? BANCOS.desconhecido).nome).join(', '),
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
            </>
          )}
        </div>
      )}
    </div>
  )
}
