import { motion, AnimatePresence } from 'motion/react'

import { mesAbrev } from '../domain/normalize/data'
import { useT } from '../i18n/IdiomaProvider'
import type { MesFuturo } from '../domain/agrupar'
import { useDinheiro } from '../dados/DiscretoProvider'
import { agruparMesesIguais } from './compromissos-agrupados'
import { LogoBanco } from './LogoBanco'

type Props = {
  meses: MesFuturo[]
  /** Mês expandido, ou `null`. Controlado de fora porque o gráfico ao lado
   *  abre o mês clicado nesta lista: com o estado aqui dentro, as duas peças
   *  discordariam sobre qual mês está aberto. */
  aberto: string | null
  onAlternar: (competencia: string | null) => void
}

function rotuloMes(comp: string): string {
  const [y, m] = comp.split('-').map(Number)
  return `${mesAbrev(new Date(y, (m ?? 1) - 1, 1))} ${y}`
}

/** Compromissos futuros: as parcelas que ainda vão cair, mês a mês. É
 *  projeção (não está no banco), então não infla os totais atuais nem
 *  duplica quando a próxima fatura chegar. */
export function CompromissosFuturos({ meses, aberto, onAlternar }: Props) {
  const formatBRL = useDinheiro()
  const { t } = useT()
  if (meses.length === 0) return null

  const totalCents = meses.reduce((a, m) => a + m.totalCents, 0)
  const qtd = meses.reduce((a, m) => a + m.itens.length, 0)

  return (
    // `min-w-0`: como filho de grid, o padrao e `min-width: auto`, que
    // recusa encolher abaixo do min-content — o card ficava 414px numa
    // coluna de 342 e rolava a pagina de lado a 390px.
    <div className="screen-only min-w-0 cartao">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 border-b border-carvao-800 px-4 py-4 sm:px-5">
        <div>
          <p className="rotulo">
            {t('comp.titulo')}
          </p>
          <p className="text-xs text-tinta-fraca">
            {t(qtd === 1 ? 'comp.aVencerSing' : 'comp.aVencerPlur', { n: qtd })}
          </p>
        </div>
        <div className="text-right">
          <p className="tabular text-xl text-tinta">{formatBRL(totalCents)}</p>
          <p className="text-[10px] text-tinta-tenue">{t('comp.somaVencer')}</p>
        </div>
      </div>

      <ul className="divide-y divide-carvao-800">
        {agruparMesesIguais(meses).map((g) => {
          // O gráfico ao lado abre um MÊS; o grupo abre se o mês está nele.
          const open = g.meses.some((m) => m.competencia === aberto)
          const varios = g.meses.length > 1
          const porMes = g.meses[0].totalCents
          return (
            <li key={g.inicio}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => onAlternar(open ? null : g.inicio)}
                className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2.5 text-left transition-colors hover:bg-carvao-850 sm:px-5"
              >
                <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <span className="min-w-0">
                    <span className="block text-sm text-tinta">
                      <time dateTime={g.inicio} className="inline-block">{rotuloMes(g.inicio)}</time>
                      {varios && <> – <time dateTime={g.fim} className="inline-block">{rotuloMes(g.fim)}</time></>}
                    </span>{' '}
                    <span className="tabular block text-[11px] text-tinta-tenue">
                      {varios ? t('comp.nMeses', { n: g.meses.length }) : `${g.itens.length}×`}
                    </span>
                  </span>{' '}
                  <span className="tabular ml-auto whitespace-nowrap text-sm text-tinta">
                    {formatBRL(porMes)}
                    {varios && <span className="text-[11px] text-tinta-tenue">{t('comp.porMes')}</span>}
                  </span>
                </span>
                <motion.span animate={{ rotate: open ? 90 : 0 }} className="text-tinta-tenue" aria-hidden>
                  ›
                </motion.span>
              </button>
              <AnimatePresence initial={false}>
                {open && (
                  <motion.ul
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22 }}
                    className="overflow-hidden bg-carvao-950/40 px-4 py-1 sm:px-5"
                  >
                    {g.itens.map((it, i) => (
                      <li key={i} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2 py-1.5 text-sm">
                        <LogoBanco bank={it.bank} tamanho="xs" />
                        <div className="min-w-0">
                          <p className="wrap-anywhere text-tinta-fraca">{it.descricao}</p>
                          <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-2">
                            <span className="tabular rounded-sm bg-carvao-800 px-1.5 py-0.5 text-[10px] text-tinta-fraca">
                              {it.de === it.ate ? it.de : `${it.de}–${it.ate}`}/{it.total}
                            </span>
                            <span className="tabular whitespace-nowrap text-tinta">{formatBRL(it.amountCents)}</span>
                          </div>
                        </div>
                      </li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
