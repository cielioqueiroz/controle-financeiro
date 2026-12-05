import { useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { toast } from 'sonner'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  maioresSaidas,
  porEstabelecimento,
  evolucaoMensal,
  projecaoFutura,
  porDia,
  doMesCalendario,
  isoLocal,
  composicaoDoNumero,
  agregar,
  type NumeroDoResumo,
  type VariacaoDoPeriodo,
} from '../domain/agrupar'
import { fecharCompetencia } from '../domain/fechamento-do-mes'
import { enderecoDoFechamento } from '../dados/alvo-da-cobertura'
import { gastosAtipicos } from '../domain/atipicos'
import { taxasFinanceiras } from '../domain/trajetoria'
import { TransacoesDoMes } from '../ui/TransacoesDoMes'
import { saldosPorConta } from '../domain/saldos'
import { faturasAbertas } from '../domain/aberto'
import { ehDivida, nomeCategoria } from '../domain/categorize/categorias'
import { comprometimentoDeRenda } from '../domain/comprometimento'
import { faturasPagasAMenor } from '../domain/link/quitacao-parcial'
import { temaDoBanco } from '../domain/banks'
import { dataLongaDe, mesAbrev } from '../domain/normalize/data'
import { formatarDecimal } from '../domain/normalize/percentual'
import type { TransacaoSalva } from '../aplicacao/consultas/historico'
import { useDados } from '../dados/DadosProvider'
import { useRecorte } from '../dados/useRecorte'
import { escreverFiltros } from '../dados/filtros'
import { BarraFiltros } from '../ui/BarraFiltros'
import { rotuloPeriodo } from '../dados/periodo'
import { CartoesDosBancos } from '../ui/CartoesDosBancos'
import { BotaoComposicao } from '../ui/BotaoComposicao'
import { Procedencia } from '../ui/Procedencia'
import { GraficoCategorias } from '../ui/graficos/GraficoCategorias'
import { GraficoFluxo } from '../ui/graficos/GraficoFluxo'
import { ComparativoFinanceiro } from '../ui/graficos/ComparativoFinanceiro'
import { LeiturasFinanceiras, type LeituraFinanceira } from '../ui/LeiturasFinanceiras'
import { ProximosCompromissos } from '../ui/ProximosCompromissos'
import { GraficoDiario } from '../ui/graficos/GraficoDiario'
import { RankingGastos } from '../ui/listas/RankingGastos'
import { Diagnosticos } from '../ui/Diagnosticos'
import { diagnosticar } from '../domain/diagnosticos'
import { SaldoConta } from '../ui/SaldoConta'
import { SaldoAberto } from '../ui/SaldoAberto'
import { Folego } from '../ui/Folego'
import { ErroCarregar } from '../ui/ErroCarregar'
import { Cartao } from '../ui/Cartao'
import { CarregandoPainel } from '../ui/CarregandoPainel'
import { EstadoVazio } from '../ui/EstadoVazio'
import { ValorAnimado } from '../ui/ValorAnimado'
import { VariacaoEmReais } from '../ui/VariacaoEmReais'
import { DetalheGasto } from '../ui/DetalheGasto'
import { DetalheRelatorio } from '../ui/DetalheRelatorio'
import { EditarCompra } from '../ui/EditarCompra'
// Estático, e os três juntos. Havia `await import('../lib/compartilhar')`
// dentro das funções, mas `podeCompartilharArquivo` já era importado aqui de
// forma estática — o módulo entrava no chunk de qualquer jeito e o build
// reclamava (INEFFECTIVE_DYNAMIC_IMPORT). Dividir também não valeria a pena:
// o arquivo tem 1,5 kB e nenhuma dependência. O peso do PDF está em
// `relatorio-pdf`/`jspdf`, que continuam carregando sob demanda.
import { podeCompartilharArquivo, baixarArquivo, compartilharArquivo } from '../lib/compartilhar'
import { ehFalhaDeChunk } from '../lib/chunk'
import { gravarModoDoPainel, lerModoDoPainel, type ModoDoPainel } from '../lib/preferencias'
import { useT } from '../i18n/IdiomaProvider'
import { useDinheiro } from '../dados/DiscretoProvider'
import type { Dicionario } from '../i18n/dicionarios/pt'

type Props = {
  perfilId?: string
  onAprendeu?: () => void
}

function agrupamentoDe(periodo: string): keyof Dicionario {
  return periodo === 'mes' || periodo === 'ano' ? 'dash.porFatura' : 'dash.porData'
}

/** A visão geral do mês: números, gráficos e as maiores saídas.
 *
 *  As listas longas, as recorrências e o detalhe dos compromissos futuros
 *  continuam em páginas próprias em 2026-08-07. O painel traz apenas um
 *  resumo curto da projeção, para dar contexto sem reintroduzir o
 *  `max-h`+`overflow-y-auto` da coluna lateral: ela acumulava donut, maiores
 *  saídas, evolução, recorrências e compromissos, passava da altura da
 *  janela, e um `sticky` mais alto que a viewport gruda deixando o que sobra
 *  embaixo inalcançável. Com o conteúdo distribuído, a coluna não alcança
 *  mais esse tamanho — a regra sai sem trazer de volta o bug que ela
 *  consertava. */
export function Painel({ onAprendeu, perfilId }: Props) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const navigate = useNavigate()
  const { todas, docsSaldo, recarregar, aplicarEdicao, errosParciais } = useDados()
  const { txs, resumo, variacao, visiveis, filtros, setFiltros, compAtiva, carregando, erro, vazio } =
    useRecorte()
  const [mesAtual] = useState(() => isoLocal(new Date()).slice(0, 7))
  const pendenciasDoMes = useMemo(() => {
    if (filtros.periodo !== 'mes' || !todas || errosParciais?.saldos) return 0
    const fechamento = fecharCompetencia(docsSaldo, todas, compAtiva, mesAtual)
    if (filtros.banco === 'geral') return fechamento.total
    return fechamento.grupos.reduce((total, grupo) => total + (grupo.banco === filtros.banco ? grupo.itens.length : 0), 0)
  }, [filtros.periodo, filtros.banco, todas, errosParciais?.saldos, docsSaldo, compAtiva, mesAtual])
  const [modo, setModo] = useState(() => lerModoDoPainel(perfilId))
  const completo = modo === 'completo'
  const [editando, setEditando] = useState<TransacaoSalva | null>(null)
  const [gerandoPdf, setGerandoPdf] = useState(false)
  // Capacidade do navegador, estável na sessão: decidida uma vez, não a
  // cada render. Some no desktop sem Web Share — lá só existe baixar.
  const [podeCompartilhar] = useState(podeCompartilharArquivo)
  const semMovimento = useReducedMotion()

  /** O número do cabeçalho com a composição aberta mora na URL
   *  (`composicao`), como o detalhe dos Relatórios: recarregar mantém e
   *  Voltar desfaz. Trocar o recorte com ela aberta mostra a composição do
   *  número novo. */
  const [search, setSearch] = useSearchParams()
  const parametroComposicao = search.get('composicao')
  const numeroAberto: NumeroDoResumo | null =
    parametroComposicao === 'entradas' || parametroComposicao === 'gasto' || parametroComposicao === 'resultado'
      ? parametroComposicao : null
  const composicoes = useMemo(() => ({
    entradas: composicaoDoNumero(txs, 'entradas'),
    gasto: composicaoDoNumero(txs, 'gasto'),
    resultado: composicaoDoNumero(txs, 'resultado'),
  }), [txs])
  const composicaoAberta = numeroAberto ? composicoes[numeroAberto] : null
  const gatilhoComposicao = useRef<HTMLElement | null>(null)

  const saldos = useMemo(() => saldosPorConta(docsSaldo), [docsSaldo])
  const abertos = useMemo(() => faturasAbertas(docsSaldo), [docsSaldo])
  const maiores = useMemo(() => maioresSaidas(txs, 5), [txs])
  const estabelecimentos = useMemo(() => porEstabelecimento(txs, 5), [txs])
  const diagnosticos = useMemo(() => diagnosticar(txs), [txs])
  const serie = useMemo(() => (visiveis ? evolucaoMensal(visiveis) : []), [visiveis])
  const futuros = useMemo(() => (visiveis ? projecaoFutura(visiveis) : []), [visiveis])

  /** Comprometimento e fatura paga a menor são perguntas de mês: numa
   *  semana, o salário ter caído ou não decide a fração inteira, e a fatura
   *  vence uma vez por mês. */
  const porMes = filtros.periodo === 'mes' || filtros.periodo === 'ano'
  const comprometimento = useMemo(() => (porMes ? comprometimentoDeRenda(txs) : null), [porMes, txs])
  // O histórico INTEIRO, e não o do banco escolhido: a fatura do Nubank pode
  // ter sido paga pela conta do Bradesco. O filtro de banco vale para a
  // fatura acusada, não para o pagamento.
  const pagasAMenor = useMemo(() => {
    if (!porMes || !todas) return []
    const ref = isoLocal(filtros.ref)
    return faturasPagasAMenor(todas, docsSaldo).filter((f) =>
      (filtros.banco === 'geral' || f.bank === filtros.banco)
      && (filtros.periodo === 'mes' ? f.competencia === ref.slice(0, 7) : f.competencia.startsWith(ref.slice(0, 4))))
  }, [porMes, todas, docsSaldo, filtros.banco, filtros.periodo, filtros.ref])

  /** O ritmo diário desenha o MÊS quando o recorte é Dia ou Semana.
   *
   *  Antes recebia só o recorte, e num Dia isso é um dia: `GraficoDiario` se
   *  apagava e a metade direita do painel voltava a ser o buraco branco que
   *  ele foi criado para tapar. E o conserto não é baixar o limite e desenhar
   *  uma barra sozinha — uma barra é o mesmo número do tile, redesenhado.
   *  "Onde estão os picos" é pergunta que só existe contra um pano de fundo,
   *  então o pano de fundo passa a ser o mês, com o dia aberto em destaque.
   *
   *  Pelo mês de CALENDÁRIO (`doMesCalendario`), não por competência: o eixo
   *  x deste gráfico é a data real, e recortar por competência poria uma
   *  barra de 20/mai dentro do desenho de junho. Ver ADR-0001. */
  const ampliado = filtros.periodo === 'dia' || filtros.periodo === 'semana'
  const dias = useMemo(
    () => porDia(ampliado && visiveis ? doMesCalendario(visiveis, filtros.ref) : txs),
    [ampliado, visiveis, filtros.ref, txs],
  )
  /** Gasto atípico (2.2 da auditoria de 30/10): a régua é o histórico
   *  inteiro, e a alternância "Sem atípicos" tira as compras atípicas só dos
   *  dois gráficos do período. O gasto real do topo, os diagnósticos e o pico
   *  das leituras continuam com elas: atípico é leitura, não exclusão. */
  const atipicos = useMemo(() => gastosAtipicos(visiveis ?? [], todas ?? []), [visiveis, todas])
  const idsAtipicos = useMemo(() => new Set(atipicos.map((tx) => tx.id)), [atipicos])
  const atipicosNoRecorte = useMemo(() => txs.filter((tx) => idsAtipicos.has(tx.id)), [txs, idsAtipicos])
  const semAtipicos = search.get('atipicos') === 'fora' && atipicosNoRecorte.length > 0
  const resumoDoGrafico = useMemo(
    () => (semAtipicos ? agregar(txs.filter((tx) => !idsAtipicos.has(tx.id))) : resumo),
    [semAtipicos, txs, idsAtipicos, resumo],
  )
  const diasDoGrafico = useMemo(
    () => (semAtipicos
      ? porDia((ampliado && visiveis ? doMesCalendario(visiveis, filtros.ref) : txs).filter((tx) => !idsAtipicos.has(tx.id)))
      : dias),
    [semAtipicos, ampliado, visiveis, filtros.ref, txs, idsAtipicos, dias],
  )

  const pico = useMemo(
    () =>
      dias.reduce<(typeof dias)[number] | null>(
        (maior, dia) => (maior === null || dia.gastoCents > maior.gastoCents ? dia : maior),
        null,
      ),
    [dias],
  )

  const leituras: LeituraFinanceira[] = (() => {
    // A maior categoria de CONSUMO: a parcela de um empréstimo ganharia
    // todo mês e não diria nada sobre onde o dinheiro do dia a dia foi.
    const maiorCategoria = resumo.porCategoria.find((c) => !ehDivida(c.cat.slug))
    const maiorEstabelecimento = estabelecimentos[0]
    const itens: LeituraFinanceira[] = []

    for (const f of pagasAMenor) {
      const [ano, mes, dia] = f.vencimento.split('-').map(Number)
      itens.push({
        id: `paga-a-menor-${f.faturaId}`,
        titulo: t('leituras.pagaAMenor'),
        texto: t('leituras.pagaAMenorTexto', {
          banco: temaDoBanco(f.bank).nome,
          vencimento: dataLongaDe(new Date(ano, mes - 1, dia)),
          total: dinheiro(f.totalCents),
          pago: dinheiro(f.pagoCents),
          restante: dinheiro(f.restanteCents),
        }),
        tom: 'alerta',
        rotuloAcao: t('leituras.verFaturas'),
        onAbrir: () => navigate('/faturas'),
      })
    }

    // Só com parcela ou dívida no recorte: "0% comprometido" num mês sem
    // nenhuma das duas é verdade que não informa nada.
    if (comprometimento && comprometimento.parcelasCents + comprometimento.dividasCents > 0) {
      const faixa = {
        saudavel: t('leituras.faixaSaudavel'),
        atencao: t('leituras.faixaAtencao'),
        elevado: t('leituras.faixaElevado'),
      }[comprometimento.faixa]
      itens.push({
        id: 'comprometimento',
        titulo: t('leituras.comprometimento'),
        texto: `${t('leituras.comprometimentoTexto', {
          parcelas: dinheiro(comprometimento.parcelasCents),
          dividas: dinheiro(comprometimento.dividasCents),
          pct: Math.round(comprometimento.pct * 100),
          entradas: dinheiro(comprometimento.entradasCents),
          faixa,
        })} ${t('leituras.comprometimentoNota')}`,
        tom: comprometimento.faixa === 'saudavel' ? 'positivo' : 'alerta',
      })
    }

    if (maiorCategoria && resumo.consumoCents > 0) {
      itens.push({
        id: 'maior-categoria',
        titulo: t('leituras.maiorCategoria'),
        texto: t('leituras.maiorCategoriaTexto', {
          categoria: nomeCategoria(maiorCategoria.cat),
          valor: dinheiro(maiorCategoria.totalCents),
          pct: Math.round((maiorCategoria.totalCents / resumo.consumoCents) * 100),
        }),
        tom: 'neutro',
        rotuloAcao: t('leituras.verLancamentos'),
        onAbrir: () => irParaCategoria(maiorCategoria.cat.slug),
      })
    }

    if (maiorEstabelecimento) {
      itens.push({
        id: 'maior-estabelecimento',
        titulo: t('leituras.maiorEstabelecimento'),
        texto: t('leituras.maiorEstabelecimentoTexto', {
          estabelecimento: maiorEstabelecimento.rotulo,
          valor: dinheiro(maiorEstabelecimento.totalCents),
          n: maiorEstabelecimento.contagem,
        }),
        tom: 'neutro',
        rotuloAcao: t('leituras.verLancamentos'),
        onAbrir: () => irParaEstabelecimento(maiorEstabelecimento.merchant),
      })
    }

    if (pico && pico.gastoCents > 0) {
      const [ano, mes, dia] = pico.dia.split('-').map(Number)
      itens.push({
        id: 'pico-gasto',
        titulo: t('leituras.picoGasto'),
        texto: t('leituras.picoGastoTexto', {
          data: dataLongaDe(new Date(ano, mes - 1, dia)),
          valor: dinheiro(pico.gastoCents),
        }),
        tom: 'neutro',
        rotuloAcao: t('leituras.verDia'),
        onAbrir: () => irParaDia(pico.dia),
      })
    }

    if (resumo.entradasCents > 0) {
      const pct = taxasFinanceiras(resumo.entradasCents, resumo.gastoCents).economiaPct!
      itens.push({
        id: 'taxa-economia',
        titulo: t('leituras.economia'),
        // "Sobrou -R$ 500,00" é contradição: no vermelho, a frase diz o que
        // faltou, com os dois números positivos.
        texto: t(pct >= 0 ? 'leituras.economiaTexto' : 'leituras.faltouTexto', {
          pct: formatarDecimal(Math.abs(pct)),
          valor: dinheiro(Math.abs(resumo.saldoCents)),
        }),
        tom: pct >= 0 ? 'positivo' : 'alerta',
      })
    }

    return itens
  })()
  const alertas = leituras.filter((item) => item.tom === 'alerta')
  const leiturasComplementares = leituras.filter((item) => item.tom !== 'alerta')

  // Entrada escalonada e discreta — o painel "se monta" de cima para baixo
  // em vez de piscar inteiro. Restrição de propósito: app de dinheiro pede
  // calma.
  const suave = [0.22, 1, 0.36, 1] as const
  const entra = (delay: number) =>
    semMovimento
      ? {}
      : {
          initial: { opacity: 0, y: 10 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.45, delay, ease: suave },
        }

  function semComposicao() {
    const proxima = new URLSearchParams(search)
    proxima.delete('composicao')
    return proxima
  }

  /** O mesmo botão abre e fecha. Ao fechar pelo botão, o foco já está nele. */
  function alternarComposicao(numero: NumeroDoResumo) {
    const proxima = semComposicao()
    if (numeroAberto !== numero) {
      gatilhoComposicao.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      proxima.set('composicao', numero)
    }
    setSearch(proxima, { replace: true })
  }

  function fecharComposicao() {
    setSearch(semComposicao(), { replace: true })
    if (gatilhoComposicao.current?.isConnected) gatilhoComposicao.current.focus()
  }

  function alternarAtipicos() {
    const proxima = new URLSearchParams(search)
    if (semAtipicos) proxima.delete('atipicos')
    else proxima.set('atipicos', 'fora')
    setSearch(proxima, { replace: true })
  }

  function abrirDocumento(id: string) {
    const proxima = semComposicao()
    proxima.set('documento', id)
    navigate(`/faturas?${proxima.toString()}`)
  }

  function irParaMes(competencia: string) {
    const [y, m] = competencia.split('-').map(Number)
    setFiltros({ periodo: 'mes', ref: new Date(y, m - 1, 1) })
  }

  /** Clicar num estabelecimento abre os lançamentos dele — como clicar numa
   *  fatia do donut abre a categoria. Vai pela BUSCA (`q`), e não por um
   *  filtro novo de estabelecimento: a consulta já procura na descrição do
   *  banco, e a chave normalizada é sempre um trecho dela (o normalizador só
   *  remove — prefixo de adquirente, sufixo de parcela). Leva o recorte
   *  junto para a lista abrir no mesmo período do painel. */
  function irParaEstabelecimento(merchant: string) {
    navigate(`/lancamentos${escreverFiltros({ ...filtros, busca: merchant })}`)
  }

  function irParaCategoria(categoria: string) {
    navigate(`/lancamentos${escreverFiltros({ ...filtros, categoria })}`)
  }

  /** O diagnóstico "X% está sem categoria" vira o gesto de resolvê-lo: abre
   *  a lista já filtrada, no mesmo recorte, com o operador que o próprio
   *  campo de busca aceita. Observação que não vira ação é só reclamação. */
  function irParaSemCategoria() {
    navigate(`/lancamentos${escreverFiltros({ ...filtros, busca: 'sem:categoria' })}`)
  }

  /** Clicar num dia do ritmo leva a tela para aquele dia — o mesmo gesto que
   *  clicar num mês na evolução. Data local: `new Date('2026-07-14')` seria
   *  UTC e, no Brasil, voltaria o dia 13. */
  function irParaDia(dia: string) {
    const [y, m, d] = dia.split('-').map(Number)
    setFiltros({ periodo: 'dia', ref: new Date(y, m - 1, d) })
  }

  // Aba aberta antes de um deploy pede um chunk que não existe mais. Culpar
  // o PDF nesse caso manda a pessoa investigar a coisa errada — o conserto
  // é recarregar, então o toast oferece exatamente isso.
  function avisarFalha(e: unknown) {
    if (ehFalhaDeChunk(e)) {
      toast.error(t('app.versaoNova'), {
        action: { label: t('app.recarregar'), onClick: () => window.location.reload() },
        duration: 10000,
      })
      return
    }
    toast.error(t('pdf.erroGerar'))
  }

  async function montarPdf(): Promise<{ blob: Blob; nome: string; label: string }> {
    const { montarDadosRelatorio, gerarRelatorioPdf } = await import('../lib/relatorio-pdf')
    const label = rotuloPeriodo(filtros.periodo, filtros.ref)
    const dados = montarDadosRelatorio({
      periodoLabel: label,
      agrupamento: t(agrupamentoDe(filtros.periodo)),
      resumo: {
        gastoCents: resumo.gastoCents,
        dividasCents: resumo.dividasCents,
        entradasCents: resumo.entradasCents,
        porCategoria: resumo.porCategoria.map((c) => ({
          cat: { nome: nomeCategoria(c.cat) },
          totalCents: c.totalCents,
        })),
      },
      saldos: saldos.map((s) => ({ bank: s.bank, balanceCents: s.balanceCents, date: s.date })),
    })
    const blob = await gerarRelatorioPdf(dados)
    const slug = label.toLowerCase().replace(/\s+/g, '-')
    return { blob, nome: `relatorio-${slug}.pdf`, label }
  }

  async function baixarPdf() {
    if (!txs || txs.length === 0 || gerandoPdf) return
    setGerandoPdf(true)
    try {
      const { blob, nome } = await montarPdf()
      baixarArquivo(blob, nome)
      toast.success(t('pdf.baixado'))
    } catch (e) {
      // O erro real vai para o console: sem isso, um defeito de geração
      // fica indistinguível de um de download para quem for depurar.
      console.error('Falha ao gerar/baixar o PDF:', e)
      avisarFalha(e)
    } finally {
      setGerandoPdf(false)
    }
  }

  async function compartilharPdf() {
    if (!txs || txs.length === 0 || gerandoPdf) return
    setGerandoPdf(true)
    try {
      const { blob, nome, label } = await montarPdf()
      try {
        await compartilharArquivo(blob, nome, {
          title: `${t('pdf.relatorio')} · ${label}`,
          text: t('pdf.textoCompartilhar', { periodo: label }),
        })
      } catch (e) {
        // Compartilhar falhou (sem suporte, ou user activation expirada
        // enquanto o PDF era gerado). O arquivo já existe: baixar é a saída
        // útil, muito melhor que só dizer "não consegui".
        console.warn('Compartilhar indisponível, baixando:', e)
        baixarArquivo(blob, nome)
        toast.success(t('pdf.baixado'))
      }
    } catch (e) {
      console.error('Falha ao gerar o PDF:', e)
      avisarFalha(e)
    } finally {
      setGerandoPdf(false)
    }
  }

  function escolherModo(proximo: ModoDoPainel) {
    setModo(proximo)
    gravarModoDoPainel(perfilId, proximo)
  }

  const seletorDeModo = (
    <div role="group" aria-label={t('dash.modoPainel')}
      className="screen-only inline-flex w-fit max-w-full flex-wrap gap-1 rounded-xl border border-carvao-700 bg-carvao-900 p-1">
      {(['essencial', 'completo'] as const).map((opcao) => (
        <button
          key={opcao}
          type="button"
          aria-pressed={modo === opcao}
          onClick={() => escolherModo(opcao)}
          className={`min-h-11 rounded-lg px-3 text-sm font-medium transition-colors motion-reduce:transition-none ${modo === opcao
            ? 'bg-tinta text-carvao-950'
            : 'text-tinta-fraca hover:bg-carvao-850 hover:text-tinta'}`}
        >
          {t(`dash.modo.${opcao}`)}
        </button>
      ))}
    </div>
  )
  const atalhoDoFechamento = pendenciasDoMes > 0 && (
    <div className="screen-only">
      <Link to={enderecoDoFechamento(compAtiva)} className="acao-painel">
        {t(pendenciasDoMes === 1 ? 'fechamento.atalho1' : 'fechamento.atalhoN', { n: pendenciasDoMes })}
      </Link>
    </div>
  )
  const documentosDosBancos = filtros.banco === 'geral' ? docsSaldo : docsSaldo.filter((doc) => doc.bank === filtros.banco)
  const cartoesDosBancos = filtros.periodo === 'mes' && documentosDosBancos.length > 0 && (
    <CartoesDosBancos
      documentos={documentosDosBancos}
      competencia={compAtiva}
      className={vazio ? 'cartao screen-only p-4 sm:p-5' : undefined}
    />
  )
  const temContasOuCompromissos = saldos.length > 0 || abertos.length > 0 || futuros.length > 0

  return (
    <div className="mt-6">
      <BarraFiltros />

      {/* Cabeçalho que só aparece no PDF impresso */}
      <div className="somente-impressao mb-6">
        <p className="tabular text-xs uppercase tracking-[0.3em] text-tinta-tenue">
          Capital Financeiro
        </p>
        <h1 className="font-display text-3xl text-tinta">
          {t('pdf.relatorio')} ·{' '}
          <span className="capitalize">{rotuloPeriodo(filtros.periodo, filtros.ref)}</span>
        </h1>
      </div>

      {/* A procedência antes de qualquer número: é ela que diz de QUE
          documentos os totais abaixo saíram. Fica fora do bloco dos tiles
          de propósito — descreve o bloco, não é um item dele. */}
      {!carregando && !erro && !vazio && (
        <Procedencia txs={txs} periodo={rotuloPeriodo(filtros.periodo, filtros.ref)} />
      )}

      <>
        {carregando ? (
          <CarregandoPainel />
        ) : erro ? (
          <ErroCarregar mensagem={t(erro)} onTentar={recarregar} />
        ) : vazio ? (
          <div className="pilha-paineis">
            <Vazio />
            {temContasOuCompromissos && seletorDeModo}
            {atalhoDoFechamento}
            {cartoesDosBancos}
          </div>
        ) : (
          <>
            <div className="pilha-paineis">
              <div role="group" aria-label={t('relatorios.resumoAria')} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:gap-4">
                <motion.div {...entra(0.05)} className="cartao col-span-2 sm:col-span-1 border-t-2 border-t-marca">
                  <Tile
                    rotulo={t('dash.resultado')}
                    destaque
                    cor={resumo.saldoCents < 0 ? 'var(--color-falha)' : undefined}
                    composicao={composicoes.resultado.itens.length > 0
                      ? { aberta: numeroAberto === 'resultado', onAlternar: () => alternarComposicao('resultado') } : undefined}
                  >
                    <ValorAnimado valor={resumo.saldoCents} />
                  </Tile>
                </motion.div>
                <motion.div {...entra(0.12)} className="cartao">
                  <Tile
                    rotulo={t('dash.entradas')}
                    variacao={variacao.entradas}
                    composicao={composicoes.entradas.itens.length > 0
                      ? { aberta: numeroAberto === 'entradas', onAlternar: () => alternarComposicao('entradas') } : undefined}
                  >
                    <ValorAnimado valor={resumo.entradasCents} />
                  </Tile>
                </motion.div>
                <motion.div {...entra(0.19)} className="cartao">
                  <Tile
                    rotulo={t('dash.gastoRealTitulo')}
                    variacao={variacao.gasto}
                    subirEhRuim
                    detalhe={<DetalheGasto consumoCents={resumo.consumoCents} dividasCents={resumo.dividasCents} />}
                    composicao={composicoes.gasto.itens.length > 0
                      ? { aberta: numeroAberto === 'gasto', onAlternar: () => alternarComposicao('gasto') } : undefined}
                  >
                    <ValorAnimado valor={resumo.gastoCents} />
                  </Tile>
                </motion.div>
              </div>

              {variacao.mesFinalAnual !== null && (
                <p className="text-xs text-tinta-fraca">
                  {t('variacao.baseAnual', {
                    inicio: mesAbrev(new Date(filtros.ref.getFullYear(), 0, 1)),
                    fim: mesAbrev(new Date(filtros.ref.getFullYear(), variacao.mesFinalAnual - 1, 1)),
                  })}
                </p>
              )}
              {variacao.coberturaIncompleta && (
                <p className="text-xs text-tinta-fraca">{t('relatorios.comparacaoCoberturaIncompleta')}</p>
              )}

              {numeroAberto && composicaoAberta && composicaoAberta.itens.length > 0 && (
                <div className="screen-only">
                  <DetalheRelatorio
                    key={numeroAberto}
                    titulo={t(({ entradas: 'dash.entradas', gasto: 'dash.gastoRealTitulo', resultado: 'dash.resultado' } as const)[numeroAberto])}
                    txs={composicaoAberta.itens}
                    periodo={rotuloPeriodo(filtros.periodo, filtros.ref)}
                    contribuicao={composicaoAberta.contribuicao}
                    descricao={t(({ entradas: 'dash.composicaoEntradas', gasto: 'dash.composicaoGasto', resultado: 'dash.composicaoResultado' } as const)[numeroAberto])}
                    rotuloFechar={t('geral.fechar')}
                    onFechar={fecharComposicao}
                    onVerDocumento={abrirDocumento}
                  />
                </div>
              )}

              <div className="screen-only flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={{ pathname: '/lancamentos', search: escreverFiltros(filtros) }}
                    className="acao-painel bg-tinta px-4 text-sm font-medium text-carvao-950"
                  >
                    {t('dash.verLancamentos')} →
                  </Link>
                  <button
                    onClick={() => navigate('/importar')}
                    className="acao-painel border border-carvao-700 px-4 text-sm text-tinta hover:bg-carvao-850"
                  >
                    {t('dash.importar')}
                  </button>
                </div>
                {seletorDeModo}
              </div>

              {atalhoDoFechamento}

              <Diagnosticos itens={diagnosticos} onVerSemCategoria={irParaSemCategoria} />

              <LeiturasFinanceiras itens={alertas} titulo={t('dash.pontosAtencao')} />

              {cartoesDosBancos && (
                <SecaoExpansivel titulo={t('dash.documentosDoPeriodo')} aberta={completo}>
                  {cartoesDosBancos}
                </SecaoExpansivel>
              )}

              <SecaoExpansivel titulo={t('dash.explorarPeriodo')} aberta={completo}>
                <div className="cartao bg-carvao-900 px-5 py-4">
                  <p className="rotulo">{t('dash.lancamentos')}</p>
                  <p className="tabular mt-1 text-xl text-tinta">
                    <ValorAnimado valor={resumo.contagem} moeda={false} />
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={baixarPdf}
                    disabled={gerandoPdf}
                    className="acao-painel gap-2 border border-carvao-700 px-4 text-sm text-tinta disabled:opacity-50"
                    title={t('dash.baixarTooltip')}
                  >
                    <IconeBaixar />
                    {gerandoPdf ? t('dash.gerando') : t('dash.baixarPdf')}
                  </button>
                  {podeCompartilhar && (
                    <button
                      onClick={compartilharPdf}
                      disabled={gerandoPdf}
                      className="acao-painel gap-2 border border-carvao-700 px-4 text-sm text-tinta disabled:opacity-50"
                      title={t('dash.compartilharTooltip')}
                    >
                      <IconeCompartilhar />
                      {t('dash.compartilharPdf')}
                    </button>
                  )}
                </div>

                <motion.div {...entra(0.27)} className="screen-only">
                  <ComparativoFinanceiro
                    gastoCents={resumo.gastoCents}
                    entradasCents={resumo.entradasCents}
                    saldoCents={resumo.saldoCents}
                  />
                </motion.div>

                <LeiturasFinanceiras itens={leiturasComplementares} semCabecalho />

                {/* Cada visual tem seu próprio cartão: a estrutura fica mais
                    próxima de uma leitura analítica, e um gráfico não parece
                    continuação acidental do outro. O conteúdo continua sendo
                    alimentado pelos mesmos agregadores puros do domínio. */}
                {atipicosNoRecorte.length > 0 && (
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
                      {t(
                        semAtipicos
                          ? atipicosNoRecorte.length === 1 ? 'atipicos.fora1' : 'atipicos.foraN'
                          : atipicosNoRecorte.length === 1 ? 'atipicos.dentro1' : 'atipicos.dentroN',
                        {
                          n: atipicosNoRecorte.length,
                          valor: dinheiro(atipicosNoRecorte.reduce((soma, tx) => soma + tx.amount_cents, 0)),
                        },
                      )}{' '}
                      {t('atipicos.criterio')}
                    </p>
                  </div>
                )}

                <motion.div {...entra(0.28)} className="screen-only grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
                  {resumoDoGrafico.porCategoria.length > 0 && (
                    <Cartao className="cartao-grafico">
                      <GraficoCategorias
                        formato="barras"
                        categorias={resumoDoGrafico.porCategoria}
                        totalCents={resumoDoGrafico.gastoCents}
                        rotuloTotal={semAtipicos ? t('atipicos.rotina') : undefined}
                      />
                    </Cartao>
                  )}

                  <Cartao className={`cartao-grafico ${resumoDoGrafico.porCategoria.length === 0 ? 'lg:col-span-2' : ''}`}>
                    {diasDoGrafico.some((d) => d.gastoCents > 0) ? (
                      <GraficoDiario
                        dias={diasDoGrafico}
                        onSelecionar={irParaDia}
                        destaque={filtros.periodo === 'dia' ? isoLocal(filtros.ref) : null}
                        contexto={ampliado ? rotuloPeriodo('mes', filtros.ref) : null}
                      />
                    ) : (
                      <SemGrafico />
                    )}
                  </Cartao>
                </motion.div>

                {serie.length >= 2 && (
                  <motion.section
                    {...entra(0.32)}
                    className="cartao cartao-grafico screen-only p-5 sm:p-6"
                  >
                    <GraficoFluxo serie={serie} ativo={compAtiva} onSelecionar={irParaMes} />
                    {serie.some((ponto) => ponto.competencia === compAtiva) && <TransacoesDoMes competencia={compAtiva} />}
                  </motion.section>
                )}

                <motion.div {...entra(0.36)}>
                  <Cartao>
                    <RankingGastos
                      maiores={maiores}
                      estabelecimentos={estabelecimentos}
                      onEditar={setEditando}
                      onAbrirEstabelecimento={irParaEstabelecimento}
                    />
                    <Link
                      to={{ pathname: '/lancamentos', search: escreverFiltros(filtros) }}
                      className="mt-4 inline-block text-sm text-tinta-tenue transition-colors hover:text-tinta"
                    >
                      {t('dash.lancamentos')} →
                    </Link>
                  </Cartao>
                </motion.div>

              </SecaoExpansivel>

            </div>
          </>
        )}
      </>

      {!carregando && !erro && temContasOuCompromissos && (
        <div className="mt-4">
          <SecaoExpansivel titulo={t('dash.contasCompromissos')} aberta={completo}>
            {/* Saldo e fatura em grupos separados: na mesma fileira, com o
                mesmo peso, o que é seu e o que você deve se liam como uma
                coisa só. Uma coluna abaixo de 420px: em 375px o cartão tinha
                143px e "R$ 4.180,00" quebrava no meio do número. */}
            {saldos.length > 0 && (
              <section aria-labelledby="contas-seu">
                <p id="contas-seu" className="rotulo">{t('contas.seu')}</p>
                <div className="mt-2 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                  {saldos.map((s) => (
                    <SaldoConta
                      key={`saldo-${s.bank}-${s.accountId ?? 'sem-conta'}`}
                      bank={s.bank}
                      balanceCents={s.balanceCents}
                      date={s.date}
                    />
                  ))}
                </div>
              </section>
            )}
            {abertos.length > 0 && (
              <section aria-labelledby="contas-deve">
                <p id="contas-deve" className="rotulo">{t('contas.deve')}</p>
                <div className="mt-2 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                  {abertos.map((a) => (
                    <SaldoAberto
                      key={`aberto-${a.bank}-${a.accountId ?? 'sem-conta'}`}
                      bank={a.bank}
                      abertoCents={a.abertoCents}
                      futurasCents={a.futurasCents}
                      proximoFechamento={a.proximoFechamento}
                    />
                  ))}
                </div>
              </section>
            )}
            <Folego saldos={saldos} abertos={abertos} documentos={docsSaldo} txs={todas ?? []} />
            <ProximosCompromissos meses={futuros} href={`/recorrencias${escreverFiltros(filtros)}`} />
          </SecaoExpansivel>
        </div>
      )}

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

function IconeBaixar() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </svg>
  )
}

function SecaoExpansivel({ titulo, aberta, children }: { titulo: string; aberta: boolean; children: React.ReactNode }) {
  return (
    <details open={aberta} className="cartao group/secao-painel screen-only">
      <summary className="flex min-h-12 list-none items-center justify-between gap-3 rounded-xl px-5 py-3 text-sm font-medium text-tinta hover:bg-carvao-850 [&::-webkit-details-marker]:hidden">
        <span>{titulo}</span>
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4 shrink-0 text-tinta-tenue motion-safe:transition-transform group-open/secao-painel:rotate-180"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          aria-hidden
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <div className="pilha-paineis min-w-0 border-t border-carvao-700 p-4 sm:p-5">
        {children}
      </div>
    </details>
  )
}

function IconeCompartilhar() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 16V4m0 0L8 8m4-4 4 4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
    </svg>
  )
}

function Tile({
  rotulo,
  cor,
  destaque,
  variacao,
  /** `true` quando subir é RUIM (gasto). Entradas invertem: subir é bom. */
  subirEhRuim,
  detalhe,
  composicao,
  children,
}: {
  rotulo: string
  cor?: string
  destaque?: boolean
  variacao?: VariacaoDoPeriodo | null
  subirEhRuim?: boolean
  detalhe?: React.ReactNode
  /** O botão "de onde vem": abre as transações e os documentos do número. */
  composicao?: { aberta: boolean; onAlternar: () => void }
  children: React.ReactNode
}) {
  return (
    <div className={`flex h-full flex-col sm:px-5 sm:py-4 ${destaque ? 'px-4 py-3' : 'px-3 py-3'}`}>
      <h2 className="font-display text-sm font-semibold text-tinta-fraca">{rotulo}</h2>
      <p
        className={`tabular mt-1.5 leading-tight ${destaque ? 'text-3xl' : 'text-base sm:text-xl'} text-tinta`}
        style={cor ? { color: cor } : undefined}
      >
        {children}
      </p>
      {variacao !== undefined && variacao !== null && (
        <ComparacaoPeriodo variacao={variacao} subirEhRuim={subirEhRuim} />
      )}
      {detalhe}
      {composicao && (
        <div className="mt-auto">
          <BotaoComposicao rotulo={rotulo} aberta={composicao.aberta} onAlternar={composicao.onAlternar} />
        </div>
      )}
    </div>
  )
}

function ComparacaoPeriodo({ variacao, subirEhRuim }: { variacao: VariacaoDoPeriodo; subirEhRuim?: boolean }) {
  const { t } = useT()
  // Arredonda antes de decidir o texto para evitar exibir “0% acima”.
  const valor = variacao.tipo === 'percentual' ? Math.round(Math.abs(variacao.fracao) * 100) : Math.abs(variacao.diferencaCents)
  const subiu = variacao.tipo === 'percentual' ? variacao.fracao > 0 : variacao.diferencaCents > 0
  const cor = valor === 0 ? 'text-tinta-tenue' : subiu === Boolean(subirEhRuim) ? 'text-debito' : 'text-credito'
  return (
    <p className={`mt-1 text-xs ${cor}`}>
      {variacao.tipo === 'valor' ? <VariacaoEmReais diferencaCents={variacao.diferencaCents} />
        : valor === 0 ? t('variacao.igual') : t(subiu ? 'variacao.subiu' : 'variacao.caiu', { pct: valor })}
    </p>
  )
}

/** A metade direita do painel quando não há ritmo nem histórico para desenhar.
 *
 *  Não é "sem dados": diz o que falta e como sair dali, porque o motivo é
 *  sempre o mesmo — importar mais um documento. Discreto de propósito: a
 *  coluna da esquerda tem o donut com o dado que existe, e um vazio gritando
 *  ao lado dele daria a impressão de que a tela quebrou. */
function SemGrafico() {
  const { t } = useT()
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 rounded-sm border border-dashed border-carvao-700 px-6 py-10 text-center">
      <p className="text-sm text-tinta-fraca">{t('diario.semRitmo')}</p>
      <Link
        to="/importar"
        className="text-sm text-marca underline-offset-4 transition-colors hover:underline"
      >
        {t('dash.importar')}
      </Link>
    </div>
  )
}

function Vazio() {
  const { t } = useT()
  return (
    <EstadoVazio
      titulo={t('estado.vazioTitulo')}
      descricao={t('estado.vazioCorpo')}
      acao={<Link to="/importar" className="acao-painel">{t('dash.importar')}</Link>}
    />
  )
}
