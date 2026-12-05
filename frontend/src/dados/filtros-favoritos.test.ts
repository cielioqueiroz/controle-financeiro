import { expect, it } from 'vitest'
import { filtrosDoFavorito, gravarFavoritos, lerFavoritos } from './filtros-favoritos'

it('guarda somente filtros do histórico e distingue a competência fixa da atual', () => {
  const filtros = new URLSearchParams('docBanco=bradesco&docTipo=extrato&competencia=2026-10&documento=123')
  expect(filtrosDoFavorito('/faturas', filtros, '2026-10')).toBe('docBanco=bradesco&docTipo=extrato&competencia=2026-10')
  expect(filtrosDoFavorito('/faturas', filtros, null)).toBe('docBanco=bradesco&docTipo=extrato')
})

it('mantém a granularidade e os filtros de Lançamentos sem guardar seleção de documento', () => {
  const filtros = new URLSearchParams('q=posto&cat=combustivel&vista=todos&documento=123')
  const resultado = new URLSearchParams(filtrosDoFavorito('/lancamentos', filtros, null, 'ano'))
  expect(Object.fromEntries(resultado)).toEqual({ p: 'ano', q: 'posto', cat: 'combustivel', vista: 'todos' })
})

it('isola favoritos por perfil e rota', () => {
  const favorito = { id: 'id', nome: 'Extratos', busca: 'docTipo=extrato', referencia: null }
  gravarFavoritos('perfil-a', '/faturas', [favorito])
  expect(lerFavoritos('perfil-a', '/faturas')).toEqual([favorito])
  expect(lerFavoritos('perfil-b', '/faturas')).toEqual([])
  expect(lerFavoritos('perfil-a', '/lancamentos')).toEqual([])
})
