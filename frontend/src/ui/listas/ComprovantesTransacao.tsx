import { Link, type To } from 'react-router-dom'
import type { TransacaoSalva } from '../../aplicacao/consultas/historico'
import { useDados } from '../../dados/DadosProvider'
import { temaDoBanco } from '../../domain/banks'
import { dataLongaDe } from '../../domain/normalize/data'
import { provasDaTransacao } from '../../domain/provas-documentos'
import { useT } from '../../i18n/IdiomaProvider'
import { LogoBanco } from '../LogoBanco'

type Props = {
  transacao: TransacaoSalva
  enderecoDocumento: (id: string) => To
}

export function ComprovantesTransacao({ transacao, enderecoDocumento }: Props) {
  const { t } = useT()
  const { docsSaldo } = useDados()
  const { document_id: primaria } = transacao
  const comprovantes = [primaria, ...provasDaTransacao(transacao).filter((id) => id !== primaria).sort()]
  const documentos = new Map(docsSaldo.map((doc) => [doc.id, doc]))

  return (
    <div className="border-t border-borda px-4 py-4 sm:px-5">
      <h3 className="mb-3 text-sm font-semibold text-tinta">{t('lancamentos.comprovantes')}</h3>
      <ul className="grid gap-2 sm:grid-cols-2">
        {comprovantes.map((id, i) => {
          const doc = documentos.get(id)
          const tipo = doc?.doc_type === 'fatura' ? t('doc.fatura') : doc?.doc_type === 'extrato' ? t('doc.extrato') : null
          const titulo = doc && tipo ? `${tipo} · ${temaDoBanco(doc.bank).nome}` : t('lancamentos.comprovanteN', { n: i + 1 })
          const data = doc?.period_end ? dataLongaDe(new Date(`${doc.period_end}T12:00:00`)) : null

          return (
            <li key={id} className="min-w-0">
              <Link
                to={enderecoDocumento(id)}
                className="flex h-full min-h-11 items-center gap-3 rounded-lg border border-borda bg-afundado p-3 hover:border-marca"
              >
                {doc && <LogoBanco bank={doc.bank} tamanho="sm" />}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-marca underline decoration-marca/40 underline-offset-4">{titulo}</span>
                  <span className="mt-1 block text-xs text-tinta-fraca [overflow-wrap:anywhere]">
                    {doc?.filename || data || t('lancamentos.dadosComprovanteIndisponiveis')}
                  </span>
                </span>
                <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0 text-marca" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="m6 4 4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
