import { describe, it, expect, vi, beforeEach } from 'vitest'
import { criarNeonFalso } from './neon-falso'

const dublê = vi.hoisted(() => ({ cliente: null as unknown }))
vi.mock('../lib/neon', () => {
  // `obterNeon` devolve o MESMO cliente que `neon`: o SDK passou a
  // entrar por import dinamico, e quem consome espera uma promessa.
  const mod = {
  get neon() {
    return dublê.cliente
  },
  neonConfigurado: true,
}
  // `Object.assign`, e não spread: o spread LÊ o getter na hora, e vários
  // destes mocks usam getter justamente para ser preguiçosos — ler cedo
  // estoura em "Cannot access X before initialization".
  return Object.assign(mod, { obterNeon: () => Promise.resolve(mod.neon) })
})

const { puxarDocumentos, puxarSaldos, apagarDocumento, apagarTudo } = await import('./documentos')

let falso: ReturnType<typeof criarNeonFalso>
const montar = (estado: Parameters<typeof criarNeonFalso>[0] = {}) => {
  falso = criarNeonFalso(estado)
  dublê.cliente = falso.cliente
  return falso
}

const doc = (over: Record<string, unknown> = {}) => ({
  id: 'doc-1',
  bank: 'nubank',
  doc_type: 'fatura',
  period_start: '2026-06-01',
  period_end: '2026-06-30',
  filename: 'fatura.pdf',
  imported_at: '2026-09-01T10:00:00Z',
  declared_total: 832424,
  ...over,
})

beforeEach(() => {
  dublê.cliente = null
})

describe('puxarDocumentos', () => {
  it('decodifica a conferência e trata fotografia inválida como desconhecida', async () => {
    const conferencia = { versao: 1, status: 'sem-gabarito', contagem: 1, comparacoes: [] }
    montar({ documentos: [doc({ conferencia }), doc({ id: 'doc-2', conferencia: { status: 'confere' } })] })
    const documentos = await puxarDocumentos()
    expect(documentos[0].conferencia).toEqual(conferencia)
    expect(documentos[1].conferencia).toBeNull()
    expect(falso.chamadas[0].colunas).toContain('conferencia')
  })
  it('devolve os documentos do usuário, mais recentes primeiro', async () => {
    montar({ documentos: [doc(), doc({ id: 'doc-2' })] })
    const r = await puxarDocumentos()

    expect(r).toHaveLength(2)
    expect(falso.chamadas[0].ordem).toEqual({ coluna: 'imported_at', ascendente: false })
  })

  it('não pede colunas que a tela não usa', async () => {
    montar({ documentos: [doc()] })
    await puxarDocumentos()
    const colunas = falso.chamadas[0].colunas ?? ''
    expect(colunas).not.toContain('file_hash')
    expect(colunas).not.toContain('content_hash')
  })

  it('carrega os três gabaritos para os detalhes do documento, incluindo zero', async () => {
    montar({ documentos: [doc({ declared_income: 0, declared_expense: 15000 })] })
    const documentos = await puxarDocumentos()
    const colunas = falso.chamadas[0].colunas ?? ''
    for (const coluna of ['declared_total', 'declared_income', 'declared_expense']) {
      expect(colunas.split(',').map((c) => c.trim())).toContain(coluna)
    }
    expect(documentos[0]).toMatchObject({ declared_income: 0, declared_expense: 15000 })
  })

  /** Contraste deliberado com `puxarSaldos` logo abaixo: aqui a falha SOBE,
   *  porque a lista de documentos é o conteúdo da tela — mostrá-la vazia
   *  diria "você não importou nada", que é mentira. */
  it('falha do banco sobe', async () => {
    montar({ erro: { tabela: 'documents', op: 'select', message: 'timeout' } })
    await expect(puxarDocumentos()).rejects.toThrow(/timeout/)
  })

  it('sem cliente Neon devolve lista vazia', async () => {
    dublê.cliente = null
    expect(await puxarDocumentos()).toEqual([])
  })
})

describe('puxarSaldos', () => {
  /** Falha para o lado seguro DE PROPÓSITO: perder a fileira de saldo é
   *  muito melhor que não mostrar o histórico. A coluna `end_balance_cents`
   *  só existe depois da migração `0002`, e antes dela o select erra. */
  it('propaga erro de saldo para o provider distinguir indisponível de vazio', async () => {
    montar({ erro: { tabela: 'documents', op: 'select', message: 'column end_balance_cents does not exist' } })
    await expect(puxarSaldos()).rejects.toThrow(/end_balance_cents/)
  })

  it('sem cliente Neon devolve lista vazia', async () => {
    dublê.cliente = null
    expect(await puxarSaldos()).toEqual([])
  })

  it('expõe o intervalo e o saldo inicial do documento para o domínio', async () => {
    const evidencia = { coverage_start: '2026-06-01', coverage_end: '2026-06-30', start_balance_cents: 0 }
    montar({ documentos: [doc({ doc_type: 'extrato', account_id: 'cc', end_balance_cents: 300,
      conferencia: { versao: 1, status: 'sem-gabarito', contagem: 0, comparacoes: [], evidencia } })] })
    expect((await puxarSaldos())[0]).toMatchObject({ ...evidencia, account_id: 'cc', end_balance_cents: 300 })
    expect((await puxarDocumentos())[0]).toMatchObject({ ...evidencia, account_id: 'cc', end_balance_cents: 300 })
  })

  it('pede o nome do arquivo e as colunas de saldo e de fatura em aberto', async () => {
    montar({ documentos: [doc()] })
    await puxarSaldos()
    const colunas = falso.chamadas[0].colunas ?? ''
    for (const c of ['filename', 'end_balance_cents', 'total_open_balance', 'next_invoice_balance']) {
      expect(colunas).toContain(c)
    }
  })
})

describe.each([
  ['documentos', puxarDocumentos],
  ['saldos', puxarSaldos],
])('integridade da leitura de %s', (_nome, consultar) => {
  it('recusa resposta truncada em vez de mostrar apenas parte do dinheiro', async () => {
    montar({ documentos: [doc(), doc({ id: 'doc-2' })], truncarEm: 1 })
    await expect(consultar()).rejects.toThrow(/recorte incompleto/i)
  })

  it.each([null, -1, 0.5])('recusa contagem inválida %s', async (contagem) => {
    montar({ documentos: [doc()], contagem })
    await expect(consultar()).rejects.toThrow(/recorte incompleto/i)
  })

  it('aceita ausência de documentos confirmada pela contagem exata', async () => {
    montar()
    expect(await consultar()).toEqual([])
    expect(falso.chamadas[0].contagem).toBe('exact')
  })
})

describe('apagarDocumento', () => {
  it('apaga pelo id — as transações caem por ON DELETE CASCADE', async () => {
    montar()
    await apagarDocumento('doc-1')

    const [c] = falso.chamadas
    expect(c.op).toBe('delete')
    expect(c.tabela).toBe('documents')
    expect(c.filtros).toEqual([{ tipo: 'eq', coluna: 'id', valor: 'doc-1' }])
  })

  it('falha do banco sobe', async () => {
    montar({ erro: { tabela: 'documents', op: 'delete', message: 'nao pode' } })
    await expect(apagarDocumento('doc-1')).rejects.toThrow(/nao pode/)
  })
})

describe('apagarTudo', () => {
  /** A ordem importa: documentos primeiro (cascateia as transações), contas
   *  depois. Invertido, a conta ainda estaria referenciada. */
  it('apaga documentos ANTES de contas', async () => {
    montar()
    await apagarTudo()

    const deletes = falso.chamadas.filter((c) => c.op === 'delete')
    expect(deletes.map((c) => c.tabela)).toEqual(['documents', 'accounts'])
  })

  /** O PostgREST exige um filtro para não apagar sem querer; o RLS já
   *  escopa ao usuário. `id não é nulo` = todas as linhas visíveis. */
  it('usa filtro explícito em vez de delete sem cláusula', async () => {
    montar()
    await apagarTudo()
    for (const c of falso.chamadas.filter((x) => x.op === 'delete')) {
      expect(c.filtros.length).toBeGreaterThan(0)
    }
  })

  it('falha ao apagar documentos NÃO tenta apagar as contas', async () => {
    montar({ erro: { tabela: 'documents', op: 'delete', message: 'falhou' } })
    await expect(apagarTudo()).rejects.toThrow(/falhou/)
    expect(falso.chamadas.some((c) => c.tabela === 'accounts')).toBe(false)
  })

  it('sem cliente Neon não apaga nada', async () => {
    dublê.cliente = null
    await expect(apagarTudo()).resolves.toBeUndefined()
  })
})
