import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { DadosProvider } from '../dados/DadosProvider'
import { Painel } from './Painel'

vi.mock('../persist/puxar', () => ({ puxarTudo: vi.fn(() => Promise.resolve([])) }))
vi.mock('../persist/categoriasUsuario', () => ({
  puxarCategoriasUsuario: vi.fn(() => Promise.resolve([])),
}))
vi.mock('../persist/documentos', () => ({ puxarSaldos: vi.fn(() => Promise.resolve([])) }))
// O relatório em PDF puxa jspdf por import dinâmico; nada aqui o exercita.
vi.mock('../lib/relatorio-pdf', () => ({ gerarRelatorioPdf: vi.fn() }))

import { puxarTudo } from '../persist/puxar'
import { puxarSaldos } from '../persist/documentos'

function tx(over: Partial<Record<string, unknown>> = {}) {
  return {
    id: crypto.randomUUID(),
    date: '2026-06-10',
    competencia: '2026-06',
    description: 'MERCADO',
    label: null,
    amount_cents: 10000,
    kind: 'expense',
    category_slug: 'supermercado',
    bank: 'nubank',
    doc_type: 'fatura',
    document_id: 'd1',
    installment: null,
    ...over,
  }
}

/** Abre o painel em JUNHO/2026 — `ref` na URL evita depender da competência
 *  mais recente com dado, que muda conforme a amostra de cada teste.
 *
 *  ⚠️ A chave do período é **`p`**, não `periodo` (ver `lerFiltros`). Estava
 *  `periodo=mes`, que a URL ignorava em silêncio: o teste passava porque o
 *  PADRÃO já é mês, não porque tivesse pedido mês. Mudar o padrão trocaria o
 *  significado deste teste sem produzir uma linha vermelha. */
function abrirEmJunho(lista: ReturnType<typeof tx>[], periodo = 'mes', documentos: Record<string, unknown>[] = []) {
  vi.mocked(puxarTudo).mockResolvedValue(lista as never)
  vi.mocked(puxarSaldos).mockResolvedValue(documentos as never)
  render(
    <MemoryRouter initialEntries={[`/?ref=2026-06-15&p=${periodo}`]}>
      <DadosProvider>
        <Painel />
      </DadosProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => vi.clearAllMocks())

// Bloco 1 do spec (docs/prompt-dashboard-financeiro.md): "variação percentual
// contra o período anterior". O número sozinho não informa — R$ 918 em
// supermercado só vira notícia comparado com o mês passado.
describe('Painel — comparação com o período anterior', () => {
  it('diz quanto o gasto subiu em relação ao mês anterior', async () => {
    abrirEmJunho([
      tx({ competencia: '2026-05', amount_cents: 100000 }),
      tx({ competencia: '2026-06', amount_cents: 122000 }),
    ])
    expect(await screen.findByText('22% acima do período anterior')).toBeInTheDocument()
  })

  it('compara janeiro a junho com os mesmos meses do ano anterior', async () => {
    const meses = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
    abrirEmJunho([
      ...meses.map((mes) => tx({ competencia: '2025-' + mes, date: '2025-' + mes + '-10', amount_cents: 100000 })),
      ...meses.slice(0, 6).map((mes) => tx({ competencia: '2026-' + mes, date: '2026-' + mes + '-10', amount_cents: 120000 })),
    ], 'ano')

    expect(await screen.findByText('20% acima do período anterior')).toBeInTheDocument()
    expect(screen.getByText('Comparação anual de jan a jun nos dois anos.')).toBeInTheDocument()
  })

  it('mantém o gasto observado e explica a ausência de variação com extrato parcial', async () => {
    const conta = { bank: 'bb', account_id: 'conta', doc_type: 'extrato' }
    abrirEmJunho([
      tx({ ...conta, competencia: '2026-05', date: '2026-05-10', amount_cents: 100000, document_id: 'ext-mai' }),
      tx({ ...conta, competencia: '2026-06', date: '2026-06-03', amount_cents: 80000, document_id: 'ext-jun' }),
    ], 'mes', [
      { ...conta, id: 'ext-mai', period_start: '2026-05-01', period_end: '2026-05-31' },
      { ...conta, id: 'ext-jun', period_start: '2026-06-01', period_end: '2026-06-05' },
    ])

    expect(await screen.findByText(/extratos que comprovem a cobertura integral/)).toBeInTheDocument()
    expect(screen.getAllByText('R$ 800,00').length).toBeGreaterThan(0)
    expect(screen.queryByText('20% abaixo do período anterior')).not.toBeInTheDocument()
  })

  it.each([
    [-10000, 'R$ 200,00 acima do período anterior'],
    [0, 'R$ 100,00 acima do período anterior'],
  ])('mostra a diferença em reais quando o gasto anterior é %i centavos', async (anterior, texto) => {
    abrirEmJunho([
      tx({ competencia: '2026-05', amount_cents: anterior }),
      tx({ competencia: '2026-06', amount_cents: 10000 }),
    ])

    expect(await screen.findByText(texto)).toHaveClass('text-debito')
    expect(screen.queryByText('200% abaixo do período anterior')).not.toBeInTheDocument()
  })

  it('não trata um dia anterior sem transações como gasto zero', async () => {
    abrirEmJunho([tx({ date: '2026-06-15', amount_cents: 10000 })], 'dia')

    expect((await screen.findAllByText('R$ 100,00')).length).toBeGreaterThan(0)
    expect(screen.queryByText(/R\$ 100,00 acima do período anterior/)).not.toBeInTheDocument()
  })

  it('diz quanto caiu quando se gastou menos', async () => {
    abrirEmJunho([
      tx({ competencia: '2026-05', amount_cents: 100000 }),
      tx({ competencia: '2026-06', amount_cents: 80000 }),
    ])
    expect(await screen.findByText('20% abaixo do período anterior')).toBeInTheDocument()
  })

  it('não mostra comparação nenhuma quando não há mês anterior', async () => {
    abrirEmJunho([tx({ competencia: '2026-06', amount_cents: 122000 })])
    // Espera o painel ter pintado o valor antes de afirmar a ausência: sem
    // isso, o teste passaria só por ter chegado cedo demais. `findAll` porque
    // o mesmo valor aparece no tile e na lista — não é ambiguidade, é o
    // mesmo número em duas leituras.
    expect((await screen.findAllByText('R$ 1.220,00')).length).toBeGreaterThan(0)
    // Casa a FRASE da comparação, não "período anterior" solto: a barra de
    // navegação tem um botão com esse mesmo nome, e mirar nele faria o teste
    // reprovar um painel correto.
    expect(screen.queryByText(/(acima|abaixo) do período anterior/)).not.toBeInTheDocument()
    expect(screen.queryByText('igual ao período anterior')).not.toBeInTheDocument()
  })

  // Meio ponto percentual arredonda para zero, e "0% acima" soa a defeito.
  it('chama de empate a diferença que arredonda para zero', async () => {
    abrirEmJunho([
      tx({ competencia: '2026-05', amount_cents: 100000 }),
      tx({ competencia: '2026-06', amount_cents: 100300 }),
    ])
    const resumo = await screen.findByRole('group', { name: 'Resumo financeiro do período' })
    const gasto = within(resumo).getByRole('heading', { name: 'Gasto real' }).parentElement!
    expect(within(gasto).getByText('igual ao período anterior')).toBeInTheDocument()
  })

  // A cor não pode seguir só o sinal: receber 10% a mais é bom, gastar 10% a
  // mais não é. Um sinal único pintaria de vermelho um aumento de salário.
  it('pinta subir de vermelho no gasto e de verde nas entradas', async () => {
    abrirEmJunho([
      tx({ competencia: '2026-05', amount_cents: 100000 }),
      tx({ competencia: '2026-06', amount_cents: 120000 }),
      tx({ competencia: '2026-05', amount_cents: -500000, kind: 'income' }),
      tx({ competencia: '2026-06', amount_cents: -600000, kind: 'income' }),
    ])
    const linhas = await screen.findAllByText('20% acima do período anterior')
    // A ordem de leitura prioriza entradas, depois gasto real.
    expect(linhas[0]).toHaveClass('text-credito')
    expect(linhas[1]).toHaveClass('text-debito')
  })
})
