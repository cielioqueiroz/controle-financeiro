import { useDinheiro } from '../dados/DiscretoProvider'
import { useT } from '../i18n/IdiomaProvider'

export function VariacaoEmReais({ diferencaCents }: { diferencaCents: number }) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  if (diferencaCents === 0) return t('variacao.igual')
  return t(diferencaCents > 0 ? 'variacao.valorSubiu' : 'variacao.valorCaiu', {
    valor: dinheiro(Math.abs(diferencaCents)),
  })
}
