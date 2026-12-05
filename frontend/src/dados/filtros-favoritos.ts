import { BANCOS } from '../domain/banks'
import type { Periodo } from '../domain/agrupar'
import { aplicarFiltrosDocumentos, lerFiltrosDocumentos } from '../ui/filtros-documentos'
import { lerFiltros } from './filtros'

export type RotaFavorito = '/faturas' | '/lancamentos'
export type Favorito = { id: string; nome: string; busca: string; referencia: string | null }

export function filtrosDoFavorito(rota: RotaFavorito, busca: URLSearchParams, referencia: string | null, padrao?: Periodo): string {
  const resultado = new URLSearchParams()
  if (rota === '/faturas') {
    aplicarFiltrosDocumentos(resultado, lerFiltrosDocumentos(busca))
    if (referencia) resultado.set('competencia', referencia)
  } else {
    const filtros = lerFiltros(busca.toString(), padrao)
    resultado.set('p', filtros.periodo)
    if (Object.hasOwn(BANCOS, filtros.banco)) resultado.set('banco', filtros.banco)
    if (filtros.busca) resultado.set('q', filtros.busca)
    if (filtros.categoria) resultado.set('cat', filtros.categoria)
    if (referencia) resultado.set('ref', referencia)
    const vista = busca.get('vista')
    if (vista === 'categoria' || vista === 'dia' || vista === 'todos') resultado.set('vista', vista)
  }
  return resultado.toString()
}

function chave(perfilId: string | undefined, rota: RotaFavorito): string {
  return `cf:filtros-favoritos:${perfilId ? encodeURIComponent(perfilId) : ''}:${rota}`
}

export function lerFavoritos(perfilId: string | undefined, rota: RotaFavorito): Favorito[] {
  try {
    const valor: unknown = JSON.parse(localStorage.getItem(chave(perfilId, rota)) ?? '[]')
    if (!Array.isArray(valor)) return []
    return valor.filter((item: unknown): item is Favorito => {
      if (!item || typeof item !== 'object') return false
      const f = item as Partial<Favorito>
      return typeof f.id === 'string' && typeof f.nome === 'string' && typeof f.busca === 'string'
        && (f.referencia === null || typeof f.referencia === 'string' && /^\d{4}-\d{2}(?:-\d{2})?$/.test(f.referencia))
    })
  } catch {
    return []
  }
}

export function gravarFavoritos(perfilId: string | undefined, rota: RotaFavorito, salvos: Favorito[]) {
  localStorage.setItem(chave(perfilId, rota), JSON.stringify(salvos))
}
