export type ProvasDeTransacao = {
  document_id: string
  document_ids?: string[]
}

export function provasDaTransacao(transacao: ProvasDeTransacao): string[] {
  return transacao.document_ids ?? [transacao.document_id]
}

export function impactoDeApagarDocumento(transacoes: ProvasDeTransacao[], documentoId: string) {
  let apagadas = 0
  let mantidas = 0
  for (const transacao of transacoes) {
    const provas = provasDaTransacao(transacao)
    if (!provas.includes(documentoId)) continue
    if (provas.some((id) => id !== documentoId)) mantidas += 1
    else apagadas += 1
  }
  return { apagadas, mantidas }
}
