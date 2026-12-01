import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { porCategoriaDetalhado, porDia } from '../domain/agrupar'
import type { TransacaoSalva } from '../aplicacao/consultas/historico'
import { useRecorte } from '../dados/useRecorte'
import { useDados } from '../dados/DadosProvider'
import { BarraFiltros } from '../ui/BarraFiltros'
import { ListaPorCategoria } from '../ui/listas/ListaPorCategoria'
import { ListaPorDia } from '../ui/listas/ListaPorDia'
import { ListaTodos } from '../ui/listas/ListaTodos'
import { LinhaTransacao } from '../ui/listas/LinhaTransacao'
import { EditarCompra } from '../ui/EditarCompra'
import { ErroCarregar } from '../ui/ErroCarregar'
import { useT } from '../i18n/IdiomaProvider'

type Vista = 'categoria' | 'dia' | 'todos'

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
  const { txs, resumo, carregando, erro, vazio, filtros, setFiltros } = useRecorte()
  // Chegar com `cat` ou `q` na URL é chegar procurando: veio do clique numa
  // fatia do donut, ou de um link salvo. A vista "por categoria" ignoraria os
  // dois e mostraria o agrupamento inteiro, como se o clique não tivesse
  // acontecido — então quem chega assim abre direto na vista que filtra.
  const [vista, setVista] = useState<Vista>(
    filtros.categoria || filtros.busca || params.get('vista') === 'todos' ? 'todos' : 'categoria',
  )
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

  const grupos = useMemo(() => vista === 'categoria' ? porCategoriaDetalhado(txs) : [], [txs, vista])
  const dias = useMemo(() => vista === 'dia' ? porDia(txs) : [], [txs, vista])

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
        ) : vazio ? (
          <p className="px-6 py-16 text-center text-sm text-tinta-fraca">
            {t('estado.vazioCorpo')}
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-carvao-800 px-4 py-2 sm:px-5 sm:py-3">
              <p className="tabular text-xs uppercase tracking-widest text-tinta-tenue">
                {t('dash.lancamentos')}
              </p>
              <div className="flex gap-0.5 rounded-full border border-carvao-700 bg-carvao-900 p-0.5">
                <AbaVista ativa={vista === 'categoria'} onClick={() => setVista('categoria')}>
                  {t('dash.porCategoria')}
                </AbaVista>
                <AbaVista ativa={vista === 'dia'} onClick={() => setVista('dia')}>
                  {t('dash.porDia')}
                </AbaVista>
                <AbaVista ativa={vista === 'todos'} onClick={() => setVista('todos')}>
                  {t('dash.todos')}
                </AbaVista>
              </div>
            </div>

            {vista === 'categoria' ? (
              <ListaPorCategoria
                grupos={grupos}
                totalCents={resumo.gastoCents}
                onEditar={setEditando}
                onVerDocumento={(tx) => abrirDocumento(tx.document_id)}
              />
            ) : vista === 'dia' ? (
              <ListaPorDia grupos={dias} onEditar={setEditando}
                onVerDocumento={(tx) => abrirDocumento(tx.document_id)} />
            ) : (
              <ListaTodos
                txs={txs}
                onEditar={setEditando}
                termo={filtros.busca}
                cat={filtros.categoria}
                onTermo={(busca) => setFiltros({ busca })}
                onCat={(categoria) => setFiltros({ categoria })}
                onVerDocumento={(tx) => abrirDocumento(tx.document_id)}
              />
            )}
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
      onClick={onClick}
      // `min-h-11` no celular: a pílula tinha 26px de altura, metade do
      // alvo de toque mínimo. No desktop ela volta a ser discreta.
      className={`relative inline-flex min-h-11 items-center rounded-full px-3 text-xs transition-colors sm:min-h-0 sm:py-1 ${
        ativa ? 'text-carvao-950' : 'text-tinta-fraca hover:text-tinta'
      }`}
    >
      {ativa && (
        <motion.span
          layoutId="pilula-vista"
          className="absolute inset-0 rounded-full bg-tinta"
          transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        />
      )}
      <span className="relative z-10">{children}</span>
    </button>
  )
}
