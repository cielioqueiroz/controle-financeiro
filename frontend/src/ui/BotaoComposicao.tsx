import { useT } from '../i18n/IdiomaProvider'

export function BotaoComposicao({ rotulo, aberta, onAlternar }: {
  rotulo: string
  aberta: boolean
  onAlternar: () => void
}) {
  const { t } = useT()
  return (
    <button
      type="button"
      onClick={onAlternar}
      aria-expanded={aberta}
      data-prova="composicao-numero"
      className="screen-only -ms-2 mt-1 inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-start text-sm font-medium text-marca underline-offset-4 hover:bg-afundado hover:underline aria-expanded:bg-afundado aria-expanded:underline"
    >
      {t('dash.deOndeVem')}{' '}
      <span className="sr-only">{rotulo}</span>
      <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 shrink-0 transition-transform motion-reduce:transition-none ${aberta ? 'rotate-180' : ''}`}
        fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
      </svg>
    </button>
  )
}
