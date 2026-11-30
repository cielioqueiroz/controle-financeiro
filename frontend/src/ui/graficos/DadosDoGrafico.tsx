import type { ReactNode } from 'react'

import { useT } from '../../i18n/IdiomaProvider'

type Props = {
  titulo: string
  prova: string
  children: ReactNode
}

export function DadosDoGrafico({ titulo, prova, children }: Props) {
  const { t } = useT()
  return (
    <details className="mt-4 border-t border-borda">
      <summary className="min-h-11 cursor-pointer rounded-md py-3 text-sm font-medium text-marca">
        {t('grafico.verDados')}{' '}
        <span className="sr-only">· {titulo}</span>
      </summary>
      <div data-prova={prova} className="pb-1">{children}</div>
    </details>
  )
}
