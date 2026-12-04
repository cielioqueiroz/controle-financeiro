import { useId, useMemo, useRef, useState } from 'react'
import { LinhasPaginadas } from './LinhasPaginadas'
import { CabecalhoLancamentos } from './LinhaTransacao'
import { ListaPorCategoria } from './ListaPorCategoria'
import { ListaPorDia } from './ListaPorDia'
import { buscar } from '../../domain/busca'
import { porCategoriaDetalhado, porDia } from '../../domain/agrupar'
import { categoria, nomeCategoria } from '../../domain/categorize/categorias'
import { useT } from '../../i18n/IdiomaProvider'
import type { TransacaoSalva } from '../../aplicacao/consultas/historico'
import { useDinheiro } from '../../dados/DiscretoProvider'

export type VistaTransacoes = 'categoria' | 'dia' | 'todos'

type Props = {
  txs: TransacaoSalva[]
  vista?: VistaTransacoes
  termo: string
  cat: string | null
  onTermo: (v: string) => void
  onCat: (v: string | null) => void
  onLimpar: () => void
  onEditar: (t: TransacaoSalva) => void
  onVerDocumento?: (t: TransacaoSalva) => void
}

/** Busca e categoria filtram a mesma lista antes de mudar o agrupamento. */
export function ListaTransacoes({
  txs, vista = 'todos', termo, cat, onTermo, onCat, onLimpar, onEditar, onVerDocumento,
}: Props) {
  const dinheiro = useDinheiro()
  const { t, idioma } = useT()
  const [focado, setFocado] = useState(false)
  const dicaId = useId()
  const campoBusca = useRef<HTMLInputElement>(null)
  const base = useMemo(() => vista === 'categoria' ? txs.filter((tx) => tx.kind === 'expense') : txs, [txs, vista])
  const opcoes = useMemo(() => {
    const slugs = new Set(base.map((tx) => tx.category_slug ?? 'outros'))
    // A categoria da URL continua visível quando não aparece no período.
    if (cat) slugs.add(cat)
    return [...slugs].map((slug) => {
      const c = categoria(slug)
      return { slug, c, nome: nomeCategoria(c) }
    }).sort((a, b) => a.nome.localeCompare(b.nome))
    // nomeCategoria lê a locale ativa de módulo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, cat, idioma])

  const filtradas = useMemo(() => buscar(base, termo, cat), [base, termo, cat])
  const totalCents = useMemo(
    () => filtradas.reduce((total, tx) => tx.kind === 'expense' ? total + tx.amount_cents : total, 0),
    [filtradas],
  )
  const grupos = useMemo(() => vista === 'categoria' ? porCategoriaDetalhado(filtradas) : [], [filtradas, vista])
  const dias = useMemo(() => vista === 'dia' ? porDia(filtradas) : [], [filtradas, vista])
  const linhas = useMemo(
    () => vista === 'todos' ? [...filtradas].sort((a, b) => b.date.localeCompare(a.date)) : [],
    [filtradas, vista],
  )
  const comFiltro = Boolean(termo || cat)

  return (
    <div>
      <div className="border-b border-borda bg-afundado px-4 py-3 sm:px-5" data-prova="filtros-lancamentos">
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_auto]">
          <input
            type="search"
            ref={campoBusca}
            value={termo}
            onChange={(e) => onTermo(e.target.value)}
            onFocus={() => setFocado(true)}
            onBlur={() => setFocado(false)}
            placeholder={t('busca.placeholder')}
            aria-label={t('busca.rotulo')}
            aria-describedby={dicaId}
            className="campo-painel min-w-0"
          />
          <select
            value={cat ?? ''}
            onChange={(e) => onCat(e.target.value || null)}
            aria-label={t('busca.categoria')}
            className="campo-painel min-w-0"
          >
            <option value="">{t('busca.todasCategorias')}</option>
            {opcoes.map(({ slug, c, nome }) => (
              <option key={slug} value={slug}>
                {c.slug === slug || slug !== cat ? c.icone + ' ' + nome : t('busca.categoriaIndisponivel')}
              </option>
            ))}
          </select>
          {comFiltro && <button type="button" className="acao-painel justify-self-start" onClick={() => {
            onLimpar()
            campoBusca.current?.focus()
          }}>
            {t('busca.limpar')}
          </button>}
        </div>

        <p id={dicaId} className={`mt-2 text-xs text-tinta-tenue ${focado || termo ? '' : 'sr-only'}`}>
          {t('busca.dicas')}
        </p>

        <p className="tabular mt-2.5 text-xs text-tinta-fraca">
          {t(filtradas.length === 1 ? 'busca.resultado1' : 'busca.resultados', { n: filtradas.length })}
          {totalCents !== 0 && <> · {t('dash.gastoRealTitulo')} <strong className="font-medium text-tinta">{dinheiro(totalCents)}</strong></>}
        </p>
      </div>

      {filtradas.length === 0 ? (
        <p className="px-6 py-10 text-center text-sm text-tinta-fraca">
          {t(comFiltro ? 'busca.vazio' : vista === 'categoria' ? 'lista.semDespesas' : 'lista.semLancamentos')}
        </p>
      ) : vista === 'categoria' ? (
        <ListaPorCategoria key={cat ?? termo} grupos={grupos} totalCents={totalCents} onEditar={onEditar} onVerDocumento={onVerDocumento} />
      ) : vista === 'dia' ? (
        <ListaPorDia grupos={dias} onEditar={onEditar} onVerDocumento={onVerDocumento} />
      ) : (
        <>
          <CabecalhoLancamentos mostrarCategoria />
          <LinhasPaginadas itens={linhas} onEditar={onEditar} onVerDocumento={onVerDocumento} mostrarCategoria />
        </>
      )}
    </div>
  )
}
