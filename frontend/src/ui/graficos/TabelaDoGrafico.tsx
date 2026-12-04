import { useDinheiro } from '../../dados/DiscretoProvider'
import { useT } from '../../i18n/IdiomaProvider'

type Props = {
  titulo: string
  rotuloLinha?: string
  linhas: { chave: string; nome: string; valorCents: number; detalhe: string }[]
}

export function TabelaDoGrafico({ titulo, rotuloLinha = titulo, linhas }: Props) {
  const dinheiro = useDinheiro()
  const { t } = useT()

  return (
    <table aria-label={titulo} className="w-full text-left text-sm">
      <thead className="border-b border-borda text-xs text-tinta-fraca">
        <tr>
          <th scope="col" className="pb-2 pr-3 font-medium">{rotuloLinha}</th>
          <th scope="col" className="pb-2 text-right font-medium">{t('lista.valor')}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-borda">
        {linhas.map(({ chave, nome, valorCents, detalhe }) => (
          <tr key={chave} className="alvo-grafico">
            <th scope="row" className="py-2 pr-3 font-medium wrap-anywhere">{nome}</th>
            <td className="tabular py-2 text-right">
              <span className="whitespace-nowrap">{dinheiro(valorCents)}</span>
              <span className="block text-xs text-tinta-fraca">{detalhe}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
