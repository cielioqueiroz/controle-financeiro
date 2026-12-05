import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { enderecoDoFechamento } from '../dados/alvo-da-cobertura'
import { rotuloPeriodo } from '../dados/periodo'
import type { ItemDaImportacao } from '../dados/resumo-da-importacao'
import { useT } from '../i18n/IdiomaProvider'

const estados = ['salvo', 'existente', 'ignorado', 'falhou', 'pendente'] as const

export function ResumoDaImportacao({ itens, focar }: { itens: ItemDaImportacao[]; focar?: boolean }) {
  const { t } = useT()
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focar) titulo.current?.focus()
  }, [focar])
  const contagem = { salvo: 0, existente: 0, ignorado: 0, falhou: 0, pendente: 0 }
  const competencias = new Set<string>()
  for (const item of itens) {
    contagem[item.estado] += 1
    if (item.competencia) competencias.add(item.competencia)
  }

  return (
    <section className="cartao mb-5 p-4 sm:p-5" aria-labelledby="resumo-da-importacao" data-prova="resumo-da-importacao">
      <h2 id="resumo-da-importacao" tabIndex={-1} ref={titulo} className="font-display text-xl text-tinta">{t('fila.resumo')}</h2>
      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {estados.map((estado) => (
          <div key={estado} className="min-w-0 rounded-lg border border-borda bg-afundado px-2.5 py-2">
            <dt className="text-xs text-tinta-fraca">{t(`fila.resultado.${estado}`)}</dt>
            <dd className="tabular text-base font-semibold text-tinta">{contagem[estado]}</dd>
          </div>
        ))}
      </dl>
      <details open className="mt-3">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-tinta">{t('fila.arquivos')}</summary>
        <ul className="divide-y divide-borda border-y border-borda">
          {itens.map(({ nome, estado, motivo, documentoId, competencia }, i) => (
            <li key={i} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 py-2">
              <div className="min-w-0 flex-1 basis-40">
                <p className="wrap-anywhere text-sm font-medium text-tinta">{nome}</p>
                <p className="mt-0.5 text-xs text-tinta-fraca">
                  {t(`fila.arquivo.${estado}`)}{motivo && <> · {t(motivo)}</>}
                </p>
              </div>
              {documentoId && (
                <Link className="acao-painel" to={'/faturas?' + new URLSearchParams({
                  documento: documentoId, ...(competencia && { competencia }),
                })}>{t('relatorios.verDocumento')}</Link>
              )}
            </li>
          ))}
        </ul>
      </details>
      {competencias.size > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {[...competencias].sort().map((comp) => (
            <li key={comp}>
              <Link className="acao-painel" to={enderecoDoFechamento(comp)}>
                {t('fechamento.ver')} · {rotuloPeriodo('mes', new Date(comp + '-01T12:00:00'))}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
