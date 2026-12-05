import { describe, expect, it } from 'vitest'
import type { DocumentoDoBanco } from './documentos-por-banco'
import { fecharCompetencia } from './fechamento-do-mes'

const outubro = '2026-10'
const hoje = '2026-12'

const setembro: DocumentoDoBanco = {
  id: 'extrato-set', bank: 'bradesco', account_id: 'conta-1', doc_type: 'extrato',
  period_start: '2026-09-01', period_end: '2026-09-30',
  coverage_start: '2026-09-01', coverage_end: '2026-09-30', end_balance_cents: 234000,
}

const extratoOutubro: DocumentoDoBanco = {
  ...setembro, id: 'extrato-out', period_start: '2026-10-01', period_end: '2026-10-31',
  coverage_start: '2026-10-01', coverage_end: '2026-10-31', start_balance_cents: 230000,
}

describe('fechamento do mês', () => {
  it('separa diferença de saldo, fatura pendente e dias descobertos por conta', () => {
    const fechamento = fecharCompetencia([
      setembro, extratoOutubro,
      { ...extratoOutubro, id: 'out-outra-conta', account_id: 'conta-2', period_end: '2026-10-20', coverage_end: '2026-10-20' },
      { id: 'fatura-set', bank: 'bradesco', account_id: 'cartao', doc_type: 'fatura', period_end: '2026-09-25' },
    ], [], outubro, hoje)

    expect(fechamento.total).toBe(3)
    expect(fechamento.grupos).toEqual(expect.arrayContaining([
      expect.objectContaining({ conta: 'conta-1', itens: [{ motivo: 'saldo-diverge' }] }),
      expect.objectContaining({
        conta: 'conta-2', numeroConta: 2, itens: [{ motivo: 'dias-faltando', dias: [{ inicio: '2026-10-21', fim: '2026-10-31' }] }],
      }),
      expect.objectContaining({ conta: 'cartao', itens: [{ motivo: 'faltando' }] }),
    ]))
  })

  it('pede a revisão de um documento sem período uma vez e atualiza ao corrigir as datas', () => {
    const semPeriodo = {
      ...extratoOutubro, period_start: null, period_end: null, coverage_start: null, coverage_end: null,
    }
    const pendente = fecharCompetencia([setembro, semPeriodo, semPeriodo], [], outubro, hoje)
    expect(pendente.grupos[0]?.itens).toEqual([{ motivo: 'periodo-indefinido', documento: semPeriodo }])
    expect(fecharCompetencia([setembro, { ...extratoOutubro, start_balance_cents: 234000 }], [], outubro, hoje))
      .toMatchObject({ total: 0, comBase: true })
    expect(fecharCompetencia([], [], outubro, hoje)).toMatchObject({ total: 0, comBase: false })
  })

  it('localiza o documento do pagamento parcial e reúne quitações sem vínculo no mesmo extrato', () => {
    const fatura = {
      id: 'fatura-nu', bank: 'nubank', account_id: 'cartao-nu', doc_type: 'fatura',
      period_end: '2026-10-10', declared_total: 200000,
    }
    const pagamento = {
      date: '2026-10-10', description: 'PAGTO FATURA NUBANK', amount_cents: 80000,
      kind: 'card_payment', document_id: 'extrato-out',
    }
    const fechamento = fecharCompetencia([extratoOutubro, fatura], [
      pagamento, { ...pagamento, date: '2026-10-11' },
    ], outubro, hoje)
    expect(fechamento.total).toBe(2)
    expect(fechamento.grupos).toEqual(expect.arrayContaining([
      expect.objectContaining({ itens: [{ motivo: 'quitacao-sem-vinculo', documento: extratoOutubro }] }),
      expect.objectContaining({ itens: [{ motivo: 'pagamento-parcial', documento: fatura }] }),
    ]))
  })
})
