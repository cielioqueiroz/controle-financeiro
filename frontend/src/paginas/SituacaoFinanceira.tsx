import { useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { filtrar, variacaoDoPeriodo } from '../domain/agrupar'
import { analisarTrajetoria, resultadoMensal as resultado, taxasFinanceiras } from '../domain/trajetoria'
import { analisarRelatorio, type JanelaRelatorio } from '../domain/relatorios'
import { nomeCategoria } from '../domain/categorize/categorias'
import { mesAbrev } from '../domain/normalize/data'
import { formatarDecimal, formatarPct } from '../domain/normalize/percentual'
import { saldosPorConta } from '../domain/saldos'
import { useDados } from '../dados/DadosProvider'
import { useRecorte } from '../dados/useRecorte'
import { useDinheiro } from '../dados/DiscretoProvider'
import { useT } from '../i18n/IdiomaProvider'
import { ComparativoFinanceiro } from '../ui/graficos/ComparativoFinanceiro'
import { GraficoCategorias } from '../ui/graficos/GraficoCategorias'
import { GraficoFluxo } from '../ui/graficos/GraficoFluxo'
import { corCategoria } from '../ui/corCategoria'
import { CarregandoPainel } from '../ui/CarregandoPainel'
import { ErroCarregar } from '../ui/ErroCarregar'
import { EstadoVazio } from '../ui/EstadoVazio'
import { MesesRelatorio } from '../ui/MesesRelatorio'
import { SaldoImportado } from '../ui/SaldoImportado'
import { TransacoesDoMes } from '../ui/TransacoesDoMes'
import { Cartao } from '../ui/Cartao'
import { VariacaoEmReais } from '../ui/VariacaoEmReais'
import { caixaSemanal, conferirSaldosEntreExtratos } from '../domain/caixa-semanal'
import { intervaloDeclarado } from '../domain/cobertura'
import { competenciasDosDocumentos } from '../domain/documentos-por-banco'
import { LeiturasDoMes } from '../ui/LeiturasDoMes'
import { ConferenciaEntreExtratos } from '../ui/ConferenciaEntreExtratos'

const rotuloComparacao = {
  disponivel: 'situacao.comparacaoDisponivel',
  'meses-insuficientes': 'situacao.comparacaoIndisponivel',
  'fontes-diferentes': 'situacao.comparacaoFontesDiferentes',
  'cobertura-incompleta': 'situacao.comparacaoCoberturaIncompleta',
} as const

const ajudaComparacao = {
  disponivel: 'situacao.comparacaoAjuda',
  'meses-insuficientes': 'situacao.comparacaoAjuda',
  'fontes-diferentes': 'relatorios.comparacaoFontesDiferentes',
  'cobertura-incompleta': 'relatorios.comparacaoCoberturaIncompleta',
} as const

function rotuloMes(competencia: string): string {
  const [ano, mes] = competencia.split('-').map(Number)
  return `${mesAbrev(new Date(ano, mes - 1, 1))} ${ano}`
}

/** Visão retrospectiva da trajetória financeira.
 *
 * É a adaptação da seção “Minha Vida Financeira” do Ambit para o contrato do
 * Capital: cada número nasce do histórico importado, e a janela selecionada
 * só muda quanto desse histórico entra na leitura. Patrimônio, investimentos
 * e metas ficam fora até existirem em documentos que o sistema saiba ler.
 */
export function SituacaoFinanceira() {
  const { t } = useT()
  const navigate = useNavigate()
  const dinheiro = useDinheiro()
  const { docsSaldo, recarregar, errosParciais } = useDados()
  const { visiveis, filtros, carregando, erro } = useRecorte()
  const [search, setSearch] = useSearchParams()
  const parametroJanela = search.get('janela')
  const janela: JanelaRelatorio = parametroJanela === '3' ? 3 : parametroJanela === '6' ? 6 : 12
  const comparar = search.get('comparar') === '1'

  function atualizarBusca(chave: string, valor: string | null) {
    const proxima = new URLSearchParams(search)
    if (valor === null) proxima.delete(chave)
    else proxima.set(chave, valor)
    setSearch(proxima, { replace: true })
  }

  const historico = useMemo(() => visiveis ?? [], [visiveis])
  // Os documentos no mesmo recorte de banco das transações: o mês com o
  // extrato de uma conta parada fica na janela (ver `analisarRelatorio`).
  const docsDoRecorte = useMemo(
    () => (filtros.banco === 'geral' ? docsSaldo : docsSaldo.filter((doc) => doc.bank === filtros.banco)),
    [docsSaldo, filtros.banco],
  )
  const relatorio = useMemo(() => analisarRelatorio(historico, janela, docsDoRecorte), [historico, janela, docsDoRecorte])
  const txsJanela = useMemo(() => relatorio?.atual.transacoes ?? [], [relatorio])
  const { serie, melhorMes, mesMaisCaro: piorMes, categoriasMesMaisCaro: categoriasPiorMes } = useMemo(() => analisarTrajetoria(txsJanela), [txsJanela])
  const maiorResultadoMensal = Math.max(1, ...serie.map((ponto) => Math.abs(resultado(ponto))))
  const competencias = useMemo(() => relatorio?.atual.meses.map((mes) => mes.competencia) ?? [], [relatorio])
  const resumo = relatorio?.atual.resumo
  const resumoAnterior = relatorio?.anterior.resumo
  const saldos = useMemo(() => saldosPorConta(docsDoRecorte), [docsDoRecorte])
  const mesesDasLeituras = useMemo(() => [...new Set([
    ...competenciasDosDocumentos(docsDoRecorte),
    ...historico.map((tx) => tx.competencia),
  ])].sort(), [docsDoRecorte, historico])
  const periodosDeExtrato = useMemo(() => docsDoRecorte.flatMap((doc) => {
    const periodo = doc.doc_type === 'extrato' ? intervaloDeclarado(doc) : null
    return periodo ? [periodo] : []
  }), [docsDoRecorte])
  const mesAtivo = search.get('mes')
  const ativo = mesAtivo && mesesDasLeituras.includes(mesAtivo)
    ? mesAtivo : serie.at(-1)?.competencia ?? mesesDasLeituras.at(-1) ?? ''
  const mesDoCaixa = ativo
  const transacoesDoMes = useMemo(() => ativo ? filtrar(historico, 'mes', new Date(`${ativo}-01T12:00:00`)) : [], [historico, ativo])
  const mostrarTransacoesDoMes = serie.some((p) => p.competencia === ativo)
  const caixa = useMemo(
    () => mesDoCaixa ? caixaSemanal(historico, docsDoRecorte, mesDoCaixa) : [],
    [historico, docsDoRecorte, mesDoCaixa],
  )
  const conferencias = useMemo(
    () => mesDoCaixa && !errosParciais.saldos ? conferirSaldosEntreExtratos(visiveis, docsDoRecorte, mesDoCaixa) : [],
    [visiveis, docsDoRecorte, mesDoCaixa, errosParciais.saldos],
  )
  const conferenciaDeSaldo = <ConferenciaEntreExtratos contas={conferencias} className="cartao px-4 sm:px-5" />
  const leituras = <LeiturasDoMes competencia={ativo} competencias={mesesDasLeituras} transacoes={transacoesDoMes}
    documentos={docsDoRecorte} contas={errosParciais.saldos ? [] : caixa} onSelecionar={(mes) => atualizarBusca('mes', mes)} />
  const taxaAtual = relatorio?.taxaEconomiaAtualPct ?? null
  const taxaAnterior = relatorio?.taxaEconomiaAnteriorPct ?? null

  return (
    <div className="mt-6 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="rotulo">{t('situacao.eyebrow')}</p>
          <h2 className="mt-1 font-display text-3xl text-tinta sm:text-4xl">{t('situacao.evolucaoTitulo')}</h2>
          <p className="mt-1.5 max-w-2xl text-sm text-tinta-fraca">{t('situacao.descricao')}</p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => atualizarBusca('comparar', comparar ? null : '1')}
            aria-pressed={comparar}
            className="rounded-lg border border-carvao-700 px-3 py-2 text-xs font-medium text-tinta-fraca transition-colors hover:border-carvao-600 hover:bg-carvao-850 hover:text-tinta"
          >
            {t(comparar ? 'situacao.esconderComparacao' : 'situacao.compararPeriodos')}
          </button>
          <div className="flex gap-1 rounded-lg border border-carvao-700 bg-carvao-900 p-1">
          {([
            [3, 'situacao.janela3'],
            [6, 'situacao.janela6'],
            [12, 'situacao.janela12'],
          ] as const).map(([valor, chave]) => (
            <button
              key={valor}
              type="button"
              onClick={() => {
                const proxima = new URLSearchParams(search)
                proxima.set('janela', String(valor))
                proxima.delete('mes')
                setSearch(proxima, { replace: true })
              }}
              aria-pressed={janela === valor}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                janela === valor ? 'bg-carvao-850 text-tinta' : 'text-tinta-tenue hover:text-tinta'
              }`}
            >
              {t(chave)}
            </button>
          ))}
          </div>
        </div>
      </header>

      {carregando ? (
        <CarregandoPainel />
      ) : erro ? (
        <ErroCarregar mensagem={t(erro)} onTentar={recarregar} />
      ) : !relatorio || !resumo ? (
        caixa.length ? (
          <>
            {leituras}
            {conferenciaDeSaldo}
          </>
        ) : (
          <EstadoVazio titulo={t('estado.vazioTitulo')} descricao={t('situacao.semDados')}
            acao={<Link to="/importar" className="acao-painel">{t('dash.importar')}</Link>} />
        )
      ) : (
        <>
          <MesesRelatorio atual={relatorio.atual} anterior={relatorio.anterior} comparacao={relatorio.comparacao}
            foraDaJanela={relatorio.foraDaJanela} titulo={t('situacao.mesesTitulo')} />
          {comparar && (
            <Cartao>
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <p className="rotulo">{t('situacao.comparacaoTitulo')}</p>
                  <p className="mt-1 text-xs text-tinta-fraca">{t('situacao.comparacaoDescricao', { n: janela })}</p>
                </div>
                <span className="text-xs text-tinta-tenue">
                  {t(rotuloComparacao[relatorio.comparacao])}
                </span>
              </div>
              {relatorio.comparavel && resumoAnterior ? (
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <ComparacaoCard
                    titulo={t('situacao.receitas')}
                    atual={resumo.entradasCents}
                    anterior={resumoAnterior.entradasCents}
                    dinheiro={dinheiro}
                  />
                  <ComparacaoCard
                    titulo={t('situacao.despesas')}
                    atual={resumo.gastoCents}
                    anterior={resumoAnterior.gastoCents}
                    dinheiro={dinheiro}
                  />
                  <ComparacaoCard
                    titulo={t('situacao.taxaEconomia')}
                    pontosPercentuais
                    atual={taxaAtual}
                    anterior={taxaAnterior}
                    formatar={(valor) => (valor === null ? '—' : formatarPct(valor))}
                  />
                </div>
              ) : (
                <p className="mt-5 rounded-lg border border-dashed border-carvao-600 bg-afundado p-4 text-sm text-tinta-fraca">
                  {t(ajudaComparacao[relatorio.comparacao])}
                </p>
              )}
            </Cartao>
          )}

          <section className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:items-stretch">
            <SaldoImportado saldos={saldos} />
            <ComparativoFinanceiro
              gastoCents={resumo.gastoCents}
              entradasCents={resumo.entradasCents}
              saldoCents={resumo.saldoCents}
              dividasCents={resumo.dividasCents}
            />
          </section>

          <Cartao className="cartao-grafico">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <p className="rotulo">{t('situacao.linhaTempoTitulo')}</p>
                <p className="mt-1 text-xs text-tinta-fraca">{t('situacao.linhaTempoDescricao')}</p>
              </div>
              {relatorio && (
                <span className="text-xs text-tinta-tenue">
                  {rotuloMes(relatorio.atual.inicio)} — {rotuloMes(relatorio.atual.fim)}
                </span>
              )}
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {relatorio.atual.meses.map((mes) => {
                  const ponto = serie.find((item) => item.competencia === mes.competencia)
                  const temExtrato = periodosDeExtrato.some((p) =>
                    p.inicio.slice(0, 7) <= mes.competencia && mes.competencia <= p.fim.slice(0, 7),
                  )
                  if (!ponto && temExtrato) return (
                    <button
                      key={mes.competencia}
                      type="button"
                      onClick={() => atualizarBusca('mes', mes.competencia)}
                      aria-pressed={mes.competencia === mesDoCaixa}
                      className={`alvo-grafico min-w-0 rounded-lg border p-3 text-left ${mes.competencia === mesDoCaixa ? 'border-marca/60 bg-afundado' : 'border-borda'}`}
                    >
                      <span className="block truncate text-xs text-tinta">{rotuloMes(mes.competencia)}</span>{' '}
                      <span className="mt-2 block text-xs text-tinta-fraca">{t('caixa.titulo')}</span>
                    </button>
                  )
                  if (!ponto) return <div key={mes.competencia}
                    role="img"
                    aria-label={t('fluxo.mesSemDados', { mes: rotuloMes(mes.competencia) })}
                    className="min-w-0 rounded-lg border border-dashed border-carvao-700 bg-afundado/50 p-3">
                    <span className="block truncate text-xs text-tinta-fraca">{rotuloMes(mes.competencia)}</span>
                    <span aria-hidden className="mt-3 flex h-14 items-center justify-center text-xl text-tinta-tenue">—</span>
                    <span className="mt-2 block min-h-8 text-xs leading-relaxed text-tinta-fraca">{t('relatorios.mesSemDados')}</span>
                  </div>
                  const ehMelhor = ponto.competencia === melhorMes?.competencia
                  const ehPior = ponto.competencia === piorMes?.competencia
                  const selecionado = ponto.competencia === ativo
                  const saldoMes = resultado(ponto)
                  const alturaBarra = Math.round(Math.abs(saldoMes) / maiorResultadoMensal * 100)
                  return (
                    <button
                      key={ponto.competencia}
                      type="button"
                      onClick={() => atualizarBusca('mes', ponto.competencia)}
                      aria-pressed={selecionado}
                      className={`alvo-grafico min-w-0 rounded-lg border p-3 text-left ${selecionado ? 'border-marca/60 bg-afundado' : 'border-borda'}`}
                    >
                      <span className={`block truncate text-xs ${selecionado ? 'font-semibold text-tinta' : 'text-tinta-fraca'}`}>
                        {rotuloMes(ponto.competencia)}
                      </span>{' '}
                      <span aria-hidden className="relative mt-3 block h-14">
                        <span className="absolute inset-x-0 top-1/2 h-px bg-carvao-700" />
                        <span className={`absolute left-1/2 w-3 -translate-x-1/2 rounded-sm ${saldoMes >= 0 ? 'bottom-1/2 bg-credito' : 'top-1/2 bg-debito'}`}
                          style={{ height: `${alturaBarra / 2}%` }} />
                      </span>
                      <span className={`tabular mt-2 block truncate text-xs ${saldoMes >= 0 ? 'text-credito' : 'text-debito'}`}>
                        {dinheiro(saldoMes)}
                      </span>{' '}
                      <span className="mt-1 block min-h-4 truncate text-xs text-tinta-tenue">
                        {ehMelhor ? t('situacao.melhorMes') : ehPior ? t('situacao.mesMaisCaro') : ''}
                      </span>
                    </button>
                  )
                })}
            </div>
            {mostrarTransacoesDoMes && <TransacoesDoMes competencia={ativo} />}
          </Cartao>

          {leituras}
          {conferenciaDeSaldo}

          <Cartao className="cartao-grafico">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <p className="rotulo">{t('situacao.momentosTitulo')}</p>
                <p className="mt-1 text-xs text-tinta-fraca">{t('situacao.momentosDescricao', { n: relatorio.atual.mesesComDados })}</p>
              </div>
              <span className="text-xs text-tinta-tenue">{t('situacao.documentosAviso')}</span>
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {melhorMes && (
                <article className="rounded-lg border border-carvao-700 bg-afundado p-4">
                  <p className="rotulo">{t('situacao.melhorMes')}</p>
                  <p className="mt-2 text-lg font-medium text-tinta">{rotuloMes(melhorMes.competencia)}</p>
                  <p className="mt-2 text-sm text-tinta-fraca">
                    {t('situacao.melhorMesTexto', { valor: dinheiro(resultado(melhorMes)) })}
                  </p>
                  <div className="mt-5 grid grid-cols-2 gap-3 border-t border-carvao-700 pt-4 sm:grid-cols-4">
                    <div>
                      <p className="rotulo">{t('situacao.receitas')}</p>
                      <p className="tabular mt-1 text-sm text-tinta">{dinheiro(melhorMes.entradasCents)}</p>
                    </div>
                    <div>
                      <p className="rotulo">{t('situacao.despesas')}</p>
                      <p className="tabular mt-1 text-sm text-tinta">{dinheiro(melhorMes.gastoCents)}</p>
                    </div>
                    <div>
                      <p className="rotulo">{t('situacao.economia')}</p>
                      <p className={`tabular mt-1 text-sm ${resultado(melhorMes) >= 0 ? 'text-credito' : 'text-debito'}`}>
                        {dinheiro(resultado(melhorMes))}
                      </p>
                    </div>
                    <div>
                      <p className="rotulo">{t('situacao.taxaEconomia')}</p>
                      <p className={`tabular mt-1 text-sm ${resultado(melhorMes) >= 0 ? 'text-credito' : 'text-debito'}`}>
                        {melhorMes.entradasCents > 0
                          ? formatarPct(taxasFinanceiras(melhorMes.entradasCents, melhorMes.gastoCents).economiaPct!)
                          : '—'}
                      </p>
                    </div>
                  </div>
                </article>
              )}
              {piorMes && (
                <article className="rounded-lg border border-carvao-700 bg-afundado p-4">
                  <p className="rotulo">{t('situacao.mesMaisCaro')}</p>
                  <p className="mt-2 text-lg font-medium text-tinta">{rotuloMes(piorMes.competencia)}</p>
                  <p className="mt-2 text-sm text-tinta-fraca">
                    {t('situacao.mesMaisCaroTexto', { valor: dinheiro(piorMes.gastoCents) })}
                  </p>
                  {categoriasPiorMes.length > 0 && (
                    <div className="mt-5 border-t border-carvao-700 pt-4">
                      <p className="rotulo">{t('situacao.mesMaisCaroCategorias')}</p>
                      <ul className="mt-3 space-y-2.5">
                        {categoriasPiorMes.map((item) => (
                          <li key={item.cat.slug} className="alvo-grafico -mx-1.5 flex items-center gap-2 rounded-md px-1.5 py-1 text-xs">
                            <span className="w-28 shrink-0 truncate text-tinta-fraca">
                              {nomeCategoria(item.cat)}
                            </span>
                            <span className="h-1 flex-1 overflow-hidden rounded-full bg-carvao-800">
                              <span
                                className="block h-full rounded-full"
                                style={{
                                  width: `${Math.min((item.totalCents / piorMes.gastoCents) * 100, 100)}%`,
                                  backgroundColor: corCategoria(item.cat),
                                }}
                              />
                            </span>
                            <span className="tabular w-24 text-right text-tinta">
                              {dinheiro(item.totalCents)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              )}
            </div>
          </Cartao>

          <Cartao className="cartao-grafico">
            <GraficoFluxo serie={serie} competencias={competencias} ativo={ativo} onSelecionar={(mes) => atualizarBusca('mes', mes)} />
            {mostrarTransacoesDoMes && <TransacoesDoMes competencia={ativo} />}
          </Cartao>

          {resumo.porCategoria.length > 0 && (
            <Cartao className="cartao-grafico">
              <GraficoCategorias categorias={resumo.porCategoria} totalCents={resumo.gastoCents} onAbrir={(slug) => {
                const params = new URLSearchParams(search)
                params.set("detalhe", "categoria")
                params.set("item", slug)
                navigate(`/relatorios?${params.toString()}`)
              }} />
            </Cartao>
          )}
        </>
      )}
    </div>
  )
}

function ComparacaoCard({
  titulo,
  atual,
  anterior,
  dinheiro,
  formatar,
  pontosPercentuais = false,
}: {
  pontosPercentuais?: boolean
  titulo: string
  atual: number | null
  anterior: number | null
  dinheiro?: (valor: number) => string
  formatar?: (valor: number | null) => string
}) {
  const mostrar = formatar ?? ((valor: number | null) => (valor === null || !dinheiro ? '—' : dinheiro(valor)))
  const { t } = useT()
  const variacao = atual !== null && anterior !== null && !pontosPercentuais
    ? variacaoDoPeriodo(atual, anterior) : null
  const emPontos = pontosPercentuais && atual !== null && anterior !== null ? atual - anterior : null
  const percentual = variacao?.tipo === 'percentual' ? variacao.fracao * 100 : emPontos
  const detalhe = variacao?.tipo === 'valor' ? <VariacaoEmReais diferencaCents={variacao.diferencaCents} />
    : percentual === null ? null
      : `${percentual >= 0 ? '+' : ''}${formatarDecimal(percentual)}${pontosPercentuais ? ` ${t('grafico.pontosPercentuais')}` : '%'}`
  return (
    <article className="rounded-lg border border-carvao-700 bg-afundado p-4">
      <p className="rotulo">{titulo}</p>
      <p className="tabular mt-2 text-xl text-tinta">{mostrar(atual)}</p>
      <p className="mt-1 text-xs text-tinta-tenue">{mostrar(anterior)}{detalhe !== null && <> · <span>{detalhe}</span></>}</p>
    </article>
  )
}
