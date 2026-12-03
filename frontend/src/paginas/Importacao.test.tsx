import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { Importacao } from './Importacao'

const simulacao = vi.hoisted(() => ({ recemSalvo: false, consumir: vi.fn() }))
vi.mock('../dados/ImportacaoProvider', () => ({
  useImportacao: () => ({
    estado: { fase: 'vazio' },
    recemSalvo: simulacao.recemSalvo,
    consumirRecemSalvo: simulacao.consumir,
  }),
}))

function Endereco() {
  const { pathname, search } = useLocation()
  return <output aria-label="Endereço">{pathname}{search}</output>
}

function Pagina() {
  return <MemoryRouter initialEntries={['/importar?cobertura=bradesco&tipo=extrato&competencia=2026-09&conta=2']}>
    <Routes><Route path="/importar" element={<Importacao />} /></Routes>
    <Endereco />
  </MemoryRouter>
}

describe('importação iniciada na cobertura', () => {
  it('mostra o alvo e volta ao banco e à competência depois de salvar', async () => {
    simulacao.recemSalvo = false
    const { rerender } = render(<Pagina />)
    expect(screen.getByRole('heading', { name: 'Importar extrato para a lacuna' })).toBeVisible()
    expect(screen.getByText(/Bradesco · Conta 2/)).toBeVisible()
    const destino = '/faturas?competencia=2026-09&bancoAberto=bradesco'
    expect(screen.getByRole('link', { name: 'Voltar à cobertura' })).toHaveAttribute('href', destino)

    simulacao.recemSalvo = true
    rerender(<Pagina />)
    expect(await screen.findByLabelText('Endereço')).toHaveTextContent(destino)
    expect(simulacao.consumir).toHaveBeenCalled()
  })
})
