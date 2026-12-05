import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ConteudoDocumentos } from '../ui/Documentos'
import { useDados } from '../dados/DadosProvider'
import { aplicarFiltrosDocumentos, lerFiltrosDocumentos, type FiltrosDocumentos } from '../ui/filtros-documentos'
import { provasDaTransacao } from '../domain/provas-documentos'
import { competenciasDosDocumentos } from '../domain/documentos-por-banco'
import { isoLocal } from '../domain/normalize/date'
import { FiltrosFavoritos } from '../ui/FiltrosFavoritos'

/** Faturas e extratos importados. Era o modal "Documentos", aberto por um
 *  botão no topo do painel; virou seção própria em 2026-08-07.
 *
 *  A contagem por documento morava no Dashboard, que a passava ao modal.
 *  Veio para cá porque é esta a única tela que a usa — ficar no painel
 *  significava recalculá-la em toda troca de período sem ninguém olhar.
 *
 *  O selo de quitada/em aberto saiu em 2026-08-12, a pedido do usuário. Com
 *  ele saíram o cálculo de pagamentos daqui e `domain/quitacao.ts` inteiro —
 *  código que ninguém mais alcançava. Está no histórico do git se voltar. */
export function Faturas({ perfilId }: { perfilId?: string }) {
  const { todas, docsSaldo, recarregar, carregando, erro } = useDados()
  const [params, setParams] = useSearchParams()
  const [mesAtual] = useState(() => isoLocal(new Date()).slice(0, 7))
  const buscaPendente = useRef<{ anterior: URLSearchParams; atual: URLSearchParams } | null>(null)
  const filtros = useMemo(() => lerFiltrosDocumentos(params), [params])
  const competenciaNaUrl = params.get('competencia')
  const competenciaDoFavorito = competenciaNaUrl && competenciasDosDocumentos(docsSaldo, mesAtual).includes(competenciaNaUrl)
    ? competenciaNaUrl : competenciasDosDocumentos(docsSaldo).at(-1) ?? mesAtual

  function atualizarBusca(mudar: (busca: URLSearchParams) => void, replace = true) {
    // A navegação pode demorar a repintar. Um segundo filtro parte da URL já solicitada.
    const pendente = buscaPendente.current
    const proximos = new URLSearchParams(pendente?.anterior === params ? pendente.atual : params)
    mudar(proximos)
    buscaPendente.current = { anterior: params, atual: proximos }
    setParams(proximos, { replace })
  }

  function alterarFiltros(mudanca: FiltrosDocumentos | null) {
    atualizarBusca((proximos) => aplicarFiltrosDocumentos(proximos, mudanca))
  }

  const contagem = useMemo(() => {
    const m = new Map<string, { qtd: number; totalCents: number }>()
    for (const t of todas ?? []) {
      for (const documentId of provasDaTransacao(t)) {
        const cur = m.get(documentId) ?? { qtd: 0, totalCents: 0 }
        cur.qtd += 1
        if (t.kind === 'expense') cur.totalCents += t.amount_cents
        m.set(documentId, cur)
      }
    }
    return m
  }, [todas])

  return (
    <div className="mt-6 mx-auto max-w-3xl">
      {!params.has('documento') && <FiltrosFavoritos key={perfilId} rota="/faturas" perfilId={perfilId}
        referencia={competenciaDoFavorito} />}
      <ConteudoDocumentos contagem={carregando || erro || todas === null ? null : contagem} onMudou={recarregar}
        filtro={{ valores: filtros, alterar: alterarFiltros }}
        competenciaBancos={params.get('competencia')}
        bancoAberto={params.get('bancoAberto')}
        onSelecionarCompetenciaBancos={(competencia) => atualizarBusca((proximos) => proximos.set('competencia', competencia))}
        transacoes={carregando || erro ? null : todas}
        onVerDocumento={(id) => atualizarBusca((busca) => busca.set('documento', id), false)}
        documentoSelecionado={params.get('documento')}
        buscaDeVolta={params.toString()}
        onLimparSelecao={() => atualizarBusca((busca) => busca.delete('documento'))} revisaoHabilitada transacoesParaRevisao={carregando || erro ? null : todas} />
    </div>
  )
}
