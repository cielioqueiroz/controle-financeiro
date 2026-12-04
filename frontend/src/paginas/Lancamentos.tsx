import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { TransacaoSalva } from '../aplicacao/consultas/historico'
import { useRecorte } from '../dados/useRecorte'
import { useDados } from '../dados/DadosProvider'
import { BarraFiltros } from '../ui/BarraFiltros'
import { ListaTransacoes, type VistaTransacoes } from '../ui/listas/ListaTransacoes'
import { LinhaTransacao } from '../ui/listas/LinhaTransacao'
import { EditarCompra } from '../ui/EditarCompra'
import { ErroCarregar } from '../ui/ErroCarregar'
import { useT } from '../i18n/IdiomaProvider'

type Props = {
  onAprendeu?: () => void
}

/** As três vistas do histórico, que antes dividiam a tela do painel com os
 *  gráficos. Aqui elas têm a largura inteira — que é o que uma tabela de
 *  lançamentos precisa e o que a coluna estreita do painel não dava. */
export function Lancamentos({ onAprendeu }: Props) {
  const { t } = useT()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { txs, carregando, erro, filtros } = useRecorte()
  const vistaNaUrl = params.get('vista')
  const vista = vistaNaUrl === 'categoria' || vistaNaUrl === 'dia' || vistaNaUrl === 'todos'
    ? vistaNaUrl
    : filtros.categoria || filtros.busca ? 'todos' : 'categoria'
  const [editando, setEditando] = useState<TransacaoSalva | null>(null)
  const { todas, recarregar, aplicarEdicao } = useDados()
  const transacaoId = params.get('transacao')
  const selecionada = transacaoId ? todas?.find((tx) => tx.id === transacaoId) : undefined
  const tituloSelecao = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (transacaoId && !carregando && !erro) tituloSelecao.current?.focus()
  }, [transacaoId, carregando, erro])

  function abrirDocumento(id: string) {
    const proxima = new URLSearchParams(params)
    proxima.delete('transacao')
    proxima.set('documento', id)
    navigate(`/faturas?${proxima.toString()}`)
  }

  function limparSelecao() {
    const proxima = new URLSearchParams(params)
    proxima.delete('transacao')
    setParams(proxima, { replace: true })
  }

  function atualizarLista(mudanca: { vista?: VistaTransacoes; q?: string; cat?: string | null }) {
    const proxima = new URLSearchParams(params)
    proxima.set('vista', mudanca.vista ?? vista)
    for (const chave of ['q', 'cat'] as const) {
      const valor = mudanca[chave]
      if (valor === undefined) continue
      if (valor) proxima.set(chave, valor)
      else proxima.delete(chave)
    }
    setParams(proxima, { replace: true })
  }

  return (
    <div className="mt-6">
      {!transacaoId && <BarraFiltros />}

      <div className="cartao">
        {carregando ? (
          <p className="px-6 py-16 text-center text-sm text-tinta-fraca">{t('docs.carregando')}</p>
        ) : erro ? (
          <ErroCarregar mensagem={t(erro)} onTentar={recarregar} />
        ) : transacaoId ? (
          <section>
            <header className="flex flex-wrap items-center justify-between gap-x-3 border-b border-carvao-800 px-4 py-2 sm:px-5">
              <h2 ref={tituloSelecao} tabIndex={-1} className="text-xs uppercase tracking-widest text-tinta-tenue">
                {t('lancamentos.transacaoSelecionada')}
              </h2>
              <button type="button" className="acao-painel" onClick={limparSelecao}>
                {t('lancamentos.voltarAoRecorte')}
              </button>
            </header>
            {selecionada ? (
              <ul className="py-2">
                <LinhaTransacao t={selecionada} onEditar={setEditando} onVerDocumento={(tx) => abrirDocumento(tx.document_id)} mostrarCategoria />
              </ul>
            ) : (
              <p role="status" className="px-6 py-10 text-center text-sm text-tinta-fraca">
                {t('lancamentos.transacaoAusente')}
              </p>
            )}
          </section>
        ) : todas?.length === 0 ? (
          <p className="px-6 py-16 text-center text-sm text-tinta-fraca">
            {t('estado.vazioCorpo')}
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-borda px-4 py-3 sm:px-5">
              <h2 className="font-display text-lg font-semibold text-tinta">{t('dash.lancamentos')}</h2>
              <div role="group" aria-label={t('lancamentos.agrupamento')}
                className="grid w-full grid-cols-3 gap-1 rounded-xl border border-borda bg-afundado p-1 sm:w-auto">
                <AbaVista ativa={vista === 'categoria'} onClick={() => atualizarLista({ vista: 'categoria' })}>
                  {t('dash.porCategoria')}
                </AbaVista>
                <AbaVista ativa={vista === 'dia'} onClick={() => atualizarLista({ vista: 'dia' })}>
                  {t('dash.porDia')}
                </AbaVista>
                <AbaVista ativa={vista === 'todos'} onClick={() => atualizarLista({ vista: 'todos' })}>
                  {t('dash.todos')}
                </AbaVista>
              </div>
            </div>

            <ListaTransacoes
              txs={txs}
              vista={vista}
              termo={filtros.busca}
              cat={filtros.categoria}
              onTermo={(q) => atualizarLista({ q })}
              onCat={(cat) => atualizarLista({ cat })}
              onLimpar={() => atualizarLista({ q: '', cat: null })}
              onEditar={setEditando}
              onVerDocumento={(tx) => abrirDocumento(tx.document_id)}
            />
          </>
        )}
      </div>

      {/* Editar continua modal: é ação pontual sobre uma linha da lista, e
          virar página perderia o lugar onde a pessoa estava. */}
      {editando && (
        <EditarCompra
          tx={editando}
          onFechar={() => setEditando(null)}
          onSalvo={aplicarEdicao}
          onAprendeu={onAprendeu}
        />
      )}
    </div>
  )
}

function AbaVista({
  ativa,
  onClick,
  children,
}: {
  ativa: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={ativa}
      onClick={onClick}
      className={`relative inline-flex min-h-11 items-center justify-center rounded-lg px-2 py-1.5 text-center text-xs leading-tight transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-marca sm:px-3 ${
        ativa ? 'text-carvao-950' : 'text-tinta-fraca hover:text-tinta'
      }`}
    >
      {ativa && (
        <motion.span
          layoutId="pilula-vista"
          className="absolute inset-0 rounded-lg bg-tinta"
          transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        />
      )}
      <span className="relative z-10">{children}</span>
    </button>
  )
}
