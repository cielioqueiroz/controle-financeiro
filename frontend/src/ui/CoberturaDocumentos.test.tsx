import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { CoberturaDocumentos } from './CoberturaDocumentos'

const doc = (bank: string, doc_type: string, period_end: string | null) => ({ bank, doc_type, period_end })

// O mês em curso depende do relógio: fixá-lo é o que faz o teste medir o
// componente, e não o dia em que a suíte rodou.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 30))
})
afterEach(() => vi.useRealTimers())

describe('CoberturaDocumentos', () => {
  it('diz quantos documentos faltam e onde', () => {
    render(<CoberturaDocumentos documentos={[
      doc('nubank', 'fatura', '2026-07-10'),
      doc('nubank', 'fatura', '2026-09-10'),
    ]} />)
    expect(screen.getByText(/^1 documento faltando/)).toBeInTheDocument()
    const linha = screen.getByRole('row', { name: /Nubank · Fatura/ })
    expect(within(linha).getAllByText('Faltando')).toHaveLength(1)
    expect(within(linha).getAllByText('Importado')).toHaveLength(2)
  })

  it('escreve o estado em cada célula e aponta meses com cobertura a conferir', () => {
    render(<CoberturaDocumentos documentos={[
      { ...doc('bradesco', 'extrato', '2026-08-31'), coverage_start: '2026-08-01', coverage_end: '2026-08-31' },
      { ...doc('bradesco', 'extrato', '2026-09-30'), coverage_start: '2026-09-02', coverage_end: '2026-09-30' },
      doc('bradesco', 'extrato', '2026-10-28'),
      doc('mercadopago', 'fatura', '2026-10-16'),
    ]} />)

    const bradesco = screen.getByRole('row', { name: /Bradesco · Extrato/ })
    expect(within(bradesco).getByRole('cell', { name: 'Mês coberto', exact: true })).toBeVisible()
    expect(within(bradesco).getByRole('cell', { name: 'Cobertura parcial', exact: true })).toBeVisible()
    expect(within(bradesco).getByRole('cell', { name: 'Período não comprovado', exact: true })).toBeVisible()
    const mercadoPago = screen.getByRole('row', { name: /Mercado Pago · Fatura/ })
    expect(within(mercadoPago).getAllByRole('cell', { name: 'Antes da 1ª importação', exact: true })).toHaveLength(2)
    expect(screen.getByText('Há 2 meses com extratos de cobertura parcial ou período não comprovado.')).toBeVisible()
  })

  it('o extrato do mês que ainda não acabou não falta', () => {
    render(<CoberturaDocumentos documentos={[
      doc('bradesco', 'extrato', '2026-09-30'),
      doc('bradesco', 'fatura', '2026-10-10'),
    ]} />)
    expect(screen.getByText('Nenhum documento faltando nos últimos 2 meses.')).toBeInTheDocument()
    const linha = screen.getByRole('row', { name: /Bradesco · Extrato/ })
    expect(within(linha).getByText('Mês em curso')).toBeInTheDocument()
  })

  // A grade rola de lado quando os meses não cabem (em 390px, desde que o
  // mês de novembro entrou na janela). Região rolável sem foco não rola pelo
  // teclado — o axe reprova como `scrollable-region-focusable`.
  it('a grade é uma região nomeada que recebe foco do teclado', () => {
    render(<CoberturaDocumentos documentos={[doc('nubank', 'fatura', '2026-07-10')]} />)
    const grade = screen.getByRole('region', { name: 'O que falta importar' })
    expect(grade).toHaveAttribute('tabindex', '0')
    expect(within(grade).getByRole('table')).toBeInTheDocument()
  })

  it('não desenha nada sem documento com período', () => {
    const { container } = render(<CoberturaDocumentos documentos={[doc('nubank', 'fatura', null)]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
