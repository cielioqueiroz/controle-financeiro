import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { DadosProvider } from '../dados/DadosProvider'
import { Lancamentos } from './Lancamentos'

vi.mock('../persist/puxar', () => ({ puxarTudo: vi.fn(() => Promise.resolve([])) }))
vi.mock('../persist/categoriasUsuario', () => ({
  puxarCategoriasUsuario: vi.fn(() => Promise.resolve([])),
}))
vi.mock('../persist/documentos', () => ({ puxarSaldos: vi.fn(() => Promise.resolve([])) }))

import { puxarTudo } from '../persist/puxar'
import { puxarSaldos } from '../persist/documentos'

function tx(over: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'a',
    date: '2026-06-10',
    competencia: '2026-06',
    description: 'DROGASIL',
    label: null,
    amount_cents: 5000,
    kind: 'expense',
    category_slug: 'farmacia',
    bank: 'nubank',
    doc_type: 'fatura',
    document_id: 'd1',
    installment: null,
    ...over,
  }
}

const LISTA = [
  tx({ id: 'a', description: 'DROGASIL', category_slug: 'farmacia' }),
  tx({ id: 'b', description: 'UBER TRIP', category_slug: 'transporte' }),
  tx({ id: 'c', description: 'CARREFOUR', category_slug: 'supermercado' }),
]

/** Espelha a URL na tela, para os testes lerem o que a página escreveu nela. */
function Url() {
  const { search } = useLocation()
  return <span data-testid="url">{search}</span>
}

function abrir(rota: string) {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <DadosProvider>
        <Lancamentos />
      </DadosProvider>
      <Url />
    </MemoryRouter>,
  )
}

describe('Lançamentos — os filtros da URL', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(puxarSaldos).mockResolvedValue([])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.mocked(puxarTudo).mockResolvedValue(LISTA as any)
  })

  // O clique numa fatia do donut navega para cá com `cat` na URL. Antes, a
  // página abria na vista "por categoria" — que ignora o filtro — e a lista
  // inteira aparecia, como se o clique não tivesse acontecido. O `cat` era
  // lido, escrito e testado em filtros.ts, e nenhuma tela o consumia.
  it('chegando com ?cat, abre já filtrado por aquela categoria', async () => {
    abrir('/lancamentos?ref=2026-06&cat=transporte')

    expect(await screen.findByText('Uber Trip')).toBeInTheDocument()
    expect(screen.queryByText('Drogasil')).not.toBeInTheDocument()
    expect(screen.getByText(/^1 lançamento/)).toBeInTheDocument()
    // E o <select> mostra a categoria: o que se vê e o que se filtra iguais.
    expect(screen.getByLabelText('Filtrar por categoria')).toHaveValue('transporte')
  })

  it('chegando com ?q, abre já com a busca aplicada', async () => {
    abrir('/lancamentos?ref=2026-06&q=drogasil')

    expect(await screen.findByText('Drogasil')).toBeInTheDocument()
    expect(screen.queryByText('Uber Trip')).not.toBeInTheDocument()
  })

  // Sem isto o recorte não sobrevive ao F5 nem cabe num link — as duas coisas
  // que a fatia 2 prometeu ao pôr os filtros na URL.
  it('digitar na busca escreve na URL', async () => {
    abrir('/lancamentos?ref=2026-06&q=x')

    const campo = await screen.findByLabelText('Procurar lançamento')
    await userEvent.clear(campo)
    await userEvent.type(campo, 'uber')

    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('q=uber'))
    expect(screen.getByText('Uber Trip')).toBeInTheDocument()
  })

  it('escolher categoria no seletor escreve na URL', async () => {
    abrir('/lancamentos?ref=2026-06&q=')

    await userEvent.selectOptions(await screen.findByLabelText('Filtrar por categoria'), 'supermercado')

    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('cat=supermercado'))
    expect(screen.getByText('Carrefour')).toBeInTheDocument()
  })

  it('sem cat nem q, abre na vista por categoria, como sempre', async () => {
    abrir('/lancamentos?ref=2026-06')
    expect(await screen.findByRole('button', { name: 'Por categoria', pressed: true })).toBeVisible()
    expect(screen.getByLabelText('Procurar lançamento')).toBeVisible()
  })

  it('mantém a busca e a categoria ao agrupar por dia e por categoria', async () => {
    abrir('/lancamentos?ref=2026-06&q=uber&cat=transporte')

    expect(await screen.findByText('Uber Trip')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Por dia' }))
    expect(screen.getByTestId('url')).toHaveTextContent('vista=dia')
    expect(screen.getByLabelText('Procurar lançamento')).toHaveValue('uber')
    expect(screen.getByLabelText('Filtrar por categoria')).toHaveValue('transporte')
    expect(screen.queryByText('Drogasil')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Por categoria' }))
    expect(screen.getByTestId('url')).toHaveTextContent('vista=categoria')
    await waitFor(() => expect(screen.getByText('Uber Trip')).toBeVisible())
    expect(screen.queryByText('Drogasil')).not.toBeInTheDocument()
    expect(screen.getByText(/^1 lançamento/)).toBeVisible()
  })

  it('abre a vista do link e limpa os dois filtros em uma única atualização', async () => {
    abrir('/lancamentos?ref=2026-06&vista=dia&q=ausente&cat=transporte')

    expect(await screen.findByText('Nada encontrado com esses filtros.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Por dia', pressed: true })).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Limpar busca e categoria' }))

    expect(await screen.findByText('Drogasil')).toBeVisible()
    expect(screen.getByTestId('url')).toHaveTextContent('ref=2026-06&vista=dia')
    expect(screen.getByTestId('url')).not.toHaveTextContent(/cat=|q=/)
    expect(screen.getByRole('searchbox', { name: 'Procurar lançamento' })).toHaveFocus()
  })

  it('abre a transação exata e pode voltar à lista preservando o recorte', async () => {
    abrir('/lancamentos?p=dia&ref=2026-06-10&banco=nubank&vista=todos&transacao=b')

    expect(await screen.findByText('Uber Trip')).toBeInTheDocument()
    expect(screen.queryByText('Drogasil')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Transação selecionada' })).toHaveFocus())
    await userEvent.click(screen.getByRole('button', { name: 'Voltar ao recorte' }))

    expect(await screen.findByText('Drogasil')).toBeInTheDocument()
    expect(screen.getByTestId('url')).toHaveTextContent('?p=dia&ref=2026-06-10&banco=nubank&vista=todos')
    expect(screen.getByTestId('url')).not.toHaveTextContent('transacao=')
  })

  it('abre um link direto pelos lançamentos do documento, independente do banco e período da URL', async () => {
    abrir('/lancamentos?documento=d1&banco=bradesco&ref=2026-01')

    expect(await screen.findByText('Drogasil')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Todos', pressed: true })).toBeVisible()
    expect(screen.queryByRole('combobox', { name: 'Escolher mês' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar ao documento' })).toHaveAttribute('href', '/faturas?documento=d1')
  })

  it('permite abrir cada comprovante de uma transação e voltar à busca', async () => {
    vi.mocked(puxarTudo).mockResolvedValueOnce([
      { ...LISTA[0], document_ids: ['d2', 'd1'] },
      LISTA[1],
    ] as Awaited<ReturnType<typeof puxarTudo>>)
    vi.mocked(puxarSaldos).mockResolvedValueOnce([{
      id: 'd1', account_id: null, bank: 'nubank', doc_type: 'fatura',
      filename: 'fatura-de-junho.pdf', period_end: '2026-06-10',
      end_balance_cents: null, total_open_balance: null, next_invoice_balance: null,
      next_close_date: null, future_installments_total: null, declared_total: 5000,
    }])
    abrir('/lancamentos?ref=2026-06&q=drogasil&vista=dia')

    await userEvent.click(await screen.findByRole('button', { name: 'Ver comprovantes' }))
    expect(screen.getByRole('heading', { name: 'Transação selecionada' })).toHaveFocus()
    expect(screen.getByRole('heading', { name: 'Comprovantes da transação' })).toBeVisible()
    const links = screen.getAllByRole('link', { name: /Fatura · Nubank|Comprovante 2/ })
    expect(links.map((link) => new URLSearchParams(link.getAttribute('href')?.split('?')[1]).get('documento')))
      .toEqual(['d1', 'd2'])
    expect(screen.getByText('fatura-de-junho.pdf')).toBeVisible()
    expect(screen.getByText('Dados do documento indisponíveis')).toBeVisible()
    expect(screen.getAllByText('Drogasil')).toHaveLength(1)

    await userEvent.click(screen.getByRole('button', { name: 'Voltar ao recorte' }))
    expect(screen.getByRole('heading', { name: 'Lançamentos' })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Por dia', pressed: true })).toBeVisible()
    expect(screen.getByRole('searchbox', { name: 'Procurar lançamento' })).toHaveValue('drogasil')
  })

  it('mantém o recorte de origem ao consultar uma transação compartilhada', async () => {
    vi.mocked(puxarTudo).mockResolvedValueOnce([
      { ...LISTA[0], document_ids: ['d1', 'd2'] },
      LISTA[1],
    ] as Awaited<ReturnType<typeof puxarTudo>>)
    abrir('/lancamentos?documento=d2&vista=todos')

    await userEvent.click(await screen.findByRole('button', { name: 'Ver comprovantes' }))
    expect(screen.getByRole('link', { name: /Comprovante 1/ })).toHaveAttribute('href', '/faturas?documento=d1')
    await userEvent.click(screen.getByRole('button', { name: 'Voltar ao recorte' }))

    expect(screen.getByRole('heading', { name: 'Lançamentos do documento' })).toHaveFocus()
    expect(screen.getByRole('link', { name: 'Voltar ao documento' })).toHaveAttribute('href', '/faturas?documento=d2')
    expect(screen.queryByText('Uber Trip')).not.toBeInTheDocument()
  })

  it('explica quando o documento não tem lançamentos vinculados', async () => {
    abrir('/lancamentos?documento=ausente')
    expect(await screen.findByText('Nenhum lançamento vinculado a este documento.')).toBeVisible()
    expect(screen.queryByText('Drogasil')).not.toBeInTheDocument()
  })

  it('avisa quando a transação do link não está no histórico', async () => {
    abrir('/lancamentos?p=dia&ref=2026-06-10&transacao=ausente')

    expect(await screen.findByText('Transação indisponível no histórico.')).toBeInTheDocument()
    expect(screen.queryByText('Drogasil')).not.toBeInTheDocument()
  })
})
