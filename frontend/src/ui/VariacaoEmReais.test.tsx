import { expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DiscretoProvider, useDiscreto } from '../dados/DiscretoProvider'
import { VariacaoEmReais } from './VariacaoEmReais'

function AlternarDiscreto() {
  const { alternar } = useDiscreto()
  return <button type="button" onClick={alternar}>Modo discreto</button>
}

it('mascara a diferença em reais ao ativar o modo discreto', async () => {
  render(
    <DiscretoProvider>
      <p><VariacaoEmReais diferencaCents={20000} /></p>
      <AlternarDiscreto />
    </DiscretoProvider>,
  )

  expect(screen.getByText('R$ 200,00 acima do período anterior')).toBeVisible()
  const controle = screen.getByRole('button', { name: 'Modo discreto' })
  try {
    await userEvent.click(controle)
    expect(screen.getByText('R$ •••• acima do período anterior')).toBeVisible()
    expect(screen.queryByText('R$ 200,00 acima do período anterior')).not.toBeInTheDocument()
  } finally {
    await userEvent.click(controle)
  }
})
