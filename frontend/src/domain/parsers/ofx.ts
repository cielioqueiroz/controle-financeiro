import { isoLocal } from '../normalize/date'
import { normalizeMerchant } from '../normalize/merchant'
import type { DocKind } from '../pdf/detect'
import type { ParseResult, RawTransaction } from './types'

export const MAX_OFX_BYTES = 5 * 1024 * 1024

type MotivoOfx = 'invalido' | 'naoSuportado' | 'grande'

export class ExtratoOfxError extends Error {
  readonly motivo: MotivoOfx

  constructor(motivo: MotivoOfx, detalhe: string) {
    super(detalhe)
    this.name = 'ExtratoOfxError'
    this.motivo = motivo
  }
}

function invalido(detalhe: string): never {
  throw new ExtratoOfxError('invalido', detalhe)
}

function naoSuportado(detalhe: string): never {
  throw new ExtratoOfxError('naoSuportado', detalhe)
}

type NoOfx = {
  tag: string
  texto: string
  filhos: NoOfx[]
}

// OFX 1.x permite omitir o fechamento de um campo, mas não de um agregado.
const AGREGADOS = new Set([
  'OFX', 'SIGNONMSGSRSV1', 'SONRS', 'STATUS', 'FI',
  'BANKMSGSRSV1', 'STMTTRNRS', 'STMTRS', 'BANKACCTFROM', 'BANKTRANLIST',
  'STMTTRN', 'LEDGERBAL', 'AVAILBAL', 'CURRENCY', 'ORIGCURRENCY',
])

function lerTexto(bytes: ArrayBuffer): { corpo: string; sgml: boolean } {
  if (bytes.byteLength > MAX_OFX_BYTES) throw new ExtratoOfxError('grande', 'OFX excede 5 MB')
  const amostra = new TextDecoder('windows-1252').decode(bytes.slice(0, 4096))
  const prefixo = amostra.split(/<OFX>/i, 1)[0]
  const sgml = /^OFXHEADER\s*:\s*100\s*$/mi.test(prefixo)
  const charset = /^CHARSET[ \t]*:[ \t]*(\S+)[ \t]*$/mi.exec(prefixo)?.[1].toUpperCase()
  const encoding = /^ENCODING[ \t]*:[ \t]*(\S+)[ \t]*$/mi.exec(prefixo)?.[1].toUpperCase()
  if (sgml && charset && !['1252', 'ISO-8859-1', 'NONE', 'UTF-8'].includes(charset)) {
    return naoSuportado('Codificação fora do piloto OFX')
  }
  let texto: string
  try {
    const windows = sgml && (charset === '1252' || charset === 'ISO-8859-1'
      || ((!charset || charset === 'NONE') && encoding === 'USASCII'))
    texto = new TextDecoder(windows ? 'windows-1252' : 'utf-8', { fatal: true }).decode(bytes)
  } catch {
    return invalido('Codificação OFX inválida')
  }
  texto = texto.trim()
  const inicio = texto.search(/<OFX>/i)
  if (inicio < 0 || inicio > 4096 || texto.includes(String.fromCharCode(0))) return invalido('Cabeçalho OFX ausente')
  const cabecalho = texto.slice(0, inicio).trim()
  if (sgml) {
    if (!/^DATA\s*:\s*OFXSGML\s*$/mi.test(cabecalho) || !/^VERSION\s*:\s*1\d{2}\s*$/mi.test(cabecalho)
      || /^SECURITY\s*:\s*(?!NONE\s*$)\S+/mi.test(cabecalho)
      || cabecalho.split(/\r?\n/).some((linha) => linha.trim() && !/^[A-Z]+:[^<>]*$/i.test(linha))) {
      return naoSuportado('Cabeçalho SGML fora do piloto')
    }
  } else if (!/^(?:<\?xml\s+[^<>]*\?>\s*)?(?:<\?OFX\s+OFXHEADER="200"\s+VERSION="2\d\d"[^<>]*\?>\s*)?$/i.test(cabecalho)) {
    return naoSuportado('Cabeçalho XML fora do piloto')
  }
  return { corpo: texto.slice(inicio), sgml }
}

function lerArvore(corpo: string, sgml: boolean): NoOfx {
  const raiz: NoOfx = { tag: '', texto: '', filhos: [] }
  const pilha = [raiz]
  const tags = /<(\/?)([a-z][a-z0-9]*)>/gi
  let posicao = 0
  let contagem = 0
  for (const tag of corpo.matchAll(tags)) {
    const fechamento = tag[1] === '/'
    const nome = tag[2].toUpperCase()
    if (!sgml && nome !== tag[2]) return invalido('Tag XML OFX inválida')
    const anterior = corpo.slice(posicao, tag.index).trim()
    let atual = pilha[pilha.length - 1]
    if (anterior.includes('<') || (anterior && (!atual.tag || AGREGADOS.has(atual.tag) || atual.filhos.length > 0))) {
      return invalido('Trecho OFX malformado')
    }
    atual.texto = anterior
    posicao = tag.index + tag[0].length
    if (sgml && atual.tag && !AGREGADOS.has(atual.tag) && !(fechamento && atual.tag === nome)) {
      pilha.pop()
      atual = pilha[pilha.length - 1]
    }
    if (fechamento) {
      if (atual.tag !== nome) return invalido('Fechamento OFX inválido')
      pilha.pop()
    } else {
      if (atual.texto || (atual.tag && !AGREGADOS.has(atual.tag))
        || pilha.length > 16 || ++contagem > 110_000) return invalido('Estrutura OFX inválida')
      const novo: NoOfx = { tag: nome, texto: '', filhos: [] }
      atual.filhos.push(novo)
      pilha.push(novo)
    }
  }
  if (corpo.slice(posicao).trim() || pilha.length !== 1 || raiz.filhos.length !== 1 || raiz.filhos[0].tag !== 'OFX') {
    return invalido('Documento OFX incompleto')
  }
  return raiz.filhos[0]
}

function filho(pai: NoOfx, tag: string, obrigatorio: true): NoOfx
function filho(pai: NoOfx, tag: string, obrigatorio?: false): NoOfx | undefined
function filho(pai: NoOfx, tag: string, obrigatorio = false): NoOfx | undefined {
  const filhos = pai.filhos.filter((no) => no.tag === tag)
  if (filhos.length > 1 || (obrigatorio && filhos.length !== 1)) return invalido('Campo OFX ausente ou repetido')
  return filhos[0]
}

function campo(no: NoOfx): string {
  if (no.filhos.length > 0 || !no.texto) return invalido('Campo OFX inválido')
  return no.texto
}

function aceitaveis(no: NoOfx, tags: readonly string[]): void {
  if (no.filhos.some(({ tag }) => !tags.includes(tag))) naoSuportado('Campo OFX fora do piloto')
}

function conferirStatus(no: NoOfx): void {
  const status = filho(no, 'STATUS')
  if (status && (campo(filho(status, 'CODE', true)) !== '0'
    || filho(status, 'SEVERITY')?.texto.toUpperCase() === 'ERROR')) naoSuportado('Resposta OFX sem sucesso')
}

function textoDaDescricao(texto: string): string {
  return texto.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entidade, valor: string) => {
    if (valor.startsWith('#')) {
      const hex = valor[1]?.toLowerCase() === 'x'
      const ponto = Number.parseInt(valor.slice(hex ? 2 : 1), hex ? 16 : 10)
      if (ponto > 0x10ffff || ponto < 32 || (ponto >= 0xd800 && ponto <= 0xdfff)) return invalido('Entidade OFX inválida')
      return String.fromCodePoint(ponto)
    }
    const nomes: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
    return nomes[valor.toLowerCase()] ?? entidade
  }).replace(/\s+/g, ' ').trim()
}

function centavos(valor: string): number {
  const partes = /^([+-]?)(\d+)(?:[.,](\d{1,2}))?$/.exec(valor)
  if (!partes) return invalido('Valor OFX inválido')
  const cents = Number(partes[2] + (partes[3] ?? '').padEnd(2, '0'))
  if (!Number.isSafeInteger(cents)) return invalido('Valor OFX fora do intervalo seguro')
  return partes[1] === '-' ? -cents : cents
}

function dataOfx(valor: string): { dia: Date; instante: string } {
  const partes = /^(\d{4})(\d{2})(\d{2})(?:([01]\d|2[0-3])([0-5]\d)([0-5]\d)(?:\.(\d{1,3}))?(?:\[[+-]?\d{1,2}(?:\.\d{1,3})?(?::[A-Z]{1,8})?\])?)?$/i.exec(valor)
  if (!partes) return invalido('Data OFX inválida')
  const [, ano, mes, dia, hora = '00', minuto = '00', segundo = '00', frac = ''] = partes
  const local = new Date(Number(ano), Number(mes) - 1, Number(dia))
  if (isoLocal(local) !== [ano, mes, dia].join('-')) return invalido('Dia OFX inválido')
  // DTPOSTED comprova o dia tal como escrito no arquivo. O fuso do
  // dispositivo nunca desloca uma transação para o dia vizinho.
  return { dia: local, instante: [ano, mes, dia, hora, minuto, segundo, frac.padEnd(3, '0')].join('') }
}

function transacao(no: NoOfx, ids: Set<string>, inicio: string, fim: string): { item: RawTransaction; instante: string } {
  aceitaveis(no, ['TRNTYPE', 'DTPOSTED', 'DTUSER', 'DTAVAIL', 'TRNAMT', 'FITID', 'CHECKNUM', 'REFNUM', 'SIC', 'PAYEEID', 'NAME', 'MEMO'])
  const tipo = campo(filho(no, 'TRNTYPE', true))
  const { dia, instante } = dataOfx(campo(filho(no, 'DTPOSTED', true)))
  if (instante < inicio || instante >= fim) return invalido('Transação fora do período OFX')
  const valor = centavos(campo(filho(no, 'TRNAMT', true)))
  const id = campo(filho(no, 'FITID', true))
  if (ids.has(id)) return invalido('Identificador de transação OFX repetido')
  ids.add(id)
  const nome = textoDaDescricao(filho(no, 'NAME')?.texto ?? '')
  const memo = textoDaDescricao(filho(no, 'MEMO')?.texto ?? '')
  const description = nome && memo && normalizeMerchant(nome) !== normalizeMerchant(memo) ? [nome, memo].join(' ') : memo || nome
  if (!normalizeMerchant(description)) return invalido('Transação OFX sem descrição')
  const amountCents = valor === 0 ? 0 : -valor
  const kind = amountCents < 0 ? 'entrada'
    : /GASTOS CARTAO DE CREDITO/i.test(normalizeMerchant(description)) ? 'pagamento'
      : /^(?:FEE|SRVCHG)$/.test(tipo) ? 'encargo' : 'compra'
  return {
    item: { date: dia, amountCents, description, kind, raw: description, installment: null, card: null, fx: null },
    instante,
  }
}

type BancoDoExtratoOfx = 'bradesco' | 'bb'

const perfilDoExtrato = {
  bradesco: { codigo: /^0*237$/, agencia: /^\d{1,8}$/ },
  bb: { codigo: /^0*1$/, agencia: /^\d{1,8}-\d$/ },
} satisfies Record<BancoDoExtratoOfx, { codigo: RegExp; agencia: RegExp }>

export function lerExtratoOfx(bytes: ArrayBuffer) {
  return lerExtratoDoBanco(bytes, 'bradesco')
}

/** Uso no ensaio local. A importação do aplicativo abre somente o perfil comprovado. */
export function lerExtratoOfxDoBBEmEnsaio(bytes: ArrayBuffer) {
  return lerExtratoDoBanco(bytes, 'bb')
}

function lerExtratoDoBanco(bytes: ArrayBuffer, bank: BancoDoExtratoOfx): { kind: DocKind; result: ParseResult } {
  const perfil = perfilDoExtrato[bank]
  const { corpo, sgml } = lerTexto(bytes)
  const raiz = lerArvore(corpo, sgml)
  aceitaveis(raiz, ['SIGNONMSGSRSV1', 'BANKMSGSRSV1'])
  const login = filho(raiz, 'SIGNONMSGSRSV1')
  if (login) conferirStatus(filho(login, 'SONRS', true))
  const mensagens = filho(raiz, 'BANKMSGSRSV1', true)
  if (mensagens.filhos.length !== 1) return naoSuportado('OFX com mais de uma resposta')
  const resposta = filho(mensagens, 'STMTTRNRS', true)
  conferirStatus(resposta)
  const extrato = filho(resposta, 'STMTRS', true)
  aceitaveis(extrato, ['CURDEF', 'BANKACCTFROM', 'BANKTRANLIST', 'LEDGERBAL', 'AVAILBAL'])
  if (campo(filho(extrato, 'CURDEF', true)) !== 'BRL') return naoSuportado('Moeda fora do piloto OFX')
  const conta = filho(extrato, 'BANKACCTFROM', true)
  if (!perfil.codigo.test(campo(filho(conta, 'BANKID', true)))
    || campo(filho(conta, 'ACCTTYPE', true)) !== 'CHECKING') return naoSuportado('Banco ou conta fora do piloto OFX')
  const agency = campo(filho(conta, 'BRANCHID', true))
  const number = campo(filho(conta, 'ACCTID', true))
  if (!perfil.agencia.test(agency) || !/^\d{1,16}-\d$/.test(number)) {
    return naoSuportado('OFX sem agência e conta com dígito explícitos')
  }
  const lista = filho(extrato, 'BANKTRANLIST', true)
  aceitaveis(lista, ['DTSTART', 'DTEND', 'STMTTRN'])
  const inicio = dataOfx(campo(filho(lista, 'DTSTART', true)))
  const fim = dataOfx(campo(filho(lista, 'DTEND', true)))
  if (inicio.instante >= fim.instante) return invalido('Período OFX invertido')
  const ids = new Set<string>()
  const movimentos = lista.filhos.filter(({ tag }) => tag === 'STMTTRN')
    .map((no) => transacao(no, ids, inicio.instante, fim.instante))
  const transactions = movimentos.map(({ item }) => item)
  if (!Number.isSafeInteger(transactions.reduce((soma, tx) => soma + Math.abs(tx.amountCents), 0))) {
    return invalido('Soma do OFX fora do intervalo seguro')
  }
  const ultimoDia = new Date(fim.dia)
  if (fim.instante.slice(8) === '000000000') ultimoDia.setDate(ultimoDia.getDate() - 1)
  const saldo = filho(extrato, 'LEDGERBAL')
  const dataSaldo = saldo && dataOfx(campo(filho(saldo, 'DTASOF', true)))
  const valorSaldo = saldo && centavos(campo(filho(saldo, 'BALAMT', true)))
  const dataSaldoConfere = dataSaldo && dataSaldo.instante <= fim.instante
    && (isoLocal(dataSaldo.dia) === isoLocal(ultimoDia) || dataSaldo.instante === fim.instante)
    && movimentos.every(({ instante }) => instante <= dataSaldo.instante)
  return {
    kind: { bank, docType: 'extrato' },
    result: {
      formato: 'ofx', transactions, declaredTotal: null, declaredIncome: null, declaredExpense: null,
      period: { start: inicio.dia, end: ultimoDia },
      // Data de busca não comprova cobertura integral nem saldo inicial.
      declaredCoverage: null, declaredOpeningBalance: null,
      balance: dataSaldoConfere && valorSaldo != null ? { initial: null, final: valorSaldo } : null,
      account: { bank, type: 'checking', last4: null, agency, number, holderName: null },
      forward: { nextCloseDate: null, nextInvoiceBalance: null, totalOpenBalance: null, futureInstallmentsTotal: null },
    },
  }
}
