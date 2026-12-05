import { useId } from 'react'
import type { TransacaoSalva, DocDoPainel } from '../aplicacao/consultas/historico'
import { useDinheiro } from '../dados/DiscretoProvider'
import { composicaoDoNumero } from '../domain/agrupar'
import { provasDaTransacao } from '../domain/provas-documentos'
import type { CaixaSemanalDaConta } from '../domain/caixa-semanal'
import { intervaloDeclarado } from '../domain/cobertura'
import { rotuloPeriodo } from '../dados/periodo'
import { useT } from '../i18n/IdiomaProvider'
import { CaixaSemanal } from './CaixaSemanal'
import { Cartao } from './Cartao'
import { ComprovantesDoRecorte } from './ComprovantesDoRecorte'

type Props = {
  competencia: string
  competencias: string[]
  transacoes: TransacaoSalva[]
  documentos: DocDoPainel[]
  contas: CaixaSemanalDaConta[]
  onSelecionar: (competencia: string) => void
}

export function LeiturasDoMes({ competencia, competencias, transacoes, documentos, contas, onSelecionar }: Props) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const id = useId()
  const resultado = composicaoDoNumero(transacoes, 'resultado')
  const provas = new Set(resultado.itens.flatMap(provasDaTransacao))
  const documentosResultado = documentos.filter((doc) => provas.has(doc.id) || doc.period_end?.startsWith(competencia))
  const documentosCaixa = documentos.filter((doc) => {
    const periodo = doc.doc_type === 'extrato' ? intervaloDeclarado(doc) : null
    return periodo && periodo.inicio.slice(0, 7) <= competencia && competencia <= periodo.fim.slice(0, 7)
  })

  return (
    <section className="space-y-3" data-prova="leituras-do-mes">
      {competencias.length > 0 && (
        <label className="flex flex-wrap items-center gap-2 text-sm font-medium text-tinta">
          {t('leituras.competencia')}
          <select value={competencia} onChange={(e) => onSelecionar(e.target.value)} className="campo-painel">
            {competencias.map((mes) => (
              <option key={mes} value={mes}>{rotuloPeriodo('mes', new Date(`${mes}-01T12:00:00`))}</option>
            ))}
          </select>
        </label>
      )}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Cartao aria-labelledby={id}>
          <h3 id={id} className="rotulo">{t('leituras.resultado')}</h3>
          <p className="mt-1 text-sm text-tinta-fraca">{t('leituras.escopoResultado')}</p>
          {transacoes.length > 0
            ? <p className="tabular mt-3 text-xl">{dinheiro(resultado.totalCents)}</p>
            : <p className="mt-3 text-sm text-tinta-fraca">{t('leituras.semResultado')}</p>}
          <ComprovantesDoRecorte documentos={documentosResultado} />
        </Cartao>
        <CaixaSemanal contas={contas} competencia={competencia} documentos={documentosCaixa} />
      </div>
    </section>
  )
}
