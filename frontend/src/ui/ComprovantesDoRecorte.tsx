import { Link } from 'react-router-dom'
import { useT } from '../i18n/IdiomaProvider'
import { temaDoBanco } from '../domain/banks'

type Documento = { id: string; bank: string; period_end: string | null; filename?: string | null }

export function ComprovantesDoRecorte({ documentos }: { documentos: Documento[] }) {
  const { t } = useT()
  if (!documentos.length) return null
  return (
    <details className="mt-3 rounded-lg border border-borda px-3">
      <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-medium">{t('leituras.comprovantes')}</summary>
      <ul className="mb-2 divide-y divide-borda">
        {documentos.map((doc) => {
          const busca = new URLSearchParams({ documento: doc.id })
          if (doc.period_end) busca.set('competencia', doc.period_end.slice(0, 7))
          return (
            <li key={doc.id}>
              <Link className="inline-flex min-h-11 items-center break-all text-sm text-marca hover:underline" to={`/faturas?${busca}`}>
                {doc.filename ?? `${temaDoBanco(doc.bank).nome} · ${doc.period_end ?? t('leituras.semData')}`}
              </Link>
            </li>
          )
        })}
      </ul>
    </details>
  )
}
