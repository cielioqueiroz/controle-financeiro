import { composicaoDoNumero, type TxAgrupavel } from './agrupar'

type ParcelaDaVariacao<T> = { itens: T[]; totalCents: number }
type CategoriaDaVariacao<T> = {
  slug: string
  atual: ParcelaDaVariacao<T>
  anterior: ParcelaDaVariacao<T>
  diferencaCents: number
}

export function variacaoGastoPorCategoria<T extends TxAgrupavel>(atual: T[], anterior: T[]) {
  const categorias = new Map<string, CategoriaDaVariacao<T>>()
  for (const [lado, txs] of [['atual', atual], ['anterior', anterior]] as const) {
    const composicao = composicaoDoNumero(txs, 'gasto')
    for (const tx of composicao.itens) {
      const slug = tx.category_slug ?? 'outros'
      const grupo = categorias.get(slug) ?? {
        slug, atual: { itens: [], totalCents: 0 }, anterior: { itens: [], totalCents: 0 }, diferencaCents: 0,
      }
      grupo[lado].itens.push(tx)
      grupo[lado].totalCents += composicao.contribuicao(tx)
      categorias.set(slug, grupo)
    }
  }
  const ordenadas = [...categorias.values()].map((grupo) => ({
    ...grupo, diferencaCents: grupo.atual.totalCents - grupo.anterior.totalCents,
  })).sort((a, b) => Math.abs(b.diferencaCents) - Math.abs(a.diferencaCents) || a.slug.localeCompare(b.slug))
  return { categorias: ordenadas, diferencaCents: ordenadas.reduce((total, grupo) => total + grupo.diferencaCents, 0) }
}
