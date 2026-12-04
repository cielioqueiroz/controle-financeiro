import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RevisaoImportacao } from './RevisaoImportacao'
import type { ResultadoPrepararRevisao } from '../aplicacao/comandos/importacao'

describe('revisão de uma importação anterior', () => {
  it('compara o PDF escolhido para o documento do histórico e mostra a evidência que mudou', async () => {
    const user = userEvent.setup()
    const foto = { periodoInicio: null, periodoFim: null, saldoFinalCents: null, transacoes: 1 }
    const confirmar = vi.fn()
    const prepararArquivo = vi.fn<(_: File) => Promise<ResultadoPrepararRevisao>>().mockResolvedValue({
      status: 'previa', documentId: 'extrato-salvo', antes: foto,
      depois: { ...foto, evidencia: { start_balance_cents: 0 } },
      datasCorrigidas: 0, transacoesIncluidas: 0, transacoesAssociadas: 0, evidenciaAtualizada: true,
      mudancas: [], confirmar,
    })
    const { container } = render(<RevisaoImportacao prepararArquivo={prepararArquivo} aoRevisar={vi.fn()} desabilitada={false} />)
    expect(screen.getByRole('button', { name: 'Escolher o PDF original' })).toBeEnabled()
    const pdf = new File(['%PDF'], 'documento-original.pdf', { type: 'application/pdf' })
    await user.upload(container.querySelector<HTMLInputElement>('input[type=file]')!, pdf)
    expect(prepararArquivo).toHaveBeenCalledExactlyOnceWith(pdf)
    expect(await screen.findByText('Saldo inicial')).toBeVisible()
    expect(screen.getByText(/R\$\s*0,00/)).toBeVisible()
    expect(confirmar).not.toHaveBeenCalled()
  })

  it('compara o histórico com o PDF e só grava depois da confirmação', async () => {
    const user = userEvent.setup()
    const confirmar = vi.fn().mockResolvedValue({ status: 'revisado' })
    const preparar = vi.fn<() => Promise<ResultadoPrepararRevisao>>().mockResolvedValue({
      status: 'previa',
      documentId: 'extrato-salvo',
      datasCorrigidas: 0,
      transacoesIncluidas: 1,
      transacoesAssociadas: 0,
      antes: { periodoInicio: null, periodoFim: null, saldoFinalCents: null, transacoes: 1 },
      depois: { periodoInicio: '2026-10-01', periodoFim: '2026-10-31', saldoFinalCents: 432100, transacoes: 2 },
      evidenciaAtualizada: true,
      mudancas: [{ tipo: 'incluida', dataAnterior: null, data: '2026-10-12', descricao: 'PADARIA DO BAIRRO', valorCents: 500 }],
      confirmar,
    })
    const aoRevisar = vi.fn()
    render(<RevisaoImportacao preparar={preparar} aoRevisar={aoRevisar} desabilitada={false} />)

    await user.click(screen.getByRole('button', { name: 'Comparar com o histórico' }))
    const comparacao = await screen.findByRole('region', { name: 'Revisar importação anterior' })
    expect(within(comparacao).getByText('No histórico')).toBeVisible()
    expect(within(comparacao).getByText('Novas transações no histórico')).toBeVisible()
    expect(within(comparacao).getByText('No PDF relido')).toBeVisible()
    expect(confirmar).not.toHaveBeenCalled()
    await user.click(within(comparacao).getByText('Ver alterações em transações (1)'))
    expect(within(comparacao).getByText('PADARIA DO BAIRRO')).toBeVisible()
    await user.click(within(comparacao).getByRole('button', { name: 'Aplicar revisão ao histórico' }))
    expect(await within(comparacao).findByText('Histórico revisado.')).toBeVisible()
    expect(aoRevisar).toHaveBeenCalledOnce()
  })

  it('pede uma nova comparação quando o histórico muda antes de aplicar', async () => {
    const user = userEvent.setup()
    const foto = { periodoInicio: null, periodoFim: null, saldoFinalCents: null, transacoes: 0 }
    const preparar = vi.fn<() => Promise<ResultadoPrepararRevisao>>().mockResolvedValue({
      status: 'previa', documentId: 'extrato-salvo', antes: foto, depois: foto,
      datasCorrigidas: 0, transacoesIncluidas: 0, transacoesAssociadas: 0, evidenciaAtualizada: true, mudancas: [],
      confirmar: vi.fn().mockResolvedValue({ status: 'indisponivel', motivo: 'previa-desatualizada' }),
    })
    const aoRevisar = vi.fn()
    render(<RevisaoImportacao preparar={preparar} aoRevisar={aoRevisar} desabilitada={false} />)
    await user.click(screen.getByRole('button', { name: 'Comparar com o histórico' }))
    await user.click(await screen.findByRole('button', { name: 'Aplicar revisão ao histórico' }))
    expect(await screen.findByText(/o histórico mudou.*compare de novo/i)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Aplicar revisão ao histórico' })).not.toBeInTheDocument()
    expect(aoRevisar).not.toHaveBeenCalled()
  })
})
