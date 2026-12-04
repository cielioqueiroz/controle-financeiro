import { type ReactNode, useState } from 'react'

import { useT } from '../../i18n/IdiomaProvider'

type Props = {
  titulo: string
  prova: string
  children: ReactNode | (() => ReactNode)
}

export function DadosDoGrafico({ titulo, prova, children }: Props) {
  const { t } = useT()
  const [aberto, setAberto] = useState(false)
  return (
    <details
      className="mt-4 border-t border-borda"
      onToggle={typeof children === 'function' ? (e) => setAberto(e.currentTarget.open) : undefined}
    >
      <summary className="alvo-grafico min-h-11 cursor-pointer rounded-md px-2 py-3 text-sm font-medium text-marca">
        {t('grafico.verDados')}{' '}
        <span className="sr-only">· {titulo}</span>
      </summary>
      <div data-prova={prova} className="pb-1">
        {typeof children === 'function' ? aberto && children() : children}
      </div>
    </details>
  )
}
