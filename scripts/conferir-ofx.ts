import { open } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { conferirParOfx } from '../frontend/src/domain/parsers/conferir-ofx'
import { parse } from '../frontend/src/domain/parsers'
import { ExtratoOfxError, lerExtratoOfx, lerExtratoOfxDoBBEmEnsaio, MAX_OFX_BYTES } from '../frontend/src/domain/parsers/ofx'
import { buildLines } from '../frontend/src/domain/pdf/lines'
import { extractFromDocument } from '../frontend/src/domain/pdf/extract'
import { MAX_PDF_BYTES, pareceMesmoPdf } from '../frontend/src/domain/pdf/load'

const require = createRequire(import.meta.url)

const mensagens = {
  'fora-do-piloto': 'O piloto compara extratos de conta corrente do Bradesco.',
  'conta-diferente': 'A agência e a conta precisam identificar a mesma conta nos dois arquivos.',
  'periodo-pdf-incompleto': 'O PDF precisa declarar um período que cubra as transações.',
  'periodo-ofx-incompleto': 'O período do OFX precisa cobrir as transações.',
  'pdf-sem-conferencia': 'O PDF precisa conferir pelos totais de entradas e saídas ou pelos saldos declarados.',
  'sem-sobreposicao': 'Os arquivos abrangem períodos distintos.',
  'sem-transacoes': 'O recorte comum está sem transações para comparar.',
  'transacoes-divergem': 'As transações do recorte comum divergem.',
  'saldos-divergem': 'As transações do recorte comum são equivalentes.',
  equivalente: 'As transações do recorte comum são equivalentes.',
} satisfies Record<ReturnType<typeof conferirParOfx>['status'], string>

const mensagensSaldo = {
  confere: 'Os saldos finais da mesma data coincidem.',
  diverge: 'Os saldos finais da mesma data divergem.',
  'sem-gabarito': 'A conferência do saldo final exige os dois saldos na mesma data.',
}

async function lerArquivo(caminho: string, limite: number): Promise<ArrayBuffer> {
  const arquivo = await open(caminho, 'r')
  try {
    const info = await arquivo.stat()
    if (!info.isFile() || info.size === 0 || info.size > limite) throw new Error('Arquivo fora do limite')
    // Limita a leitura mesmo se o arquivo crescer entre a consulta e a leitura.
    const bytes = new ArrayBuffer(info.size + 1)
    const { bytesRead } = await arquivo.read(new Uint8Array(bytes), 0, bytes.byteLength, 0)
    if (bytesRead !== info.size) throw new Error('Leitura incompleta ou arquivo alterado')
    return bytes.slice(0, bytesRead)
  } finally {
    await arquivo.close()
  }
}

async function lerPdf(caminho: string) {
  const bytes = await lerArquivo(caminho, MAX_PDF_BYTES)
  if (!pareceMesmoPdf(bytes)) throw new Error('PDF inválido')
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const pastaPdfjs = dirname(require.resolve('pdfjs-dist/package.json'))
  const leitura = pdfjs.getDocument({
    data: new Uint8Array(bytes), useSystemFonts: false, useWasm: false, verbosity: 0,
    standardFontDataUrl: join(pastaPdfjs, 'standard_fonts').replaceAll('\\', '/') + '/',
  })
  try {
    const { OPS } = pdfjs
    const itens = await extractFromDocument(await leitura.promise, {
      setFillRGBColor: OPS.setFillRGBColor, setTextMatrix: OPS.setTextMatrix, showText: OPS.showText,
    })
    return parse(buildLines(itens)).result
  } finally {
    await leitura.destroy()
  }
}

async function main(args: string[]): Promise<number> {
  const ensaioBB = args[0] === '--ensaio-bb'
  const arquivos = ensaioBB ? args.slice(1) : args
  if (arquivos.length !== 2) {
    console.error('Uso: npm run --silent conferir:ofx -- [--ensaio-bb] <extrato.pdf> <extrato.ofx>')
    return 2
  }
  const [caminhoPdf, caminhoOfx] = arquivos
  if (ensaioBB) console.log('Ensaio local do Banco do Brasil. O aplicativo aceita OFX do Bradesco.')

  let pdf
  try {
    pdf = await lerPdf(caminhoPdf)
  } catch {
    console.error('Falha ao ler o PDF. Use um extrato legível de até 25 MB.')
    return 1
  }
  let ofx
  try {
    const lerOfx = ensaioBB ? lerExtratoOfxDoBBEmEnsaio : lerExtratoOfx
    ofx = lerOfx(await lerArquivo(caminhoOfx, MAX_OFX_BYTES)).result
  } catch (erro) {
    console.error(erro instanceof ExtratoOfxError && erro.motivo === 'naoSuportado'
      ? 'Este OFX está fora do perfil selecionado.'
      : 'Falha ao ler o OFX. Use um extrato válido de até 5 MB.')
    return 1
  }

  const resultado = conferirParOfx(pdf, ofx, ensaioBB ? 'bb' : 'bradesco')
  console.log(ensaioBB && resultado.status === 'fora-do-piloto'
    ? 'O ensaio exige extratos de conta corrente do Banco do Brasil.'
    : mensagens[resultado.status])
  if ('recorte' in resultado) {
    console.log(resultado.recorte === 'integral' ? 'Recorte: período integral dos dois extratos.'
      : 'Recorte: somente a sobreposição dos períodos.')
    console.log(`Contagens no recorte: PDF ${resultado.pdf}, OFX ${resultado.ofx}, coincidentes ${resultado.coincidentes}.`)
    console.log(mensagensSaldo[resultado.saldoFinal])
  }
  return resultado.status === 'equivalente' && resultado.recorte === 'integral' ? 0 : 1
}

process.exitCode = await main(process.argv.slice(2))
