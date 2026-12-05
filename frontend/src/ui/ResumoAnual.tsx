import { useMemo, useId } from 'react'
import { Link } from 'react-router-dom'
import type { DocDoPainel, TransacaoSalva } from '../aplicacao/consultas/historico'
import { useDinheiro } from '../dados/DiscretoProvider'
import { rotuloPeriodo } from '../dados/periodo'
import { codigoDoBanco, temaDoBanco } from '../domain/banks'
import { categoria, nomeCategoria } from '../domain/categorize/categorias'
import { competenciasDosDocumentos, documentosPorBanco } from '../domain/documentos-por-banco'
import { resumirAno } from '../domain/resumo-anual'
import { useT } from '../i18n/IdiomaProvider'
import { Cartao } from './Cartao'
import { ComprovantesDoRecorte } from './ComprovantesDoRecorte'

const estados = {
  ausente: 'anual.ausente', parcial: 'anual.parcial', 'sem-movimentacao': 'anual.semMovimento', movimentado: 'anual.movimentado',
} as const

type Props = {
  transacoes: TransacaoSalva[]
  documentos: DocDoPainel[]
  ano: string | null
  onAno: (ano: string) => void
}

function mes(competencia: string) {
  return rotuloPeriodo('mes', new Date(`${competencia}-01T12:00:00`))
}

export function ResumoAnual({ transacoes, documentos, ano, onAno }: Props) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const id = useId()
  const anos = useMemo(() => [...new Set([
    ...competenciasDosDocumentos(documentos).map((comp) => comp.slice(0, 4)),
    ...transacoes.map((tx) => tx.competencia.slice(0, 4)),
  ])].sort().reverse(), [documentos, transacoes])
  const selecionado = ano && anos.includes(ano) ? ano : anos[0]
  const resumo = useMemo(() => selecionado ? resumirAno(transacoes, documentos, Number(selecionado)) : null, [transacoes, documentos, selecionado])
  if (!resumo) return null
  const contasDosBancos = documentosPorBanco(documentos, resumo.intervalo?.fim ?? `${selecionado}-12`, `${selecionado}-12`)

  function provas(ids: string[]) {
    const selecionados = new Set(ids)
    return <ComprovantesDoRecorte documentos={documentos.filter((doc) => selecionados.has(doc.id))} />
  }

  return (
    <Cartao aria-labelledby={id}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id={id} className="font-display text-xl font-semibold">{t('anual.titulo')}</h3>
        <label className="flex flex-wrap items-center gap-2 text-sm">
          {t('anual.ano')}
          <select className="campo-painel" value={selecionado} onChange={(e) => onAno(e.target.value)}>
            {anos.map((valor) => <option key={valor} value={valor}>{valor}</option>)}
          </select>
        </label>
      </div>
      {resumo.intervalo && <p className="mt-2 text-sm text-tinta-fraca">
        {t('anual.intervalo', { inicio: mes(resumo.intervalo.inicio), fim: mes(resumo.intervalo.fim) })}
      </p>}
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <section className="min-w-0">
          <h4 className="rotulo">{t('anual.evolucao')}</h4>
          <ol className="mt-2 divide-y divide-borda">
            {resumo.meses.map((item) => (
              <li key={item.competencia} className="py-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="text-sm font-medium">{mes(item.competencia)}</p>
                  <p className="tabular text-sm">{item.resultadoCents === null ? t('anual.indisponivel') : dinheiro(item.resultadoCents)}</p>
                </div>
                <p className="text-xs text-tinta-fraca">
                  {t(item.estado === 'movimentado' && !item.coberturaIntegral ? 'anual.movimentoParcial' : estados[item.estado])}
                </p>
                {provas(item.comprovantes)}
              </li>
            ))}
          </ol>
        </section>
        <div className="min-w-0 space-y-4">
          <section>
            <h4 className="rotulo">{t('anual.categorias')}</h4>
            {resumo.categorias.length === 0 && <p className="mt-2 text-sm text-tinta-fraca">{t('relatorios.semSaidas')}</p>}
            <ul className="mt-2 divide-y divide-borda">
              {resumo.categorias.slice(0, 8).map((item) => (
                <li key={item.slug} className="py-2">
                  <div className="flex flex-wrap justify-between gap-x-3">
                    <p className="min-w-0 break-words text-sm">{nomeCategoria(categoria(item.slug))}</p>
                    <p className="tabular text-sm">{dinheiro(item.totalCents)}</p>
                  </div>
                  {provas(item.comprovantes)}
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h4 className="rotulo">{t('anual.cobertura')}</h4>
            <ul className="mt-2 divide-y divide-borda">
              {resumo.cobertura.map((fonte) => {
                const contas = contasDosBancos.get(codigoDoBanco(fonte.bank))?.filter((grupo) => grupo.tipo === fonte.tipo && grupo.conta)
                const indice = contas?.findIndex((grupo) => grupo.conta === fonte.conta) ?? -1
                const conta = indice >= 0 ? t('cobertura.conta', { n: indice + 1 }) : t('cobertura.contaDesconhecida')
                return (
                  <li key={JSON.stringify([fonte.bank, fonte.tipo, fonte.conta])} className="flex flex-wrap justify-between gap-x-3 py-2 text-sm">
                    <span>{temaDoBanco(fonte.bank).nome} · {t(fonte.tipo === 'fatura' ? 'doc.fatura' : 'doc.extrato')} · {conta}</span>
                    <span className="text-tinta-fraca">{t('anual.mesesPorFonte', { n: fonte.meses.filter((item) => item.documentos.length).length })}</span>
                  </li>
                )
              })}
            </ul>
            <Link className="acao-painel mt-2" to={`/faturas?competencia=${resumo.intervalo?.fim ?? `${selecionado}-12`}`}>{t('variacao.cobertura')}</Link>
          </section>
        </div>
      </div>
    </Cartao>
  )
}
