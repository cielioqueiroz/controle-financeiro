import { useMemo, useRef } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { agregar, composicaoDoNumero, evolucaoMensal, maioresSaidas, porEstabelecimento, type NumeroDoResumo } from '../domain/agrupar'
import { gastosAtipicos } from '../domain/atipicos'
import { analisarRelatorio, type JanelaRelatorio } from '../domain/relatorios'
import { temaDoBanco } from '../domain/banks'
import { fluxoDoPeriodo } from '../domain/fluxo-periodo'
import { mesAbrev } from '../domain/normalize/data'
import { formatarPct } from '../domain/normalize/percentual'
import { useDados } from '../dados/DadosProvider'
import { useRecorte } from '../dados/useRecorte'
import { useDinheiro } from '../dados/DiscretoProvider'
import { useT } from '../i18n/IdiomaProvider'
import { GraficoCategorias } from '../ui/graficos/GraficoCategorias'
import { GraficoFluxo } from '../ui/graficos/GraficoFluxo'
import { GraficoFluxoPeriodo } from '../ui/graficos/GraficoFluxoPeriodo'
import { TransacoesDoMes } from '../ui/TransacoesDoMes'
import { CartoesDosBancos } from '../ui/CartoesDosBancos'
import { BotaoComposicao } from '../ui/BotaoComposicao'
import { Cartao } from '../ui/Cartao'
import { CarregandoPainel } from '../ui/CarregandoPainel'
import { EstadoVazio } from '../ui/EstadoVazio'
import { ErroCarregar } from '../ui/ErroCarregar'
import { Procedencia } from '../ui/Procedencia'
import { MesesRelatorio } from '../ui/MesesRelatorio'
import { DetalheRelatorio } from '../ui/DetalheRelatorio'
import { DetalheGasto } from '../ui/DetalheGasto'
import { VariacaoEmReais } from '../ui/VariacaoEmReais'
import { ResumoAnual } from '../ui/ResumoAnual'
import { VariacaoGastoPorCategoria } from '../ui/VariacaoGastoPorCategoria'
import { variacaoGastoPorCategoria } from '../domain/variacao-gasto'
import { categoria, nomeCategoria } from '../domain/categorize/categorias'
import { normalizeMerchant } from '../domain/normalize/merchant'
import { caixaDeTitulo, nomeExibido } from '../domain/normalize/descricao'

/** `categorias` é a lista de slugs separada por vírgula: o "Outras" e os
 *  estornos do fluxo do período abrem mais de uma categoria de uma vez. */
type Detalhe = { tipo: 'categoria' | 'categorias' | 'estabelecimento' | 'transacao' | 'banco'; chave: string }
  | { tipo: 'numero'; chave: NumeroDoResumo }

const AVISOS_COMPARACAO = {
  'meses-insuficientes': 'relatorios.comparacaoBloqueada',
  'fontes-diferentes': 'relatorios.comparacaoFontesDiferentes',
  'cobertura-incompleta': 'relatorios.comparacaoCoberturaIncompleta',
} as const

const NUMEROS = {
  entradas: { titulo: 'relatorios.receitas', descricao: 'dash.composicaoEntradas' },
  gasto: { titulo: 'relatorios.despesas', descricao: 'dash.composicaoGasto' },
  resultado: { titulo: 'relatorios.resultado', descricao: 'dash.composicaoResultado' },
} as const

function detalheDaUrl(tipo: string | null, chave: string | null): Detalhe | null {
  if (!chave) return null
  if (tipo === 'numero' && (chave === 'entradas' || chave === 'gasto' || chave === 'resultado')) return { tipo, chave }
  if (tipo === 'categoria' || tipo === 'categorias' || tipo === 'estabelecimento' || tipo === 'transacao' || tipo === 'banco') {
    return { tipo, chave }
  }
  return null
}

function rotuloMes(competencia: string): string {
  const [ano, mes] = competencia.split('-').map(Number)
  return `${mesAbrev(new Date(ano, (mes ?? 1) - 1, 1))} ${ano}`
}

function percentual(valor: number | null): string {
  return valor === null ? '—' : formatarPct(valor)
}

/** Relatório de leitura: concentra as perguntas mais profundas do Lovable,
 * mas usa o mesmo recorte e as mesmas agregações do Painel. Não há orçamento,
 * meta ou variação inventada: sem período anterior, a comparação desaparece. */
export function Relatorios() {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const { todas, recarregar, docsSaldo } = useDados()
  const { visiveis, carregando, erro, setFiltros, compAtiva, filtros } = useRecorte()
  const [search, setSearch] = useSearchParams()
  const navigate = useNavigate()
  const detalhe = detalheDaUrl(search.get('detalhe'), search.get('item'))
  const gatilhoDetalhe = useRef<HTMLElement | null>(null)
  const tituloRelatorio = useRef<HTMLHeadingElement>(null)

  function semDetalhe() {
    const proxima = new URLSearchParams(search)
    proxima.delete('detalhe')
    proxima.delete('item')
    return proxima
  }

  function abrirDetalhe(proximo: Detalhe) {
    gatilhoDetalhe.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const proxima = semDetalhe()
    proxima.set('detalhe', proximo.tipo)
    proxima.set('item', proximo.chave)
    setSearch(proxima, { replace: true })
  }

  function fecharDetalhe() {
    setSearch(semDetalhe(), { replace: true })
    const alvo = gatilhoDetalhe.current?.isConnected ? gatilhoDetalhe.current : tituloRelatorio.current
    alvo?.focus()
  }

  function abrirDocumento(id: string) {
    const proxima = semDetalhe()
    proxima.set('documento', id)
    navigate(`/faturas?${proxima.toString()}`)
  }
  const parametroJanela = search.get('janela')
  const janela: JanelaRelatorio = parametroJanela === '3' ? 3 : parametroJanela === '6' ? 6 : 12

  function selecionarJanela(valor: JanelaRelatorio) {
    const proxima = semDetalhe()
    proxima.set('janela', String(valor))
    setSearch(proxima, { replace: true })
  }

  const historico = useMemo(() => visiveis ?? todas ?? [], [todas, visiveis])
  // Os documentos no mesmo recorte de banco das transações: o mês com o
  // extrato de uma conta parada fica na janela (ver `analisarRelatorio`).
  const docsDoRecorte = useMemo(
    () => (filtros.banco === 'geral' ? docsSaldo : docsSaldo.filter((doc) => doc.bank === filtros.banco)),
    [docsSaldo, filtros.banco],
  )
  const relatorio = useMemo(() => analisarRelatorio(historico, janela, docsDoRecorte), [historico, janela, docsDoRecorte])
  const txs = useMemo(() => relatorio?.atual.transacoes ?? [], [relatorio])
  const serie = useMemo(() => evolucaoMensal(txs), [txs])
  const competencias = useMemo(() => relatorio?.atual.meses.map((mes) => mes.competencia), [relatorio])
  const resumo = relatorio?.atual.resumo
  const maiores = useMemo(() => maioresSaidas(txs, 6), [txs])
  const estabelecimentos = useMemo(() => porEstabelecimento(txs, 5), [txs])
  const fluxo = useMemo(() => fluxoDoPeriodo(txs), [txs])
  // O donut e a variação por categoria usam o mesmo critério de gastos atípicos.
  const atipicos = useMemo(() => gastosAtipicos(txs, todas ?? []), [txs, todas])
  const atipicosAnteriores = useMemo(() => relatorio?.comparavel
    ? gastosAtipicos(relatorio.anterior.transacoes, todas ?? []) : [], [relatorio, todas])
  const podeFiltrarAtipicos = atipicos.length > 0 || atipicosAnteriores.length > 0
  const semAtipicos = search.get('atipicos') === 'fora' && podeFiltrarAtipicos
  const variacaoPorCategoria = useMemo(() => {
    if (!relatorio?.comparavel) return null
    const ids = new Set(semAtipicos ? [...atipicos, ...atipicosAnteriores].map((tx) => tx.id) : [])
    return variacaoGastoPorCategoria(txs.filter((tx) => !ids.has(tx.id)), relatorio.anterior.transacoes.filter((tx) => !ids.has(tx.id)))
  }, [relatorio, txs, semAtipicos, atipicos, atipicosAnteriores])
  const rotuloAtipicosFora = variacaoPorCategoria
    ? atipicos.length === 1 ? 'variacao.atipicoFora' : 'variacao.atipicosFora'
    : atipicos.length === 1 ? 'atipicos.foraDonut1' : 'atipicos.foraDonutN'
  const nomesDosDocumentos = useMemo(() => new Map(docsDoRecorte.flatMap((doc) => doc.filename ? [[doc.id, doc.filename] as const] : [])), [docsDoRecorte])
  const resumoDoDonut = useMemo(() => {
    if (!semAtipicos) return resumo
    const ids = new Set(atipicos.map((tx) => tx.id))
    return agregar(txs.filter((tx) => !ids.has(tx.id)))
  }, [semAtipicos, atipicos, txs, resumo])
  const composicoes = useMemo(() => ({
    entradas: composicaoDoNumero(txs, 'entradas'),
    gasto: composicaoDoNumero(txs, 'gasto'),
    resultado: composicaoDoNumero(txs, 'resultado'),
  }), [txs])
  const numeroSelecionado = detalhe?.tipo === 'numero' ? detalhe.chave : null
  const composicao = numeroSelecionado ? composicoes[numeroSelecionado]
    : detalhe?.tipo === 'banco' ? composicaoDoNumero(txs.filter((tx) => tx.bank === detalhe.chave), 'entradas') : null

  function botaoComposicao(numero: NumeroDoResumo) {
    if (!composicoes[numero].itens.length) return null
    const aberta = numeroSelecionado === numero
    return <BotaoComposicao rotulo={t(NUMEROS[numero].titulo)} aberta={aberta}
      onAlternar={() => aberta ? fecharDetalhe() : abrirDetalhe({ tipo: 'numero', chave: numero })} />
  }

  const intervalo = relatorio ? `${rotuloMes(relatorio.atual.inicio)} — ${rotuloMes(relatorio.atual.fim)}` : ''
  const avisoComparacao = relatorio && relatorio.comparacao !== 'disponivel'
    ? t(AVISOS_COMPARACAO[relatorio.comparacao]) : null
  const taxaAtual = relatorio?.taxaEconomiaAtualPct ?? null
  const taxaAnterior = relatorio?.taxaEconomiaAnteriorPct ?? null
  const variacaoGasto = relatorio?.variacaoGasto ?? null
  const transacoesDetalhe = composicao?.itens ?? txs.filter((tx) => tx.kind === 'expense' && detalhe && (
    detalhe.tipo === 'categoria' ? (tx.category_slug ?? 'outros') === detalhe.chave :
    detalhe.tipo === 'categorias' ? detalhe.chave.split(',').includes(tx.category_slug ?? 'outros') :
    detalhe.tipo === 'estabelecimento' ? normalizeMerchant(tx.description) === detalhe.chave : tx.id === detalhe.chave
  ))
  const tituloDetalhe = detalhe && transacoesDetalhe.length > 0
    ? detalhe.tipo === 'numero' ? t(NUMEROS[detalhe.chave].titulo)
      : detalhe.tipo === 'banco' ? temaDoBanco(detalhe.chave).nome
      : detalhe.tipo === 'categoria' ? nomeCategoria(categoria(detalhe.chave))
      : detalhe.tipo === 'categorias' ? detalhe.chave.split(',').map((slug) => nomeCategoria(categoria(slug))).join(', ')
      : detalhe.tipo === 'estabelecimento' ? estabelecimentos.find((item) => item.merchant === detalhe.chave)?.rotulo ?? caixaDeTitulo(normalizeMerchant(transacoesDetalhe[0].description))
        : nomeExibido(transacoesDetalhe[0])
    : ''

  function alternarAtipicos() {
    const proxima = new URLSearchParams(search)
    if (semAtipicos) proxima.delete('atipicos')
    else proxima.set('atipicos', 'fora')
    setSearch(proxima, { replace: true })
  }

  function selecionarMes(competencia: string) {
    const [ano, mes] = competencia.split('-').map(Number)
    setFiltros({ periodo: 'mes', ref: new Date(ano, (mes ?? 1) - 1, 1) })
  }

  const resumoAnual = <ResumoAnual transacoes={historico} documentos={docsDoRecorte} ano={search.get('ano')}
    onAno={(ano) => {
      const proxima = semDetalhe()
      proxima.set('ano', ano)
      setSearch(proxima, { replace: true })
    }} />
  const cartoesDosBancos = <CartoesDosBancos documentos={docsDoRecorte} competencia={compAtiva} competencias={competencias}
    onSelecionarCompetencia={selecionarMes} className="cartao screen-only p-4 sm:p-5" />

  return (
    <div className="pilha-paineis mt-6 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="rotulo">{t('relatorios.eyebrow')}</p>
          <h2 ref={tituloRelatorio} tabIndex={-1} className="mt-1 font-display text-3xl text-tinta sm:text-4xl">{t('relatorios.titulo')}</h2>
          <p className="mt-1.5 max-w-2xl text-sm text-tinta-fraca">{t('relatorios.descricao')}</p>
        </div>
        <div className="flex gap-1 rounded-lg border border-carvao-700 bg-carvao-900 p-1">
          {([
            [3, 'relatorios.janela3'],
            [6, 'relatorios.janela6'],
            [12, 'relatorios.janela12'],
          ] as const).map(([valor, chave]) => (
            <button
              key={valor}
              type="button"
              onClick={() => selecionarJanela(valor)}
              aria-pressed={janela === valor}
              className={`min-h-11 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                janela === valor ? 'bg-carvao-850 text-tinta' : 'text-tinta-tenue hover:text-tinta'
              }`}
            >
              {t(chave)}
            </button>
          ))}
        </div>
      </header>

      {carregando ? (
        <CarregandoPainel />
      ) : erro ? (
        <ErroCarregar mensagem={t(erro)} onTentar={recarregar} />
      ) : !relatorio || !resumo ? (
        <>
          <EstadoVazio
            titulo={t('estado.vazioTitulo')}
            descricao={t('relatorios.semDados')}
            acao={<Link to="/importar" className="acao-painel">{t('dash.importar')}</Link>}
          />
          {cartoesDosBancos}
          {resumoAnual}
        </>
      ) : (
        <>
          <div>
            <Procedencia txs={txs} periodo={intervalo} />
            {avisoComparacao && (
              <p role="note" className="-mt-2 rounded-md border-s-2 border-ressalva bg-afundado px-3 py-2 text-sm text-tinta-fraca">
                {avisoComparacao}{' '}
                <Link to={`/faturas?competencia=${encodeURIComponent(relatorio.atual.fim)}`} className="inline-flex min-h-11 items-center text-marca underline">
                  {t('variacao.cobertura')}
                </Link>
              </p>
            )}
          </div>
          <section aria-label={t('relatorios.resumoAria')} className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <Cartao as="article" className="col-span-2 border-t-2 border-t-marca xl:col-span-1">
              <h3 className="rotulo">{t('relatorios.resultado')}</h3>
              <p className={`tabular mt-1.5 leading-tight text-3xl ${resumo.saldoCents < 0 ? 'text-falha' : 'text-tinta'}`}>
                {dinheiro(resumo.saldoCents)}
              </p>
              <p className="mt-1 text-xs text-tinta-fraca">{t('relatorios.resultadoDescricao')}</p>
              {botaoComposicao('resultado')}
            </Cartao>
            <Cartao as="article">
              <h3 className="rotulo">{t('relatorios.receitas')}</h3>
              <p className="tabular mt-1.5 text-base leading-tight sm:text-xl text-credito">{dinheiro(resumo.entradasCents)}</p>
              <p className="mt-1 text-xs text-tinta-fraca">{t('relatorios.mesesContagem', { n: relatorio.atual.mesesComDados, total: janela })}</p>
              {botaoComposicao('entradas')}
            </Cartao>
            <Cartao as="article">
              <h3 className="rotulo">{t('relatorios.despesas')}</h3>
              <p className="tabular mt-1.5 text-base leading-tight sm:text-xl text-debito">{dinheiro(resumo.gastoCents)}</p>
              <p className="mt-1 text-xs text-tinta-fraca">
                {variacaoGasto === null ? t('relatorios.semComparacao')
                  : variacaoGasto.tipo === 'percentual' ? t('relatorios.variacao', { valor: percentual(variacaoGasto.fracao * 100) })
                    : <VariacaoEmReais diferencaCents={variacaoGasto.diferencaCents} />}
              </p>
              <DetalheGasto consumoCents={resumo.consumoCents} dividasCents={resumo.dividasCents} />
              {botaoComposicao('gasto')}
              {variacaoPorCategoria && (
                <a href="#variacao-gasto" className="acao-painel">{t('variacao.titulo')}</a>
              )}
            </Cartao>
            <Cartao as="article" className="col-span-2 xl:col-span-1">
              <h3 className="rotulo">{t('relatorios.taxaEconomia')}</h3>
              <p className={`tabular mt-1.5 text-base leading-tight sm:text-xl ${taxaAtual !== null && taxaAtual < 0 ? 'text-debito' : 'text-credito'}`}>{percentual(taxaAtual)}</p>
              <p className="mt-1 text-xs text-tinta-fraca">
                {taxaAnterior === null ? t(relatorio.comparavel ? 'relatorios.semBaseEntradas' : 'relatorios.semComparacao') : t('relatorios.comparadoAnterior', { valor: percentual(taxaAnterior) })}
              </p>
            </Cartao>
          </section>

          {detalhe && transacoesDetalhe.length > 0 && <DetalheRelatorio key={`${detalhe.tipo}:${detalhe.chave}`} titulo={tituloDetalhe}
            txs={transacoesDetalhe} periodo={intervalo} contribuicao={composicao?.contribuicao}
            descricao={numeroSelecionado ? t(NUMEROS[numeroSelecionado].descricao) : detalhe.tipo === 'banco' ? t('dash.composicaoEntradas') : undefined}
            onFechar={fecharDetalhe} onVerDocumento={abrirDocumento} />}

          {variacaoPorCategoria && (
            <Cartao>
              <details id="variacao-gasto" open>
                <summary className="min-h-11 cursor-pointer py-2 font-semibold">{t('variacao.titulo')}</summary>
                <VariacaoGastoPorCategoria variacao={variacaoPorCategoria} atual={intervalo}
                  anterior={`${rotuloMes(relatorio.anterior.inicio)} — ${rotuloMes(relatorio.anterior.fim)}`}
                  semAtipicos={semAtipicos} documentos={nomesDosDocumentos} />
              </details>
            </Cartao>
          )}
          <MesesRelatorio atual={relatorio.atual} anterior={relatorio.anterior} comparacao={relatorio.comparacao}
            foraDaJanela={relatorio.foraDaJanela} mostrarMensagemComparacao={!avisoComparacao} />

          <Cartao className="cartao-grafico">
            <GraficoFluxo serie={serie} competencias={competencias} ativo={compAtiva} onSelecionar={selecionarMes} />
            {serie.some((ponto) => ponto.competencia === compAtiva) && <TransacoesDoMes competencia={compAtiva} />}
          </Cartao>

          {cartoesDosBancos}
          {resumoAnual}

          {fluxo && (
            <Cartao className="cartao-grafico">
              <GraficoFluxoPeriodo fluxo={fluxo} onAbrir={(slugs) => abrirDetalhe(slugs.length === 1
                ? { tipo: 'categoria', chave: slugs[0] } : { tipo: 'categorias', chave: slugs.join(',') })}
                onAbrirBanco={(banco) => abrirDetalhe({ tipo: 'banco', chave: banco })}
                onAbrirResultado={() => abrirDetalhe({ tipo: 'numero', chave: 'resultado' })} />
            </Cartao>
          )}

          {podeFiltrarAtipicos && (
            <div className="screen-only flex flex-wrap items-center gap-x-4 gap-y-2" data-prova="atipicos">
              <button
                type="button"
                aria-pressed={semAtipicos}
                onClick={alternarAtipicos}
                className={`acao-painel gap-2 border px-4 text-sm text-tinta ${semAtipicos ? 'border-tinta bg-carvao-850' : 'border-carvao-700'}`}
              >
                {semAtipicos && <span aria-hidden>✓</span>}
                {t('atipicos.sem')}
              </button>
              <p className="min-w-0 basis-60 flex-1 text-xs leading-relaxed text-tinta-fraca">
                {atipicos.length > 0 ? t(
                  semAtipicos
                    ? rotuloAtipicosFora
                    : atipicos.length === 1 ? 'atipicos.dentro1' : 'atipicos.dentroN',
                  {
                    n: atipicos.length,
                    valor: dinheiro(atipicos.reduce((soma, tx) => soma + tx.amount_cents, 0)),
                  },
                ) : t('variacao.atipicosAnteriores')}{' '}
                {t('atipicos.criterio')}
              </p>
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            {resumoDoDonut && resumoDoDonut.porCategoria.length > 0 && (
              <Cartao className="cartao-grafico">
                <GraficoCategorias categorias={resumoDoDonut.porCategoria} totalCents={resumoDoDonut.gastoCents}
                  rotuloTotal={semAtipicos ? t('atipicos.rotina') : undefined}
                  onAbrir={(slug) => abrirDetalhe({ tipo: 'categoria', chave: slug })} />
              </Cartao>
            )}
            <Cartao>
              <p className="rotulo">{t('relatorios.insightsTitulo')}</p>
              <p className="mt-1 text-xs text-tinta-fraca">{t('relatorios.insightsDescricao')}</p>
              <div className="mt-5 space-y-4">
                {estabelecimentos.slice(0, 3).map((item) => (
                  <button type="button" key={item.merchant} className="flex min-h-11 w-full flex-wrap items-center gap-3 rounded-md p-2 text-left hover:bg-afundado"
                    onClick={() => abrirDetalhe({ tipo: 'estabelecimento', chave: item.merchant })}>
                    <span className="h-2 w-2 shrink-0 rounded-full bg-marca" />
                    <span className="min-w-0 basis-32 flex-1 break-words text-sm text-tinta-fraca">{item.rotulo}</span>
                    <span className="tabular text-sm text-tinta">{dinheiro(item.totalCents)}</span>
                  </button>
                ))}
                {estabelecimentos.length === 0 && <p className="text-sm text-tinta-fraca">{t('relatorios.semInsights')}</p>}
              </div>
            </Cartao>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Cartao>
              <p className="rotulo">{t('relatorios.maioresSaidasTitulo')}</p>
              <p className="mt-1 text-xs text-tinta-fraca">{t('relatorios.maioresSaidasDescricao')}</p>
              <ul className="mt-5 divide-y divide-carvao-700">
                {maiores.map((item) => (
                  <li key={item.id}>
                    <button type="button" className="flex min-h-11 w-full flex-wrap items-center gap-3 rounded-md py-3 text-left hover:bg-afundado"
                      onClick={() => abrirDetalhe({ tipo: 'transacao', chave: item.id })}>
                    <span className="tabular w-6 text-xs text-tinta-tenue">{maiores.indexOf(item) + 1}</span>
                    <span className="min-w-0 basis-32 flex-1 break-words text-sm text-tinta-fraca">{nomeExibido(item)}</span>
                    <span className="tabular text-sm text-debito">{dinheiro(item.amount_cents)}</span>
                    </button>
                  </li>
                ))}
                {maiores.length === 0 && <li className="text-sm text-tinta-fraca">{t('relatorios.semSaidas')}</li>}
              </ul>
            </Cartao>
            <Cartao>
              <p className="rotulo">{t('relatorios.provenienciaTitulo')}</p>
              <p className="mt-2 text-sm leading-relaxed text-tinta-fraca">{t('relatorios.provenienciaDescricao')}</p>
              <div className="mt-5 rounded-lg border border-dashed border-carvao-600 bg-afundado p-4 text-xs leading-relaxed text-tinta-tenue">
                {t('relatorios.provenienciaAviso')}
              </div>
            </Cartao>
          </div>
        </>
      )}
    </div>
  )
}
