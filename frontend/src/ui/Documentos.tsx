import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { chaveDeErro } from '../lib/erro-usuario'
import { puxarDocumentos, type DocumentoSalvo } from '../aplicacao/consultas/documentos'
import { apagarDocumento, apagarTudo } from '../aplicacao/comandos/documentos'

import { mesAbrev } from '../domain/normalize/data'
import { localeAtual } from '../domain/normalize/locale'
import { gastoRealPorGrupoDeDocumentos, isoLocal } from '../domain/agrupar'
import { impactoDeApagarDocumento } from '../domain/provas-documentos'
import { fecharCompetencia, type MovimentoDoFechamento } from '../domain/fechamento-do-mes'
import { FechamentoDoMes } from './FechamentoDoMes'
import { RevisaoDeVinculos } from './RevisaoDeVinculos'
import type { TransacaoSalva } from '../aplicacao/consultas/historico'
import { codigoDoBanco, temaDoBanco } from '../domain/banks'
import { useT } from '../i18n/IdiomaProvider'
import { useDinheiro } from '../dados/DiscretoProvider'
import { Confirmacao } from './acesso/Confirmacao'
import { DocumentoImportado } from './DocumentoImportado'
import { ErroCarregar } from './ErroCarregar'
import { CoberturaDocumentos } from './CoberturaDocumentos'
import { ConferenciaVinculos } from './ConferenciaVinculos'
import type { TransacaoParaConferencia } from '../domain/link/conferencia-vinculos'
import { FiltrosDoHistorico } from './FiltrosDoHistorico'
import { correspondeAosFiltros, type FiltrosDocumentos } from './filtros-documentos'
import { CartoesDosBancos } from './CartoesDosBancos'
import { competenciasDosDocumentos } from '../domain/documentos-por-banco'
import { AvisoIntegridadeDocumentos } from './AvisoIntegridadeDocumentos'

type Props = {
  competenciaBancos?: string | null
  bancoAberto?: string | null
  onSelecionarCompetenciaBancos?: (competencia: string) => void
  /** Chamado quando algo é apagado, para o histórico recarregar. */
  onMudou: () => void
  transacoesParaRevisao?: TransacaoSalva[] | null
  /** Contagem/soma por documento, vinda do provider (já em memória). */
  contagem: Map<string, { qtd: number; totalCents: number }> | null
  documentoSelecionado?: string | null
  buscaDeVolta?: string
  onLimparSelecao?: () => void
  transacoes?: (TransacaoParaConferencia & MovimentoDoFechamento)[] | null
  onVerDocumento?: (id: string) => void
  revisaoHabilitada?: boolean
  filtro?: { valores: FiltrosDocumentos; alterar: (mudanca: FiltrosDocumentos | null) => void }
  /** De onde vem a lista. Só a folha de provas troca: sem banco, a consulta
   *  de verdade devolve vazio e os meses não teriam o que mostrar. */
  carregarDocumentos?: () => Promise<DocumentoSalvo[]>
}

/** A competência do documento: o mês em que ele conta para o usuário.
 *
 *  Sai do `period_end` — que numa fatura é o VENCIMENTO e num extrato é o
 *  fim do período —, exatamente como `competenciaDe` faz para a transação.
 *  Duas definições de competência divergiriam, e a lista diria um mês
 *  enquanto o Painel diz outro.
 *
 *  Sem `period_end` (documento antigo, ou parser que não achou o período) o
 *  documento cai num grupo próprio no fim, em vez de num mês inventado. */
function competenciaDoc(d: DocumentoSalvo): string {
  return d.period_end?.slice(0, 7) ?? ''
}

/** "Agosto de 2026" na locale ativa. */
function tituloCompetencia(comp: string, semData: string): string {
  if (!comp) return semData
  const [y, m] = comp.split('-').map(Number)
  return new Intl.DateTimeFormat(localeAtual(), { month: 'long', year: 'numeric' }).format(
    new Date(y, m - 1, 1),
  )
}

function periodoCurto(ini: string | null, fim: string | null): string {
  const fmt = (s: string | null) => {
    if (!s) return '?'
    const [y, m, d] = s.split('-').map(Number)
    return `${String(d).padStart(2, '0')}/${mesAbrev(new Date(y, m - 1, d))}`
  }
  if (!ini && !fim) return '—'
  return `${fmt(ini)} – ${fmt(fim)}`
}

/** Envolve os números da frase em <strong> — mantém o destaque visual das
 *  contagens sem quebrar a frase traduzida em pedaços por idioma. */
function realcarNumeros(texto: string) {
  return texto.split(/(\d+)/).map((parte, k) =>
    /^\d+$/.test(parte) ? (
      <strong key={k} className="text-tinta">
        {parte}
      </strong>
    ) : (
      parte
    ),
  )
}

/** Faturas e extratos importados.
 *
 *  Era um modal. Virou conteúdo de página em 2026-08-07, e o invólucro
 *  (Portal, trava de rolagem, Esc, clique no véu, botão de fechar) foi
 *  DESCARTADO, não adaptado: numa página cada uma dessas coisas seria um
 *  defeito — a trava congelaria a rolagem da página inteira e o Esc não
 *  teria o que fechar.
 *
 *  A lista também perdeu o `max-h-[55vh] overflow-y-auto`. Rolagem interna
 *  dentro de página que já rola é a barra dupla que o usuário reclamou:
 *  aqui a lista simplesmente flui. */
export function DocumentoNaoEncontrado({ onLimpar }: { onLimpar?: () => void }) {
  const { t } = useT()
  return (
    <div role="status" className="px-4 py-5 text-sm text-tinta-fraca">
      <p>{t('docs.selecionadoAusente')}</p>
      {onLimpar && <button onClick={onLimpar} className="acao-painel mt-3">{t('docs.verTodos')}</button>}
    </div>
  )
}

export function ConteudoDocumentos({ onMudou, contagem, documentoSelecionado, onLimparSelecao, transacoes, onVerDocumento, revisaoHabilitada, filtro,
  competenciaBancos, bancoAberto, buscaDeVolta, onSelecionarCompetenciaBancos, transacoesParaRevisao, carregarDocumentos = puxarDocumentos }: Props) {
  const { t } = useT()
  const dinheiro = useDinheiro()
  const [docs, setDocs] = useState<DocumentoSalvo[] | null>(null)
  const [erro, setErro] = useState<ReturnType<typeof chaveDeErro> | null>(null)
  const [confirmando, setConfirmando] = useState<string | null>(null)
  const [apagandoTudo, setApagandoTudo] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const primeiroFiltro = useRef<HTMLSelectElement>(null)

  const receberDocumentos = useCallback((vivo: () => boolean) => carregarDocumentos().then(
    (documentos) => { if (vivo()) setDocs(documentos) },
    (e: unknown) => { if (vivo()) setErro(chaveDeErro(e, 'docs.toastListaFalha', 'documentos')) },
  ), [carregarDocumentos])

  useEffect(() => {
    let vivo = true
    void receberDocumentos(() => vivo)
    return () => { vivo = false }
  }, [receberDocumentos])

  function carregar() {
    setErro(null)
    return receberDocumentos(() => true)
  }

  async function apagar(id: string) {
    setOcupado(true)
    try {
      await apagarDocumento(id)
      toast.success(t('docs.toastApagado'))
      setConfirmando(null)
      await carregar()
      onMudou()
    } catch (e) {
      toast.error(t(chaveDeErro(e, 'docs.toastApagarFalha', 'documentos')))
    } finally {
      setOcupado(false)
    }
  }

  async function apagarGeral() {
    setOcupado(true)
    try {
      await apagarTudo()
      toast.success(t('docs.toastTudoApagado'))
      setApagandoTudo(false)
      // Recarrega a própria lista: como página, não há mais o "fechar" que
      // antes escondia a lista já obsoleta. Sem isto a tela continuaria
      // mostrando documentos que acabaram de deixar de existir.
      await carregar()
      onMudou()
    } catch (e) {
      toast.error(t(chaveDeErro(e, 'docs.toastApagarTudoFalha', 'documentos')))
    } finally {
      setOcupado(false)
    }
  }

  const filtros = filtro?.valores
  const documentosFiltrados = useMemo(() => (docs ?? []).filter((d) => correspondeAosFiltros(d, filtros)), [docs, filtros])
  const documentoDoLink = docs?.find((d) => d.id === documentoSelecionado)
  const selecionadoForaDoFiltro = documentoDoLink && !correspondeAosFiltros(documentoDoLink, filtros)

  /** Documentos por competência, do mês mais recente para o mais antigo.
   *
   *  A lista chega ordenada por `imported_at` desc, e era isso que
   *  atrapalhava: importar a fatura de junho depois da de agosto punha
   *  junho no topo. Quem procura documento procura pelo MÊS dele, não pelo
   *  dia em que o subiu.
   *
   *  Dentro do mês a ordem de chegada é preservada — ali ela é útil, porque
   *  distingue o que acabou de entrar. O grupo sem período vai para o fim:
   *  é o único cuja chave não ordena junto com as outras. */
  const agrupados = useMemo(() => {
    const mapa = new Map<string, DocumentoSalvo[]>()
    for (const d of documentosFiltrados) {
      const comp = competenciaDoc(d)
      const atual = mapa.get(comp)
      if (atual) atual.push(d)
      else mapa.set(comp, [d])
    }
    return [...mapa.entries()].sort(([a], [b]) => {
      if (a === b) return 0
      if (!a) return 1
      if (!b) return -1
      return b.localeCompare(a)
    })
  }, [documentosFiltrados])

  const gastosPorMes = useMemo(() => {
    if (!transacoes) return null
    const mesPorDocumento = new Map(documentosFiltrados.map((d) => [d.id, competenciaDoc(d)]))
    return gastoRealPorGrupoDeDocumentos(transacoes, mesPorDocumento)
  }, [documentosFiltrados, transacoes])

  /** Cada mês abre e fecha (pedido do dono em 03/11: com todos abertos a
   *  lista confundia). Começa aberto só o mês mais recente e o do documento
   *  que chegou por link — quem clicou em "Ver documento importado" precisa
   *  vê-lo, de qualquer mês. O que a pessoa abriu ou fechou à mão vence. */
  const [escolhidos, setEscolhidos] = useState<Map<string, boolean>>(new Map())
  const mesSelecionado = documentoDoLink && !selecionadoForaDoFiltro ? competenciaDoc(documentoDoLink) : null
  const [selecaoAnterior, setSelecaoAnterior] = useState({ documentoSelecionado, mesSelecionado })
  if (selecaoAnterior.documentoSelecionado !== documentoSelecionado || selecaoAnterior.mesSelecionado !== mesSelecionado) {
    setSelecaoAnterior({ documentoSelecionado, mesSelecionado })
    if (mesSelecionado !== null && escolhidos.has(mesSelecionado)) {
      const proximo = new Map(escolhidos)
      proximo.delete(mesSelecionado)
      setEscolhidos(proximo)
    }
  }
  // O grupo sem período (`''`) também começa aberto: é anomalia, e fechado
  // no fim da lista ele escondeu o extrato do Bradesco de outubro/2026.
  const aberto = (comp: string) =>
    escolhidos.get(comp) ?? (comp === agrupados[0]?.[0] || comp === mesSelecionado || comp === '')
  const todosAbertos = agrupados.every(([comp]) => aberto(comp))
  function alternarMes(comp: string) {
    setEscolhidos((atual) => new Map(atual).set(comp, !aberto(comp)))
  }
  function alternarTodos() {
    setEscolhidos(new Map(agrupados.map(([comp]) => [comp, !todosAbertos])))
  }

  // Nomeia o documento em vez de um "tem certeza?" genérico: quem apaga
  // precisa reconhecer qual fatura/extrato está prestes a perder.
  const docAlvo = docs?.find((d) => d.id === confirmando)
  const impacto = docAlvo && transacoes ? impactoDeApagarDocumento(transacoes, docAlvo.id) : null
  const rotuloLancamentos = (n: number) => t(n === 1 ? 'docs.contLanc1' : 'docs.contLanc', { n })
  const descricaoDoc = docAlvo
    ? realcarNumeros(t('docs.confApagarDesc', {
        tipo: t(docAlvo.doc_type === 'fatura' ? 'doc.fatura' : 'doc.extrato'),
        banco: temaDoBanco(docAlvo.bank).nome,
        periodo: periodoCurto(docAlvo.period_start, docAlvo.period_end),
      }) + ' ' + (impacto
        ? t('docs.confApagarImpacto', {
            apagadas: rotuloLancamentos(impacto.apagadas),
            mantidas: rotuloLancamentos(impacto.mantidas),
          })
        : t('docs.confApagarSemContagem')))
    : undefined

  const [mesAtual] = useState(() => isoLocal(new Date()).slice(0, 7))
  const conferenciaRef = useRef<HTMLDetailsElement>(null)
  const competenciaInformada = competenciaBancos && /^\d{4}-(0[1-9]|1[0-2])$/.test(competenciaBancos) ? competenciaBancos : null
  const competenciasDosBancos = useMemo(() => {
    const meses = docs ? competenciasDosDocumentos(docs, mesAtual) : []
    return competenciaInformada && !meses.includes(competenciaInformada) ? [...meses, competenciaInformada].sort() : meses
  }, [docs, mesAtual, competenciaInformada])
  const ultimaComDocumento = useMemo(() => docs ? competenciasDosDocumentos(docs).at(-1) : undefined, [docs])
  const competenciaDaConferencia = competenciaInformada ?? ultimaComDocumento ?? mesAtual
  const fechamento = useMemo(
    () => !erro && docs && transacoes ? fecharCompetencia(docs, transacoes, competenciaDaConferencia, mesAtual) : null,
    [erro, docs, transacoes, competenciaDaConferencia, mesAtual],
  )

  function abrirConferencia() {
    const painel = conferenciaRef.current
    if (!painel) return
    const cobertura = painel.parentElement?.closest('details')
    if (cobertura) cobertura.open = true
    painel.open = true
    painel.querySelector('summary')?.focus()
  }

  const totalDocs = docs?.length ?? 0
  const descricaoTudo = !transacoes ? t('docs.confTudoSemContagem') : realcarNumeros(
    t('docs.confTudoDesc', {
      docs: t(totalDocs === 1 ? 'docs.contDoc1' : 'docs.contDocs', { n: totalDocs }),
      lanc: rotuloLancamentos(transacoes.length),
    }),
  )

  function cartaoDoDocumento(d: DocumentoSalvo) {
    return (
      <DocumentoImportado
        key={d.id}
        documento={d}
        selecionado={d.id === documentoSelecionado}
        revisaoHabilitada={revisaoHabilitada}
        buscaDeVolta={buscaDeVolta}
        contagem={contagem === null ? null : contagem.get(d.id) ?? { qtd: 0, totalCents: 0 }}
        onApagar={() => setConfirmando(d.id)}
      />
    )
  }

  return (
    <section className="cartao">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-borda px-4 py-5 sm:px-6">
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="font-display text-2xl text-tinta">{t('docs.titulo')}</h2>
          <p className="mt-1 max-w-prose text-sm leading-relaxed text-tinta-fraca">{t('docs.subtitulo')}</p>
        </div>
        {!erro && filtro && docs && docs.length > 0 && (
          <button type="button" className="acao-painel" onClick={() => primeiroFiltro.current?.focus()}>
            {t('docs.irAosFiltros')}
          </button>
        )}
      </header>

      {!erro && docs && contagem && onVerDocumento && (
        <AvisoIntegridadeDocumentos documentos={docs} contagem={contagem} onVerDocumento={onVerDocumento} />
      )}
      {!erro && docs !== null && onVerDocumento && (
        <CartoesDosBancos documentos={docs} competencia={competenciaDaConferencia} competencias={competenciasDosBancos} bancoAberto={bancoAberto} onSelecionarCompetencia={onSelecionarCompetenciaBancos}
          onVerDocumento={onVerDocumento} className="border-b border-borda px-4 py-4 sm:px-6" />
      )}
      {(docs !== null || erro) && onVerDocumento && (
        <FechamentoDoMes competencia={competenciaDaConferencia} fechamento={fechamento}
          onVerDocumento={onVerDocumento} onVerConferencia={abrirConferencia}
          revisao={docs && transacoesParaRevisao && !erro ? (
            <RevisaoDeVinculos competencia={competenciaDaConferencia} transacoes={transacoesParaRevisao}
              documentos={docs} onMudou={onMudou} onVerDocumento={onVerDocumento} />
          ) : undefined} />
      )}
      {!erro && docs !== null && (
        <CoberturaDocumentos documentos={docs} transacoes={transacoes} competencia={competenciaDaConferencia}
          conferenciasDaCompetencia={fechamento?.conferencias} conferenciaRef={conferenciaRef} onVerDocumento={onVerDocumento} />
      )}

      {!erro && docs !== null && transacoes !== undefined && onVerDocumento && (
        <ConferenciaVinculos transacoes={transacoes} documentos={docs} onVerDocumento={onVerDocumento} />
      )}

      <div className="px-3 py-2">
        {!erro && docs !== null && documentoSelecionado && !documentoDoLink && (
          <DocumentoNaoEncontrado onLimpar={onLimparSelecao} />
        )}
        {erro ? (
          <ErroCarregar mensagem={t(erro)} onTentar={carregar} />
        ) : docs === null ? (
          <p role="status" className="px-4 py-10 text-center text-sm text-tinta-fraca">{t('docs.carregando')}</p>
        ) : docs.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-tinta-fraca">{t('docs.vazio')}</p>
        ) : (
          <>
            {filtro && <FiltrosDoHistorico {...filtro} bancos={docs.map((d) => codigoDoBanco(d.bank))}
              encontrados={documentosFiltrados.length} total={docs.length} primeiroFiltro={primeiroFiltro} />}
            {selecionadoForaDoFiltro && (
              <section aria-label={t('docs.selecaoForaDosFiltros')} className="mb-3 border-b border-borda pb-3">
                <h3 className="px-3 py-2 text-xs font-medium text-tinta-fraca">{t('docs.selecaoForaDosFiltros')}</h3>
                <ul>{cartaoDoDocumento(documentoDoLink)}</ul>
              </section>
            )}
            {agrupados.length === 0 && (
              <p className="px-4 py-6 text-center text-sm text-tinta-fraca">{t('docs.filtrosSemResultado')}</p>
            )}
            {agrupados.length > 1 && (
              <div className="flex justify-end px-3 pt-2">
                <button type="button" onClick={alternarTodos}
                  className="min-h-11 rounded-md px-3 text-xs font-medium text-marca hover:bg-afundado">
                  {t(todosAbertos ? 'docs.fecharTodos' : 'docs.abrirTodos')}
                </button>
              </div>
            )}
            {agrupados.length > 0 && <ul className="space-y-1">
              {agrupados.map(([comp, doDoMes]) => {
                const estaAberto = aberto(comp)
                const idLista = `docs-mes-${comp || 'sem-periodo'}`
                const gastoCents = gastosPorMes
                  ? gastosPorMes.get(comp) ?? 0
                  : doDoMes.reduce((soma, d) => soma + (contagem?.get(d.id)?.totalCents ?? 0), 0)
                return (
                  <li key={comp || 'sem-periodo'}>
                    {/* O cabeçalho do mês é `sticky`: numa lista longa, rolar
                        sem ele faz a pessoa perder de vista em que mês está —
                        que é justamente a queixa que originou o agrupamento. */}
                    <button type="button" aria-expanded={estaAberto} aria-controls={estaAberto ? idLista : undefined}
                      onClick={() => alternarMes(comp)}
                      className="sticky top-0 z-10 flex min-h-11 w-full flex-wrap items-baseline gap-x-3 gap-y-1 rounded-md bg-carvao-900 px-3 py-2 text-left hover:bg-afundado">
                      <span aria-hidden className={`inline-block w-3 text-tinta-tenue transition-transform ${estaAberto ? 'rotate-90' : ''}`}>▸</span>
                      <span className="tabular text-xs uppercase tracking-[0.2em] text-tinta-tenue first-letter:uppercase">
                        {tituloCompetencia(comp, t('docs.semPeriodo'))}
                      </span>{' '}
                      <span className="text-xs text-tinta-fraca">
                        {t(doDoMes.length === 1 ? 'docs.contDoc1' : 'docs.contDocs', { n: doDoMes.length })}
                        {contagem !== null && <>{' · '}{t('docs.gastoReal', { valor: dinheiro(gastoCents) })}</>}
                      </span>
                    </button>
                    {estaAberto && (
                      <ul id={idLista} className="space-y-3 py-2">
                        {doDoMes.map(cartaoDoDocumento)}
                      </ul>
                    )}
                  </li>
                )
              })}
            </ul>}
          </>
        )}
      </div>

      <footer className="border-t border-carvao-800 px-6 py-4">
        <button
          onClick={() => setApagandoTudo(true)}
          disabled={!docs || docs.length === 0 || erro !== null || ocupado}
          className="text-xs font-medium text-falha transition-opacity hover:opacity-80 disabled:opacity-40"
        >
          {t('docs.apagarTudo')}
        </button>
      </footer>

      <Confirmacao
        aberto={confirmando !== null}
        titulo={t('docs.confApagarTitulo')}
        descricao={descricaoDoc}
        rotuloConfirmar={t('docs.apagar')}
        severidade="perigo"
        ocupado={ocupado}
        onConfirmar={() => confirmando && apagar(confirmando)}
        onCancelar={() => setConfirmando(null)}
      />

      <Confirmacao
        aberto={apagandoTudo}
        titulo={t('docs.confTudoTitulo')}
        descricao={descricaoTudo}
        rotuloConfirmar={t('docs.apagarTudoCurto')}
        severidade="perigo"
        ocupado={ocupado}
        onConfirmar={apagarGeral}
        onCancelar={() => setApagandoTudo(false)}
      />
    </section>
  )
}
