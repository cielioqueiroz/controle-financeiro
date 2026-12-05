import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { MemoryRouter, useLocation, useSearchParams } from 'react-router-dom'
import { IdiomaProvider } from './i18n/IdiomaProvider'
import { SaldoConta } from './ui/SaldoConta'
import { SaldoAberto } from './ui/SaldoAberto'
import { GraficoCategorias } from './ui/graficos/GraficoCategorias'
import { GraficoDiario } from './ui/graficos/GraficoDiario'
import { GraficoFluxo } from './ui/graficos/GraficoFluxo'
import { GraficoCompromissos } from './ui/graficos/GraficoCompromissos'
import { CompromissosFuturos } from './ui/CompromissosFuturos'
import { AvisoConfirmarEmail } from './ui/acesso/AvisoConfirmarEmail'
import { ResumoDaImportacao } from './ui/ResumoDaImportacao'
import { FalhaImportacao } from './ui/FalhaImportacao'
import { RankingGastos } from './ui/listas/RankingGastos'
import { ListaTransacoes } from './ui/listas/ListaTransacoes'
import { Diagnosticos } from './ui/Diagnosticos'
import { DiscretoToggle } from './ui/DiscretoToggle'
import { EditarCompra } from './ui/EditarCompra'
import { Lancamentos } from './paginas/Lancamentos'
import { DadosProvider } from './dados/DadosProvider'
import { DiscretoProvider } from './dados/DiscretoProvider'
import { diagnosticar } from './domain/diagnosticos'
import { provasDaTransacao } from './domain/provas-documentos'
import { EditarPerfil } from './ui/EditarPerfil'
import { NavLateral } from './navegacao/NavLateral'
import { CarimboConferencia } from './ui/CarimboConferencia'
import { Procedencia } from './ui/Procedencia'
import { CoberturaDocumentos } from './ui/CoberturaDocumentos'
import { Painel } from './paginas/Painel'
import { Relatorios } from './paginas/Relatorios'
import { SituacaoFinanceira } from './paginas/SituacaoFinanceira'
import { Recorrencias } from './paginas/Recorrencias'
import { CarregandoPainel } from './ui/CarregandoPainel'
import { EstadoVazio } from './ui/EstadoVazio'
import { ErroCarregar } from './ui/ErroCarregar'
import { Cartao } from './ui/Cartao'
import { ResultadoImport } from './ui/ResultadoImport'
import { DocumentoImportado } from './ui/DocumentoImportado'
import { ConferenciaVinculos } from './ui/ConferenciaVinculos'
import { RevisaoDeVinculos } from './ui/RevisaoDeVinculos'
import { FormularioRegra } from './ui/FormularioRegra'
import { categoria } from './domain/categorize/categorias'
import type { RevisoesVinculosLidas } from './aplicacao/consultas/revisoes-vinculos'
import { ConteudoDocumentos, DocumentoNaoEncontrado } from './ui/Documentos'
import { aplicarFiltrosDocumentos, lerFiltrosDocumentos } from './ui/filtros-documentos'
import { AvisoDadosParciais } from './ui/AvisoDadosParciais'
import type { ParseResult } from './domain/parsers/types'
import type { DocumentoSalvo } from './aplicacao/consultas/documentos'
import {
  agregar,
  porDia,
  projecaoFutura,
  maioresSaidas,
  porEstabelecimento,
  type PontoMes,
} from './domain/agrupar'
import type { TransacaoSalva } from './aplicacao/consultas/historico'

/** Folha de provas: os componentes visuais com dados FICTÍCIOS.
 *
 *  Os testes rodam em jsdom, que não tem layout — altura de barra aplicada
 *  pelo `motion` não chega sequer ao DOM. Gráfico é exatamente a peça que
 *  passa no teste e sai torta na tela, e foi assim que o achatamento das
 *  barras por um valor discrepante sobreviveu a uma suíte verde. Esta página
 *  é onde se olha antes de publicar, e é a fonte dos prints do README
 *  (`scripts/gerar-prints.py`) — sem expor extrato de ninguém.
 *
 *  Fora do build de produção: o `vite build` só tem `index.html` como
 *  entrada. */

let seq = 0
function tx(over: Partial<TransacaoSalva>): TransacaoSalva {
  seq += 1
  return {
    id: `demo-${seq}`,
    date: '2026-07-10',
    competencia: '2026-07',
    description: 'COMPRA',
    label: null,
    amount_cents: 1000,
    kind: 'expense',
    category_slug: 'outros',
    bank: 'nubank',
    doc_type: 'fatura',
    document_id: 'doc-demo',
    installment: null,
    ...over,
  }
}

/** Um mês plausível: compras miúdas quase todo dia e UM pagamento de
 *  empréstimo de R$ 41.653 — o caso real que achatava o gráfico inteiro. */
const DIA_A_DIA: TransacaoSalva[] = [
  ['2026-07-01', 8990, 'supermercado', 'SUPERMERCADO SAO LUIZ'],
  ['2026-07-02', 3450, 'padaria', 'PADARIA CENTRAL'],
  ['2026-07-03', 12780, 'farmacia', 'DROGARIA SAO PAULO'],
  ['2026-07-04', 2990, 'transporte', 'UBER TRIP'],
  ['2026-07-05', 45600, 'supermercado', 'ATACADAO'],
  ['2026-07-06', 1890, 'padaria', 'CAFETERIA GRAO'],
  ['2026-07-08', 21990, 'servicos', 'OFICINA DO CARRO'],
  ['2026-07-09', 5670, 'transporte', 'POSTO IPIRANGA'],
  ['2026-07-10', 15990, 'marketplace', 'MERCADO LIVRE'],
  ['2026-07-11', 7830, 'supermercado', 'HORTIFRUTI'],
  ['2026-07-12', 3200, 'padaria', 'LANCHONETE'],
  ['2026-07-14', 51600, 'educacao', 'MENSALIDADE CURSO'],
  ['2026-07-15', 9990, 'assinaturas', 'NETFLIX'],
  ['2026-07-16', 4165385, 'dividas', 'PAGAMENTO EMPRESTIMO'],
  ['2026-07-17', 6540, 'supermercado', 'MERCADINHO'],
  ['2026-07-18', 2870, 'transporte', 'UBER TRIP'],
  ['2026-07-20', 18900, 'farmacia', 'FARMACIA POPULAR'],
  ['2026-07-21', 3990, 'padaria', 'PADARIA CENTRAL'],
  ['2026-07-22', 27650, 'marketplace', 'AMAZON BR'],
  ['2026-07-23', 8120, 'supermercado', 'SUPERMERCADO SAO LUIZ'],
  ['2026-07-25', 13400, 'servicos', 'INTERNET FIBRA'],
  ['2026-07-26', 4560, 'transporte', 'POSTO SHELL'],
  ['2026-07-28', 32100, 'supermercado', 'ATACADAO'],
  ['2026-07-29', 5990, 'padaria', 'CAFETERIA GRAO'],
].map(([date, cents, cat, desc]) =>
  tx({
    date: date as string,
    amount_cents: cents as number,
    category_slug: cat as string,
    description: desc as string,
    bank: (cents as number) > 100000 ? 'bradesco' : 'nubank',
  }),
)

const ENTRADAS: TransacaoSalva[] = [
  tx({ date: '2026-07-05', amount_cents: -890000, kind: 'income', description: 'SALARIO' }),
  tx({ date: '2026-07-20', amount_cents: -120000, kind: 'income', description: 'FREELA' }),
]

const PARCELAS: TransacaoSalva[] = [
  tx({
    date: '2026-07-14',
    amount_cents: 30000,
    bank: 'bradesco',
    description: 'GELADEIRA FROST FREE',
    installment: { current: 2, total: 5 },
  }),
  tx({
    date: '2026-07-19',
    amount_cents: 21990,
    bank: 'nubank',
    description: 'CELULAR 128GB',
    installment: { current: 1, total: 4 },
  }),
  tx({
    date: '2026-07-22',
    amount_cents: 8500,
    bank: 'nubank',
    description: 'TENIS CORRIDA',
    installment: { current: 3, total: 6 },
  }),
  tx({
    date: '2026-07-27',
    amount_cents: 45000,
    bank: 'bradesco',
    description: 'NOTEBOOK',
    installment: { current: 1, total: 10 },
  }),
]

const TUDO = [...DIA_A_DIA, ...ENTRADAS, ...PARCELAS]

const SERIE: PontoMes[] = [
  { competencia: '2026-02', gastoCents: 318000, entradasCents: 890000 },
  { competencia: '2026-03', gastoCents: 402000, entradasCents: 890000 },
  { competencia: '2026-04', gastoCents: 356000, entradasCents: 910000 },
  { competencia: '2026-05', gastoCents: 289000, entradasCents: 890000 },
  { competencia: '2026-06', gastoCents: 433000, entradasCents: 1010000 },
  { competencia: '2026-07', gastoCents: 4515385, entradasCents: 1010000 },
]

export function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section data-prova={titulo} className="mb-10">
      <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.25em] text-tinta-tenue">
        {titulo}
      </p>
      {children}
    </section>
  )
}

export function Folha() {
  const [mesAberto, setMesAberto] = useState<string | null>(null)
  const resumo = agregar(TUDO)
  const dias = porDia(TUDO)
  const futuros = projecaoFutura(TUDO)

  return (
    <main className="mx-auto w-full max-w-[104rem] px-6 py-8">
      <h1 className="mb-8 font-display text-2xl text-tinta">
        Capital Financeiro · folha de provas <span className="text-tinta-tenue">(dados fictícios)</span>
      </h1>

      {/* O casco vem primeiro: é a moldura de tudo o mais. A calha é
          `hidden lg:flex` — abaixo de 1024px ela não existe, e é por isso
          que o medidor a vê em 1280 e não em 390. A moldura de altura fixa
          é só da folha; na tela real ela ocupa a janela. */}
      <Secao titulo="nav-lateral">
        {/* `h-dvh` porque a calha tambem e `h-dvh`: numa moldura mais
            baixa o rodape dela (o bloco da conta) ficaria cortado, e era
            justamente ele que se queria ver. */}
        {/* Sem `overflow-hidden`: a calha e `sticky`, e um pai que corta
            o overflow recortava justamente o rodape dela (o bloco da
            conta) — a peca que se queria ver. */}
        <div className="relative h-dvh border border-carvao-700">
          <NavLateral
            usuario={{ nome: 'Célio Queiroz', email: 'celio@exemplo.com' }}
            onSair={() => {}}
            onVerTutorial={() => {}}
            onEditarPerfil={() => {}}
          />
        </div>
      </Secao>

      {/* Os tres estados lado a lado: e a unica tela onde da para comparar
          o peso visual deles, e o carimbo so aparece depois de ler um PDF.
          O `overflow-x-clip` e pela entrada em scale(1.4): no primeiro quadro
          o "Diverge", o mais largo, passava 13px da tela de 375px. */}
      <Secao titulo="carimbo-conferencia">
        <div className="flex flex-wrap items-center gap-10 overflow-x-clip bg-cartao px-6 py-8">
          <CarimboConferencia
            conf={{ status: 'confere', contagem: 21, somaExtraida: 4101225, diferenca: 0 }}
            data={new Date(2026, 5, 30)}
          />
          <CarimboConferencia
            conf={{ status: 'diverge', contagem: 18, somaExtraida: 4098385, diferenca: -12840 }}
            data={new Date(2026, 5, 30)}
          />
          <CarimboConferencia
            conf={{ status: 'sem-gabarito', contagem: 9, somaExtraida: 62134, diferenca: null }}
            data={null}
          />
        </div>
      </Secao>

      <Secao titulo="aviso-email">
        <AvisoConfirmarEmail email="voce@exemplo.com" onConfirmado={() => {}} />
      </Secao>

      {/* O bloco de falha da importação. Está aqui porque na tela real ele
          só existe depois de um PDF dar errado — e era justamente a peça sem
          medição nenhuma quando a mensagem de erro era um toast que sumia.
          Dois casos: um com saída do lado do usuário (o arquivo que o
          celular não entregou) e um sem (banco que ainda não sei ler). */}
      <Secao titulo="falha-importacao">
        <div className="grid gap-4 lg:grid-cols-2">
          <FalhaImportacao
            falha={{
              titulo: 'falha.ilegivel',
              saida: 'falha.ilegivelSaida',
              arquivo: 'NU_742171571_01AGO2026_31AGO2026.pdf',
              detalhe: 'ArquivoIlegivelError: O navegador não conseguiu ler os bytes do arquivo',
            }}
            restantes={0}
            onTentarOutro={() => {}}
          />
          <FalhaImportacao
            falha={{
              titulo: 'falha.semParser',
              saida: 'falha.semParserSaida',
              arquivo: 'extrato-banco-novo.pdf',
              detalhe: 'ParserNaoImplementadoError: Não reconheci este documento',
            }}
            restantes={2}
            onTentarOutro={() => {}}
          />
        </div>
      </Secao>

      {/* Amostra propria, e nao TUDO: aquele e um documento so, e a linha
          existe justamente para mostrar a mistura. O rotulo tem a forma que
          `rotuloPeriodo` devolve ("jul 2026") — passar outra coisa aqui faria
          a folha provar um caso que a tela nao produz. */}
      <Secao titulo="procedencia">
        <Procedencia
          txs={[
            tx({ document_id: 'nu-fat', doc_type: 'fatura', bank: 'nubank' }),
            tx({ document_id: 'nu-ext', doc_type: 'extrato', bank: 'nubank' }),
            tx({ document_id: 'bra-fat', doc_type: 'fatura', bank: 'bradesco' }),
            tx({ document_id: 'mp-ext', doc_type: 'extrato', bank: 'mercadopago' }),
            // A quitação que não achou a fatura: a linha de ressalva.
            tx({ document_id: 'mp-ext', doc_type: 'extrato', bank: 'mercadopago',
              kind: 'card_payment', amount_cents: 184390, description: 'Pagamento de fatura' }),
          ]}
          periodo="jul 2026"
        />
      </Secao>

      {/* Os quatro estados de uma vez: um mês faltando no meio, o extrato do
          mês em curso e uma conta que começou depois das outras. */}
      <Secao titulo="cobertura">
        <div className="cartao">
          <CoberturaDocumentos
            documentos={[
              { bank: 'nubank', doc_type: 'fatura', period_end: '2026-05-10' },
              { bank: 'nubank', doc_type: 'fatura', period_end: '2026-07-10' },
              { bank: 'nubank', doc_type: 'fatura', period_end: '2026-08-10' },
              { bank: 'bradesco', doc_type: 'fatura', period_end: '2026-09-10' },
              { bank: 'bradesco', doc_type: 'fatura', period_end: '2026-10-10' },
              { bank: 'bradesco', doc_type: 'extrato', period_end: '2026-05-31' },
              { bank: 'bradesco', doc_type: 'extrato', period_end: '2026-06-30' },
              { bank: 'bradesco', doc_type: 'extrato', period_end: '2026-07-31' },
              { bank: 'bradesco', doc_type: 'extrato', account_id: 'exemplo-1',
                coverage_start: '2026-08-01', coverage_end: '2026-08-31', period_end: '2026-08-31',
                end_balance_cents: 253400 },
              { bank: 'bradesco', doc_type: 'extrato', account_id: 'exemplo-1',
                coverage_start: '2026-09-01', coverage_end: '2026-09-30', period_end: '2026-09-30',
                start_balance_cents: 252400, end_balance_cents: 525100 },
              { bank: 'bradesco', doc_type: 'extrato', account_id: 'exemplo-2',
                coverage_start: '2026-09-04', coverage_end: '2026-09-30', period_end: '2026-09-30' },
            ]}
          />
        </div>
      </Secao>

      <Secao titulo="saldos">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          <SaldoConta bank="bradesco" balanceCents={3424298} date="2026-07-31" />
          <SaldoConta bank="nubank" balanceCents={607} date="2026-07-31" />
          <SaldoAberto
            bank="nubank"
            abertoCents={271775}
            futurasCents={null}
            proximoFechamento="2026-08-20"
          />
          <SaldoAberto
            bank="bradesco"
            abertoCents={null}
            futurasCents={328813}
            proximoFechamento="2026-08-16"
          />
        </div>
      </Secao>

      <Secao titulo="graficos-painel">
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <Cartao as="div">
            <GraficoCategorias
              categorias={resumo.porCategoria}
              totalCents={resumo.gastoCents}
            />
          </Cartao>
          <Cartao as="div">
            <GraficoDiario dias={dias} onSelecionar={() => {}} />
          </Cartao>
        </div>
        <Cartao as="div" className="mt-4">
          <GraficoFluxo serie={SERIE} ativo="2026-07" onSelecionar={() => {}} />
        </Cartao>
      </Secao>

      {/* O ranking único, como o painel o mostra. A amostra tem ATACADAO,
          UBER TRIP e CAFETERIA GRAO repetidos de propósito: é neles que a
          diferença entre as duas visões aparece. */}
      <Secao titulo="rankings">
        {/* A MESMA caixa do painel: a folha de provas existe para provar o
            que vai ao ar, e um ranking desenhado de outro jeito aqui deixaria
            o print sem provar nada. */}
        <div className="cartao p-5">
          <RankingGastos
            maiores={maioresSaidas(TUDO, 5)}
            estabelecimentos={porEstabelecimento(TUDO, 5)}
            onEditar={() => {}}
            onAbrirEstabelecimento={() => {}}
          />
        </div>
      </Secao>

      <Secao titulo="compromissos">
        <div className="grid gap-6 lg:grid-cols-2">
          <CompromissosFuturos meses={futuros} aberto={mesAberto} onAlternar={setMesAberto} />
          <GraficoCompromissos meses={futuros} onSelecionar={setMesAberto} />
        </div>
      </Secao>

      <Interativas />
    </main>
  )
}

/** As peças que só existem depois de um clique ou de um foco.
 *
 *  Elas ficaram TRÊS RODADAS sem medição nenhuma, e sempre pela mesma razão:
 *  `medir-overflow.py` fazia `goto(URL)` e nada mais, então media a tela de
 *  acesso e nada além dela. Estão aqui, cada uma com um gatilho estável, e a
 *  jornada que as abre é a lista `JORNADAS` de `scripts/medir-overflow.py`.
 *
 *  **Gatilho é contrato:** mudar o texto de um botão daqui quebra a jornada
 *  lá — de propósito. Uma peça que perde o gatilho tem que ficar vermelha,
 *  não voltar em silêncio para a lista das não medidas. */
function Interativas() {
  const [editando, setEditando] = useState<TransacaoSalva | null>(null)
  const [termo, setTermo] = useState('')
  const [cat, setCat] = useState<string | null>(null)

  return (
    <>
      {/* A faixa some quando não há achado — a amostra é escolhida para ter:
          TUDO concentra R$ 41.653 num estabelecimento só. */}
      <Secao titulo="diagnosticos">
        <Diagnosticos itens={diagnosticar(TUDO)} onVerSemCategoria={() => {}} />
      </Secao>

      <Secao titulo="controles-cabecalho">
        <div className="flex items-center gap-2">
          <DiscretoToggle />
          <span className="text-xs text-tinta-tenue">
            clique para mascarar todo dinheiro da folha
          </span>
        </div>
      </Secao>

      {/* A dica de sintaxe é `sr-only` até o campo receber foco: sem focar,
          o medidor mede uma linha invisível de altura zero. */}
      <Secao titulo="busca-operadores">
        <ListaTransacoes
          txs={TUDO}
          onEditar={setEditando}
          termo={termo}
          cat={cat}
          onTermo={setTermo}
          onCat={setCat}
          onLimpar={() => { setTermo(''); setCat(null) }}
        />
      </Secao>

      <Secao titulo="editor-compra">
        <button
          onClick={() => setEditando(TUDO[0])}
          className="min-h-11 rounded-lg border border-carvao-700 px-4 text-sm text-tinta"
        >
          Abrir editor de compra
        </button>
        {editando && (
          <EditarCompra
            tx={editando}
            onFechar={() => setEditando(null)}
            onSalvo={() => setEditando(null)}
          />
        )}
      </Secao>
    </>
  )
}

function Previa() {
  const local = useLocation()
  const tela = local.pathname === '/relatorios' ? 'relatorios' : local.pathname === '/faturas' ? 'documentos'
    : local.pathname === '/lancamentos' ? 'lancamentos'
    : new URLSearchParams(local.search).get('tela')
  if (!tela) return <Folha />
  return (
    <main data-rota-demo={`${local.pathname}${local.search}`} className="mx-auto w-full max-w-[104rem] px-6 py-8">
      <h1 className="mb-8 font-display text-2xl text-tinta">Capital Financeiro · dados fictícios</h1>
      {tela === 'painel' ? <Painel /> : tela === 'relatorios' ? <Relatorios />
        : tela === 'situacao' ? <SituacaoFinanceira />
        : tela === 'recorrencias' ? <Recorrencias />
        : tela === 'conferencia' ? <PreviaConferencia />
        : tela === 'importacao-lote' ? (
          <div className="mx-auto max-w-2xl">
            <ResumoDaImportacao itens={[
              { nome: 'extrato-outubro.pdf', estado: 'salvo', documentoId: 'out-br', competencia: '2026-10' },
              { nome: 'extrato-setembro.pdf', estado: 'existente', competencia: '2026-09' },
              { nome: 'anexo-com-erro.pdf', estado: 'falhou', motivo: 'falha.corrompido' },
              { nome: 'outro-extrato-ainda-na-fila.pdf', estado: 'pendente' },
            ]} />
          </div>
        )
        : tela === 'revisao-vinculos' ? <PreviaRevisaoVinculos />
        : tela === 'previa-regra' ? <PreviaRegra />
        : tela === 'documentos' ? <PreviaDocumento />
        : tela === 'lancamentos' ? <Lancamentos />
        : tela === 'perfil' ? (
          <EditarPerfil nomeAtual="Célio Queiroz" emailAtual="celio@exemplo.com" apelidoAtual="Célio"
            onFechar={() => {}} onSalvo={() => {}} />
        ) : (
        <div data-prova="estados-painel" className="pilha-paineis">
          <CarregandoPainel />
          <EstadoVazio titulo="Nada por aqui ainda" descricao="Importe uma fatura ou extrato para começar."
            acao={<a className="acao-painel" href="/importar">Importar documento</a>} />
          <ErroCarregar mensagem="Falha ao carregar." onTentar={() => {}} />
          <AvisoDadosParciais falhas={{ categorias: 'dados.categoriasIndisponiveis', saldos: 'erro.semConexao' }} onTentar={() => {}} />
        </div>
      )}
    </main>
  )
}

const documentosDaRevisao = [
  { id: 'pix-saida', bank: 'nubank', doc_type: 'extrato', account_id: 'conta-a',
    period_end: '2026-07-31', filename: 'extrato-julho-nubank-exemplo.pdf' },
  { id: 'pix-entrada', bank: 'bradesco', doc_type: 'extrato', account_id: 'conta-b',
    period_end: '2026-07-31', filename: 'extrato-julho-bradesco-exemplo.pdf' },
]
const transacoesDaRevisao = [
  tx({ id: 'pix', account_id: 'conta-a', document_id: 'pix-saida', description: 'PIX ENVIADO EXEMPLO', amount_cents: 2300 }),
  tx({ id: 'recebido-1', account_id: 'conta-b', document_id: 'pix-entrada', description: 'PIX RECEBIDO EXEMPLO A',
    amount_cents: -2300, kind: 'income', date: '2026-07-10' }),
  tx({ id: 'recebido-2', account_id: 'conta-b', document_id: 'pix-entrada', description: 'PIX RECEBIDO EXEMPLO B',
    amount_cents: -2300, kind: 'income', date: '2026-07-11' }),
]
const carregarRevisaoExemplo = async (): Promise<RevisoesVinculosLidas> => ({
  candidatos: ['recebido-1', 'recebido-2'].map((destino) => ({ tipo: 'transferencia', origem: 'pix', destino, cabe: true })),
  escolhas: [],
})

function PreviaRevisaoVinculos() {
  return <RevisaoDeVinculos transacoes={transacoesDaRevisao} documentos={documentosDaRevisao}
    competencia="2026-07" carregarRevisoes={carregarRevisaoExemplo} onMudou={() => {}} />
}

const carregarRegraExemplo = async () => ({
  versao: '1', regras: [], transacoes: [
    { ...transacoesDaRevisao[0], description: 'AUTO POSTO EXEMPLO', category_slug: 'combustivel', categoria_manual: false },
    { ...transacoesDaRevisao[1], description: 'AUTO POSTO EXEMPLO', category_slug: 'servicos', categoria_manual: true },
  ],
})

function PreviaRegra() {
  return <FormularioRegra categorias={[categoria('viagem')]} ocupado={false} onCancelar={() => {}}
    onSalvar={async () => false} onHistoricoSalvo={async () => {}} carregarRecorte={carregarRegraExemplo} />
}

function PreviaConferencia() {
  const amostra = new URLSearchParams(window.location.search).get('amostra')
  const result: ParseResult = {
    transactions: [
      { date: new Date(2026, 5, 10), description: 'MERCADO EXEMPLO', amountCents: 9000, kind: 'compra', raw: '', installment: null, card: null, fx: null },
      { date: new Date(2026, 5, 12), description: 'TRANSFERENCIA RECEBIDA EXEMPLO', amountCents: -11000, kind: 'entrada', raw: '', installment: null, card: null, fx: null },
    ],
    declaredTotal: null,
    declaredIncome: amostra === 'sem-gabarito' || amostra === 'parcial' ? null : amostra === 'confere' ? 11000 : 10000,
    declaredExpense: amostra === 'sem-gabarito' ? null : amostra === 'confere' || amostra === 'parcial' ? 9000 : 10000,
    period: { start: new Date(2026, 5, 1), end: new Date(2026, 5, 30) },
    account: { bank: 'nubank', type: 'checking', last4: null, agency: null, number: null, holderName: null },
    forward: { nextCloseDate: null, nextInvoiceBalance: null, totalOpenBalance: null, futureInstallmentsTotal: null },
  }
  // A fatura que diverge pelo valor exato de uma linha: o pagamento da
  // fatura anterior lido como compra (Mercado Pago, outubro/2026).
  const linha: ParseResult = {
    ...result,
    transactions: [
      { date: new Date(2026, 8, 20), description: 'MERCADOLIVRE*LOJA EXEMPLO', amountCents: 86779, kind: 'compra', raw: '', installment: null, card: null, fx: null },
      { date: new Date(2026, 8, 16), description: 'Pagamento da fatura de setembro/2026', amountCents: 82076, kind: 'compra', raw: '', installment: null, card: null, fx: null },
    ],
    declaredTotal: 86779, declaredIncome: null, declaredExpense: null,
    account: { ...result.account, bank: 'mercadopago', type: 'credit_card' },
  }
  return amostra === 'linha'
    ? <ResultadoImport kind={{ bank: 'mercadopago', docType: 'fatura' }} result={linha}
      regras={[]} podeSalvar salvando={false} onSalvar={() => {}} onLimpar={() => {}} />
    : <ResultadoImport kind={{ bank: 'nubank', docType: 'extrato' }} result={result}
      regras={[]} podeSalvar salvando={false} onSalvar={() => {}} onLimpar={() => {}} />
}

function PreviaDocumento() {
  const [params, setParams] = useSearchParams()
  const amostra = params.get('amostra')
  if (amostra === 'vinculos') return <PreviaVinculos />
  if (amostra === 'meses' || amostra === 'historico-incompleto' || amostra === 'grade-cobertura'
    || amostra === 'continuidade-saldo') return <PreviaMeses />
  const semTransacoes = amostra === 'sem-transacoes'
  const documentoFicticio: DocumentoSalvo = {
    id: 'documento-ficticio', bank: 'nubank', doc_type: 'extrato',
    filename: 'extrato-exemplo-com-nome-longo-para-conferir-no-celular-junho-2026.pdf',
    period_start: '2026-06-01', period_end: '2026-06-30', imported_at: '2026-07-01T12:00:00Z',
    declared_total: null, declared_income: semTransacoes ? null : 10000,
    declared_expense: semTransacoes ? null : 10000,
    conferencia: amostra === 'confere' ? {
      versao: 1, status: 'confere', contagem: 2,
      comparacoes: [
        { criterio: 'entradas', gabaritoCents: 10000, extraidoCents: 10000, diferencaCents: 0 },
        { criterio: 'saidas', gabaritoCents: 10000, extraidoCents: 10000, diferencaCents: 0 },
      ],
    } : amostra === 'sem-gabarito' ? { versao: 1, status: 'sem-gabarito', contagem: 2, comparacoes: [] } : null,
  }
  const idSelecionado = params.get('documento')
  const transacoesDaOrigem = idSelecionado && idSelecionado !== documentoFicticio.id
    ? historicoPrevia.filter((transacao) => provasDaTransacao(transacao).includes(idSelecionado))
    : []
  if (idSelecionado && idSelecionado !== documentoFicticio.id && transacoesDaOrigem.length === 0) {
    return <DocumentoNaoEncontrado onLimpar={() => {
      const proximos = new URLSearchParams(params)
      proximos.delete('documento')
      setParams(proximos, { replace: true })
    }} />
  }
  const prova = amostraPrevia === 'comprovantes' ? comprovantesExemplo.find((doc) => doc.id === idSelecionado) : undefined
  const documento: DocumentoSalvo = idSelecionado && transacoesDaOrigem.length > 0
    ? {
        ...documentoFicticio,
        id: idSelecionado,
        bank: prova?.bank ?? transacoesDaOrigem[0].bank,
        doc_type: prova?.doc_type ?? transacoesDaOrigem[0].doc_type,
        filename: prova?.filename ?? `documento-exemplo-${transacoesDaOrigem[0].competencia}.pdf`,
        period_start: prova?.period_start ?? `${transacoesDaOrigem[0].competencia}-01`,
        period_end: prova?.period_end ?? (() => {
          const [ano, mes] = transacoesDaOrigem[0].competencia.split('-').map(Number)
          const ultimoDia = new Date(ano, mes, 0).getDate()
          return `${transacoesDaOrigem[0].competencia}-${String(ultimoDia).padStart(2, '0')}`
        })(),
        declared_total: null,
        declared_income: null,
        declared_expense: null,
        conferencia: null,
      }
    : documentoFicticio
  const transacoesDocumento = transacoesDaOrigem.length > 0
    ? transacoesDaOrigem
    : null
  const contagem = transacoesDocumento
    ? {
        qtd: transacoesDocumento.length,
        totalCents: transacoesDocumento.reduce((soma, transacao) =>
          soma + (transacao.kind === 'expense' ? transacao.amount_cents : 0), 0),
      }
    : semTransacoes ? { qtd: 0, totalCents: 0 } : { qtd: 2, totalCents: 9000 }
  return (
    <ul className="mx-auto max-w-3xl">
      <DocumentoImportado documento={documento}
        selecionado={idSelecionado === documento.id}
        contagem={contagem} buscaDeVolta={transacoesDocumento ? params.toString() : undefined} onApagar={() => {}} />
    </ul>
  )
}

/** A lista de documentos com três meses, para medir os meses recolhíveis:
 *  sem banco, a consulta de verdade devolve vazio. */
function PreviaMeses() {
  const [params, setParams] = useSearchParams()
  const doc = (id: string, bank: DocumentoSalvo['bank'], doc_type: DocumentoSalvo['doc_type'], period_end: string): DocumentoSalvo => ({
    id, bank, doc_type, account_id: `${bank}-${doc_type}-1`, filename: `${id}.pdf`, imported_at: '2026-10-16T12:00:00Z',
    period_start: `${period_end.slice(0, 7)}-01`, period_end,
    declared_total: doc_type === 'fatura' ? 125400 : null,
    end_balance_cents: doc_type === 'extrato' ? 257050 : null,
    ...(doc_type === 'extrato' ? { coverage_start: `${period_end.slice(0, 7)}-01`, coverage_end: period_end } : {}),
    declared_income: null, declared_expense: null, conferencia: null,
  })
  const documentos = [
    doc('out-mp', 'mercadopago', 'fatura', '2026-10-16'), doc('out-br', 'bradesco', 'extrato', '2026-10-31'),
    { ...doc('out-br-2', 'bradesco', 'extrato', '2026-10-20'), account_id: 'bradesco-extrato-2', end_balance_cents: 129900 },
    doc('set-mp', 'mercadopago', 'fatura', '2026-09-16'), doc('set-br', 'bradesco', 'extrato', '2026-09-30'),
    doc('set-bf', 'bradesco', 'fatura', '2026-09-10'), doc('ago-nu', 'nubank', 'fatura', '2026-08-20'),
  ]
  const continuidade = params.get('amostra') === 'continuidade-saldo'
  if (continuidade) {
    documentos[1] = { ...documentos[1], start_balance_cents: 230000 }
    documentos[4] = { ...documentos[4], end_balance_cents: 234000 }
  }
  const historicoIncompleto = params.get('amostra') === 'historico-incompleto'
  if (params.get('amostra') === 'grade-cobertura') documentos[1] = {
    ...documentos[1], coverage_start: undefined, coverage_end: undefined,
  }
  if (historicoIncompleto) documentos[0] = {
    ...documentos[0],
    conferencia: { versao: 1, status: 'confere', contagem: 17, comparacoes: [{
      criterio: 'total-fatura', gabaritoCents: 125400, extraidoCents: 125400, diferencaCents: 0,
    }] },
  }
  const contagem = new Map(documentos.map((d, i) => [d.id, { qtd: 10 + i, totalCents: 82076 + i * 41500 }]))
  return (
    <div className="mx-auto max-w-3xl">
      <ConteudoDocumentos onMudou={() => {}} contagem={continuidade ? new Map() : contagem} carregarDocumentos={async () => documentos}
        transacoes={continuidade ? [] : undefined}
        revisaoHabilitada={historicoIncompleto}
        filtro={{ valores: lerFiltrosDocumentos(params), alterar: (mudanca) => {
          const proximos = new URLSearchParams(params)
          aplicarFiltrosDocumentos(proximos, mudanca)
          setParams(proximos)
        } }}
        bancoAberto={params.get('bancoAberto')}
        competenciaBancos={params.get('competencia')} onSelecionarCompetenciaBancos={(competencia) => {
          const proximos = new URLSearchParams(params)
          proximos.set('competencia', competencia)
          setParams(proximos)
        }}
        documentoSelecionado={params.get('documento')} onVerDocumento={(id) => {
          const proximos = new URLSearchParams(params)
          proximos.set('documento', id)
          setParams(proximos)
        }} />
    </div>
  )
}

function PreviaVinculos() {
  const [params, setParams] = useSearchParams()
  const documentos: DocumentoSalvo[] = [
    { id: 'extrato-vinculado', bank: 'nubank', doc_type: 'extrato', filename: 'extrato-ficticio.pdf',
      imported_at: '2026-07-01T12:00:00Z', period_start: '2026-06-01', period_end: '2026-06-30',
      declared_total: null, declared_income: null, declared_expense: null },
    { id: 'fatura-vinculada', bank: 'bradesco', doc_type: 'fatura', filename: 'fatura-ficticia.pdf',
      imported_at: '2026-07-01T12:00:00Z', period_start: '2026-05-01', period_end: '2026-06-10',
      declared_total: 12500, declared_income: null, declared_expense: null },
    { id: 'segundo-extrato', bank: 'bradesco', doc_type: 'extrato', filename: 'segundo-extrato-ficticio.pdf',
      imported_at: '2026-07-01T12:00:00Z', period_start: '2026-06-01', period_end: '2026-06-30',
      declared_total: null, declared_income: null, declared_expense: null },
  ]
  const transacoes = [
    tx({ id: 'pagamento-vinculado', document_id: 'extrato-vinculado', description: 'Pagamento de fatura', kind: 'card_payment',
      amount_cents: 12500, date: '2026-06-10', vinculo_document_id: 'fatura-vinculada', vinculo_criterio: 'quitacao-fatura' }),
    tx({ id: 'pix-saida', document_id: 'extrato-vinculado', description: 'PIX enviado', kind: 'internal_transfer', amount_cents: 9000,
      date: '2026-06-11', vinculo_transacao_id: 'pix-entrada', vinculo_criterio: 'transferencia-pareada' }),
    tx({ id: 'pix-entrada', document_id: 'segundo-extrato', description: 'PIX recebido', kind: 'internal_transfer', amount_cents: -9000,
      date: '2026-06-12', vinculo_transacao_id: 'pix-saida', vinculo_criterio: 'transferencia-pareada' }),
  ]
  return <div className="mx-auto max-w-3xl space-y-4">
    <div className="cartao"><ConferenciaVinculos transacoes={transacoes} documentos={documentos} onVerDocumento={(id) => {
      const proximos = new URLSearchParams(params)
      proximos.set('documento', id)
      setParams(proximos)
    }} /></div>
    <ul className="space-y-4">{documentos.map((documento) => <DocumentoImportado key={documento.id} documento={documento}
      selecionado={params.get('documento') === documento.id} contagem={null} onApagar={() => {}} />)}</ul>
  </div>
}

const telaPrevia = new URLSearchParams(window.location.search).get('tela')
const amostraPrevia = new URLSearchParams(window.location.search).get('amostra')
const amostraComparacao = ['comparavel', 'fontes-diferentes', 'extrato-parcial'].includes(amostraPrevia ?? '')
const contaComparacao = (i: number) => amostraPrevia === 'fontes-diferentes' && i >= 3 ? 'conta-nova' : 'conta-original'
// Julho tem fatura (vencimento) e por isso precisa do extrato também: sem
// ele, o relatório deixa o mês final de fora da janela (#40), e a folha
// perdia as compras de julho e os dois intervalos comparáveis.
const competenciasPrevia = amostraPrevia === 'lacunas' ? ['2026-05']
  : amostraComparacao ? ['2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07']
  : ['2026-05', '2026-06', '2026-07']
const caixaExemplo = {
  id: 'extrato-caixa', account_id: 'conta-caixa', bank: 'nubank', doc_type: 'extrato',
  period_start: '2026-07-01', period_end: '2026-07-31', start_balance_cents: 100000, end_balance_cents: 330000,
  declared_total: null, total_open_balance: null, next_invoice_balance: null,
  next_close_date: null, future_installments_total: null,
}
const faturaExemplo = {
  ...caixaExemplo, id: 'fatura-caixa', account_id: 'cartao-caixa', bank: 'mercadopago', doc_type: 'fatura',
  period_end: '2026-08-07', start_balance_cents: null, end_balance_cents: null, declared_total: 32000,
  coverage_start: '2026-07-01', coverage_end: '2026-07-31', fechamento_conferido: true,
}
const comprovantesExemplo = [
  { ...caixaExemplo, filename: 'extrato-julho.ofx' },
  { ...caixaExemplo, id: 'extrato-parcial', period_end: '2026-07-20',
    filename: 'extrato-julho-primeiros-vinte-dias-com-nome-longo.pdf' },
]
const historicoPrevia = amostraPrevia === 'comprovantes' ? [
  tx({ document_id: caixaExemplo.id, document_ids: comprovantesExemplo.map((doc) => doc.id),
    account_id: caixaExemplo.account_id, doc_type: 'extrato', description: 'MERCADO EXEMPLO',
    amount_cents: 18500, category_slug: 'supermercado' }),
] : amostraPrevia === 'dias'
  ? Array.from({ length: 140 }, (_, i) => {
      const date = new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10)
      return tx({
        date, competencia: date.slice(0, 7), description: 'COMPRA EXEMPLO',
        amount_cents: 2000 + (i % 19) * 400, category_slug: 'supermercado',
      })
    })
  : amostraPrevia === 'caixa-com-cartao' || amostraPrevia === 'continuidade-saldo' ? [
  tx({ account_id: caixaExemplo.account_id, document_id: caixaExemplo.id, date: '2026-07-01',
    bank: 'nubank', doc_type: 'extrato', competencia: '2026-07', kind: 'income', description: 'SALARIO', amount_cents: -300000 }),
  tx({ account_id: caixaExemplo.account_id, document_id: caixaExemplo.id, date: '2026-07-10',
    bank: 'nubank', doc_type: 'extrato', competencia: '2026-07', kind: 'expense', description: 'ENERGIA', amount_cents: 70000 }),
  tx({ account_id: faturaExemplo.account_id, document_id: faturaExemplo.id, date: '2026-07-20',
    bank: 'mercadopago', doc_type: 'fatura', competencia: '2026-08', kind: 'expense', description: 'MERCADO', amount_cents: 32000 }),
] : amostraPrevia === 'recorrencias-conferencia'
  ? ['2026-04', '2026-05', '2026-06', '2026-07'].map((competencia, i) => tx({
      competencia, date: competencia + '-08', description: 'INTERNET EXEMPLO', amount_cents: i < 3 ? 8990 : 9990,
      doc_type: 'extrato', bank: 'nubank', account_id: 'conta-caixa',
      document_id: i < 3 ? 'extrato-' + competencia : caixaExemplo.id,
    }))
  : amostraPrevia === "grande"  ? Array.from({ length: 10000 }, (_, i) => tx({ description: `MERCADO EXEMPLO ${i}`, amount_cents: 1000, document_id: "doc-demo" })) : amostraPrevia === 'variacao-estorno'
  ? ['2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07'].map((competencia, i) => tx({
    competencia, date: `${competencia}-10`, document_id: `demo-${competencia}`, account_id: 'cartao-variacao',
    amount_cents: i < 3 ? -10000 : 10000,
  }))
  : telaPrevia ? [
  ...(amostraComparacao ? [] : TUDO),
  ...competenciasPrevia.flatMap((competencia, i) => {
    const extrato = { competencia, document_id: `demo-${competencia}`, doc_type: 'extrato', account_id: amostraComparacao ? contaComparacao(i) : null }
    return [
      tx({ ...extrato, date: `${competencia}-10`, amount_cents: 185000 }),
      tx({ ...extrato, date: `${competencia}-05`, description: 'SALARIO', kind: 'income', amount_cents: -300000 }),
    ]
  }),
  // Fatura do Nubank de R$ 2.000 paga com R$ 800 pelo Bradesco, e os juros
  // de rotativo que isso traz: os alertas do item 2.3.
  ...(amostraPrevia === 'alertas' ? [
    tx({ date: '2026-07-09', description: 'Juros de rotativo', category_slug: 'taxas', amount_cents: 4890 }),
    tx({ date: '2026-07-10', description: 'PAGTO FATURA NUBANK', kind: 'card_payment', category_slug: 'transferencia', amount_cents: 80000, bank: 'bradesco', doc_type: 'extrato', document_id: 'ext-alertas' }),
  ] : []),
] : TUDO

const saldosPrevia = amostraPrevia === 'comprovantes' ? comprovantesExemplo
  : amostraPrevia === 'caixa-com-cartao' ? [caixaExemplo, faturaExemplo]
  : amostraPrevia === 'continuidade-saldo' ? [
    { ...caixaExemplo, filename: 'extrato-julho.pdf' },
    { ...caixaExemplo, id: 'extrato-junho', filename: 'extrato-junho.pdf',
      period_start: '2026-06-01', period_end: '2026-06-30', start_balance_cents: null, end_balance_cents: 104000 },
    faturaExemplo,
  ]
  : amostraPrevia === 'recorrencias-conferencia' ? [caixaExemplo]
  : amostraComparacao ? competenciasPrevia.map((competencia, i) => {
  const [ano, mes] = competencia.split('-').map(Number)
  const fim = amostraPrevia === 'extrato-parcial' && i === competenciasPrevia.length - 1
    ? competencia + '-15' : new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10)
  return {
    id: `demo-${competencia}`, account_id: contaComparacao(i), bank: 'nubank', doc_type: 'extrato',
    period_start: competencia + '-01', period_end: fim, end_balance_cents: null, declared_total: null,
    total_open_balance: null, next_invoice_balance: null, next_close_date: null, future_installments_total: null,
  }
}) : amostraPrevia === 'saldo' ? [
  { id: 'doc-demo', account_id: 'conta-demo-1', bank: 'nubank', period_start: '2026-07-02', period_end: '2026-07-31', end_balance_cents: 125000 },
  { id: 'demo-2026-06', account_id: 'conta-demo-2', bank: 'bradesco', period_end: '2026-06-30', end_balance_cents: -2400000 },
  { id: 'demo-2026-05', account_id: 'conta-demo-3', bank: 'bb', period_end: '2026-05-31', end_balance_cents: 300334 },
].map((doc) => ({ ...doc, doc_type: 'extrato', declared_total: null, total_open_balance: null, next_invoice_balance: null, next_close_date: null, future_installments_total: null }))
  : amostraPrevia === 'alertas' ? [
    { id: 'doc-demo', account_id: 'cartao-alertas', bank: 'nubank', doc_type: 'fatura', period_end: '2026-07-10', declared_total: 200000 },
    { id: 'ext-alertas', account_id: 'conta-alertas', bank: 'bradesco', doc_type: 'extrato', period_end: '2026-07-31', declared_total: null },
  ].map((doc) => ({ ...doc, end_balance_cents: null, total_open_balance: null, next_invoice_balance: null, next_close_date: null, future_installments_total: null }))
  // O que é seu × o que você deve, com o líquido e os dias de fôlego. O
  // Bradesco só declara parcelas futuras: fica fora do líquido, nomeado.
  : amostraPrevia === 'contas' ? [
    { id: 'demo-2026-06', bank: 'bb', account_id: 'conta-demo-1', doc_type: 'extrato', period_end: '2026-06-30', end_balance_cents: 1250000, total_open_balance: null, future_installments_total: null },
    { id: 'demo-2026-05', bank: 'sicredi', account_id: 'conta-demo-2', doc_type: 'extrato', period_end: '2026-06-30', end_balance_cents: 320000, total_open_balance: null, future_installments_total: null },
    { id: 'doc-demo', bank: 'nubank', account_id: 'conta-demo-3', doc_type: 'fatura', period_end: '2026-06-20', end_balance_cents: null, total_open_balance: 418000, future_installments_total: null },
    { id: 'doc-demo-2', bank: 'bradesco', account_id: 'conta-demo-4', doc_type: 'fatura', period_end: '2026-06-15', end_balance_cents: null, total_open_balance: null, future_installments_total: 96000 },
  ].map((doc) => ({ ...doc, declared_total: null, next_invoice_balance: null, next_close_date: null }))
  : undefined

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <IdiomaProvider>
      {/* O donut navega para /lancamentos no clique: sem Router ele derruba
          a folha inteira na montagem. */}
      <MemoryRouter initialEntries={[`/${window.location.search}${window.location.hash}`]}>
        {/* `EditarCompra` chama `useDados`, que lança fora do provider. As
            sementes existem para isto: o provider de verdade, sem banco. */}
        <DadosProvider sementes={historicoPrevia} sementesSaldo={saldosPrevia}>
          <DiscretoProvider>
            <Previa />
          </DiscretoProvider>
        </DadosProvider>
      </MemoryRouter>
    </IdiomaProvider>
  </StrictMode>,
)
