import { useId, useState } from 'react'
import { criarRegraConsulta, consultaDeRegraValida, type Regra } from '../domain/categorize/regras'
import { categoria, nomeCategoria, type Categoria } from '../domain/categorize/categorias'
import { useT } from '../i18n/IdiomaProvider'
import { previaDaRegra } from '../domain/categorize/previa-regra'
import { carregarRecorteParaRegra, type RecorteParaRegra } from '../aplicacao/consultas/previa-regra'
import { aplicarRegraAoHistorico } from '../aplicacao/comandos/previa-regra'
import { chaveDeErro } from '../lib/erro-usuario'
import { toast } from 'sonner'

type Props = {
  categorias: Categoria[]
  ocupado: boolean
  onSalvar: (regra: Regra) => Promise<boolean>
  onCancelar: () => void
  onHistoricoSalvo: () => Promise<void>
  carregarRecorte?: typeof carregarRecorteParaRegra
}

export function FormularioRegra({ categorias, ocupado: salvando, onSalvar, onCancelar, onHistoricoSalvo, carregarRecorte = carregarRecorteParaRegra }: Props) {
  const { t } = useT()
  const id = useId()
  const [padrao, setPadrao] = useState('')
  const [destino, setDestino] = useState('')
  const [recorte, setRecorte] = useState<RecorteParaRegra | null>(null)
  const [atualizando, setAtualizando] = useState(false)
  const [mudou, setMudou] = useState(false)
  const ocupado = salvando || atualizando
  const valida = consultaDeRegraValida(padrao)
  const regra = valida && destino ? criarRegraConsulta(padrao, destino) : null
  const previa = regra && recorte ? previaDaRegra(regra, recorte.regras, recorte.transacoes) : null

  async function carregarPrevia() {
    setAtualizando(true)
    try {
      setRecorte(await carregarRecorte())
      setMudou(false)
    } catch (e) {
      toast.error(t(chaveDeErro(e, 'regrasOp.previaFalhou', 'categorias')))
    } finally {
      setAtualizando(false)
    }
  }

  async function aplicar() {
    if (!regra || !previa?.afetadas.length || !recorte || ocupado) return
    setAtualizando(true)
    try {
      const atualizado = await aplicarRegraAoHistorico(regra, recorte.versao, previa.afetadas.map((tx) => tx.id))
      if (atualizado) {
        setRecorte(atualizado)
        setMudou(true)
        return
      }
      toast.success(t('regrasOp.historicoAplicado', { n: previa.afetadas.length }))
      await onHistoricoSalvo()
    } catch (e) {
      toast.error(t(chaveDeErro(e, 'regrasOp.falha', 'categorias')))
    } finally {
      setAtualizando(false)
    }
  }
  return (
    <form className="mx-3 my-3 space-y-3 rounded-lg border border-carvao-800 p-3"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!regra || ocupado) return
        if (await onSalvar(regra)) {
          setPadrao('')
          setDestino('')
        }
      }}>
      <div>
        <label htmlFor={`${id}-condicao`} className="mb-1 block text-sm text-tinta">{t('regrasOp.condicao')}</label>
        <input id={`${id}-condicao`} value={padrao} onChange={(e) => { setPadrao(e.target.value); setRecorte(null) }}
          disabled={ocupado} required className="campo-painel w-full"
          aria-describedby={`${id}-ajuda ${id}-erro`} aria-invalid={padrao !== '' && !valida} />
        <p id={`${id}-ajuda`} className="mt-1 text-xs text-tinta-fraca">{t('regrasOp.ajuda')}</p>
        <p className="mt-1 text-xs text-tinta-fraca">{t('regrasOp.categoriaBase')}</p>
        <p id={`${id}-erro`} role="status" className="mt-1 text-xs text-falha">{padrao !== '' && !valida ? t('regrasOp.invalida') : ''}</p>
      </div>
      <div>
        <label htmlFor={`${id}-categoria`} className="mb-1 block text-sm text-tinta">{t('regrasOp.categoria')}</label>
        <select id={`${id}-categoria`} value={destino} onChange={(e) => { setDestino(e.target.value); setRecorte(null) }}
          disabled={ocupado} required className="campo-painel w-full">
          <option value="">{t('regrasOp.escolher')}</option>
          {categorias.map((c) => <option key={c.slug} value={c.slug}>{c.icone} {nomeCategoria(c)}</option>)}
        </select>
      </div>
      <p className="text-xs text-tinta-fraca">{t('regrasOp.futuras')}</p>
      {previa && regra && (
        <section className="space-y-2 rounded-lg border border-borda p-3">
          <div role="status" className="text-sm text-tinta">
            {mudou && <p className="mb-2">{t('regrasOp.previaMudou')}</p>}
            <p>{t('regrasOp.afetadas', { n: previa.afetadas.length })}</p>
            <p>{t('regrasOp.preservadas', { n: previa.preservadas.length })}</p>
          </div>
          <ul className="divide-y divide-borda">
            {previa.afetadas.slice(0, 5).map((tx) => (
              <li key={tx.id} className="py-2 text-sm">
                <p className="break-words">{tx.description}</p>
                <p className="break-words text-tinta-fraca">
                  {nomeCategoria(categoria(tx.category_slug ?? 'outros'))} → {nomeCategoria(categoria(regra.categoria))}
                </p>
              </li>
            ))}
          </ul>
          {previa.preservadas.length > 0 && (
            <details>
              <summary className="min-h-11 cursor-pointer py-2 text-sm">{t('regrasOp.verExcecoes')}</summary>
              <ul className="divide-y divide-borda">
                {previa.preservadas.slice(0, 5).map((tx) => (
                  <li key={tx.id} className="break-words py-2 text-sm text-tinta-fraca">
                    {tx.description} · {nomeCategoria(categoria(tx.category_slug ?? 'outros'))}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <button type="button" disabled={ocupado || previa.afetadas.length === 0}
            className="acao-painel bg-tinta !text-carvao-950 disabled:opacity-50" onClick={aplicar}>
            {t('regrasOp.aplicarHistorico')}
          </button>
        </section>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={ocupado || !valida || !destino}
          className="acao-painel bg-tinta !text-carvao-950 disabled:opacity-50">
          {ocupado ? t('geral.salvando') : t('regrasOp.salvar')}
        </button>
        <button type="button" onClick={carregarPrevia} disabled={ocupado || !regra} className="acao-painel disabled:opacity-50">
          {t('regrasOp.verPrevia')}
        </button>
        <button type="button" onClick={onCancelar} disabled={ocupado} className="acao-painel disabled:opacity-50">{t('geral.cancelar')}</button>
      </div>
    </form>
  )
}
