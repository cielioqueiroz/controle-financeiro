import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { DadosProvider } from '../dados/DadosProvider'
import { puxarSaldos, puxarTudo } from '../aplicacao/consultas/historico'
import { Relatorios } from './Relatorios'

vi.mock('../aplicacao/consultas/historico', () => ({
  puxarTudo: vi.fn(),
  puxarCategoriasUsuario: vi.fn(async () => []),
  puxarSaldos: vi.fn(async () => []),
}))

const transacao = {
  id: 'tx-1', date: '2026-07-10', competencia: '2026-07',
  description: 'MERCADO', label: null, amount_cents: 10000,
  kind: 'expense', category_slug: 'supermercado', bank: 'nubank' as const,
  doc_type: 'fatura' as const, document_id: 'doc-1', installment: null,
}

function Endereco() {
  return <output aria-label="Endereço">{useLocation().search}</output>
}

function abrir(search = '') {
  return render(
    <MemoryRouter initialEntries={[`/relatorios${search}`]}>
      <DadosProvider><Relatorios /><Endereco /></DadosProvider>
    </MemoryRouter>,
  )
}

// 03/11/2026: o extrato do Mercado Pago de outubro veio sem transações, e
// outubro saiu da janela. O documento importado mantém o mês.
describe('Relatórios — documento sem transações', () => {
  beforeEach(() => vi.clearAllMocks())

  it('o mês com o extrato de uma conta parada fica no relatório', async () => {
    const mp = { bank: 'mercadopago' as const, doc_type: 'extrato' as const, kind: 'income', amount_cents: -5000, category_slug: null }
    vi.mocked(puxarTudo).mockResolvedValue([
      { ...transacao, id: 'f-set', competencia: '2026-09', date: '2026-09-10' },
      { ...transacao, ...mp, id: 'mp-set', competencia: '2026-09', date: '2026-09-12', document_id: 'doc-mp-set' },
      { ...transacao, id: 'f-out', competencia: '2026-10', date: '2026-10-10', document_id: 'doc-out' },
    ])
    vi.mocked(puxarSaldos).mockResolvedValue([
      { id: 'doc-mp-out', bank: 'mercadopago', account_id: 'c', doc_type: 'extrato', period_end: '2026-10-31', declared_total: null,
        end_balance_cents: 0, total_open_balance: null, next_invoice_balance: null, next_close_date: null, future_installments_total: null },
    ] as never)
    abrir('?janela=3')
    expect((await screen.findAllByText(/ago 2026 — out 2026/)).length).toBeGreaterThan(0)
    expect(screen.queryByText(/ficou fora da janela/)).not.toBeInTheDocument()
  })
})

describe('Relatórios — estados e navegação', () => {
  beforeEach(() => vi.clearAllMocks())

  it('reabre o detalhe indicado pela URL sem perder janela e banco', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([transacao])
    abrir('?janela=3&banco=nubank&ref=2026-07&detalhe=categoria&item=supermercado')
    const detalhe = await screen.findByRole('region', { name: 'Supermercado' })
    expect(detalhe).toHaveTextContent('R$ 100,00')
    expect(screen.getByRole('button', { name: '3 meses' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('banco=nubank')
    await userEvent.click(within(detalhe).getByRole('button', { name: 'Voltar ao gráfico' }))
    expect(screen.getByLabelText('Endereço')).not.toHaveTextContent('detalhe=')
    expect(screen.getByRole('heading', { name: 'Relatórios financeiros' })).toHaveFocus()
  })

  it('ignora um tipo de detalhe inválido e uma seleção sem transações', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([transacao])
    const primeira = abrir('?janela=3&detalhe=outro&item=supermercado')
    await screen.findByText('1 fatura')
    expect(document.querySelector('[data-prova="detalhe-relatorio"]')).not.toBeInTheDocument()
    primeira.unmount()
    abrir('?janela=3&detalhe=transacao&item=ausente')
    await screen.findByText('1 fatura')
    expect(document.querySelector('[data-prova="detalhe-relatorio"]')).not.toBeInTheDocument()
  })

  it('abre a categoria no intervalo inteiro, exclui vínculos e restaura o foco ao voltar', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([
      transacao,
      { ...transacao, id: 'tx-jun', document_id: 'doc-jun', competencia: '2026-06', date: '2026-06-12', amount_cents: 20000 },
      { ...transacao, id: 'vinculo', kind: 'card_payment', document_id: 'doc-vinculo', amount_cents: 30000 },
      { ...transacao, id: 'antiga', document_id: 'doc-antigo', competencia: '2025-12' },
    ])
    abrir('?janela=3&banco=nubank')
    const gatilho = await screen.findByRole('button', { name: /Supermercado.*300,00.*do total\. Ver lançamentos/ })
    await userEvent.click(gatilho)
    const detalhe = screen.getByRole('region', { name: 'Supermercado' })
    expect(within(detalhe).getByRole('heading', { name: 'Supermercado' })).toHaveFocus()
    expect(detalhe.querySelectorAll('details')).toHaveLength(2)
    const competenciaJunho = within(detalhe).getByText('jun 2026')
    expect(competenciaJunho).toHaveAttribute('datetime', '2026-06')
    const documentoJunho = competenciaJunho.closest('summary')!
    expect(documentoJunho).toHaveTextContent('Nubank')
    expect(documentoJunho).toHaveTextContent('R$ 200,00')
    await userEvent.click(documentoJunho)
    expect(within(documentoJunho.closest('details')!).getByRole('button', { name: 'Ver documento importado' })).toBeVisible()
    expect(within(detalhe).getByText('12/06/2026')).toBeVisible()
    expect(detalhe).not.toHaveTextContent('doc-vinculo')
    expect(detalhe).not.toHaveTextContent('doc-antigo')
    await userEvent.click(within(detalhe).getByRole('button', { name: 'Voltar ao gráfico' }))
    expect(screen.queryByRole('region', { name: 'Supermercado' })).not.toBeInTheDocument()
    expect(gatilho).toHaveFocus()
  })

  it('o fluxo do período abre a categoria, e "outras" abre várias de uma vez', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([
      transacao,
      { ...transacao, id: 'tx-transporte', category_slug: 'transporte', description: 'UBER', amount_cents: 5000 },
    ])
    abrir('?janela=3')
    const destinos = await screen.findByRole('region', { name: 'Para onde foi' })
    await userEvent.click(within(destinos).getByRole('button', { name: /^Supermercado/ }))
    expect(screen.getByRole('region', { name: 'Supermercado' })).toBeInTheDocument()
  })

  it.each([
    { entrada: 25000, rotulo: 'Sobrou', resultado: 'R$ 150,00' },
    { entrada: 5000, rotulo: 'Faltou', resultado: '-R$ 50,00' },
  ])('a composição de $rotulo fecha com o indicador Resultado', async ({ entrada, rotulo, resultado }) => {
    vi.mocked(puxarTudo).mockResolvedValue([
      transacao,
      { ...transacao, id: 'receita', description: 'SALÁRIO', document_id: 'extrato',
        doc_type: 'extrato', kind: 'income', amount_cents: -entrada },
    ])
    abrir('?janela=3')
    const resumo = await screen.findByRole('region', { name: 'Resumo financeiro do período' })
    const titulo = within(resumo).getByRole('heading', { name: 'Resultado' })
    expect(titulo.closest('article')).toHaveTextContent(resultado)
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${rotulo}`) }))
    const detalhe = screen.getByRole('region', { name: 'Resultado' })
    expect(detalhe).toHaveTextContent(resultado)
    expect(detalhe.querySelectorAll('details')).toHaveLength(2)
  })

  it('o detalhe de várias categorias junta as transações delas', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([
      transacao,
      { ...transacao, id: 'tx-transporte', category_slug: 'transporte', description: 'UBER', amount_cents: 5000 },
    ])
    abrir('?janela=3&detalhe=categorias&item=supermercado,transporte')
    const detalhe = await screen.findByRole('region', { name: 'Supermercado, Transporte' })
    expect(detalhe).toHaveTextContent('Uber')
  })

  it('anuncia o carregamento sem exibir valores ou estado vazio', () => {
    vi.mocked(puxarTudo).mockReturnValue(new Promise(() => {}))
    abrir()
    expect(screen.getByRole('status', { name: /carregando seus dados/i })).toBeVisible()
    expect(screen.queryByText('Nada por aqui ainda')).not.toBeInTheDocument()
    expect(screen.queryByText('R$ 0,00')).not.toBeInTheDocument()
  })

  it('diferencia erro de vazio e permite recuperar a consulta', async () => {
    vi.mocked(puxarTudo).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([transacao])
    abrir()
    expect(await screen.findByRole('alert')).toHaveTextContent('Falha ao carregar.')
    expect(screen.queryByText('Nada por aqui ainda')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByText('1 fatura')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(puxarTudo).toHaveBeenCalledTimes(2)
  })

  it('orienta a importar quando o histórico está vazio', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([])
    abrir()
    expect(await screen.findByText('Nada por aqui ainda')).toBeVisible()
    expect(screen.getByRole('link', { name: /importar/i })).toHaveAttribute('href', '/importar')
  })

  it('mantém a janela após inicializar a competência e ao selecionar um mês do gráfico', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([
      transacao,
      { ...transacao, id: 'tx-2', document_id: 'doc-2', competencia: '2026-06', date: '2026-06-10' },
    ])
    abrir('?janela=3&banco=nubank')
    expect(await screen.findByText('2 faturas')).toBeVisible()
    expect(screen.getByRole('button', { name: '3 meses' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('janela=3')
    await userEvent.click(screen.getByRole('button', { name: '6 meses' }))
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('janela=6')
    expect(screen.getByLabelText('Endereço')).toHaveTextContent('banco=nubank')
    await userEvent.click(screen.getByRole('button', { name: /jul.*entradas/i }))
    await waitFor(() => expect(screen.getByLabelText('Endereço')).toHaveTextContent('janela=6'))
  })

  it('abre uma URL copiada na mesma janela e usa 12 meses para entrada inválida', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([])
    const primeira = abrir('?janela=6')
    expect(await screen.findByText('Nada por aqui ainda')).toBeVisible()
    expect(screen.getByRole('button', { name: '6 meses' })).toHaveAttribute('aria-pressed', 'true')
    primeira.unmount()
    abrir('?janela=invalida')
    expect(await screen.findByText('Nada por aqui ainda')).toBeVisible()
    expect(screen.getByRole('button', { name: '12 meses' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('explica meses ausentes e lista documentos sem exibir percentuais de comparação', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([
      transacao,
      { ...transacao, id: 'tx-2', document_id: 'doc-2', competencia: '2026-05', date: '2026-05-10' },
    ])
    abrir('?janela=3')
    expect(await screen.findByText('Meses que sustentam o relatório')).toBeVisible()
    expect(screen.getByText(/A comparação fica indisponível/)).toBeVisible()
    expect(screen.getAllByText('2 de 3 meses com transações').length).toBeGreaterThan(0)
    expect(screen.queryByText(/% contra o período anterior/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByText('Ver meses e documentos'))
    const meses = screen.getByRole('list', { name: 'Intervalo atual' })
    const junho = within(meses).getByText('jun 2026').closest('li')!
    expect(junho).toHaveTextContent('Sem transações importadas')
    expect(junho).not.toHaveTextContent('R$')
    expect(within(meses).getAllByText('Documentos com transações: 1')).toHaveLength(2)
  })

  it('mostra variação somente com os dois intervalos preenchidos', async () => {
    vi.mocked(puxarTudo).mockResolvedValue(['02', '03', '04', '05', '06', '07'].map((mes, i) => ({
      ...transacao, id: `tx-${i}`, document_id: `doc-${i}`, competencia: `2026-${mes}`,
      date: `2026-${mes}-10`, amount_cents: i < 3 ? 10000 : 15000,
    })))
    abrir('?janela=3')
    expect(await screen.findByText('50,0% contra o período anterior')).toBeVisible()
    expect(screen.getByText(/as mesmas fontes de documentos/)).toBeVisible()
  })

  it('mostra a diferença em reais quando o período anterior tem estorno líquido', async () => {
    vi.mocked(puxarTudo).mockResolvedValue(['02', '03', '04', '05', '06', '07'].map((mes, i) => ({
      ...transacao, id: `tx-variacao-${mes}`, competencia: `2026-${mes}`,
      date: `2026-${mes}-10`, amount_cents: i < 3 ? -10000 : 10000,
    })))
    abrir('?janela=3')

    expect(await screen.findByText('R$ 600,00 acima do período anterior')).toBeVisible()
  })

  it('explica fontes diferentes mesmo com transações em todos os meses', async () => {
    vi.mocked(puxarTudo).mockResolvedValue(['02', '03', '04', '05', '06', '07'].map((mes, i) => ({
      ...transacao, id: `tx-${i}`, document_id: `doc-${i}`, competencia: `2026-${mes}`,
      date: `2026-${mes}-10`, account_id: i < 3 ? 'cartao-antigo' : 'cartao-novo',
    })))
    abrir('?janela=3')

    expect(await screen.findByText(/as contas ou os tipos de documento variam/)).toBeVisible()
    expect(screen.getAllByText('3 de 3 meses com transações').length).toBeGreaterThan(0)
    expect(screen.queryByText(/% contra o período anterior/)).not.toBeInTheDocument()
  })

  it('avalia apenas os meses do banco selecionado, sem usar outro banco para preencher lacunas', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([
      transacao,
      ...['02', '03', '04', '05', '06'].map((mes) => ({ ...transacao, id: `tx-${mes}`,
        document_id: `doc-${mes}`, bank: 'bradesco' as const, competencia: `2026-${mes}`, date: `2026-${mes}-10` })),
    ])
    abrir('?janela=3&banco=nubank')
    expect(await screen.findByText(/A comparação fica indisponível/)).toBeVisible()
    expect(screen.getAllByText('1 de 3 meses com transações').length).toBeGreaterThan(0)
    expect(screen.getByText('0 de 3 meses com transações')).toBeVisible()
  })
})

describe('Relatórios — mês final incompleto', () => {
  beforeEach(() => vi.clearAllMocks())

  it('deixa fora o mês sem o extrato que o anterior tem e diz o que falta', async () => {
    const extrato = { ...transacao, bank: 'bb' as const, doc_type: 'extrato' as const, kind: 'income', amount_cents: -50000 }
    vi.mocked(puxarTudo).mockResolvedValue([
      { ...transacao, id: 'f-out', document_id: 'f-out', competencia: '2026-10', date: '2026-10-05' },
      { ...extrato, id: 'e-out', document_id: 'e-out', competencia: '2026-10', date: '2026-10-06' },
      { ...transacao, id: 'f-nov', document_id: 'f-nov', competencia: '2026-11', date: '2026-10-25', amount_cents: 90000 },
    ])
    abrir('?janela=3')
    expect(await screen.findByText(/nov 2026 ficou fora da janela: falta Extrato \(Banco do Brasil\)/i)).toBeVisible()
    expect(screen.getAllByText(/ago 2026 — out 2026/i).length).toBeGreaterThan(0)
  })
})

// Auditoria de 30/10, item 1.4: o Painel já abria o gasto real em consumo e
// dívidas; os Relatórios mostravam só o total.
describe('Relatórios — consumo e dívidas', () => {
  beforeEach(() => vi.clearAllMocks())

  it('abre as despesas em consumo e dívidas', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([
      transacao,
      { ...transacao, id: 'tx-2', description: 'PAGAMENTO EMPRESTIMO', amount_cents: 4165385, category_slug: 'dividas' },
    ])
    abrir('?janela=3')
    const despesas = (await screen.findByRole('heading', { name: 'Despesas' })).closest('article')!
    expect(despesas).toHaveTextContent('R$ 41.753,85')
    expect(within(despesas).getByText('Consumo').parentElement).toHaveTextContent('R$ 100,00')
    expect(within(despesas).getByText('Dívidas').parentElement).toHaveTextContent('R$ 41.653,85')
  })

  it('sem dívida, não abre nada', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([transacao])
    abrir('?janela=3')
    await screen.findByRole('heading', { name: 'Despesas' })
    expect(screen.queryByText('Consumo')).not.toBeInTheDocument()
  })
})

describe('Relatórios — descrição na tela', () => {
  beforeEach(() => vi.clearAllMocks())

  it('mostra a descrição em caixa de título e mantém a crua na vista de auditoria', async () => {
    vi.mocked(puxarTudo).mockResolvedValue([{ ...transacao, description: 'SUPERMERCADO BOM PRECO' }])
    abrir('?janela=3&ref=2026-07&detalhe=transacao&item=tx-1')
    const detalhe = await screen.findByRole('region', { name: 'Supermercado Bom Preco' })
    expect(within(detalhe).getByText('SUPERMERCADO BOM PRECO')).toBeInTheDocument()
  })
})
