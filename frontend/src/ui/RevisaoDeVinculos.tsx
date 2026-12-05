import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import type { TransacaoSalva } from '../aplicacao/consultas/historico'
import { lerRevisoesVinculos, type RevisoesVinculosLidas } from '../aplicacao/consultas/revisoes-vinculos'
import { confirmarRevisaoVinculo, desfazerRevisaoVinculo } from '../aplicacao/comandos/revisoes-vinculos'
import { rotuloPeriodo } from '../dados/periodo'
import { useDinheiro } from '../dados/DiscretoProvider'
import { codigoDoBanco, temaDoBanco } from '../domain/banks'
import { documentosPorBanco } from '../domain/documentos-por-banco'
import { efeitoDoVinculo, resumoDosEstornos, type CandidatoDeRevisao, type EscolhaDeRevisao } from '../domain/link/revisoes'
import type { DocParaCobertura } from '../domain/cobertura'
import { dataLongaDe } from '../domain/normalize/data'
import { useT } from '../i18n/IdiomaProvider'
import { chaveDeErro } from '../lib/erro-usuario'
import { ComprovantesDoRecorte } from './ComprovantesDoRecorte'

type Documento = DocParaCobertura & { id: string; filename?: string | null; declared_total?: number | null }
type Props = {
  transacoes: TransacaoSalva[]
  documentos: Documento[]
  competencia?: string
  transacaoId?: string
  onMudou: () => void
  onVerDocumento?: (id: string) => void
  carregarRevisoes?: typeof lerRevisoesVinculos
}

const titulos = {
  transferencia: 'reverVinculo.transferencia', quitacao: 'reverVinculo.quitacao', estorno: 'reverVinculo.estorno',
} as const

function data(iso: string) { return dataLongaDe(new Date(`${iso}T12:00:00`)) }
function mes(comp: string) { return rotuloPeriodo('mes', new Date(`${comp}-01T12:00:00`)) }

export function RevisaoDeVinculos({ transacoes, documentos, competencia, transacaoId, onMudou, onVerDocumento, carregarRevisoes = lerRevisoesVinculos }: Props) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const [versao, setVersao] = useState(0)
  const [ocupado, setOcupado] = useState(false)
  const [leitura, setLeitura] = useState<(RevisoesVinculosLidas & { erro?: true; chave: string }) | null>(null)
  const chave = `${competencia ?? ''}|${transacaoId ?? ''}|${versao}`

  useEffect(() => {
    let cancelou = false
    carregarRevisoes(competencia ?? null, transacaoId ?? null).then((dados) => {
      if (!cancelou) setLeitura({ ...dados, chave })
    }, () => {
      if (!cancelou) setLeitura({ candidatos: [], escolhas: [], erro: true, chave })
    })
    return () => { cancelou = true }
  }, [chave, competencia, transacaoId, transacoes, documentos, carregarRevisoes])

  if (!leitura || leitura.chave !== chave) return null
  if (leitura.erro) return (
    <p className="mt-2 text-sm text-tinta-fraca">
      {t('reverVinculo.indisponivel')}{' '}
      <button type="button" className="acao-painel" onClick={() => setVersao((v) => v + 1)}>{t('estado.tentarDeNovo')}</button>
    </p>
  )
  if (!leitura.candidatos.length && !leitura.escolhas.length) return null

  const porId = new Map(transacoes.map((tx) => [tx.id, tx]))
  const documentosPorId = new Map(documentos.map((doc) => [doc.id, doc]))
  const grupos = new Map<string, CandidatoDeRevisao[]>()
  const estornos = new Map<string, EscolhaDeRevisao[]>()
  for (const item of leitura.candidatos) {
    const chave = `${item.tipo}:${item.origem}`
    const grupo = grupos.get(chave) ?? []
    grupo.push(item)
    grupos.set(chave, grupo)
  }
  for (const escolha of leitura.escolhas) {
    if (escolha.tipo !== 'estorno' || !escolha.contraparte || !escolha.sustentada) continue
    const creditos = estornos.get(escolha.contraparte) ?? []
    creditos.push(escolha)
    estornos.set(escolha.contraparte, creditos)
  }

  async function executar(acao: () => Promise<void>) {
    setOcupado(true)
    try {
      await acao()
      onMudou()
    } catch (e) {
      toast.error(t(chaveDeErro(e, 'reverVinculo.falha')))
    } finally {
      setVersao((v) => v + 1)
      setOcupado(false)
    }
  }

  function prova(id: string, doc?: Documento) {
    if (!doc) return <span className="text-tinta-fraca">{t('reverVinculo.provaAusente')}</span>
    const nome = doc.filename ?? t('relatorios.verDocumento')
    return onVerDocumento
      ? <button type="button" className="acao-painel break-all text-start underline" onClick={() => onVerDocumento(id)}>{nome}</button>
      : <Link className="acao-painel break-all underline" to={`/faturas?documento=${encodeURIComponent(id)}`}>{nome}</Link>
  }

  function conta(doc: Documento) {
    const comp = competencia ?? doc.period_end?.slice(0, 7) ?? ''
    const banco = documentosPorBanco(documentos, comp, comp).get(codigoDoBanco(doc.bank))
    const indice = banco?.filter((grupo) => grupo.tipo === doc.doc_type && grupo.conta)
      .findIndex((grupo) => grupo.conta === doc.account_id) ?? -1
    return `${temaDoBanco(doc.bank).nome} · ${indice >= 0 ? t('cobertura.conta', { n: indice + 1 }) : t('cobertura.contaDesconhecida')}`
  }

  function evidencia(tx: TransacaoSalva | undefined, id: string | undefined) {
    const doc = id ? documentosPorId.get(id) : undefined
    return (
      <div className="min-w-0 rounded-lg border border-borda p-3 text-sm">
        {doc && <p className="text-xs text-tinta-fraca">{conta(doc)}</p>}
        <p className="break-words font-medium">
          {tx ? <Link className="text-marca underline" to={`/lancamentos?transacao=${encodeURIComponent(tx.id)}`}>{tx.description}</Link>
            : doc ? t('doc.fatura') : t('reverVinculo.provaAusente')}
        </p>
        {(tx || doc) && <p className="tabular break-words text-tinta-fraca">
          {tx ? data(tx.date) : doc?.period_end ? data(doc.period_end) : t('leituras.semData')}{' · '}
          {tx ? dinheiro(tx.amount_cents) : doc?.declared_total == null ? t('anual.indisponivel') : dinheiro(doc.declared_total)}
        </p>}
        {id && prova(id, doc)}
      </div>
    )
  }

  return (
    <details className="mt-3 rounded-lg border border-borda px-3" open={transacaoId ? true : undefined}>
      <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">
        {t('reverVinculo.titulo')}{' '}{grupos.size > 0 && <span className="text-tinta-fraca">· {grupos.size}</span>}
      </summary>
      <div className="space-y-3 pb-3">
        {[...grupos].map(([id, opcoes]) => {
          const { tipo, origem } = opcoes[0]
          const txOrigem = porId.get(origem)
          if (!txOrigem) return null
          return (
            <details key={id} className="rounded-lg bg-afundado px-3">
              <summary className="min-h-11 cursor-pointer break-words py-2 text-sm font-medium">{t(titulos[tipo])} · {txOrigem.description}</summary>
              {evidencia(txOrigem, txOrigem.document_id)}
              <ul className="divide-y divide-borda">
                {opcoes.map(({ destino, cabe }) => {
                  const txDestino = tipo === 'quitacao' ? undefined : porId.get(destino)
                  const efeitos = tipo === 'estorno' ? [] : efeitoDoVinculo(txDestino ? [txOrigem, txDestino] : [txOrigem])
                  return (
                    <li key={destino} className="py-3">
                      {evidencia(txDestino, tipo === 'quitacao' ? destino : txDestino?.document_id)}
                      <p className="my-2 text-xs text-tinta-fraca">{t(efeitos.length ? 'reverVinculo.efeito' : 'reverVinculo.semEfeito')}</p>
                      <ul className="text-sm">
                        {efeitos.map(([comp, valor]) => <li key={comp}>{mes(comp)} · {valor > 0 ? '+' : ''}{dinheiro(valor)}</li>)}
                      </ul>
                      {!cabe && <p className="my-2 text-sm text-ressalva">{t('reverVinculo.excede')}</p>}
                      <button type="button" className="acao-painel mt-1" disabled={ocupado || !cabe}
                        onClick={() => executar(() => confirmarRevisaoVinculo(tipo, origem, destino))}>
                        {t('reverVinculo.confirmar')}{' '}<span className="sr-only">{txDestino?.description ?? documentosPorId.get(destino)?.filename}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </details>
          )
        })}
        {[...estornos].map(([id, escolhas]) => {
          const compra = porId.get(id)
          const creditos = escolhas.flatMap((escolha) => {
            const tx = porId.get(escolha.origem)
            return tx ? [tx] : []
          })
          if (!compra || !creditos.length) return null
          const { cobradoCents, devolvidoCents, liquidoCents } = resumoDosEstornos(compra, creditos)
          return (
            <section key={id} className="rounded-lg bg-afundado p-3">
              <h4 className="break-words font-medium">{compra.description}</h4>
              <dl className="my-2 grid grid-cols-1 gap-2 min-[450px]:grid-cols-3">
                {([
                  ['reverVinculo.cobrado', cobradoCents], ['reverVinculo.devolvido', devolvidoCents], ['reverVinculo.liquido', liquidoCents],
                ] as const).map(([rotulo, valor]) => (
                  <div key={rotulo}><dt className="text-xs text-tinta-fraca">{t(rotulo)}</dt><dd className="tabular text-sm">{dinheiro(valor)}</dd></div>
                ))}
              </dl>
              <p className="text-sm">{data(compra.date)}</p>
              <ul className="my-2 space-y-1 text-sm">
                {creditos.map((tx) => <li key={tx.id}>{data(tx.date)} · {dinheiro(tx.amount_cents)}</li>)}
              </ul>
              <ComprovantesDoRecorte documentos={[...new Set(escolhas.flatMap((item) => [item.prova_origem, item.prova_destino]))]
                .flatMap((id) => { const doc = documentosPorId.get(id); return doc ? [doc] : [] })} />
            </section>
          )
        })}
        {leitura.escolhas.map((item) => (
          <details key={item.id} className="rounded-lg border border-borda px-3">
            <summary className="min-h-11 cursor-pointer break-words py-2 text-sm font-medium">
              {t(titulos[item.tipo])} · {t(item.sustentada ? 'reverVinculo.confirmado' : 'reverVinculo.perdeuProva')}
            </summary>
            <div className="grid gap-2 sm:grid-cols-2">
              {evidencia(porId.get(item.origem), item.prova_origem)}
              {evidencia(item.contraparte ? porId.get(item.contraparte) : undefined, item.prova_destino)}
            </div>
            <button type="button" className="acao-painel my-2" disabled={ocupado} onClick={() => executar(() => desfazerRevisaoVinculo(item.id))}>
              {t('reverVinculo.desfazer')}
            </button>
          </details>
        ))}
      </div>
    </details>
  )
}
