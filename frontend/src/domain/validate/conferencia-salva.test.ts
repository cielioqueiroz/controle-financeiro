import { expect, it } from 'vitest'
import { estadoConferenciaSalva, lerConferenciaSalva } from './conferencia-salva'

const confere = {
  versao: 1, status: 'confere', contagem: 2,
  comparacoes: [{ criterio: 'total-fatura', gabaritoCents: 10000, extraidoCents: 10000, diferencaCents: 0 }],
}

it('lê a fotografia original, independente das transações salvas', () => {
  expect(lerConferenciaSalva(confere)).toEqual(confere)
})

it('preserva sem-gabarito sem produzir uma aprovação', () => {
  expect(lerConferenciaSalva({ versao: 1, status: 'sem-gabarito', contagem: 0, comparacoes: [] }))
    .toEqual({ versao: 1, status: 'sem-gabarito', contagem: 0, comparacoes: [] })
})

it('distingue ausência de registro, ausência de gabarito e conferência por um único fluxo', () => {
  const movimento = confere.comparacoes[0]
  expect(estadoConferenciaSalva(null)).toBe('sem-registro')
  expect(estadoConferenciaSalva(lerConferenciaSalva({ ...confere, status: 'sem-gabarito', comparacoes: [] }))).toBe('sem-gabarito')
  expect(estadoConferenciaSalva(lerConferenciaSalva(confere))).toBe('confere')
  for (const criterio of ['entradas', 'saidas', 'variacao-saldo']) {
    expect(estadoConferenciaSalva(lerConferenciaSalva({ ...confere, comparacoes: [{ ...movimento, criterio }] })))
      .toBe(criterio === 'variacao-saldo' ? 'confere' : 'parcial')
  }
  expect(estadoConferenciaSalva(lerConferenciaSalva({
    ...confere, comparacoes: [{ ...movimento, criterio: 'entradas' }, { ...movimento, criterio: 'saidas' }],
  }))).toBe('confere')
})

it.each([
  null, undefined, {}, { ...confere, versao: 2 }, { ...confere, contagem: -1 },
  { ...confere, contagem: 1.5 }, { ...confere, status: 'diverge' },
  { ...confere, comparacoes: [] }, { ...confere, status: 'sem-gabarito' },
  { ...confere, comparacoes: [{ ...confere.comparacoes[0], gabaritoCents: '10000' }] },
  { ...confere, comparacoes: [{ ...confere.comparacoes[0], extraidoCents: 9000 }] },
  { ...confere, comparacoes: [{ ...confere.comparacoes[0], criterio: 'inventado' }] },
  { ...confere, comparacoes: [...confere.comparacoes, ...confere.comparacoes] },
])('não inventa conferência para fotografia ausente ou inválida: %j', (valor) => {
  expect(lerConferenciaSalva(valor)).toBeNull()
})

it('preserva zero como abertura declarada e recusa período impossível', () => {
  const evidencia = { coverage_start: '2026-02-30', coverage_end: '2026-03-31', start_balance_cents: 0 }
  expect(lerConferenciaSalva({ ...confere, evidencia })?.evidencia).toEqual({ start_balance_cents: 0 })
})

it('só aceita a prova de fechamento quando há conferência do gabarito da fatura', () => {
  const periodo = { coverage_start: '2026-05-20', coverage_end: '2026-06-20' }
  const evidencia = { ...periodo, fechamento_conferido: true }
  expect(lerConferenciaSalva({ ...confere, evidencia })?.evidencia).toEqual(evidencia)
  expect(lerConferenciaSalva({ ...confere, status: 'sem-gabarito', comparacoes: [], evidencia })?.evidencia)
    .toEqual(periodo)
})
