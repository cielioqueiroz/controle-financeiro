import type { Ref } from 'react'
import { temaDoBanco } from '../domain/banks'
import { localeAtual } from '../domain/normalize/locale'
import { useT } from '../i18n/IdiomaProvider'
import { camposFiltroDocumentos, chavesFiltroDocumentos, type FiltrosDocumentos } from './filtros-documentos'

type Props = {
  valores: FiltrosDocumentos
  alterar: (mudanca: FiltrosDocumentos | null) => void
  bancos: string[]
  encontrados: number
  total: number
  primeiroFiltro?: Ref<HTMLSelectElement>
}

export function FiltrosDoHistorico({ valores, alterar, bancos, encontrados, total, primeiroFiltro }: Props) {
  const { t } = useT()
  const bancosDisponiveis = [...new Set([...bancos, ...(valores.banco ? [valores.banco] : [])])]
    .map((codigo) => ({
      valor: codigo,
      rotulo: codigo === 'desconhecido' ? t('docs.bancoNaoIdentificado') : temaDoBanco(codigo).nome,
    }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, localeAtual()))

  const opcoes = {
    banco: bancosDisponiveis,
    tipo: Object.entries(camposFiltroDocumentos.tipo.opcoes).map(([valor, rotulo]) => ({ valor, rotulo: t(rotulo) })),
    conferencia: Object.entries(camposFiltroDocumentos.conferencia.opcoes).map(([valor, rotulo]) => ({ valor, rotulo: t(rotulo) })),
  }
  const ativo = chavesFiltroDocumentos.some((campo) => valores[campo])

  return (
    <div className="px-3 pb-3 pt-2">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {chavesFiltroDocumentos.map((campo) => (
          <label key={campo} className="min-w-0 text-xs font-medium text-tinta-fraca">
            {t(camposFiltroDocumentos[campo].rotulo)}
            <select ref={campo === 'banco' ? primeiroFiltro : undefined} value={valores[campo] ?? ''}
              onChange={(e) => alterar({ [campo]: e.target.value })}
              className="campo-painel mt-1 block w-full">
              <option value="">{t(camposFiltroDocumentos[campo].todos)}</option>
              {opcoes[campo].map(({ valor, rotulo }) => <option key={valor} value={valor}>{rotulo}</option>)}
            </select>
          </label>
        ))}
      </div>
      {ativo && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3">
          <p role="status" className="text-xs text-tinta-fraca">{t('docs.resultadoFiltros', { n: encontrados, total })}</p>
          <button type="button" onClick={() => alterar(null)}
            className="min-h-11 rounded-md px-3 text-xs font-medium text-marca hover:bg-afundado">
            {t('docs.limparFiltros')}
          </button>
        </div>
      )}
    </div>
  )
}
