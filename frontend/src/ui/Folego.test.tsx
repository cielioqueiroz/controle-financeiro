import { describe, it, expect } from 'vitest'
import { render as renderEmTela, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { ReactElement } from 'react'
import { Folego } from './Folego'
import type { FaturaAberta } from '../domain/aberto'
import type { SaldoConta } from '../domain/saldos'

const EXTRATO = {
  account_id: 'a', bank: 'bb', doc_type: 'extrato', period_start: '2026-04-02',
  period_end: '2026-06-30', end_balance_cents: 600000,
}

/** R$ 100 por dia, de 2026-04-02 a 2026-06-30 (90 dias). */
const NOVENTA_DIAS = Array.from({ length: 90 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 3, 2 + i)).toISOString().slice(0, 10)
  return { date: d, competencia: d.slice(0, 7), amount_cents: 10000, kind: 'expense', category_slug: 'outros', account_id: 'a', doc_type: 'extrato' }
})

const BB: SaldoConta = { accountId: 'a', bank: 'bb', balanceCents: 600000, date: '2026-06-30' }
const NUBANK: FaturaAberta = {
  accountId: 'b', bank: 'nubank', abertoCents: 150000, proximaCents: null,
  futurasCents: null, proximoFechamento: null, date: '2026-06-20',
}
const BRADESCO: FaturaAberta = { ...NUBANK, accountId: 'c', bank: 'bradesco', abertoCents: null, futurasCents: 90000 }

function render(elemento: ReactElement) {
  return renderEmTela(
    <MemoryRouter initialEntries={['/?ref=2026-05&banco=bb&composicao=gasto&documento=outro']}>
      {elemento}
    </MemoryRouter>,
  )
}

describe('Folego', () => {
  it('mostra o líquido: saldo menos o em aberto dos cartões', () => {
    render(<Folego saldos={[BB]} abertos={[NUBANK]} documentos={[EXTRATO]} txs={NOVENTA_DIAS} />)
    expect(screen.getByText('Líquido de curto prazo')).toBeInTheDocument()
    expect(screen.getByText('R$ 4.500,00')).toBeInTheDocument()
    expect(screen.getByText('R$ 6.000,00 nas contas − R$ 1.500,00 em aberto nos cartões.')).toBeInTheDocument()
  })

  it('calcula com saldo e extratos contíguos e informa a data-base', () => {
    const documentos = [
      { ...EXTRATO, period_end: '2026-04-30' },
      { ...EXTRATO, period_start: '2026-05-01' },
    ]
    render(<Folego saldos={[BB]} abertos={[]} documentos={documentos} txs={NOVENTA_DIAS} />)
    expect(screen.getByText('60 dias')).toBeInTheDocument()
    expect(screen.getByText(/Saldo de 30\/06\/2026, sem considerar novas entradas/)).toBeInTheDocument()
  })

  it('nomeia o cartão que ficou de fora do líquido', () => {
    render(<Folego saldos={[BB]} abertos={[NUBANK, BRADESCO]} documentos={[EXTRATO]} txs={NOVENTA_DIAS} />)
    expect(screen.getByText(/Fora da conta, por não declarar o em aberto: Bradesco\./)).toBeInTheDocument()
  })

  it('explica por que saldos de datas diferentes impedem a estimativa', () => {
    const outroSaldo = { ...BB, documentId: 'extrato-maio', accountId: 'outra-conta', date: '2026-05-31' }
    render(<Folego saldos={[BB, outroSaldo]} abertos={[]} documentos={[EXTRATO]} txs={NOVENTA_DIAS} />)

    expect(screen.getByText('Estimativa indisponível')).toBeInTheDocument()
    expect(screen.getByText('Os saldos importados são de datas diferentes.')).toBeInTheDocument()
    expect(screen.getByText(/Banco do Brasil · Extrato · Conta 2.*30\/06\/2026.*31\/05\/2026/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver documento importado' }))
      .toHaveAttribute('href', '/faturas?ref=2026-05&banco=bb&documento=extrato-maio')
    expect(screen.queryByText('120 dias')).not.toBeInTheDocument()
  })

  it('explica a lacuna quando falta o extrato entre abril e junho', () => {
    const documentos = [
      { ...EXTRATO, period_end: '2026-04-30' },
      { ...EXTRATO, period_start: '2026-05-31' },
    ]
    const txs = NOVENTA_DIAS.filter((tx) => tx.date < '2026-05-01' || tx.date >= '2026-05-31')
    render(<Folego saldos={[{ ...BB, balanceCents: 900000 }]} abertos={[]} documentos={documentos} txs={txs} />)

    expect(screen.getByText('Estimativa indisponível')).toBeInTheDocument()
    expect(screen.getByText('Os extratos importados não comprovam a cobertura de todo o período.')).toBeInTheDocument()
    expect(screen.getByText(/Banco do Brasil · Extrato.*01\/05\/2026.*30\/05\/2026/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Importar documento' }))
      .toHaveAttribute('href', '/importar?ref=2026-05&banco=bb')
    expect(screen.queryByText('135 dias')).not.toBeInTheDocument()
  })

  it('um extrato de outra conta do mesmo banco não cobre a lacuna', () => {
    const outroSaldo = { ...BB, accountId: 'outra-conta' }
    const documentos = [
      { ...EXTRATO, period_start: '2026-06-01' },
      { ...EXTRATO, account_id: outroSaldo.accountId },
    ]
    render(<Folego saldos={[BB, outroSaldo]} abertos={[]} documentos={documentos} txs={NOVENTA_DIAS} />)

    expect(screen.getByText('Os extratos importados não comprovam a cobertura de todo o período.')).toBeInTheDocument()
    expect(screen.getByText(/Banco do Brasil · Extrato · Conta 1.*02\/04\/2026.*31\/05\/2026/)).toBeInTheDocument()
    expect(screen.queryByText('120 dias')).not.toBeInTheDocument()
  })

  it('explica por que uma fatura recente impede a estimativa mesmo sem valor em aberto', () => {
    const fatura = { ...EXTRATO, id: 'fatura-junho', bank: 'nubank', doc_type: 'fatura', account_id: 'cartao' }
    render(<Folego saldos={[BB]} abertos={[]} documentos={[EXTRATO, fatura]} txs={NOVENTA_DIAS} />)

    expect(screen.getByText('Faltam dados para conferir a cobertura e o valor devido nos cartões.')).toBeInTheDocument()
    expect(screen.getByText(/Nubank · Fatura.*fechamento.*30\/06\/2026/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver documento importado' }))
      .toHaveAttribute('href', '/faturas?ref=2026-05&banco=bb&documento=fatura-junho')
    expect(screen.queryByText('60 dias')).not.toBeInTheDocument()
  })

  it('abre exatamente a quitação pendente de conferência', () => {
    const pagamento = { ...NOVENTA_DIAS[89], id: 'pagamento', bank: 'bb', kind: 'card_payment' }
    render(<Folego saldos={[BB]} abertos={[]} documentos={[EXTRATO]} txs={[...NOVENTA_DIAS, pagamento]} />)
    expect(screen.getByRole('link', { name: 'Ver quitação' }))
      .toHaveAttribute('href', '/lancamentos?p=dia&ref=2026-06-30&banco=bb&vista=todos&transacao=pagamento')
  })

  it('mostra o histórico sem escolher entre dois fechamentos para a mesma conta', () => {
    const fatura = {
      ...EXTRATO, id: 'fatura-1', doc_type: 'fatura', bank: 'nubank', account_id: 'cartao',
      coverage_start: '2026-04-02', coverage_end: '2026-06-30', fechamento_conferido: true,
      declared_total: 10000,
    }
    render(<Folego saldos={[BB]} abertos={[]} documentos={[EXTRATO, fatura, { ...fatura, id: 'fatura-2' }]} txs={NOVENTA_DIAS} />)

    expect(screen.getByRole('link', { name: 'Ver documentos importados' }))
      .toHaveAttribute('href', '/faturas?ref=2026-05&banco=bb')
    expect(screen.queryByRole('link', { name: 'Ver documento importado' })).not.toBeInTheDocument()
  })

  it('um dia é "1 dia"', () => {
    render(<Folego saldos={[{ ...BB, balanceCents: 15000 }]} abertos={[]} documentos={[{ ...EXTRATO, end_balance_cents: 15000 }]} txs={NOVENTA_DIAS} />)
    expect(screen.getByText('1 dia')).toBeInTheDocument()
  })

  it('indica a janela que teve gasto real zero', () => {
    const txs = [{ ...NOVENTA_DIAS[0], amount_cents: -10000, kind: 'income' }]
    render(<Folego saldos={[BB]} abertos={[]} documentos={[EXTRATO]} txs={txs} />)
    expect(screen.getByText('O gasto real de 02/04/2026 a 30/06/2026 não foi positivo.')).toBeInTheDocument()
  })

  it('explica quando ainda não há histórico suficiente', () => {
    render(<Folego saldos={[BB]} abertos={[]} documentos={[EXTRATO]} txs={NOVENTA_DIAS.slice(-10)} />)
    expect(screen.getByText('Ainda não há histórico suficiente para calcular a média diária.')).toBeInTheDocument()
    expect(screen.getByText(/30 dias.*01\/06\/2026.*30\/06\/2026/)).toBeInTheDocument()
  })
})
