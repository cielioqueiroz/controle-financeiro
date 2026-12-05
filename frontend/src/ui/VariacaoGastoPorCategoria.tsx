import { Link } from 'react-router-dom'
import type { TransacaoSalva } from '../aplicacao/consultas/historico'
import { useDinheiro } from '../dados/DiscretoProvider'
import { categoria, nomeCategoria } from '../domain/categorize/categorias'
import { nomeExibido } from '../domain/normalize/descricao'
import type { variacaoGastoPorCategoria } from '../domain/variacao-gasto'
import { provasDaTransacao } from '../domain/provas-documentos'
import { useT } from '../i18n/IdiomaProvider'

type Props = {
  variacao: ReturnType<typeof variacaoGastoPorCategoria<TransacaoSalva>>
  atual: string
  anterior: string
  semAtipicos: boolean
  documentos: ReadonlyMap<string, string>
}

export function VariacaoGastoPorCategoria({ variacao, atual, anterior, semAtipicos, documentos }: Props) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const escala = Math.max(1, ...variacao.categorias.map((item) => Math.abs(item.diferencaCents)))
  const comSinal = (centavos: number) => `${centavos > 0 ? '+' : ''}${dinheiro(centavos)}`

  return (
    <>
      <p className="mt-2 break-words text-sm text-tinta-fraca">
        {t(semAtipicos ? 'variacao.semAtipicos' : 'variacao.total', { valor: comSinal(variacao.diferencaCents) })}
      </p>
      {variacao.categorias.length === 0 && <p className="mt-2 text-sm text-tinta-fraca">{t('relatorios.semSaidas')}</p>}
      <ul className="mt-3 divide-y divide-borda">
        {variacao.categorias.map((item) => (
          <li key={item.slug}>
            <details>
              <summary className="min-h-11 cursor-pointer py-2">
                <span className="ms-1 break-words text-sm font-medium">{nomeCategoria(categoria(item.slug))}</span>{' '}
                <span className="tabular whitespace-nowrap text-sm">{comSinal(item.diferencaCents)}</span>
                <span className="mt-1 grid h-2 grid-cols-2 overflow-hidden rounded-full bg-afundado" aria-hidden="true">
                  <span className="border-e border-borda">
                    {item.diferencaCents < 0 && <span className="ms-auto block h-full bg-credito" style={{ width: `${-item.diferencaCents * 100 / escala}%` }} />}
                  </span>
                  <span>
                    {item.diferencaCents > 0 && <span className="block h-full bg-debito" style={{ width: `${item.diferencaCents * 100 / escala}%` }} />}
                  </span>
                </span>
              </summary>
              <div className="grid gap-3 pb-3 md:grid-cols-2">
                {([[t('variacao.atual'), atual, item.atual], [t('variacao.anterior'), anterior, item.anterior]] as const)
                  .map(([lado, periodo, parcela]) => (
                    <section key={lado} className="min-w-0 rounded-lg border border-borda p-3">
                      <h4 className="font-medium">{lado} · {periodo}</h4>
                      <p className="tabular text-sm">{dinheiro(parcela.totalCents)}</p>
                      {parcela.itens.length === 0 && <p className="mt-2 text-sm text-tinta-fraca">{t('relatorios.semSaidas')}</p>}
                      <ul className="mt-2 divide-y divide-borda">
                        {parcela.itens.map((tx) => (
                          <li key={tx.id} className="min-w-0 py-2 text-sm">
                            <Link className="break-words text-marca underline" to={`/lancamentos?transacao=${encodeURIComponent(tx.id)}`}>
                              {nomeExibido(tx)}
                            </Link>{' '}
                            <span className="tabular whitespace-nowrap">{dinheiro(tx.amount_cents)}</span>
                          </li>
                        ))}
                      </ul>
                      <ul className="flex flex-wrap gap-2">
                        {[...new Set(parcela.itens.flatMap(provasDaTransacao))].map((id, i) => (
                          <li key={id}>
                            <Link className="acao-painel break-all" to={`/faturas?documento=${encodeURIComponent(id)}`}>
                              {documentos.get(id) ?? t('variacao.documento', { n: i + 1 })}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </>
  )
}
