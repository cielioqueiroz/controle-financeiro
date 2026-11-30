import { useMemo, useState } from 'react'
import { coberturaDocumentos, type DocParaCobertura, type EstadoCobertura, type LinhaCobertura } from '../domain/cobertura'
import { isoLocal } from '../domain/agrupar'
import { temaDoBanco } from '../domain/banks'
import { dataLongaDe, mesAbrev } from '../domain/normalize/data'
import { useT } from '../i18n/IdiomaProvider'
import { useDinheiro } from '../dados/DiscretoProvider'
import { LogoBanco } from './LogoBanco'

type Props = { documentos: DocParaCobertura[]; onVerDocumento?: (id: string) => void }

/** Símbolo e cor de cada estado. O símbolo carrega o sentido sozinho — cor
 *  nunca é o único sinal — e o texto completo vai no leitor de tela. */
const MARCA: Record<EstadoCobertura, { simbolo: string; cor: string }> = {
  importado: { simbolo: '●', cor: 'var(--color-credito)' },
  faltando: { simbolo: '○', cor: 'var(--color-ressalva)' },
  // Reticências, e não um círculo pontilhado: a IBM Plex não tem o '◌', e
  // o substituto do sistema saía como um quadradinho.
  'em-curso': { simbolo: '…', cor: 'var(--color-tinta-tenue)' },
  antes: { simbolo: '·', cor: 'var(--color-tinta-tenue)' },
}

const ESTADOS: EstadoCobertura[] = ['importado', 'faltando', 'em-curso', 'antes']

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
export function CoberturaDocumentos({ documentos, onVerDocumento }: Props) {
  const { t } = useT()
  // O mês de hoje é lido UMA vez, na montagem: ler a data dentro da pintura
  // (mesmo num useMemo) é impuro, e o oxlint 1.90 recusa.
  const [mesAtual] = useState(() => isoLocal(new Date()).slice(0, 7))
  const cobertura = useMemo(() => coberturaDocumentos(documentos, mesAtual), [documentos, mesAtual])
  if (!cobertura) return null

  const resumo = cobertura.faltando === 0
    ? t('cobertura.nadaFalta', { n: cobertura.competencias.length })
    : t(cobertura.faltando === 1 ? 'cobertura.falta1' : 'cobertura.faltaN', { n: cobertura.faltando })

  return (
    <details open className="border-b border-carvao-800 px-6 py-3">
      <summary className="min-h-11 py-3 font-display text-lg text-tinta">{t('cobertura.titulo')}</summary>
      <p className="mb-4 text-sm text-tinta-fraca">{resumo}</p>

      {/* A grade rola dentro do cartão, nunca a página: doze meses não cabem
          em 375px, e encolher a coluna até caber tornaria o símbolo ilegível.
          O `relative` não é enfeite: o texto `sr-only` das células é
          absoluto, e sem um ancestral posicionado ele escapa do corte do
          overflow e alarga a PÁGINA. Região com foco e nome porque rola:
          sem `tabIndex`, quem usa teclado não alcança os meses de fora. */}
      <div
        role="region"
        aria-label={t('cobertura.titulo')}
        tabIndex={0}
        className="relative min-w-0 overflow-x-auto"
      >
        <table className="tabular text-xs">
          <thead>
            <tr>
              <th scope="col" className="sr-only">{t('cobertura.fonte')}</th>
              {cobertura.competencias.map((c) => (
                <th key={c} scope="col" className="whitespace-nowrap px-1.5 pb-2 text-center font-normal text-tinta-tenue">
                  {rotuloMes(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cobertura.linhas.map((linha) => (
              <tr key={`${linha.bank}|${linha.docType}|${linha.conta}`}>
                <th scope="row" className="whitespace-nowrap py-1 pr-3 text-left font-normal text-tinta-fraca">
                  <span className="flex items-center gap-2">
                    <LogoBanco bank={linha.bank} tamanho="xs" />
                    {rotuloDaLinha(linha, cobertura.linhas, t)}
                  </span>
                </th>
                {linha.celulas.map((celula) => {
                  const marca = celula.dias === 'parcial' ? '∼'
                    : celula.dias === 'nao-declarados' ? '?' : MARCA[celula.estado].simbolo
                  const dias = celula.dias && t(`cobertura.dias.${celula.dias}`)
                  return (
                    <td key={celula.competencia} className="px-1.5 py-1 text-center" title={dias || undefined}>
                      <span aria-hidden className="text-base leading-none" style={{ color: MARCA[celula.estado].cor }}>
                        {marca}
                      </span>
                      <span className="sr-only">{t(`cobertura.estado.${celula.estado}`)}{dias && ` · ${dias}`}</span>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-tinta-fraca">
        {ESTADOS.map((estado) => (
          <li key={estado} className="flex items-center gap-1.5">
            <span aria-hidden className="text-base leading-none" style={{ color: MARCA[estado].cor }}>{MARCA[estado].simbolo}</span>
            {t(`cobertura.estado.${estado}`)}
          </li>
        ))}
        <li className="flex items-center gap-1.5"><span aria-hidden>∼</span>{t('cobertura.dias.parcial')}</li>
        <li className="flex items-center gap-1.5"><span aria-hidden>?</span>{t('cobertura.dias.nao-declarados')}</li>
      </ul>

      {cobertura.linhas.some((linha) => linha.conferencias.length > 0) && (
        <ConferenciaEntreExtratos linhas={cobertura.linhas} onVerDocumento={onVerDocumento} />
      )}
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

function ConferenciaEntreExtratos({ linhas, onVerDocumento }: { linhas: LinhaCobertura[]; onVerDocumento?: Props['onVerDocumento'] }) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  return (
    <details className="mt-3 border-t border-carvao-800 text-sm">
      <summary className="min-h-11 py-3 font-medium text-tinta">{t('cobertura.conferenciaTitulo')}</summary>
      <p data-prova="conferencia-entre-extratos" className="mb-2 text-xs text-tinta-fraca">{t('cobertura.conferenciaDescricao')}</p>
      {linhas.filter((linha) => linha.conferencias.length > 0).map((linha) => (
        <div className="mt-3" key={`${linha.bank}|${linha.conta}`}>
          <p className="font-medium text-tinta">{rotuloDaLinha(linha, linhas, t)}</p>
          <ul className="divide-y divide-carvao-800">
            {linha.conferencias.map((c) => (
              <li key={c.data} className="py-2">
                <p className="text-tinta">
                  <time dateTime={c.data}>{dataLongaDe(new Date(`${c.data}T00:00:00`))}</time>
                  {' · '}
                  {c.diferencaCents === null ? t('cobertura.conferenciaSemSaldo')
                    : c.diferencaCents === 0 ? t('cobertura.conferenciaConfere')
                      : t('cobertura.conferenciaDiferenca', { valor: dinheiro(c.diferencaCents) })}
                </p>
                {c.fechamentoCents !== null && c.aberturaCents !== null && (
                  <p className="text-xs text-tinta-fraca">
                    {t('cobertura.conferenciaSaldos', { fechamento: dinheiro(c.fechamentoCents), abertura: dinheiro(c.aberturaCents) })}
                  </p>
                )}
                {onVerDocumento && (
                  <div className="flex flex-wrap gap-x-3">
                    {c.anteriorId && (
                      <button type="button" onClick={() => onVerDocumento(c.anteriorId!)} className="min-h-11 text-xs text-credito underline">
                        {t('cobertura.conferenciaAnterior')}
                      </button>
                    )}
                    {c.seguinteId && (
                      <button type="button" onClick={() => onVerDocumento(c.seguinteId!)} className="min-h-11 text-xs text-credito underline">
                        {t('cobertura.conferenciaSeguinte')}
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </details>
  )
}
