import { useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'

import { mesAbrev } from '../../domain/normalize/data'
import { temaDoBanco } from '../../domain/banks'
import { useT } from '../../i18n/IdiomaProvider'
import { escalaRobusta, alturaPct } from './escala-barras'
import type { MesFuturo } from '../../domain/agrupar'
import { useDinheiro } from '../../dados/DiscretoProvider'
import { LogoBanco } from '../LogoBanco'

type Props = {
  meses: MesFuturo[]
  /** Abre aquele mês na lista ao lado. */
  onSelecionar: (competencia: string) => void
}

function rotuloMes(comp: string): string {
  const [y, m] = comp.split('-').map(Number)
  return mesAbrev(new Date(y, (m ?? 1) - 1, 1))
}

/** A curva do que já está comprado: quanto cai em cada mês futuro, e de qual
 *  cartão.
 *
 *  A lista ao lado responde *quanto* mês a mês, mas exige ler quatro números
 *  e compará-los de cabeça; e não responde de quem é a dívida sem abrir cada
 *  mês. O desenho responde as duas de relance — a altura diz quanto, a cor
 *  diz de quem.
 *
 *  **A cor vem do catálogo `BANCOS`**, a mesma fonte dos cards de saldo. A
 *  marca real na legenda reforça a associação sem depender só do roxo do
 *  Nubank ou do vermelho do Bradesco. Cada barra também tem o valor no nome
 *  acessível, com a parte de cada banco. */
export function GraficoCompromissos({ meses, onSelecionar }: Props) {
  const formatBRL = useDinheiro()
  const semMovimento = useReducedMotion()
  const { t } = useT()
  const [emFoco, setEmFoco] = useState<string | null>(null)
  const [selecionado, setSelecionado] = useState<string | null>(null)

  // Uma barra sozinha não compara nada: é o número do card ao lado,
  // desenhado, ocupando meia tela.
  if (meses.length < 2) return null

  const escala = escalaRobusta(meses.map((m) => m.totalCents))
  const foco = meses.find((m) => m.competencia === emFoco)
    ?? meses.find((m) => m.competencia === selecionado)
    ?? meses[0]
  const intervaloDosRotulos = Math.ceil(meses.length / 6)
  const maximoDeBancos = Math.max(1, ...meses.map((m) => m.porBanco.length))

  // Só os bancos que aparecem — legenda com banco ausente é ruído, e nesta
  // tela ela é curta de propósito.
  const bancos = [...new Set(meses.flatMap((m) => m.porBanco.map((f) => f.bank)))]

  function detalhe(m: MesFuturo): string {
    return m.porBanco.map((f) => `${temaDoBanco(f.bank).nome} ${formatBRL(f.totalCents)}`).join(', ')
  }

  return (
    // `h-full` + a área das barras em `flex-1`: a lista de meses ao lado é
    // mais alta que este card, e a diferença virava faixa morta. Assim o
    // desenho cresce com a coluna em vez de flutuar no topo dela.
    // `min-w-0` pelo mesmo motivo do card irmao: filho de grid nao
    // encolhe abaixo do min-content sem isto.
    <div className="cartao cartao-grafico screen-only flex h-full min-w-0 flex-col p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="rotulo">{t('compGrafico.titulo')}</p>
        <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-tinta-tenue">
          {bancos.map((b) => (
            <li key={b} className="flex items-center gap-1.5">
              <LogoBanco bank={b} tamanho="xs" />
              {temaDoBanco(b).nome}
            </li>
          ))}
        </ul>
      </div>

      <div className="leitura-grafico mb-3 rounded-lg border border-borda bg-afundado px-3 py-2" data-prova="compromissos-por-banco">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <time dateTime={foco.competencia} className="rotulo">
            {rotuloMes(foco.competencia)} {foco.competencia.slice(0, 4)}
          </time>
          <span className="tabular whitespace-nowrap text-sm font-medium text-tinta">{formatBRL(foco.totalCents)}</span>
        </div>
        {/* Reserva as linhas do mês com mais bancos para as barras manterem a posição ao focar. */}
        <dl className="mt-1 grid content-start gap-1 text-xs" style={{ minHeight: `${maximoDeBancos * 1.25 - 0.25}rem` }}>
          {foco.porBanco.map(({ bank, totalCents }) => (
            <div key={bank} className="flex flex-wrap items-baseline justify-between gap-x-3">
              <dt className="text-tinta-fraca">{temaDoBanco(bank).nome}</dt>
              <dd className="tabular whitespace-nowrap text-tinta">{formatBRL(totalCents)}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex min-h-40 flex-1 items-end gap-0.5 border-b border-borda sm:gap-1.5" data-grafico="compromissos">
        {meses.map((m, i) => (
          <button
            key={m.competencia}
            type="button"
            onClick={() => {
              setSelecionado(m.competencia)
              onSelecionar(m.competencia)
            }}
            onMouseEnter={() => setEmFoco(m.competencia)}
            onMouseLeave={() => setEmFoco(null)}
            onFocus={() => setEmFoco(m.competencia)}
            onBlur={() => setEmFoco(null)}
            data-em-foco={emFoco === m.competencia || undefined}
            className="alvo-grafico relative flex h-full min-w-0 flex-1 flex-col justify-end rounded-sm pb-5 pt-1"
            aria-label={t('compGrafico.rotuloBarra', {
              mes: `${rotuloMes(m.competencia)} ${m.competencia.slice(0, 4)}`,
              total: formatBRL(m.totalCents),
              detalhe: detalhe(m),
            })}
          >
            {/* A pilha cresce de baixo para cima na ordem de `porBanco` (do
                maior para o menor), que é estável entre os meses — sem isso
                as faixas trocariam de lugar de coluna em coluna. */}
            <motion.span
              className="flex w-full max-w-10 flex-col-reverse justify-start self-center overflow-hidden rounded-t-sm motion-safe:transition-opacity motion-safe:duration-150"
              initial={semMovimento ? false : { height: 0 }}
              animate={{ height: `${alturaPct(m.totalCents, escala)}%` }}
              transition={{ type: 'spring', stiffness: 140, damping: 22 }}
              style={{
                opacity: emFoco === null || emFoco === m.competencia ? 1 : 0.52,
              }}
            >
              {m.porBanco.map((f) => (
                <span
                  key={f.bank}
                  data-banco={f.bank}
                  aria-hidden
                  className="w-full"
                  style={{
                    backgroundColor: temaDoBanco(f.bank).accent,
                    height: `${(f.totalCents / m.totalCents) * 100}%`,
                  }}
                />
              ))}
            </motion.span>
            {i % intervaloDosRotulos === 0 && (
              <span className="tabular absolute bottom-0 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] capitalize text-tinta-tenue">
                {rotuloMes(m.competencia)}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}
