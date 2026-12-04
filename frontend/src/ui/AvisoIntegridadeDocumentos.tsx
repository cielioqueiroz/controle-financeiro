import { useId } from 'react'
import type { DocumentoSalvo } from '../aplicacao/consultas/documentos'
import { temaDoBanco } from '../domain/banks'
import { dataLongaDe } from '../domain/normalize/data'
import { diferencaDaContagemOriginal } from '../domain/validate/conferencia-salva'
import { useT } from '../i18n/IdiomaProvider'

type Props = {
  documentos: DocumentoSalvo[]
  contagem: ReadonlyMap<string, { qtd: number }>
  onVerDocumento: (id: string) => void
}

export function AvisoIntegridadeDocumentos({ documentos, contagem, onVerDocumento }: Props) {
  const { t } = useT()
  const titulo = useId()
  const paraRevisar = documentos.filter((doc) =>
    diferencaDaContagemOriginal(doc.conferencia, contagem.get(doc.id)?.qtd ?? 0) > 0)
  if (paraRevisar.length === 0) return null

  return (
    <section aria-labelledby={titulo} className="mx-4 mt-4 rounded-xl border border-borda border-s-2 border-s-ressalva bg-afundado px-3 py-3 sm:mx-6">
      <h3 id={titulo} className="font-display text-base font-semibold text-ressalva">{t('docs.revisaoHistorico')}</h3>
      <p className="mt-1 text-sm text-tinta-fraca">{t('docs.revisaoHistoricoAjuda')}</p>
      <ul className="mt-2 divide-y divide-borda">
        {paraRevisar.map((doc) => {
          const tipo = t(doc.doc_type === 'fatura' ? 'doc.fatura' : 'doc.extrato')
          const data = doc.period_end && dataLongaDe(new Date(`${doc.period_end}T12:00:00`))
          return (
            <li key={doc.id}>
              <button type="button" className="min-h-11 rounded-md py-1 text-start text-sm font-medium text-marca underline underline-offset-4 [overflow-wrap:anywhere]"
                onClick={() => onVerDocumento(doc.id)}>
                {[tipo, temaDoBanco(doc.bank).nome, data, doc.filename].filter(Boolean).join(' · ')}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
