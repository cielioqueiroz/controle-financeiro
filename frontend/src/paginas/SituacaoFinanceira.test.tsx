import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { DadosProvider } from '../dados/DadosProvider'
import { puxarTudo, puxarSaldos } from '../aplicacao/consultas/historico'
import { SituacaoFinanceira } from './SituacaoFinanceira'

vi.mock('../aplicacao/consultas/historico', () => ({
  puxarTudo: vi.fn(),
  puxarCategoriasUsuario: vi.fn(async () => []),
  puxarSaldos: vi.fn(async () => []),
}))

const base = {
  id: 'tx-1', date: '2026-07-10', competencia: '2026-07',
  description: 'MERCADO', label: null, amount_cents: 10000,
  kind: 'expense', category_slug: 'supermercado', bank: 'nubank' as const,
  doc_type: 'fatura' as const, document_id: 'doc-1', installment: null,
}

function tx(competencia: string, id: string, bank: 'nubank' | 'bradesco' = 'nubank') {
  return { ...base, id, document_id: `doc-${id}`, bank, competencia, date: `${competencia}-10` }
}

function Endereco() {
  return <output aria-label="Endereço">{useLocation().search}</output>
}

function abrir(search = '') {
  return render(<MemoryRouter initialEntries={[`/minha-situacao-financeira${search}`]}>
    <DadosProvider><SituacaoFinanceira /><Endereco /></DadosProvider>
  </MemoryRouter>)
}

describe('Minha situação financeira — histórico por competência', () => {
  beforeEach(() => vi.clearAllMocks())

  it('mostra carregamento, erro recuperável e vazio sem inventar valores', async () => {
    vi.mocked(puxarTudo).mockReturnValueOnce(new Promise(() => {}))
    const primeira = abrir()
    expect(screen.getByRole('status', { name: /carregando seus dados/i })).toBeVisible()
    expect(screen.queryByText('Saldo atual')).not.toBeInTheDocument()
    primeira.unmount()

    vi.mocked(puxarTudo).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([])
    abrir()
    expect(await screen.findByRole('alert')).toHaveTextContent('Falha ao carregar.')
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByText('Nada por aqui ainda')).toBeVisible()
    expect(screen.getByRole('link', { name: /importar/i })).toHaveAttribute('href', '/importar')
    expect(screen.queryByText('Saldo atual')).not.toBeInTheDocument()
  })

  it('mantém as lacunas na janela e bloqueia comparação entre bases incompletas', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([
      tx('2026-01', 'jan'), tx('2026-05', 'mai'), tx('2026-07', 'jul'),
    ])
    abrir('?janela=3&comparar=1')
    expect(await screen.findByText('Meses que sustentam sua trajetória')).toBeVisible()
    expect(screen.getAllByText('mai 2026 — jul 2026').length).toBeGreaterThan(0)
    expect(screen.getByText(/A comparação fica indisponível/)).toBeVisible()
    expect(screen.getByText('Histórico insuficiente')).toBeVisible()
    expect(screen.queryByText(/% contra o período anterior/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByText('Ver meses e documentos'))
    const meses = screen.getByRole('list', { name: 'Intervalo atual' })
    const junho = within(meses).getByText('jun 2026').closest('li')!
    expect(junho).toHaveTextContent('Sem transações importadas')
    expect(junho).not.toHaveTextContent('R$')
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('janela=3')
  })

  it('compara intervalos consecutivos na virada do ano e preserva a seleção na URL', async () => {
    vi.mocked(puxarTudo).mockResolvedValue(
      ['2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03']
        .map((mes, i) => tx(mes, String(i))),
    )
    abrir('?janela=3&comparar=1')
    expect(await screen.findByText('Meses que sustentam sua trajetória')).toBeVisible()
    expect(screen.getByText('out 2025 — dez 2025')).toBeVisible()
    expect(screen.getAllByText('jan 2026 — mar 2026').length).toBeGreaterThan(0)
    expect(screen.getByText('Comparação disponível')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: /^fev 2026/ }))
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('mes=2026-02')
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('comparar=1')
    await userEvent.click(screen.getByRole('button', { name: '6 meses' }))
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('janela=6')
    expect(screen.getByLabelText('Endereço')).not.toHaveTextContent('mes=')
  })

  it('mostra o caixa de contas correntes no mês escolhido e sinaliza semanas sem cobertura', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([
      tx('2026-07', 'cartao'),
      { ...tx('2026-07', 'outro-extrato'), account_id: 'cc', doc_type: 'extrato' },
      { ...tx('2026-06', 'entrada'), date: '2026-06-02', account_id: 'cc', doc_type: 'extrato',
        document_id: 'extrato', kind: 'income', amount_cents: -5000 },
      { ...tx('2026-06', 'pagamento'), date: '2026-06-03', account_id: 'cc', doc_type: 'extrato',
        document_id: 'extrato', kind: 'card_payment', amount_cents: 2000 },
    ])
    vi.mocked(puxarSaldos).mockResolvedValueOnce([{
      id: 'extrato', bank: 'nubank', account_id: 'cc', doc_type: 'extrato',
      period_start: '2026-06-01', period_end: '2026-06-07',
      coverage_start: '2026-06-01', coverage_end: '2026-06-07',
      start_balance_cents: 10000, end_balance_cents: 13000,
      declared_total: null, total_open_balance: null, next_invoice_balance: null,
      next_close_date: null, future_installments_total: null,
    }])
    abrir('?janela=3')

    const caixa = await screen.findByRole('region', { name: 'Movimentação em conta' })
    expect(within(caixa).queryByText('Abertura')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^jun 2026/ }))

    const semana = within(caixa).getAllByText('Abertura')[0].closest('li')!
    expect(within(semana).getByText('Abertura').nextElementSibling).toHaveTextContent('R$ 100,00')
    expect(within(semana).getByText('Entradas').nextElementSibling).toHaveTextContent('R$ 50,00')
    expect(within(semana).getByText('Saídas').nextElementSibling).toHaveTextContent('R$ 20,00')
    expect(within(semana).getByText('Fechamento').nextElementSibling).toHaveTextContent('R$ 130,00')
    expect(within(caixa).getAllByText('Sem cobertura para a semana')).toHaveLength(4)
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('mes=2026-06')
  })

  it('abre a fatura na competência da compra e os extratos na data da quitação', async () => {
    const extrato = {
      bank: 'nubank', account_id: 'cc', doc_type: 'extrato',
      period_start: '2026-10-01', period_end: '2026-11-01', end_balance_cents: null,
      declared_total: null, total_open_balance: null, next_invoice_balance: null,
      next_close_date: null, future_installments_total: null,
    }
    vi.mocked(puxarSaldos).mockResolvedValueOnce([
      { ...extrato, id: 'outubro', filename: 'extrato-outubro.pdf' },
      { ...extrato, id: 'sobreposto', filename: 'extrato-sobreposto.pdf' },
      { ...extrato, id: 'segunda-conta', filename: 'segunda-conta.pdf', account_id: 'cc-2' },
      { ...extrato, id: 'fatura', filename: 'fatura-setembro.pdf', account_id: 'cartao', doc_type: 'fatura', period_end: '2026-09-14' },
    ])
    const pagamento = { ...tx('2026-11', 'pagamento'), date: '2026-10-01', account_id: 'cc', doc_type: 'extrato' as const,
      document_id: 'outubro', kind: 'card_payment', amount_cents: 12000 }
    vi.mocked(puxarTudo).mockResolvedValue([
      { ...tx('2026-09', 'compra'), date: '2026-08-20', account_id: 'cartao', document_id: 'fatura', amount_cents: 12000 },
      { ...pagamento, document_ids: ['outubro', 'sobreposto'] },
      { ...pagamento, id: 'transferencia-saida', kind: 'internal_transfer', amount_cents: 3500 },
      { ...pagamento, id: 'transferencia-entrada', account_id: 'cc-2', document_id: 'segunda-conta',
        kind: 'internal_transfer', amount_cents: -3500 },
    ])
    abrir('?janela=3&mes=2026-09')

    const resultado = await screen.findByRole('region', { name: 'Resultado por competência' })
    const caixa = screen.getByRole('region', { name: 'Movimentação em conta' })
    expect(within(resultado).getByText(/-R\$\s?120,00/)).toBeVisible()
    await userEvent.click(within(resultado).getByText('Ver comprovantes'))
    expect(within(resultado).getByRole('link', { name: 'fatura-setembro.pdf' })).toHaveAttribute('href', '/faturas?documento=fatura&competencia=2026-09')
    expect(within(caixa).queryByText('Saídas')).not.toBeInTheDocument()

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Competência' }), '2026-10')
    expect(within(resultado).getByText('Nenhuma transação importada para esta competência.')).toBeVisible()
    const saidas = within(caixa).getAllByText('Saídas').map((rotulo) => rotulo.nextElementSibling)
    expect(saidas[0]).toHaveTextContent('R$ 155,00')
    expect(saidas[0]).not.toHaveTextContent('R$ 275,00')
    const entradas = within(caixa).getAllByText('Entradas').map((rotulo) => rotulo.nextElementSibling)
    expect(entradas.some((valor) => valor?.textContent?.includes('35,00'))).toBe(true)
    await userEvent.click(within(caixa).getAllByText('Ver comprovantes')[0])
    expect(within(caixa).getByRole('link', { name: 'extrato-outubro.pdf' })).toHaveAttribute('href', '/faturas?documento=outubro&competencia=2026-11')
    expect(within(caixa).getByRole('link', { name: 'extrato-sobreposto.pdf' })).toBeVisible()
    expect(within(caixa).queryByRole('link', { name: 'fatura-setembro.pdf' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('mes=2026-10')
  })

  it('compara gastos em reais quando o intervalo anterior teve estorno líquido', async () => {
    vi.mocked(puxarTudo).mockResolvedValue(
      ['2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07']
        .map((mes, i) => ({ ...tx(mes, `variacao-${mes}`), amount_cents: i < 3 ? -10000 : 10000 })),
    )
    abrir('?janela=3&comparar=1')

    expect(await screen.findByText(/R\$ 600,00 acima do período anterior/)).toBeVisible()
  })

  it('não preenche meses do banco selecionado com transações de outro banco', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([
      tx('2026-07', 'nub'),
      ...['2026-02', '2026-03', '2026-04', '2026-05', '2026-06']
        .map((mes, i) => tx(mes, `bra-${i}`, 'bradesco')),
    ])
    vi.mocked(puxarSaldos).mockResolvedValue(['nubank', 'bradesco'].map((bank, i) => ({
      id: `doc-${i}`, declared_total: null,
      bank, account_id: `conta-${i}`, doc_type: 'extrato', period_end: '2026-07-31',
      end_balance_cents: i === 0 ? 12300 : 45600, total_open_balance: null,
      next_invoice_balance: null, next_close_date: null, future_installments_total: null,
    })))
    abrir('?janela=3&banco=nubank&comparar=1')
    expect(await screen.findByText('Meses que sustentam sua trajetória')).toBeVisible()
    expect(screen.getAllByText('mai 2026 — jul 2026').length).toBeGreaterThan(0)
    expect(screen.getByText('Histórico insuficiente')).toBeVisible()
    expect(screen.getAllByText('1 de 3 meses com transações').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/123,00/)[0]).toBeVisible()
    expect(screen.queryByText(/456,00/)).not.toBeInTheDocument()
  })
})

// Auditoria de 30/10, item 1.4: o comparativo de receitas e despesas
// mostrava só o gasto real total.
describe('Minha situação financeira — consumo e dívidas', () => {
  beforeEach(() => vi.clearAllMocks())

  it('abre as despesas do comparativo em consumo e dívidas', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([
      tx('2026-07', 'jul'),
      { ...tx('2026-07', 'emp'), description: 'PAGAMENTO EMPRESTIMO', amount_cents: 4165385, category_slug: 'dividas' },
    ])
    abrir('?janela=3')
    const consumo = await screen.findByText('Consumo')
    expect(consumo.parentElement).toHaveTextContent('R$ 100,00')
    expect(screen.getByText('Dívidas', { selector: 'dt' }).parentElement).toHaveTextContent('R$ 41.653,85')
  })
})
