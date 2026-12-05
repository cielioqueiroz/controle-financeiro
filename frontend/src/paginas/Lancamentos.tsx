import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { provasDaTransacao } from '../domain/provas-documentos'
import type { TransacaoSalva } from '../aplicacao/consultas/historico'
import { useRecorte } from '../dados/useRecorte'
import { useDados } from '../dados/DadosProvider'
import { BarraFiltros } from '../ui/BarraFiltros'
import { FiltrosFavoritos } from '../ui/FiltrosFavoritos'
import { escreverFiltros } from '../dados/filtros'
import { ListaTransacoes, type VistaTransacoes } from '../ui/listas/ListaTransacoes'
import { LinhaTransacao } from '../ui/listas/LinhaTransacao'
import { ComprovantesTransacao } from '../ui/listas/ComprovantesTransacao'
import { EditarCompra } from '../ui/EditarCompra'
import { RevisaoDeVinculos } from '../ui/RevisaoDeVinculos'
import { ErroCarregar } from '../ui/ErroCarregar'
import { useT } from '../i18n/IdiomaProvider'

type Props = {
  perfilId?: string
  onAprendeu?: () => void
}

/** As três vistas do histórico, que antes dividiam a tela do painel com os
 *  gráficos. Aqui elas têm a largura inteira — que é o que uma tabela de
 *  lançamentos precisa e o que a coluna estreita do painel não dava. */
export function Lancamentos({ onAprendeu, perfilId }: Props) {
  const { t } = useT()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { state } = useLocation()
  const transacaoId = params.get('transacao')
  const documentoDoRecorte = params.get('documento')
  const documentoId = transacaoId ? null : documentoDoRecorte
  const estado = state as { buscaDocumentos?: unknown; abertaNaLista?: unknown } | null
  const { txs, carregando, erro, filtros } = useRecorte(!documentoId && !transacaoId)
  const vistaNaUrl = params.get('vista')
  const vista = vistaNaUrl === 'categoria' || vistaNaUrl === 'dia' || vistaNaUrl === 'todos'
    ? vistaNaUrl
    : documentoId || filtros.categoria || filtros.busca ? 'todos' : 'categoria'
  const [editando, setEditando] = useState<TransacaoSalva | null>(null)
  const { todas, docsSaldo, recarregar, aplicarEdicao } = useDados()
  const selecionada = transacaoId ? todas?.find((tx) => tx.id === transacaoId) : undefined
  const transacoesDoDocumento = useMemo(
    () => documentoId ? (todas ?? []).filter((tx) => provasDaTransacao(tx).includes(documentoId)) : null,
    [documentoId, todas],
  )
  const lancamentos = transacoesDoDocumento ?? txs
  const tituloSelecao = useRef<HTMLHeadingElement>(null)
  const transacaoAnterior = useRef(transacaoId)
  useEffect(() => {
    if (!carregando && !erro && (transacaoId || documentoId || transacaoAnterior.current)) {
      tituloSelecao.current?.focus()
    }
    transacaoAnterior.current = transacaoId
  }, [transacaoId, documentoId, carregando, erro])

  function enderecoDocumento(id: string) {
    const origem = estado?.buscaDocumentos
    const busca = documentoDoRecorte ? (typeof origem === 'string' ? origem : '') : params
    const proxima = new URLSearchParams(busca)
    proxima.delete('transacao')
    proxima.set('documento', id)
    return { pathname: '/faturas', search: `?${proxima.toString()}` }
  }

  function abrirComprovantes(tx: TransacaoSalva) {
    if (provasDaTransacao(tx).length === 1) {
      navigate(enderecoDocumento(documentoId ?? tx.document_id))
      return
    }
    const proxima = new URLSearchParams(params)
    proxima.set('transacao', tx.id)
    setParams(proxima, { state: { buscaDocumentos: estado?.buscaDocumentos, abertaNaLista: true } })
  }

  function limparSelecao() {
    if (estado?.abertaNaLista === true) {
      navigate(-1)
      return
    }
    const proxima = new URLSearchParams(params)
    proxima.delete('transacao')
    setParams(proxima, { replace: true, state })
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
    setParams(proxima, { replace: true, state })
  }

  return (
    <div className="mt-6">
      {!transacaoId && !documentoId && <>
        <BarraFiltros />
        <FiltrosFavoritos key={perfilId} rota="/lancamentos" perfilId={perfilId}
          referencia={new URLSearchParams(escreverFiltros(filtros)).get('ref')} />
      </>}

      <div className="cartao">
        {carregando ? (
          <p className="px-6 py-16 text-center text-sm text-tinta-fraca">{t('docs.carregando')}</p>
        ) : erro ? (
          <ErroCarregar mensagem={t(erro)} onTentar={recarregar} />
        ) : transacaoId ? (
          <section>
            <header className="flex flex-wrap items-center justify-between gap-x-3 border-b border-borda px-4 py-3 sm:px-5">
              <h2 ref={tituloSelecao} tabIndex={-1} className="font-display text-lg font-semibold text-tinta">
                {t('lancamentos.transacaoSelecionada')}
              </h2>
              <button type="button" className="acao-painel" onClick={limparSelecao}>
                {t('lancamentos.voltarAoRecorte')}
              </button>
            </header>
            {selecionada ? (
              <>
                <ul className="py-2">
                  <LinhaTransacao t={selecionada} onEditar={setEditando} mostrarCategoria />
                </ul>
                <ComprovantesTransacao transacao={selecionada} enderecoDocumento={enderecoDocumento} />
                {todas && <div className="px-4 pb-4">
                  <RevisaoDeVinculos transacaoId={selecionada.id} transacoes={todas} documentos={docsSaldo} onMudou={recarregar} />
                </div>}
              </>
            ) : (
              <p role="status" className="px-6 py-10 text-center text-sm text-tinta-fraca">
                {t('lancamentos.transacaoAusente')}
              </p>
            )}
          </section>
        ) : !documentoId && todas?.length === 0 ? (
          <p className="px-6 py-16 text-center text-sm text-tinta-fraca">
            {t('estado.vazioCorpo')}
          </p>
        ) : (
          <>
            {documentoId && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-borda px-4 py-3 sm:px-5">
                <h2 ref={tituloSelecao} tabIndex={-1} className="font-display text-lg font-semibold text-tinta">
                  {t('lancamentos.documentoSelecionado')}
                </h2>
                <Link className="acao-painel" to={enderecoDocumento(documentoId)} replace>
                  {t('lancamentos.voltarAoDocumento')}
                </Link>
              </div>
            )}
            {documentoId && lancamentos.length === 0 ? (
              <p role="status" className="px-6 py-10 text-center text-sm text-tinta-fraca">
                {t('lancamentos.documentoSemTransacoes')}
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-borda px-4 py-3 sm:px-5">
                  {!documentoId && (
                    <h2 ref={tituloSelecao} tabIndex={-1} className="font-display text-lg font-semibold text-tinta">
                      {t('dash.lancamentos')}
                    </h2>
                  )}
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
                  txs={lancamentos}
                  vista={vista}
                  termo={filtros.busca}
                  cat={filtros.categoria}
                  onTermo={(q) => atualizarLista({ q })}
                  onCat={(cat) => atualizarLista({ cat })}
                  onLimpar={() => atualizarLista({ q: '', cat: null })}
                  onEditar={setEditando}
                  onVerDocumento={abrirComprovantes}
                />
              </>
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
