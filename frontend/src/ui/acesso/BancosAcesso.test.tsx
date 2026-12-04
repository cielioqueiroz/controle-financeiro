import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { BancosAcesso } from './BancosAcesso'
import { BANCOS } from '../../domain/banks'
import { buildLines } from '../../domain/pdf/lines'
import { parse } from '../../domain/parsers'
import type { TextItem } from '../../domain/pdf/types'

const FIXTURES = [
  'nubank-fatura',
  'nubank-extrato',
  'bradesco-fatura',
  'bradesco-extrato',
  'bb-extrato',
  'sicredi-extrato',
  'sicoob-extrato',
  'mercadopago-fatura',
  'mercadopago-extrato',
  'caixa-extrato',
]

/** Os bancos que o app PROVADAMENTE lê: os que algum documento de referência
 *  faz o despachante escolher. Não é a lista de ninguém — é o resultado. */
const lidosDeVerdade = new Set(
  FIXTURES.map((nome) => {
    const itens = JSON.parse(
      readFileSync(`tests/fixtures/${nome}.items.json`, 'utf-8'),
    ) as TextItem[]
    return parse(buildLines(itens)).kind.bank
  }),
)

function nomesNaVitrine(): string[] {
  return Object.values(BANCOS)
    .map((b) => b.nome)
    .filter((nome) => screen.queryAllByText(nome).length > 0)
}

describe('a vitrine não mente', () => {
  it('todo banco anunciado tem parser provado por um documento de referência', () => {
    render(<BancosAcesso />)
    const anunciados = nomesNaVitrine()
    const nomeDoBanco = (b: string) => BANCOS[b as keyof typeof BANCOS]?.nome

    const comParser = [...lidosDeVerdade].map(nomeDoBanco)
    for (const nome of anunciados) {
      expect(comParser, `"${nome}" está na vitrine e nenhum fixture o alcança`).toContain(nome)
    }
  })

  it('todo banco que o app lê aparece na vitrine — nada fica escondido', () => {
    render(<BancosAcesso />)
    for (const banco of lidosDeVerdade) {
      const nome = BANCOS[banco as keyof typeof BANCOS].nome
      expect(screen.getByText(nome)).toBeVisible()
    }
  })

  it('"desconhecido" nunca é anunciado', () => {
    render(<BancosAcesso />)
    expect(screen.queryByText(BANCOS.desconhecido.nome)).not.toBeInTheDocument()
    expect(screen.queryByText(/desconhecid/i)).not.toBeInTheDocument()
  })
})
