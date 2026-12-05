import { useMemo, useState, type Ref } from 'react'
import { coberturaDocumentos, type DocParaCobertura, type EstadoCobertura, type LinhaCobertura } from '../domain/cobertura'
import { isoLocal } from '../domain/agrupar'
import { temaDoBanco } from '../domain/banks'
import { mesAbrev } from '../domain/normalize/data'
import { useT } from '../i18n/IdiomaProvider'
import { conferirSaldosEntreExtratos, type TxDoCaixaSemanal, type ConferenciaDeSaldoDaConta } from '../domain/caixa-semanal'
import { ConferenciaEntreExtratos } from './ConferenciaEntreExtratos'
import { LogoBanco } from './LogoBanco'

type Props = {
  documentos: (DocParaCobertura & { filename?: string | null })[]
  transacoes?: TxDoCaixaSemanal[] | null
  competencia?: string | null
  conferenciasDaCompetencia?: ConferenciaDeSaldoDaConta[]
  conferenciaRef?: Ref<HTMLDetailsElement>
  onVerDocumento?: (id: string) => void
}

const COR_ESTADO: Record<EstadoCobertura, string> = {
  importado: 'bg-confere/10 text-confere',
  faltando: 'bg-ressalva/10 text-ressalva',
  'em-curso': 'bg-afundado text-tinta-fraca',
  antes: 'text-tinta-fraca',
}

function rotuloMes(competencia: string): string {
  const [ano, mes] = competencia.split('-').map(Number)
  return `${mesAbrev(new Date(ano, mes - 1, 1))}/${String(ano).slice(2)}`
}

/** O que falta importar: a grade fonte × competência dos últimos meses.
 *
 *  Aberta por padrão, ao contrário da conferência de vínculos logo abaixo:
 *  é a pergunta que a pessoa faz ao chegar aqui — "o que eu ainda não
 *  subi?" — e a resposta precisa estar à vista antes de ela confiar num
 *  número do Painel. */
export function CoberturaDocumentos({ documentos, transacoes = null, competencia, onVerDocumento, conferenciasDaCompetencia, conferenciaRef }: Props) {
  const { t } = useT()
  // O mês de hoje é lido UMA vez, na montagem: ler a data dentro da pintura
  // (mesmo num useMemo) é impuro, e o oxlint 1.90 recusa.
  const [mesAtual] = useState(() => isoLocal(new Date()).slice(0, 7))
  const cobertura = useMemo(() => coberturaDocumentos(documentos, mesAtual), [documentos, mesAtual])
  const conferencias = useMemo(
    () => conferenciasDaCompetencia ?? conferirSaldosEntreExtratos(transacoes, documentos, competencia ?? undefined),
    [transacoes, documentos, competencia, conferenciasDaCompetencia],
  )
  if (!cobertura) return null

  const resumo = cobertura.faltando === 0
    ? t('cobertura.nadaFalta', { n: cobertura.competencias.length })
    : t(cobertura.faltando === 1 ? 'cobertura.falta1' : 'cobertura.faltaN', { n: cobertura.faltando })
  const mesesAConferir = new Set(cobertura.linhas.flatMap((linha) => linha.celulas
    .filter((celula) => celula.dias === 'parcial' || celula.dias === 'nao-declarados')
    .map((celula) => celula.competencia))).size

  return (
    <details open className="border-b border-borda px-4 py-3 sm:px-6">
      <summary className="min-h-11 py-3 font-display text-lg text-tinta">{t('cobertura.titulo')}</summary>
      <p className="text-sm text-tinta-fraca">{resumo}</p>
      {mesesAConferir > 0 && (
        <p className="mt-1 text-sm text-ressalva">
          {t(mesesAConferir === 1 ? 'cobertura.periodoAConferir1' : 'cobertura.periodoAConferirN', { n: mesesAConferir })}
        </p>
      )}
      {cobertura.competencias.length > 2 && (
        <p className="mt-2 text-xs text-tinta-fraca sm:hidden">{t('cobertura.rolar')}</p>
      )}

      {/* Mantém a fonte à vista ao rolar as competências no celular. */}
      <div
        role="region"
        aria-label={t('cobertura.titulo')}
        tabIndex={0}
        className="relative isolate mt-3 min-w-0 overflow-x-auto rounded-xl border border-borda"
      >
        <table className="w-full border-separate border-spacing-0 text-xs">
          <thead className="bg-afundado">
            <tr>
              <th scope="col" className="sticky left-0 z-10 min-w-32 border-r border-borda bg-afundado px-2.5 py-2 text-left font-medium text-tinta-fraca sm:min-w-40">
                {t('cobertura.fonte')}
              </th>
              {cobertura.competencias.map((c) => (
                <th key={c} scope="col" className="tabular min-w-24 whitespace-nowrap px-1.5 py-2 text-center font-medium text-tinta-fraca">
                  {rotuloMes(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cobertura.linhas.map((linha) => (
              <tr key={`${linha.bank}|${linha.docType}|${linha.conta}`}>
                <th scope="row" className="sticky left-0 z-10 w-32 border-t border-r border-borda bg-cartao px-2.5 py-2 text-left font-medium text-tinta sm:w-40">
                  <span className="flex items-center gap-2">
                    <LogoBanco bank={linha.bank} tamanho="xs" />
                    <span>{rotuloDaLinha(linha, cobertura.linhas, t)}</span>
                  </span>
                </th>
                {linha.celulas.map((celula) => {
                  const rotulo = celula.dias ? t(`cobertura.grade.${celula.dias}`)
                    : celula.estado === 'antes' ? t('cobertura.grade.antes') : t(`cobertura.estado.${celula.estado}`)
                  const ressalva = celula.dias === 'parcial' || celula.dias === 'nao-declarados'
                  const cor = COR_ESTADO[ressalva ? 'faltando' : celula.estado]
                  return (
                    <td key={celula.competencia} className="border-t border-borda px-1.5 py-1.5 text-center">
                      <span className={`mx-auto flex min-h-9 w-20 items-center justify-center rounded-md px-1.5 py-1 font-medium leading-tight [overflow-wrap:normal] sm:w-24 ${cor}`}>
                        {rotulo}
                      </span>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConferenciaEntreExtratos contas={conferencias} onVerDocumento={onVerDocumento} painelRef={conferenciaRef}
        className="mt-3 border-t border-borda" />
    </details>
  )
}

function rotuloDaLinha(linha: LinhaCobertura, linhas: LinhaCobertura[], t: ReturnType<typeof useT>['t']) {
  const banco = temaDoBanco(linha.bank).nome
  const tipo = t(linha.docType === 'fatura' ? 'doc.fatura' : 'doc.extrato')
  const semelhantes = linhas.filter((l) => l.bank === linha.bank && l.docType === linha.docType)
  if (semelhantes.length === 1 && linha.conta) return `${banco} · ${tipo}`
  const identificadas = semelhantes.filter((l) => l.conta)
  const conta = linha.conta
    ? t('cobertura.conta', { n: identificadas.indexOf(linha) + 1 })
    : t('cobertura.contaDesconhecida')
  return `${banco} · ${tipo} · ${conta}`
}
