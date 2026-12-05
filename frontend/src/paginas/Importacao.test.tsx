import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import type { ItemDaImportacao } from '../dados/resumo-da-importacao'
import { Importacao } from './Importacao'

const simulacao = vi.hoisted(() => ({ recemSalvo: false, consumir: vi.fn(), resumo: null as ItemDaImportacao[] | null }))
vi.mock('../dados/ImportacaoProvider', () => ({
  useImportacao: () => ({
    estado: { fase: 'vazio' },
    recemSalvo: simulacao.recemSalvo,
    resumoDaImportacao: simulacao.resumo,
    consumirRecemSalvo: simulacao.consumir,
  }),
}))

function Endereco() {
  const { pathname, search, hash } = useLocation()
  return <output aria-label="Endereço">{pathname}{search}{hash}</output>
}

function Pagina({ fechamento = false }: { fechamento?: boolean }) {
  const busca = '/importar?cobertura=bradesco&tipo=extrato&competencia=2026-09&conta=2'
  return <MemoryRouter initialEntries={[busca + (fechamento ? '&fechamento=1' : '')]}>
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

describe('importação em lote', () => {
  it('mostra o documento salvo e as competências sem navegar ao Painel', () => {
    simulacao.recemSalvo = false
    simulacao.resumo = [
      { nome: 'salvo.pdf', estado: 'salvo', documentoId: 'novo-id', competencia: '2026-09' },
      { nome: 'repetido.pdf', estado: 'existente', competencia: '2026-09' },
      { nome: 'com-falha.pdf', estado: 'falhou', motivo: 'importar.toastNaoFechou' },
      { nome: 'ainda-na-fila.pdf', estado: 'pendente' },
    ]
    try {
      render(<Pagina fechamento />)
      expect(screen.getByRole('heading', { name: 'Resumo da importação' })).toBeVisible()
      expect(screen.getByRole('link', { name: 'Ver documento importado' })).toHaveAttribute('href', '/faturas?documento=novo-id&competencia=2026-09')
      expect(screen.getByRole('link', { name: /Ver fechamento do mês/ })).toHaveAttribute('href', '/faturas?competencia=2026-09#fechamento-do-mes')
      expect(screen.getByRole('link', { name: 'Voltar ao fechamento' })).toHaveAttribute('href', '/faturas?competencia=2026-09#fechamento-do-mes')
      expect(screen.getByLabelText('Endereço')).toHaveTextContent('/importar?')
    } finally {
      simulacao.resumo = null
    }
  })
})
