import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { carregarRecorteParaRegra } from '../aplicacao/consultas/previa-regra'
import { aplicarRegraAoHistorico } from '../aplicacao/comandos/previa-regra'
import { categoria } from '../domain/categorize/categorias'
import { FormularioRegra } from './FormularioRegra'

vi.mock('../aplicacao/consultas/previa-regra', () => ({ carregarRecorteParaRegra: vi.fn() }))
vi.mock('../aplicacao/comandos/previa-regra', () => ({ aplicarRegraAoHistorico: vi.fn() }))

it('mostra o antes e depois e exige nova confirmação quando o recorte muda', async () => {
  const tx = {
    id: 'um', date: '2026-12-01', bank: 'nubank', kind: 'expense',
    description: 'AUTO POSTO EXEMPLO', amount_cents: 15000, category_slug: 'combustivel', categoria_manual: false,
  }
  vi.mocked(carregarRecorteParaRegra).mockResolvedValueOnce({ versao: '1', transacoes: [tx], regras: [] })
  vi.mocked(aplicarRegraAoHistorico)
    .mockResolvedValueOnce({ versao: '2', transacoes: [tx, { ...tx, id: 'dois' }], regras: [] })
    .mockResolvedValueOnce(null)
  const onHistoricoSalvo = vi.fn(async () => {})
  const user = userEvent.setup()
  render(<FormularioRegra categorias={[categoria('viagem')]} ocupado={false}
    onSalvar={async () => true} onCancelar={() => {}} onHistoricoSalvo={onHistoricoSalvo} />)

  await user.type(screen.getByRole('textbox'), 'posto cat:combustivel')
  await user.selectOptions(screen.getByRole('combobox'), 'viagem')
  await user.click(screen.getByRole('button', { name: 'Ver prévia do histórico' }))
  expect(await screen.findByText('Transações que mudariam de categoria · 1')).toBeVisible()
  expect(screen.getByText(/Combustível.*Viagem/)).toBeVisible()
  expect(aplicarRegraAoHistorico).not.toHaveBeenCalled()

  await user.click(screen.getByRole('button', { name: 'Confirmar e aplicar ao histórico' }))
  expect(await screen.findByText('Transações que mudariam de categoria · 2')).toBeVisible()
  expect(onHistoricoSalvo).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Confirmar e aplicar ao histórico' }))
  expect(aplicarRegraAoHistorico).toHaveBeenLastCalledWith(expect.objectContaining({ categoria: 'viagem' }), '2', ['um', 'dois'])
  expect(onHistoricoSalvo).toHaveBeenCalledOnce()
})
