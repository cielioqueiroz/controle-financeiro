import { useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'

import { mesAbrev } from '../../domain/normalize/data'
import { useT } from '../../i18n/IdiomaProvider'
import { escalaRobusta, alturaPct } from './escala-barras'
import type { GrupoDia } from '../../domain/agrupar'
import type { TransacaoSalva } from '../../aplicacao/consultas/historico'
import { useDinheiro } from '../../dados/DiscretoProvider'
import { DadosDoGrafico } from './DadosDoGrafico'

type Props = {
  /** Dias do período, como `porDia` devolve (mais recente primeiro). */
  dias: GrupoDia<TransacaoSalva>[]
  /** Leva a tela para aquele dia. */
  onSelecionar: (dia: string) => void
  /** O dia que o recorte está mostrando (YYYY-MM-DD), quando o gráfico
   *  desenha um pano de fundo maior que o recorte — o caso de Dia e Semana.
   *  Pinta a barra de `--color-marca`: sem isso, quem abre o dia 10 vê o mês
   *  inteiro e perde de vista onde está. */
  destaque?: string | null
  /** O que o desenho cobre, quando é MAIS que o recorte da tela. Sem isto o
   *  "média R$ 120" do cabeçalho seria lido como média do dia aberto, que é
   *  outro número — o gráfico estaria respondendo uma pergunta e parecendo
   *  responder outra. */
  contexto?: string | null
}

/** "2026-07-14" → "14/jul" (mês na locale ativa). Data local, sem fuso. */
function rotuloDia(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d}/${mesAbrev(new Date(y, (m ?? 1) - 1, d))}`
}

/** O ritmo do período: quanto saiu em cada dia.
 *
 *  Ocupa a metade do painel que ficava VAZIA quando não há dois meses de
 *  competência para o gráfico de evolução desenhar — situação normal de quem
 *  acabou de importar as primeiras faturas. Este responde com um mês só,
 *  porque a pergunta é outra: o donut diz *em que* o dinheiro foi, a evolução
 *  diz *como o mês se compara*, e este diz **quando** — onde estão os picos.
 *
 *  Só as saídas. Entrada de salário no dia 5 é uma barra que esmagaria todas
 *  as outras numa escala compartilhada.
 *
 *  **A escala não é o máximo** (ver `escala-barras.ts`): um pagamento de
 *  empréstimo de R$ 41.653 num mês de compras de dezenas achatava as outras
 *  38 barras contra o chão. A escala vai até o maior dia **não discrepante**,
 *  e quem passa disso é desenhado cortado, com a serrilha à vista e o aviso
 *  no cabeçalho — a distorção é local e declarada, em vez de global e muda,
 *  que é o que uma escala logarítmica faria.
 *
 *  **As cores dizem três coisas, e só três.** O campo em repouso é a
 *  ardósia da paleta do Ambit; o pico é coral; o dia aberto é azul-petróleo.
 *  Ao passar o mouse, as outras barras recuam para a leitura ficar focada.
 *
 *  Clicar num dia leva a tela para ele, como clicar num mês na evolução. */
export function GraficoDiario({ dias, onSelecionar, destaque, contexto }: Props) {
  const formatBRL = useDinheiro()
  const semMovimento = useReducedMotion()
  const { t } = useT()
  const [emFoco, setEmFoco] = useState<string | null>(null)

  // Em ordem cronológica: a leitura é da esquerda para a direita, ao
  // contrário da lista, que quer o mais recente no topo.
  const comGasto = [...dias].filter((d) => d.gastoCents > 0).sort((a, b) => (a.dia < b.dia ? -1 : 1))

  // Nada gasto no período: não há ritmo, e quem decide o que pôr no lugar é
  // a página. O limite era `< 2` e derrubava o gráfico inteiro sempre que o
  // recorte era um Dia — que é justamente quando ele tem MAIS a dizer, desde
  // que o desenho seja o mês em volta. Ver `doMesCalendario`.
  if (comGasto.length === 0) return null

  const escala = escalaRobusta(comGasto.map((d) => d.gastoCents))
  const total = comGasto.reduce((s, d) => s + d.gastoCents, 0)
  const media = Math.round(total / comGasto.length)
  const foco = comGasto.find((d) => d.dia === emFoco)
  const ativo = comGasto.find((d) => d.dia === destaque)
  const maior = comGasto.reduce((a, b) => (b.gastoCents > a.gastoCents ? b : a))
  // A faixa de leitura, em ordem de urgência: o que o mouse aponta, senão o
  // dia que a tela está mostrando, senão o pico. Nessa ordem porque cada uma
  // responde a uma pergunta mais imediata que a seguinte.
  const emLeitura = foco ?? ativo ?? maior
  // A régua da média só entra se couber no desenho: com escala cortada ela
  // pode cair acima do teto, e uma linha grudada no topo não informa nada.
  const mediaPct = media > 0 && media < escala.teto ? alturaPct(media, escala) : null

  const titulo = t('diario.titulo')

  return (
    <div className="min-w-0" data-prova="grafico-diario">
      <header className="mb-3">
        <h3 className="font-display text-lg font-semibold text-tinta">
          {titulo}{contexto && <> <span className="ms-2 inline-block text-xs font-normal text-tinta-fraca">{contexto}</span></>}
        </h3>
        <p className="mt-1 text-xs text-tinta-fraca">{t('grafico.diarioDescricao')}</p>
        <p className="mt-1.5 text-xs text-tinta-tenue">
          {t('diario.resumo', { dias: String(comGasto.length), media: formatBRL(media) })}
        </p>
      </header>

      <div className="leitura-grafico mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-3 gap-y-1 rounded-xl border border-borda bg-afundado px-3.5 py-2.5">
        <time dateTime={emLeitura.dia} className="rotulo col-span-2">{rotuloDia(emLeitura.dia)}</time>
        <p className="tabular min-w-0 text-base font-medium text-debito [overflow-wrap:anywhere]">
          {formatBRL(-emLeitura.gastoCents)}
        </p>
        <p className="text-right text-xs text-tinta-fraca">
          {t(emLeitura.itens.length === 1 ? 'diario.lancamento1' : 'diario.lancamentos', {
            n: String(emLeitura.itens.length),
          })}
        </p>
      </div>

      <div className="overflow-x-auto" data-grafico="diario">
        <div style={{ minWidth: comGasto.length * 8 }}>
          <div className="relative h-40 sm:h-48">
            <div className="flex h-full items-end gap-0.5 border-b border-borda">
              {comGasto.map((d) => {
                const cortada = d.gastoCents > escala.teto
                const ehAtivo = d.dia === destaque
                const tomDaBarra = ehAtivo
                  ? 'bg-grafico-acumulado'
                  : d.dia === maior.dia
                    ? 'bg-grafico-saida'
                    : 'bg-grafico-neutro'
                const destacada = emFoco === null || emFoco === d.dia
                return (
                  <button
                    key={d.dia}
                    type="button"
                    onClick={() => onSelecionar(d.dia)}
                    onMouseEnter={() => setEmFoco(d.dia)}
                    onMouseLeave={() => setEmFoco(null)}
                    onFocus={() => setEmFoco(d.dia)}
                    onBlur={() => setEmFoco(null)}
                    aria-current={ehAtivo ? 'date' : undefined}
                    aria-label={t(cortada ? 'diario.rotuloBarraCortada' : 'diario.rotuloBarra', {
                      dia: rotuloDia(d.dia),
                      valor: formatBRL(d.gastoCents),
                    })}
                    data-em-foco={emFoco === d.dia || undefined}
                    className="alvo-grafico flex h-full min-w-1.5 flex-1 flex-col justify-end rounded-sm px-px pt-1 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-marca"
                  >
                    <motion.span
                      className={`relative w-full rounded-t-sm motion-safe:transition-opacity motion-safe:duration-150 ${tomDaBarra}`}
                      initial={semMovimento ? false : { height: 0 }}
                      animate={{ height: `${alturaPct(d.gastoCents, escala)}%` }}
                      transition={{ type: 'spring', stiffness: 140, damping: 22 }}
                      style={{ opacity: destacada ? 1 : 0.52 }}
                    >
                      {cortada && (
                        <span
                          aria-hidden
                          className="absolute inset-x-0 top-0 h-2 rounded-t-sm"
                          style={{
                            backgroundImage:
                              'repeating-linear-gradient(135deg, var(--color-carvao-900) 0 2px, transparent 2px 4px)',
                          }}
                        />
                      )}
                    </motion.span>
                  </button>
                )
              })}
            </div>

            {mediaPct !== null && (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 flex justify-end border-t border-dashed"
                style={{ bottom: `${mediaPct}%`, borderTopColor: 'var(--color-linha-grafico)' }}
              >
                <span className="tabular -mt-2 rounded-sm bg-carvao-900 px-1 text-[10px] text-tinta-fraca">
                  {t('diario.media')}
                </span>
              </div>
            )}
          </div>
          <div className="tabular flex justify-between gap-3 py-1.5 text-[11px] text-tinta-tenue">
            <time dateTime={comGasto[0].dia} className="whitespace-nowrap">{rotuloDia(comGasto[0].dia)}</time>
            {comGasto.length > 1 && (
              <time dateTime={comGasto[comGasto.length - 1].dia} className="whitespace-nowrap">
                {rotuloDia(comGasto[comGasto.length - 1].dia)}
              </time>
            )}
          </div>
        </div>
      </div>

      {escala.cortados > 0 && (
        <p className="tabular mt-1 text-xs leading-relaxed text-tinta-tenue">
          {t('diario.escala', { teto: formatBRL(escala.teto) })} ·{' '}
          {t(escala.cortados === 1 ? 'diario.acima1' : 'diario.acima', { n: String(escala.cortados) })}
        </p>
      )}

      <DadosDoGrafico titulo={titulo} prova="dados-diario">
        {() => (
          <ul className="max-h-80 divide-y divide-borda overflow-y-auto rounded-lg border border-borda">
            {comGasto.map((d) => (
              <li key={d.dia}>
                <button
                  type="button"
                  onClick={() => onSelecionar(d.dia)}
                  aria-current={d.dia === destaque ? 'date' : undefined}
                  className="alvo-grafico flex min-h-11 w-full flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-3 py-2.5 text-left text-sm text-tinta focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-marca aria-[current=date]:bg-afundado"
                >
                  <time dateTime={d.dia} className="whitespace-nowrap font-medium">{rotuloDia(d.dia)}</time>{' '}
                  <span className="tabular min-w-0 text-right [overflow-wrap:anywhere]">{formatBRL(d.gastoCents)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DadosDoGrafico>
    </div>
  )
}
