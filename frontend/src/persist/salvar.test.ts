import { describe, it, expect, vi, beforeEach } from 'vitest'
import { criarNeonFalso } from './neon-falso'
import { hashDocumento, hashConteudoDocumento, sha256 } from '../domain/dedupe/hash'
import type { ParseResult, RawTransaction, RawKind } from '../domain/parsers/types'
import type { DocKind } from '../domain/pdf/detect'
import type { Regra } from '../domain/categorize/regras'

/** O dublê precisa existir antes de `salvar.ts` ler `neon` no módulo. */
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

const { salvarDocumento } = await import('./salvar')
const { prepararRevisaoDocumento } = await import('./revisao-importacao')

// ---------------------------------------------------------------------
// Montagem de um documento de referência
// ---------------------------------------------------------------------

const FATURA: DocKind = { bank: 'nubank', docType: 'fatura' }
const EXTRATO: DocKind = { bank: 'bradesco', docType: 'extrato' }

function tx(
  dia: string,
  description: string,
  amountCents: number,
  kind: RawKind = 'compra',
): RawTransaction {
  return {
    date: new Date(`${dia}T00:00:00`),
    description,
    amountCents,
    installment: null,
    card: null,
    fx: null,
    kind,
    raw: `linha crua do PDF — ${description}`,
  }
}

function documento(over: Partial<ParseResult> = {}): ParseResult {
  return {
    transactions: [tx('2026-06-10', 'PADARIA DO ZE', 500)],
    declaredTotal: 500,
    declaredIncome: null,
    declaredExpense: null,
    period: { start: new Date(2026, 5, 1), end: new Date(2026, 5, 30) },
    account: {
      bank: 'nubank',
      type: 'credit_card',
      last4: '1234',
      agency: null,
      number: null,
      holderName: 'CIELIO QUEIROZ DE SOUZA',
    },
    forward: {
      nextCloseDate: null,
      nextInvoiceBalance: null,
      totalOpenBalance: null,
      futureInstallmentsTotal: null,
    },
    ...over,
  }
}

const BYTES = new TextEncoder().encode('%PDF-1.4 documento de teste').buffer as ArrayBuffer

let falso: ReturnType<typeof criarNeonFalso>

function montar(estado: Parameters<typeof criarNeonFalso>[0] = {}) {
  falso = criarNeonFalso(estado)
  dublê.cliente = falso.cliente
  return falso
}

beforeEach(() => {
  dublê.cliente = null
})

describe('revisão de um documento salvo', () => {
  it('confirma o mesmo plano mostrado na prévia e a identidade do PDF original', async () => {
    montar()
    const fotografia = { periodoInicio: '2026-06-01', periodoFim: '2026-06-30', saldoFinalCents: null, transacoes: 1 }
    const previa = {
      status: 'previa', documentId: 'doc-existente', revisao: 'a'.repeat(64),
      antes: fotografia, depois: { ...fotografia, evidencia: { start_balance_cents: 0 } },
      datasCorrigidas: 1, transacoesIncluidas: 0,
      transacoesAssociadas: 0, evidenciaAtualizada: false,
      mudancas: [{ tipo: 'data', dataAnterior: '2026-06-09', data: '2026-06-10', descricao: 'PADARIA DO ZE', valorCents: 500 }],
    }
    const revisado = {
      status: 'revisado', documentId: 'doc-existente', datasCorrigidas: 1, transacoesIncluidas: 0, transacoesAssociadas: 0,
    }
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: previa, error: null })
      .mockResolvedValueOnce({ data: revisado, error: null })
    dublê.cliente = { ...falso.cliente, rpc }
    const resultado = await prepararRevisaoDocumento(documento(), FATURA, BYTES, 'copia.pdf', [], 'doc-existente')

    expect(resultado).toMatchObject({ status: 'previa', mudancas: previa.mudancas,
      depois: { evidencia: { start_balance_cents: 0 } },
    })
    if (resultado.status !== 'previa') throw new Error('Prévia esperada')
    expect(await resultado.confirmar()).toEqual(revisado)
    expect(rpc).toHaveBeenNthCalledWith(1, 'prever_revisao_documento', expect.objectContaining({
      p_documento: expect.objectContaining({ file_hash: await hashDocumento(BYTES) }),
      p_documento_esperado: 'doc-existente',
    }))
    expect(rpc).toHaveBeenNthCalledWith(2, 'revisar_documento_atomico', expect.objectContaining({
      p_documento: rpc.mock.calls[0][1].p_documento,
      p_revisao: previa.revisao,
    }))
    expect(rpc.mock.calls[1][1]).not.toHaveProperty('p_documento_esperado')
  })

  it('mantém a revisão bloqueada quando a conferência diverge', async () => {
    montar()
    await expect(prepararRevisaoDocumento(documento({ declaredTotal: 999 }), FATURA, BYTES, 'fatura.pdf', []))
      .resolves.toEqual({ status: 'indisponivel', motivo: 'conferencia-insuficiente' })
    expect(falso.rpcChamadas).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------

describe('salvarDocumento — o caminho por onde o dinheiro entra', () => {
  it('aplica regra com operadores usando o banco do documento na importação', async () => {
    montar()
    const doc = documento({ transactions: [tx('2026-06-10', 'FARMACIA DO BAIRRO', 4500)], declaredTotal: 4500 })
    await salvarDocumento(doc, FATURA, BYTES, 'fatura.pdf', [{
      padrao: 'farmacia banco:nubank >40', tipo: 'consulta', categoria: 'saude-pessoal', prioridade: 1000,
    }])
    expect(falso.rpcChamadas[0].parametros.p_transacoes).toEqual([
      expect.objectContaining({ category_slug: 'saude-pessoal', amount_cents: 4500 }),
    ])
  })
  it('grava tudo numa única RPC com a conferência original, sem inserts separados', async () => {
    montar()
    const rpc = vi.fn().mockResolvedValue({
      data: { status: 'salvo', documentId: 'doc-atomico', inseridas: 1, jaExistiam: 0 },
      error: null,
    })
    dublê.cliente = { ...falso.cliente, rpc }
    const r = await salvarDocumento(documento(), FATURA, BYTES, 'fatura.pdf', [])

    expect(r).toMatchObject({ status: 'salvo', documentId: 'doc-atomico' })
    expect(rpc).toHaveBeenCalledExactlyOnceWith('salvar_documento_atomico', expect.objectContaining({
      p_conta: expect.objectContaining({ bank: 'nubank', type: 'credit_card' }),
      p_documento: expect.objectContaining({ conferencia: {
        versao: 1, status: 'confere', contagem: 1,
        comparacoes: [{ criterio: 'total-fatura', gabaritoCents: 500, extraidoCents: 500, diferencaCents: 0 }],
      } }),
      p_transacoes: [expect.objectContaining({ amount_cents: 500, description: 'PADARIA DO ZE' })],
    }))
    expect(falso.chamadas.some((c) => c.op === 'insert')).toBe(false)
  })

  it('grava a cobertura declarada no snapshot sem trocar o vencimento da competência', async () => {
    montar()
    const doc = documento({
      period: { start: new Date(2026, 4, 20), end: new Date(2026, 5, 29) },
      declaredCoverage: { start: new Date(2026, 4, 20), end: new Date(2026, 5, 20) },
    })
    await salvarDocumento(doc, FATURA, BYTES, 'fatura.pdf', [])
    expect(falso.rpcChamadas[0].parametros.p_documento).toMatchObject({
      period_end: '2026-06-29',
      conferencia: { evidencia: { coverage_start: '2026-05-20', coverage_end: '2026-06-20', fechamento_conferido: true } },
    })
  })

  it('grava as datas civis do documento, da transação e do próximo fechamento', async () => {
    montar()
    const doc = documento({
      transactions: [tx('2026-07-01', 'PADARIA DO ZE', 500)],
      period: { start: new Date(2026, 6, 1), end: new Date(2026, 7, 1) },
      forward: { ...documento().forward, nextCloseDate: new Date(2026, 8, 1) },
    })
    await salvarDocumento(doc, FATURA, BYTES, 'fatura.pdf', [])
    const { p_documento, p_transacoes } = falso.rpcChamadas[0].parametros
    expect(p_documento).toMatchObject({
      period_start: '2026-07-01', period_end: '2026-08-01', next_close_date: '2026-09-01',
    })
    expect(p_transacoes).toEqual([expect.objectContaining({ date: '2026-07-01' })])
  })

  it('preserva o saldo final sem inventar saldo inicial no histórico', async () => {
    montar()
    const doc = documento({
      declaredTotal: null,
      balance: { initial: null, final: 2568 },
      account: { ...documento().account, bank: 'nubank', type: 'checking', last4: null },
    })
    await salvarDocumento(doc, { bank: 'nubank', docType: 'extrato' }, BYTES, 'extrato.pdf', [])
    expect(falso.rpcChamadas[0].parametros.p_documento).toMatchObject({
      end_balance_cents: 2568, conferencia: { status: 'sem-gabarito', comparacoes: [] },
    })
    expect(falso.rpcChamadas[0].parametros.p_documento)
      .not.toHaveProperty('conferencia.evidencia.start_balance_cents')
  })

  it('recusa conferência divergente antes de qualquer escrita', async () => {
    montar()
    await expect(salvarDocumento(documento({ declaredTotal: 501 }), FATURA, BYTES, 'f.pdf', []))
      .rejects.toThrow(/conferência divergente/i)
    expect(falso.chamadas).toHaveLength(0)
  })

  it('recusa soma fora do inteiro seguro mesmo com transações individualmente seguras', async () => {
    montar()
    const valor = Number.MAX_SAFE_INTEGER
    const r = documento({ transactions: [tx('2026-06-10', 'A', valor), tx('2026-06-11', 'B', valor)], declaredTotal: valor * 2 })
    await expect(salvarDocumento(r, FATURA, BYTES, 'f.pdf', [])).rejects.toThrow(/inteiro seguro/)
    expect(falso.rpcChamadas).toHaveLength(0)
  })

  it('sem RPC instalada, falha sem voltar às chamadas parciais', async () => {
    montar()
    dublê.cliente = { ...falso.cliente, rpc: vi.fn().mockResolvedValue({ data: null,
      error: { code: 'PGRST202', message: 'function missing' } }) }
    await expect(salvarDocumento(documento(), FATURA, BYTES, 'f.pdf', [])).rejects.toThrow(/atômica indisponível/)
    expect(falso.chamadas).toHaveLength(0)
  })

  it('resposta incompleta não é anunciada como sucesso', async () => {
    montar()
    dublê.cliente = { ...falso.cliente, rpc: vi.fn().mockResolvedValue({ data: {
      status: 'salvo', documentId: 'doc', inseridas: 0, jaExistiam: 0,
    }, error: null }) }
    await expect(salvarDocumento(documento(), FATURA, BYTES, 'f.pdf', [])).rejects.toThrow(/incompleta/)
  })

  it('grava documento, conta e transações quando nada existe ainda', async () => {
    montar()
    const r = await salvarDocumento(documento(), FATURA, BYTES, 'fatura.pdf', [])

    expect(r).toMatchObject({ status: 'salvo', inseridas: 1, jaExistiam: 0 })
    expect(falso.gravadasEm('accounts')).toHaveLength(1)
    expect(falso.gravadasEm('documents')).toHaveLength(1)
    expect(falso.gravadasEm('transactions')).toHaveLength(1)
  })

  it('sem cliente Neon devolve sem-persistencia e não toca em nada', async () => {
    dublê.cliente = null
    const r = await salvarDocumento(documento(), FATURA, BYTES, 'f.pdf', [])
    expect(r).toEqual({ status: 'sem-persistencia' })
  })

  it('sem sessão, recusa antes de gravar', async () => {
    montar({ logado: false })
    await expect(salvarDocumento(documento(), FATURA, BYTES, 'f.pdf', [])).rejects.toThrow(
      /login/i,
    )
    expect(falso.gravadasEm('documents')).toHaveLength(0)
  })
})

describe('duplicata de Documento', () => {
  it('reconhece o mesmo CONTEÚDO já importado', async () => {
    const doc = documento()
    const contentHash = await hashConteudoDocumento(doc, FATURA)
    montar({ documentos: [{ imported_at: '2026-08-01T10:00:00Z', content_hash_v2: contentHash }] })

    const r = await salvarDocumento(doc, FATURA, BYTES, 'f.pdf', [])

    expect(r).toEqual({ status: 'documento-duplicado', importadoEm: '2026-08-01T10:00:00Z' })
    expect(falso.gravadasEm('transactions')).toHaveLength(0)
  })

  /** REGRESSÃO. Até 2026-09-06 o `select` da dedup não trazia a coluna
   *  `file_hash`, então `doc.file_hash` era sempre `undefined` e o lado
   *  file_hash do `||` nunca era verdadeiro. Ficava mascarado porque o mesmo
   *  arquivo produz o mesmo `content_hash` — o que este teste faz é separar
   *  os dois, dando ao documento existente SÓ o file_hash. Antes da
   *  correção, isto devolvia `salvo`: o mesmo PDF entrava duas vezes. */
  it('reconhece o mesmo ARQUIVO mesmo quando o content_hash não bate', async () => {
    const fileHash = await hashDocumento(BYTES)
    montar({ documentos: [{ imported_at: '2026-07-15T09:00:00Z', file_hash: fileHash }] })

    const r = await salvarDocumento(documento(), FATURA, BYTES, 'f.pdf', [])

    expect(r).toEqual({ status: 'documento-duplicado', importadoEm: '2026-07-15T09:00:00Z' })
    expect(falso.gravadasEm('transactions')).toHaveLength(0)
  })

  it('documento diferente com o mesmo banco entra normalmente', async () => {
    const outro = documento()
    const contentHash = await hashConteudoDocumento(outro, FATURA)
    montar({ documentos: [{ imported_at: '2026-08-01T10:00:00Z', content_hash_v2: contentHash }] })

    const novo = documento({
      transactions: [tx('2026-07-10', 'FARMACIA CENTRAL', 3200)],
      declaredTotal: 3200,
    })
    const r = await salvarDocumento(novo, FATURA, BYTES, 'f.pdf', [])

    expect(r).toMatchObject({ status: 'salvo' })
  })

  /** O `.or()` do PostgREST recebe o filtro como STRING: o valor ia
   *  interpolado DENTRO do predicado. Hoje os dois valores são hashes que
   *  nós calculamos, mas o padrão é o errado. Este teste guarda a forma da
   *  pergunta, não só a resposta. */
  it('pergunta pelos hashes como VALOR, nunca interpolados num filtro', async () => {
    const fileHash = await hashDocumento(BYTES)
    montar()
    await salvarDocumento(documento(), FATURA, BYTES, 'f.pdf', [])

    expect(falso.rpcChamadas[0].parametros.p_documento).toMatchObject({ file_hash: fileHash })
    expect(falso.chamadas.some((c) => c.op === 'select')).toBe(false)
  })

  /** Até 2026-09-06 a dedup trazia todo Documento de content_hash nulo COM
   *  as transações aninhadas de cada um, em toda importação. */
  it('não puxa as transações aninhadas dos documentos existentes', async () => {
    montar()
    await salvarDocumento(documento(), FATURA, BYTES, 'f.pdf', [])

    const consultas = falso.chamadas.filter((c) => c.tabela === 'documents' && c.op === 'select')
    for (const c of consultas) {
      expect(c.colunas).not.toContain('transactions(')
      expect(c.colunas).not.toContain('accounts(')
    }
  })
})

describe('transações idênticas no mesmo documento', () => {
  /** Dois pães de R$5 no mesmo dia geram a mesma chave de dedup. As duas são
   *  reais: perder uma faria o total salvo divergir do gabarito do banco. */
  it('mantém as duas, com sufixo de ocorrência na segunda', async () => {
    montar()
    const doc = documento({
      transactions: [
        tx('2026-06-10', 'PADARIA DO ZE', 500),
        tx('2026-06-10', 'PADARIA DO ZE', 500),
      ],
      declaredTotal: 1000,
    })

    const r = await salvarDocumento(doc, FATURA, BYTES, 'f.pdf', [])

    expect(r).toMatchObject({ status: 'salvo', inseridas: 2 })
    const hashes = falso.gravadasEm('transactions').map((l) => l.hash as string)
    expect(new Set(hashes).size).toBe(2)
    expect(hashes.filter((h) => h.endsWith('#2'))).toHaveLength(1)
  })
})

describe('dedupe contra o que já está no banco', () => {
  it('não reinsere transação de hash já gravado', async () => {
    montar()
    const doc = documento({
      transactions: [tx('2026-06-10', 'PADARIA DO ZE', 500), tx('2026-06-11', 'FARMACIA SAO JOAO', 2500)],
      declaredTotal: 3000,
    })
    // Primeira importação grava as duas; o dublê guarda os hashes.
    await salvarDocumento(doc, FATURA, BYTES, 'f.pdf', [])
    const gravadasAntes = falso.gravadasEm('transactions').length

    // Segundo documento, arquivo e conteúdo diferentes, mesmas transações.
    const outrosBytes = new TextEncoder().encode('%PDF-1.4 outro arquivo').buffer as ArrayBuffer
    const r = await salvarDocumento(
      documento({ transactions: doc.transactions, declaredTotal: 3000,
        forward: { ...doc.forward, totalOpenBalance: 1000 } }),
      FATURA,
      outrosBytes,
      'f2.pdf',
      [],
    )

    expect(r).toMatchObject({ status: 'salvo', inseridas: 0, jaExistiam: 2 })
    expect(falso.gravadasEm('transactions')).toHaveLength(gravadasAntes)
    expect(falso.gravadasEm('document_transactions')).toEqual([
      expect.objectContaining({ document_id: 'doc-1' }),
      expect.objectContaining({ document_id: 'doc-1' }),
      expect.objectContaining({ document_id: 'doc-2' }),
      expect.objectContaining({ document_id: 'doc-2' }),
    ])
  })
})

describe('dedupe de parcelas contra o histórico', () => {
  const data = '2026-06-10'
  const parcela = (current: number) => ({
    ...tx(data, 'PADARIA DO ZE', 500), installment: { current, total: 4 },
  })
  const baseLegada = () => sha256('nubank-fatura-1234|2026-06-10|500|PADARIA DO ZE')
  const bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer

  it('reusa as ocorrências legadas da mesma parcela num documento sobreposto', async () => {
    const hash = await baseLegada()
    const mesma = parcela(3)
    montar({
      hashes: [hash, `${hash}#2`, `${hash}#3`],
      transacoes: [
        { hash, date: data, installment: parcela(2).installment },
        { hash: `${hash}#2`, date: data, installment: mesma.installment },
        { hash: `${hash}#3`, date: data, installment: mesma.installment },
      ],
    })
    const doc = documento({ transactions: [mesma, mesma, mesma], declaredTotal: 1500 })
    expect(await salvarDocumento(doc, FATURA, BYTES, 'sobreposta.pdf', []))
      .toMatchObject({ status: 'salvo', inseridas: 1, jaExistiam: 2 })
    expect(falso.rpcChamadas[0].parametros.p_transacoes).toEqual([
      expect.objectContaining({ hash: `${hash}#2` }),
      expect.objectContaining({ hash: `${hash}#3` }),
      expect.objectContaining({ hash: expect.not.stringMatching(new RegExp(hash)) }),
    ])

    expect(await salvarDocumento(doc, FATURA, bytes('mesmo conteúdo'), 'reexportada.pdf', []))
      .toMatchObject({ status: 'documento-duplicado' })
    const reexportada = { ...doc, forward: { ...doc.forward, totalOpenBalance: 100 } }
    expect(await salvarDocumento(reexportada, FATURA, bytes('conteúdo sobreposto'), 'reexportada.pdf', []))
      .toMatchObject({ status: 'salvo', inseridas: 0, jaExistiam: 3 })
  })

  it('grava uma parcela diferente mesmo quando os outros dados batem com o legado', async () => {
    const hash = await baseLegada()
    montar({ hashes: [hash], transacoes: [{ hash, date: data, installment: parcela(3).installment }] })
    const doc = documento({ transactions: [parcela(4)] })
    expect(await salvarDocumento(doc, FATURA, BYTES, 'fatura-seguinte.pdf', []))
      .toMatchObject({ status: 'salvo', inseridas: 1, jaExistiam: 0 })
    expect(falso.gravadasEm('transactions')[0].installment).toEqual({ current: 4, total: 4 })
  })

  it('cancela a importação se a leitura da identidade das parcelas vier truncada', async () => {
    const hash = await baseLegada()
    montar({ transacoes: [{ hash, date: data, installment: parcela(3).installment }], truncarEm: 0 })
    await expect(salvarDocumento(documento({ transactions: [parcela(3)] }), FATURA, BYTES, 'f.pdf', []))
      .rejects.toThrow(/incomplet/i)
    expect(falso.rpcChamadas).toHaveLength(0)
  })

  it('cancela a importação se a identidade de uma parcela do histórico vier deformada', async () => {
    const hash = await baseLegada()
    montar({ transacoes: [{ hash, date: data, installment: { current: '3', total: 4 } }] })
    await expect(salvarDocumento(documento({ transactions: [parcela(3)] }), FATURA, BYTES, 'f.pdf', []))
      .rejects.toThrow(/incomplet/i)
    expect(falso.rpcChamadas).toHaveLength(0)
  })
})

describe('categorização na gravação', () => {
  /** O padrão é comparado com `includes` SENSÍVEL A CAIXA contra o merchant
   *  normalizado, que é maiúsculo — daí os padrões em maiúsculas. Asseverar
   *  o slug exato, e não só "algum slug": `categoriaDe` devolve `'outros'`
   *  quando nada casa, e `'outros'` também passaria num `toBeTruthy`. */
  it('aplica as regras globais', async () => {
    montar()
    await salvarDocumento(
      documento({ transactions: [tx('2026-06-10', 'FARMACIA SAO JOAO', 4500)], declaredTotal: 4500 }),
      FATURA,
      BYTES,
      'f.pdf',
      [],
    )
    expect(falso.gravadasEm('transactions')[0].category_slug).toBe('farmacia')
  })

  it('a regra do usuário vence a global sobre a MESMA descrição', async () => {
    montar()
    const minha: Regra[] = [
      { padrao: 'FARMACIA', tipo: 'contains', categoria: 'inventada', prioridade: 100000 },
    ]
    await salvarDocumento(
      documento({ transactions: [tx('2026-06-10', 'FARMACIA SAO JOAO', 4500)], declaredTotal: 4500 }),
      FATURA,
      BYTES,
      'f.pdf',
      minha,
    )
    expect(falso.gravadasEm('transactions')[0].category_slug).toBe('inventada')
  })

  it('sem regra do usuário, a mesma descrição volta para a global', async () => {
    montar()
    await salvarDocumento(
      documento({ transactions: [tx('2026-06-10', 'FARMACIA SAO JOAO', 4500)], declaredTotal: 4500 }),
      FATURA,
      BYTES,
      'f.pdf',
      [],
    )
    expect(falso.gravadasEm('transactions')[0].category_slug).toBe('farmacia')
  })
})

describe('vínculo — o que não conta como gasto', () => {
  it('pagamento de fatura é gravado como card_payment, não despesa', async () => {
    montar()
    const extrato = documento({
      transactions: [tx('2026-06-20', 'Pagamento de fatura', 15000, 'pagamento')],
      declaredTotal: null,
      declaredIncome: 0,
      declaredExpense: 15000,
      account: {
        bank: 'bradesco',
        type: 'checking',
        last4: null,
        agency: '1234',
        number: '56789',
        holderName: 'CIELIO QUEIROZ DE SOUZA',
      },
    })
    await salvarDocumento(extrato, EXTRATO, BYTES, 'e.pdf', [])

    expect(falso.gravadasEm('transactions')[0].kind).toBe('card_payment')
  })

  it('entrada vira income e sai com direction in', async () => {
    montar()
    const extrato = documento({
      transactions: [tx('2026-06-05', 'Pix recebido', -20000, 'entrada')],
      declaredTotal: null,
      declaredIncome: 20000,
    })
    await salvarDocumento(extrato, EXTRATO, BYTES, 'e.pdf', [])

    const linha = falso.gravadasEm('transactions')[0]
    expect(linha.kind).toBe('income')
    expect(linha.direction).toBe('in')
  })
})

describe('minimização de dado', () => {
  /** `raw` guardava a linha crua do extrato em toda transação e não era
   *  lida por nenhum código do app: texto livre do banco sem consumidor. */
  it('não grava a linha crua do PDF', async () => {
    montar()
    await salvarDocumento(documento(), FATURA, BYTES, 'f.pdf', [])
    for (const linha of falso.gravadasEm('transactions')) {
      expect(linha).not.toHaveProperty('raw')
    }
  })

  /** `holder_name` guardava o nome completo do titular e também nunca era
   *  lido de volta — o vínculo usa o valor em memória, vindo do parse. */
  it('não grava o nome do titular na conta', async () => {
    montar()
    await salvarDocumento(documento(), FATURA, BYTES, 'f.pdf', [])
    for (const linha of falso.gravadasEm('accounts')) {
      expect(linha).not.toHaveProperty('holder_name')
    }
  })

  it('mas segue gravando a descrição, que é o que permite auditar', async () => {
    montar()
    await salvarDocumento(documento(), FATURA, BYTES, 'f.pdf', [])
    expect(falso.gravadasEm('transactions')[0].description).toBe('PADARIA DO ZE')
  })
})

describe('conta bancária', () => {
  it('reaproveita a conta existente em vez de criar outra', async () => {
    montar({
      contas: [{ id: 'acc-ja-existe', bank: 'nubank', type: 'credit_card', last4: '1234', number: null }],
    })
    await salvarDocumento(documento(), FATURA, BYTES, 'f.pdf', [])

    expect(falso.gravadasEm('accounts')).toHaveLength(0)
    expect(falso.gravadasEm('transactions')[0].account_id).toBe('acc-ja-existe')
  })

  it('não manda user_id: quem preenche é o default do banco a partir do JWT', async () => {
    montar()
    await salvarDocumento(documento(), FATURA, BYTES, 'f.pdf', [])
    for (const tabela of ['accounts', 'documents', 'transactions']) {
      for (const linha of falso.gravadasEm(tabela)) {
        expect(linha).not.toHaveProperty('user_id')
      }
    }
  })
})

describe('erro do banco', () => {
  it('falha alto quando o insert das transações erra', async () => {
    montar({ erro: { tabela: 'transactions', op: 'insert', message: 'violação de RLS' } })
    await expect(salvarDocumento(documento(), FATURA, BYTES, 'f.pdf', [])).rejects.toThrow(
      /RLS/,
    )
  })
})
