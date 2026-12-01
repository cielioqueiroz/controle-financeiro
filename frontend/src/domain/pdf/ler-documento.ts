import { pareceDigitalizado } from './extract'
import { buildLines } from './lines'
import { lerBytes, loadTextItems, PdfDigitalizadoError } from './load'
import { parse } from '../parsers'

export async function lerDocumentoPdf(arquivo: File) {
  const bytes = await lerBytes(arquivo)
  const itens = await loadTextItems(bytes)
  if (pareceDigitalizado(itens)) throw new PdfDigitalizadoError()
  return { bytes, ...parse(buildLines(itens)) }
}
