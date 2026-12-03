import type { ParseResult } from '../domain/parsers/types'
import { compararGabaritos, validar } from '../domain/validate/checksum'
import { linhasSuspeitas } from '../domain/validate/suspeitas'
import { useT } from '../i18n/IdiomaProvider'
import { useDinheiro } from '../dados/DiscretoProvider'
import { CarimboConferencia } from './CarimboConferencia'
import { ComparacoesConferencia } from './ComparacoesConferencia'

export function ConferenciaDocumento({ result }: { result: ParseResult }) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const conf = validar(result)
  const comparacoes = compararGabaritos(result)
  const subtotal = result.declaredPurchasesTotal
  const subtotalConferido = subtotal != null && comparacoes.some((c) =>
    c.criterio === 'total-fatura' && c.diferencaCents !== 0 && c.extraidoCents === subtotal) ? subtotal : null
  const suspeitas = Object.fromEntries(comparacoes.map((c) => [c.criterio, linhasSuspeitas(result, c)]))

  return (
    <section className="px-5 py-6 sm:px-8" aria-label={t('conferencia.titulo')}>
      <div className="flex flex-wrap items-center gap-5">
        <CarimboConferencia conf={conf} data={result.period?.end} />
        <div>
          <h2 className="font-display text-lg text-tinta">
            {t(conf.status === 'confere' ? 'import.confereTitulo'
              : conf.status === 'diverge' ? 'import.naoFechouTitulo' : 'import.semGabaritoTitulo')}
          </h2>
          <p className="mt-1 text-xs text-tinta-tenue">{t('docs.nLancamentos', { n: conf.contagem })}</p>
        </div>
      </div>
      <p className="mt-5 text-sm leading-relaxed text-tinta-fraca">
        {t(conf.status === 'confere' ? 'conferencia.confereAjuda'
          : conf.status === 'diverge' ? 'conferencia.divergeAjuda' : 'conferencia.semGabaritoAjuda')}
      </p>
      {subtotalConferido !== null && (
        <p className="mt-3 rounded-md bg-afundado px-3 py-2 text-sm text-tinta-fraca">
          {t('conferencia.subtotalComprasConfere', { valor: dinheiro(subtotalConferido) })}
        </p>
      )}
      <ComparacoesConferencia comparacoes={comparacoes} suspeitas={suspeitas} />
    </section>
  )
}
