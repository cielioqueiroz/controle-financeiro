import { BANCOS } from '../../domain/banks'
import type { Bank } from '../../domain/pdf/detect'
import { useT } from '../../i18n/IdiomaProvider'
import { LogoBanco } from '../LogoBanco'

const SUPORTADOS: Bank[] = ['nubank', 'bradesco', 'bb', 'sicredi', 'sicoob', 'mercadopago', 'caixa']

export function BancosAcesso() {
  const { t } = useT()

  return (
    <div>
      <p className="mb-3 text-sm font-medium text-tinta-fraca">{t('acesso.bancos')}</p>
      <ul role="list" className="flex flex-wrap gap-2">
        {SUPORTADOS.map((banco) => (
          <li
            key={banco}
            className="flex items-center gap-1.5 rounded-lg border border-carvao-700 bg-carvao-900 px-2.5 py-1.5 text-xs font-medium text-tinta-fraca transition-colors hover:border-carvao-600 hover:bg-carvao-850"
          >
            <LogoBanco bank={banco} tamanho="sm" />
            {BANCOS[banco].nome}
          </li>
        ))}
      </ul>
    </div>
  )
}
