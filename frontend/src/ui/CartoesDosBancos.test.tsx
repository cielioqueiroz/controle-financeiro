import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import type { DocumentoDoBanco } from '../domain/documentos-por-banco'
import { CartoesDosBancos } from './CartoesDosBancos'

const agosto: DocumentoDoBanco = {
  id: 'agosto', bank: 'bradesco', doc_type: 'fatura', account_id: 'b',
  period_end: '2026-08-28', declared_total: 5000,
}
const novembro = { ...agosto, id: 'novembro', account_id: 'a', period_end: '2026-11-10' }
const extrato: DocumentoDoBanco = {
  id: 'extrato', bank: 'bradesco', doc_type: 'extrato', account_id: 'a',
  period_end: '2026-08-31', coverage_start: '2026-08-01', coverage_end: '2026-08-31',
}
const semData = { ...novembro, id: 'sem-data', period_end: null }

it('mostra cartões só a partir da primeira fatura e mantém o número de cada conta', () => {
  const documentos = [agosto, novembro, extrato]
  const tela = (competencia: string) => (
    <MemoryRouter>
      <CartoesDosBancos documentos={documentos} bancoAberto="bradesco" competencia={competencia} />
    </MemoryRouter>
  )
  const { rerender } = render(tela('2026-08'))

  expect(screen.getAllByRole('heading', { name: /Cartão de crédito/ })).toHaveLength(1)
  expect(screen.getByRole('heading', { name: 'Cartão de crédito · Conta 2' })).toBeVisible()
  expect(screen.getByRole('heading', { name: 'Conta corrente · Conta 1' })).toBeVisible()

  rerender(tela('2026-11'))

  expect(screen.getAllByRole('heading', { name: /Cartão de crédito/ })).toHaveLength(2)
  const contaAnterior = screen.getByRole('heading', { name: 'Cartão de crédito · Conta 2' }).closest('li')!
  expect(within(contaAnterior).getByRole('link', { name: 'Importar fatura faltante' })).toBeVisible()
})

it('mantém os documentos sem competência disponíveis para revisão', () => {
  render(<MemoryRouter>
    <CartoesDosBancos documentos={[agosto, novembro, semData]} bancoAberto="bradesco" competencia="2026-08" />
  </MemoryRouter>)

  expect(screen.getByText('Documentos sem competência')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Revisar datas pelo PDF original' })).toBeVisible()
})

it('mantém disponível o seletor quando a competência antecede o histórico', () => {
  const selecionadas: string[] = []
  render(<MemoryRouter>
    <CartoesDosBancos documentos={[novembro]} bancoAberto="bradesco"
      competencia="2026-08" competencias={['2026-08', '2026-11']}
      onSelecionarCompetencia={(competencia) => selecionadas.push(competencia)} />
  </MemoryRouter>)

  expect(screen.queryByText('Bradesco')).not.toBeInTheDocument()
  expect(screen.getByText('Nenhuma conta identificada até esta competência.')).toBeVisible()
  fireEvent.change(screen.getByRole('combobox', { name: 'Competência' }), { target: { value: '2026-11' } })
  expect(selecionadas).toEqual(['2026-11'])
})
