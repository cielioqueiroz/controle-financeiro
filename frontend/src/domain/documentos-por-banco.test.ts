import { expect, it } from 'vitest'
import { competenciasDosDocumentos, documentosPorBanco, type DocumentoDoBanco } from './documentos-por-banco'

const fatura = { id: 'fatura', bank: 'bradesco', doc_type: 'fatura', account_id: 'cartao',
  period_end: '2026-08-10', declared_total: 125400 }

const extrato = { id: 'extrato', bank: 'bradesco', doc_type: 'extrato', account_id: 'a',
  period_end: '2026-08-15', coverage_start: '2026-07-01', coverage_end: '2026-08-15',
  end_balance_cents: 0 }

it('separa contas do mesmo banco e mostra saldo com data e documento, inclusive saldo zero', () => {
  const outraConta = { ...extrato, id: 'outro', account_id: 'b', period_end: '2026-08-31',
    coverage_start: '2026-08-01', coverage_end: '2026-08-31', end_balance_cents: -1500 }
  const contas = documentosPorBanco([fatura, outraConta, extrato], '2026-08', '2026-10').get('bradesco')
  expect(contas?.map(({ conta, cobertura, documentos }) => [conta, cobertura?.dias,
    documentos.map(({ doc, data, valorCents }) => [doc.id, data, valorCents])])).toEqual([
    ['cartao', undefined, [['fatura', '2026-08-10', 125400]]],
    ['a', 'parcial', [['extrato', '2026-08-15', 0]]],
    ['b', 'integral', [['outro', '2026-08-31', -1500]]],
  ])
})

it('um extrato que atravessa meses comprova a cobertura mas só atribui o saldo à sua data', () => {
  const contas = documentosPorBanco([extrato, fatura], '2026-07', '2026-10').get('bradesco')
  expect(contas?.[0].cobertura?.estado).toBe('antes')
  expect(contas?.[1]).toMatchObject({ cobertura: { estado: 'importado', dias: 'integral' },
    documentos: [{ doc: extrato, data: '2026-08-15', valorCents: null }] })
  expect(competenciasDosDocumentos([extrato, fatura])).toEqual(['2026-07', '2026-08'])
})

it('distingue um mês faltando, em curso e um saldo sem data comprovada', () => {
  const semDatas = { ...extrato, coverage_start: null, coverage_end: null }
  const comFimDiferente = { ...extrato, id: 'outro', coverage_end: '2026-08-16' }
  const ler = (doc: DocumentoDoBanco, mes: string) =>
    documentosPorBanco([doc], mes, '2026-10').get('bradesco')?.[0]
  expect(ler(semDatas, '2026-08')).toMatchObject({ cobertura: { dias: 'nao-declarados' },
    documentos: [{ doc: semDatas, data: null, valorCents: null }] })
  expect(ler(comFimDiferente, '2026-08')?.documentos[0].valorCents).toBeNull()
  expect(ler(semDatas, '2026-09')?.cobertura?.estado).toBe('faltando')
  expect(ler(semDatas, '2026-10')?.cobertura?.estado).toBe('em-curso')
})

it('não atribui documentos antigos sem conta e sem data a uma conta conhecida', () => {
  const semData = { ...fatura, id: 'antigo', account_id: null, period_end: null }
  const contas = documentosPorBanco([fatura, semData], '2026-08', '2026-10').get('bradesco')
  expect(contas?.find((conta) => conta.conta === null)).toMatchObject({
    documentos: [], semCompetencia: [semData],
  })
  expect(documentosPorBanco([], '2026-08', '2026-10').size).toBe(0)
})

it('mostra os dias sem extrato declarado em meses encerrados, sem misturar contas', () => {
  const seguinte = { ...extrato, id: 'seguinte', period_end: '2026-08-25',
    coverage_start: '2026-08-20', coverage_end: '2026-08-25' }
  const outraConta = { ...seguinte, id: 'outro', account_id: 'b', period_end: '2026-08-31',
    coverage_start: '2026-08-01', coverage_end: '2026-08-31' }
  const contas = documentosPorBanco([seguinte, outraConta, extrato], '2026-08', '2026-09').get('bradesco')
  expect(contas?.[0].cobertura?.lacunas).toEqual([
    { inicio: '2026-08-16', fim: '2026-08-19' },
    { inicio: '2026-08-26', fim: '2026-08-31' },
  ])
  expect(contas?.[1].cobertura?.lacunas).toEqual([])
})

it('omite dias específicos se outro extrato pode cobri-los ou se a competência ainda está em curso', () => {
  const semPeriodo = { ...extrato, id: 'sem-periodo', coverage_start: null, coverage_end: null }
  const ler = (docs: DocumentoDoBanco[], hoje: string) =>
    documentosPorBanco(docs, '2026-08', hoje).get('bradesco')?.[0].cobertura
  expect(ler([extrato, semPeriodo], '2026-09')).toMatchObject({ dias: 'parcial', lacunas: [] })
  expect(ler([extrato, { ...semPeriodo, period_end: null }], '2026-09')).toMatchObject({ dias: 'parcial', lacunas: [] })
  expect(ler([extrato], '2026-08')).toMatchObject({ dias: 'parcial', lacunas: [] })
})
