import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { filtrosDoFavorito, gravarFavoritos, lerFavoritos, type Favorito, type RotaFavorito } from '../dados/filtros-favoritos'
import { useT } from '../i18n/IdiomaProvider'
import { lerPeriodoPadrao } from '../lib/preferencias'

type Props = { rota: RotaFavorito; perfilId?: string; referencia: string | null }

export function FiltrosFavoritos({ rota, perfilId, referencia }: Props) {
  const { t } = useT()
  const [params] = useSearchParams()
  const [favoritos, setFavoritos] = useState(() => lerFavoritos(perfilId, rota))
  const [editando, setEditando] = useState<Favorito | null>(null)
  const [nome, setNome] = useState('')
  const [fixo, setFixo] = useState(false)
  const [erro, setErro] = useState(false)
  const campoNome = useRef<HTMLInputElement>(null)

  useEffect(() => { if (editando) campoNome.current?.focus() }, [editando])

  useEffect(() => {
    const atualizar = () => setFavoritos(lerFavoritos(perfilId, rota))
    window.addEventListener('storage', atualizar)
    return () => window.removeEventListener('storage', atualizar)
  }, [perfilId, rota])

  function editar(favorito: Favorito) {
    setEditando(favorito)
    setNome(favorito.nome)
    setFixo(favorito.referencia !== null)
    setErro(false)
  }

  function gravar(proximos: Favorito[]) {
    try {
      gravarFavoritos(perfilId, rota, proximos)
      setFavoritos(proximos)
      setEditando(null)
      setErro(false)
    } catch {
      setErro(true)
    }
  }

  function salvar() {
    if (!editando || !nome.trim()) return
    const atuais = lerFavoritos(perfilId, rota)
    if (editando.id) {
      gravar(atuais.map((f) => f.id === editando.id ? { ...f, nome: nome.trim() } : f))
      return
    }
    const ref = fixo ? referencia : null
    const busca = filtrosDoFavorito(rota, params, ref, lerPeriodoPadrao())
    gravar([...atuais, { id: crypto.randomUUID(), nome: nome.trim(), busca, referencia: ref }])
  }

  return (
    <details className="cartao mb-4 min-w-0 px-4 py-2">
      <summary className="min-h-10 cursor-pointer py-2 font-medium text-tinta">{t('favoritos.titulo')}</summary>
      {favoritos.length > 0 && (
        <ul className="divide-y divide-borda">
          {favoritos.map((favorito) => (
            <li key={favorito.id} className="flex flex-wrap items-center gap-x-2 py-2">
              <div className="min-w-0 flex-1 basis-44">
                <Link to={{ pathname: rota, search: filtrosDoFavorito(rota, new URLSearchParams(favorito.busca), favorito.referencia) }}
                  className="block break-words py-2 font-medium text-marca hover:underline">{favorito.nome}</Link>
                <p className="break-words text-xs text-tinta-fraca">
                  {favorito.referencia ? t('favoritos.dataFixa', { data: favorito.referencia }) : t('favoritos.periodoAtual')}
                </p>
              </div>
              <button type="button" className="acao-painel" onClick={() => editar(favorito)}>
                {t('favoritos.renomear')}{' '}<span className="sr-only">{favorito.nome}</span>
              </button>
              <button type="button" className="acao-painel" onClick={() => gravar(lerFavoritos(perfilId, rota).filter((f) => f.id !== favorito.id))}>
                {t('favoritos.remover')}{' '}<span className="sr-only">{favorito.nome}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {editando ? (
        <form className="space-y-2 pb-2" onSubmit={(evento) => { evento.preventDefault(); salvar() }}>
          <label className="block text-sm text-tinta">
            {t('favoritos.nome')}
            <input ref={campoNome} value={nome} onChange={(evento) => setNome(evento.target.value)} className="campo-painel mt-1 block w-full" required maxLength={80} />
          </label>
          {!editando.id && referencia && (
            <label className="flex min-h-11 items-center gap-2 text-sm text-tinta">
              <input type="checkbox" checked={fixo} onChange={(evento) => setFixo(evento.target.checked)} />
              {t('favoritos.fixar')}
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="acao-painel" disabled={!nome.trim()}>{t('geral.salvar')}</button>
            <button type="button" className="acao-painel" onClick={() => { setEditando(null); setErro(false) }}>{t('geral.cancelar')}</button>
          </div>
        </form>
      ) : (
        <button type="button" className="acao-painel" onClick={() => editar({ id: '', nome: '', busca: '', referencia: null })}>
          {t('favoritos.novo')}
        </button>
      )}
      {erro && <p role="alert" className="py-2 text-sm text-falha">{t('favoritos.falha')}</p>}
    </details>
  )
}
