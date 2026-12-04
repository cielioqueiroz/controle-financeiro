import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Faturas } from './Faturas'
import { Lancamentos } from './Lancamentos'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { DadosProvider } from '../dados/DadosProvider'
import { puxarTudo } from '../persist/puxar'

vi.mock('../aplicacao/comandos/falhas', () => ({ registrarFalha: vi.fn() }))

vi.mock('../persist/puxar', () => ({
  puxarTudo: vi.fn(() =>
    Promise.resolve([
      {
        id: 't1',
        date: '2026-06-20',
        competencia: '2026-06',
        description: 'PAGAMENTO FATURA',
        label: null,
        amount_cents: -50000,
        kind: 'card_payment',
        category_slug: null,
        bank: 'nubank',
        doc_type: 'extrato',
        document_id: 'doc-2',
        installment: null,
      },
      {
        id: 't2',
        date: '2026-06-05',
        competencia: '2026-06',
        description: 'MERCADO',
        label: null,
        amount_cents: 12000,
        kind: 'expense',
        category_slug: 'supermercado',
        bank: 'nubank',
        doc_type: 'fatura',
        document_id: 'doc-1',
        document_ids: ['doc-1', 'doc-3'],
        installment: null,
      },
    ]),
  ),
}))
vi.mock('../persist/categoriasUsuario', () => ({
  puxarCategoriasUsuario: vi.fn(() => Promise.resolve([])),
}))
vi.mock('../persist/documentos', () => ({
  puxarSaldos: vi.fn(() => Promise.resolve([])),
  puxarDocumentos: vi.fn(() =>
    Promise.resolve([
      {
        id: 'doc-1',
        bank: 'nubank',
        doc_type: 'fatura',
        period_start: '2026-05-10',
        period_end: '2026-06-10',
        declared_total: 12000,
        imported_at: '2026-06-15T10:00:00Z',
        filename: 'fatura-conferida.pdf',
        conferencia: {
          versao: 1, status: 'confere', contagem: 2,
          comparacoes: [{ criterio: 'total-fatura', gabaritoCents: 12000, extraidoCents: 12000, diferencaCents: 0 }],
        },
      },
      {
        id: 'doc-3',
        bank: 'nubank',
        doc_type: 'fatura',
        period_start: '2026-05-01',
        period_end: '2026-06-10',
        declared_total: 12000,
        imported_at: '2026-06-16T10:00:00Z',
      },
    ]),
  ),
  apagarDocumento: vi.fn(),
  apagarTudo: vi.fn(),
}))

function Endereco() {
  return <output aria-label="Endereço">{useLocation().search}</output>
}

function montar(endereco = '/faturas') {
  return render(
    <MemoryRouter initialEntries={[endereco]}><DadosProvider>
      <Faturas />
      <Endereco />
    </DadosProvider></MemoryRouter>,
  )
}

describe('página Faturas', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lista os documentos importados', async () => {
    montar()
    expect(await screen.findAllByRole('button', { name: 'Apagar documento' })).toHaveLength(2)
    expect(screen.getAllByText(/1 lançamento/)).toHaveLength(2)
  })

  it('mostra a diferença da leitura original e localiza a fatura para revisão mesmo com filtro ativo', async () => {
    montar('/faturas?docConferencia=sem-registro')
    const aviso = await screen.findByRole('region', { name: 'Histórico para revisar' })
    expect(within(aviso).getAllByRole('button')).toHaveLength(1)
    fireEvent.click(within(aviso).getByRole('button', { name: /fatura-conferida.pdf/ }))

    const documento = await screen.findByRole('region', { name: 'Documento selecionado fora dos filtros' })
    expect(within(documento).getByText('1 de 2 lançamentos da leitura original vinculados')).toBeVisible()
    expect(within(documento).getByRole('link', { name: 'Revisar com o PDF original' }))
      .toHaveAttribute('href', '/importar?revisar=doc-1')
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('docConferencia=sem-registro&documento=doc-1')
  })

  it('não presume diferença enquanto a contagem do histórico está indisponível', async () => {
    let concluir!: (linhas: Awaited<ReturnType<typeof puxarTudo>>) => void
    vi.mocked(puxarTudo).mockImplementationOnce(() => new Promise(resolve => { concluir = resolve }))
    montar()
    expect(await screen.findAllByRole('button', { name: 'Apagar documento' })).toHaveLength(2)
    expect(screen.queryByRole('region', { name: 'Histórico para revisar' })).not.toBeInTheDocument()
    await act(async () => concluir([]))
    const contagem = await screen.findByText('0 de 2 lançamentos da leitura original vinculados')
    expect(contagem).toBeVisible()
    expect(within(contagem.closest('li')!).queryByText('Este documento não contém transações.')).not.toBeInTheDocument()
  })

  it('soma uma despesa compartilhada uma vez no mês e mostra a prova em cada documento', async () => {
    montar()
    const mes = await screen.findByRole('button', { name: /junho de 2026/i })
    expect(mes).toHaveTextContent(/2 documentos.*R\$\s120,00/)
    expect(screen.getAllByText(/1 lançamento.*Gasto real salvo: R\$\s120,00/)).toHaveLength(2)
  })

  it('troca a competência e abre a prova pelo cartão do banco preservando os filtros', async () => {
    montar('/faturas?docConferencia=confere')
    const bancos = await screen.findByRole('region', { name: 'Bancos no histórico' })
    fireEvent.click(within(bancos).getByText('Nubank'))
    expect(within(bancos).getAllByText('R$ 120,00')).toHaveLength(2)
    fireEvent.change(within(bancos).getByRole('combobox', { name: 'Competência' }), { target: { value: '2026-07' } })
    expect(within(bancos).getByText('Faltando')).toBeVisible()
    expect(within(bancos).queryByText('R$ 120,00')).not.toBeInTheDocument()
    fireEvent.change(within(bancos).getByRole('combobox', { name: 'Competência' }), { target: { value: '2026-06' } })
    fireEvent.click(within(bancos).getByRole('button', { name: 'Abrir fatura' }))
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('?docConferencia=confere&competencia=2026-06&documento=doc-3')
    const selecao = await screen.findByRole('region', { name: 'Documento selecionado fora dos filtros' })
    await waitFor(() => expect(within(selecao).getByText('Ver dados do documento')).toHaveFocus())
  })

  it('abre um comprovante secundário em Lançamentos e volta ao documento com o filtro', async () => {
    render(
      <MemoryRouter initialEntries={['/faturas?documento=doc-3&docConferencia=sem-registro']}>
        <DadosProvider>
          <Routes>
            <Route path="/faturas" element={<Faturas />} />
            <Route path="/lancamentos" element={<Lancamentos />} />
          </Routes>
          <Endereco />
        </DadosProvider>
      </MemoryRouter>,
    )
    fireEvent.click(await screen.findByRole('link', { name: 'Ver lançamentos deste documento' }))

    const titulo = await screen.findByRole('heading', { name: 'Lançamentos do documento' })
    expect(titulo).toHaveFocus()
    expect(await screen.findByText('Mercado')).toBeVisible()
    expect(screen.queryByText(/pagamento fatura/i)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('?documento=doc-3&vista=todos')

    fireEvent.click(screen.getByRole('button', { name: 'Por dia' }))
    expect(screen.getByText('Mercado')).toBeVisible()
    fireEvent.click(screen.getByRole('link', { name: 'Voltar ao documento' }))
    await waitFor(() => expect(screen.getByText('Ver dados do documento')).toHaveFocus())
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('?documento=doc-3&docConferencia=sem-registro')
  })

  it('conta as transações únicas ao confirmar a exclusão de todo o histórico', async () => {
    vi.mocked(puxarTudo).mockResolvedValueOnce([{
      id: 'compartilhada', date: '2026-06-05', competencia: '2026-06', description: 'MERCADO',
      label: null, amount_cents: 12000, kind: 'expense', category_slug: 'supermercado',
      bank: 'nubank', doc_type: 'fatura', document_id: 'doc-1', document_ids: ['doc-1', 'doc-3'], installment: null,
    }])
    montar('/faturas?docConferencia=confere')
    await screen.findByText(/1 lançamento.*Gasto real salvo/)
    fireEvent.click(screen.getByRole('button', { name: 'Apagar tudo e recomeçar' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Isto apaga 2 documentos e 1 lançamento.')
  })

  it('leva o foco do topo ao filtro de banco, preservando a competência e o banco aberto', async () => {
    montar('/faturas?competencia=2026-06&bancoAberto=nubank&docBanco=nubank')
    const atalho = await screen.findByRole('button', { name: 'Filtrar documentos' })
    fireEvent.click(atalho)
    const banco = screen.getByRole('combobox', { name: 'Banco' })
    expect(banco).toHaveFocus()
    expect(banco).toHaveValue('nubank')
    const bancos = screen.getByRole('region', { name: 'Bancos no histórico' })
    expect(within(bancos).getByText('Nubank').closest('details')).toHaveAttribute('open')
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('competencia=2026-06')
  })

  it('combina filtros na URL e restaura o histórico quando a combinação fica vazia', async () => {
    montar('/faturas?banco=bradesco&docBanco=nubank&docConferencia=sem-registro')
    const banco = await screen.findByRole('combobox', { name: 'Banco' })
    const tipo = screen.getByRole('combobox', { name: 'Tipo de documento' })
    const conferencia = screen.getByRole('combobox', { name: 'Conferência' })
    expect(banco).toHaveValue('nubank')
    expect(conferencia).toHaveValue('sem-registro')
    expect(screen.getAllByText('Ver dados do documento')).toHaveLength(1)
    expect(screen.getByText('1 de 2 documentos')).toBeVisible()

    act(() => {
      fireEvent.change(tipo, { target: { value: 'extrato' } })
      fireEvent.change(conferencia, { target: { value: 'confere' } })
    })
    expect(screen.getByText('Nenhum documento corresponde aos filtros.')).toBeVisible()
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('docTipo=extrato')
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('docConferencia=confere')
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    expect(screen.getAllByText('Ver dados do documento')).toHaveLength(2)
    expect(screen.getByLabelText('Endereço')).toHaveTextContent(/^\?banco=bradesco$/)
  })

  it('mantém visível o documento aberto por link, mesmo fora dos filtros', async () => {
    montar('/faturas?documento=doc-1&docConferencia=sem-registro')
    const selecao = await screen.findByRole('region', { name: 'Documento selecionado fora dos filtros' })
    await waitFor(() => {
      expect(within(selecao).getByText('fatura-conferida.pdf')).toBeVisible()
      expect(within(selecao).getByText('Ver dados do documento')).toHaveFocus()
    })
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('?documento=doc-1')
    expect(screen.getAllByText('fatura-conferida.pdf')).toHaveLength(1)
  })

  it('mantém os documentos sem inventar gasto zero quando a consulta das transações falha', async () => {
    vi.mocked(puxarTudo).mockRejectedValueOnce(new Error('timeout'))
    montar()
    expect(await screen.findAllByText('Contagem e gasto real indisponíveis no momento.')).toHaveLength(2)
    expect((await screen.findAllByText('Nubank'))[0]).toBeVisible()
    expect(screen.queryByText(/Gasto real salvo|não contém transações/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Ver lançamentos deste documento' })).not.toBeInTheDocument()
  })

  // Era um modal. Numa página, travar a rolagem do body congelaria a página
  // inteira — o `useTravarRolagem` foi descartado junto com o invólucro, não
  // adaptado.
  it('não trava a rolagem do body — isso era comportamento de modal', async () => {
    montar()
    await screen.findAllByText('Nubank')
    expect(document.body.style.overflow).not.toBe('hidden')
  })

  // A lista tinha `max-h-[55vh] overflow-y-auto` para caber no card do modal.
  // Numa página que já rola, isso é a barra dupla que o usuário reclamou:
  // conteúdo preso atrás de uma segunda barra de rolagem.
  it('não cria barra de rolagem própria dentro da página', async () => {
    const { container } = montar()
    await screen.findAllByText('Nubank')
    expect(container.querySelector('.overflow-y-auto')).toBeNull()
    expect(container.innerHTML).not.toContain('max-h-[55vh]')
  })

  // Sem botão de fechar: quem sai daqui usa a barra de navegação. Um "✕"
  // numa página não teria o que fechar.
  it('não oferece botão de fechar', async () => {
    montar()
    await screen.findAllByText('Nubank')
    expect(screen.queryByRole('button', { name: /fechar/i })).toBeNull()
  })
})
