import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Celebracao } from '../ui/Celebracao'
import { useT } from '../i18n/IdiomaProvider'
import { chaveDeErro } from '../lib/erro-usuario'
import { classificarFalha, type FalhaImportacao } from '../lib/falha-importacao'
import { ArquivoIlegivelError, ArquivoVazioError } from '../domain/pdf/load'
import { lerDocumentoPdf } from '../domain/pdf/ler-documento'
import { ExtratoOfxError, lerExtratoOfx, MAX_OFX_BYTES } from '../domain/parsers/ofx'
import { validar } from '../domain/validate/checksum'
import { dataLongaDe } from '../domain/normalize/data'
import { isoLocal } from '../domain/normalize/date'
import type { ItemDaImportacao } from './resumo-da-importacao'
import { salvarDocumento } from '../aplicacao/comandos/importacao'
import type { Regra } from '../domain/categorize/regras'
import type { DocKind } from '../domain/pdf/detect'
import type { ParseResult } from '../domain/parsers/types'

export type EstadoImport =
  | { fase: 'vazio' }
  | { fase: 'lendo'; nome: string }
  | { fase: 'pronto'; kind: DocKind; result: ParseResult; bytes: ArrayBuffer; nome: string; formato?: 'ofx' }
  /** O documento não entrou, e a tela precisa dizer POR QUÊ.
   *
   *  É fase, e não toast, porque a pessoa precisa da explicação depois de
   *  ela aparecer — para reler, para decidir o que fazer, para fotografar.
   *  Ver `lib/falha-importacao.ts`. */
  | { fase: 'falhou'; falha: FalhaImportacao }

type FluxoImportacao = {
  estado: EstadoImport
  /** Regras aprendidas, para a prévia já mostrar as correções do usuário. */
  regras: Regra[]
  /** Sem sessão dá para ler o PDF e ver a prévia, mas não para gravar. */
  logado: boolean
  salvando: boolean
  /** Ligado por um instante quando um documento acaba de ser gravado. A
   *  página de importação o consome para levar de volta ao Painel. */
  recemSalvo: boolean
  /** Quantos documentos foram gravados nesta sessão. É o sinal que o
   *  `DadosProvider` escuta para reler o histórico.
   *
   *  CONTADOR, e não o `recemSalvo` acima, de propósito: aquele é
   *  CONSUMIDO pela página de importação assim que ela navega, e dois
   *  efeitos disparando no mesmo commit correriam entre si — quem lesse
   *  depois acharia `false` e não releria nada. Um contador que só cresce
   *  não tem corrida: cada valor novo é um evento. */
  salvos: number
  avisarRevisaoSalva: () => void
  /** Onde a fila está: `{ atual: 2, total: 5 }`. `null` fora de uma leva.
   *
   *  Existe porque importar cinco documentos e não saber em qual deles se
   *  está é pior que importar um por um — a pessoa perde a conta do que já
   *  conferiu. */
  progresso: { atual: number; total: number } | null
  /** Aceita um arquivo ou vários. Vários viram FILA: o app lê um, mostra a
   *  prévia, espera a decisão, e só então começa o próximo. */
  importar: (entrada: File | File[]) => Promise<void>
  salvar: () => Promise<void>
  /** Descarta o documento na tela e passa ao próximo da fila. */
  limpar: () => void
  /** Sai de uma falha de leitura sem sair da tela de importação. */
  descartarFalha: () => void
  /** Abandona a leva inteira, incluindo o que está na tela. */
  cancelarFila: () => void
  consumirRecemSalvo: () => void
  resumoDaImportacao: ItemDaImportacao[] | null
}

function itemDescartado(
  pronto: Extract<EstadoImport, { fase: 'pronto' }>, motivoGravacao: ItemDaImportacao['motivo'],
): ItemDaImportacao {
  const motivo = motivoGravacao ?? (validar(pronto.result).status === 'diverge' ? 'importar.toastNaoFechou' : undefined)
  return { nome: pronto.nome, estado: motivo ? 'falhou' : 'ignorado', motivo }
}

const Ctx = createContext<FluxoImportacao | null>(null)

const ehOfx = (file: File) => /\.ofx$/i.test(file.name)
  || file.type === 'application/x-ofx' || file.type === 'application/ofx'

async function lerBytesOfx(file: File): Promise<ArrayBuffer> {
  if (file.size > MAX_OFX_BYTES) throw new ExtratoOfxError('grande', 'OFX excede 5 MB')
  let bytes: ArrayBuffer
  try {
    bytes = await file.arrayBuffer()
  } catch (erro) {
    throw new ArquivoIlegivelError(erro)
  }
  if (bytes.byteLength === 0) throw new ArquivoVazioError()
  return bytes
}

async function lerDocumento(file: File) {
  if (ehOfx(file)) {
    const bytes = await lerBytesOfx(file)
    return { bytes, ...lerExtratoOfx(bytes) }
  }
  return lerDocumentoPdf(file)
}

/** Dono do fluxo de importação: ler o documento, mostrar a prévia, gravar.
 *
 *  Precisa ficar ACIMA das rotas, e é essa a razão de existir. O estado
 *  sobrevive à navegação — sair para o Painel e voltar não pode perder um
 *  PDF já lido esperando confirmação —, então mover isto para dentro da
 *  página `Importacao` quebraria o comportamento em silêncio: nenhum teste
 *  cobre a ida e volta.
 *
 *  Envolve os DOIS galhos (logado e "importa e vê"): o segundo não tem
 *  rotas, mas tem a mesma tela de importação. */
export function ImportacaoProvider({
  regras,
  logado,
  children,
}: {
  regras: Regra[]
  logado: boolean
  children: ReactNode
}) {
  const [estado, setEstado] = useState<EstadoImport>({ fase: 'vazio' })
  const [salvando, setSalvando] = useState(false)
  const [recemSalvo, setRecemSalvo] = useState(false)
  const [salvos, setSalvos] = useState(0)
  const [progresso, setProgresso] = useState<{ atual: number; total: number } | null>(null)
  /** Os arquivos que ainda não foram lidos.
   *
   *  ⚠️ **`ref`, e não `state`.** Avançar a fila é "tira o próximo E começa a
   *  ler", e pôr o "começa a ler" dentro de um atualizador de estado seria
   *  efeito colateral num lugar que o React pode chamar duas vezes (é o que
   *  o StrictMode faz). O `ref` guarda a fila; o `progresso` acima é a cópia
   *  que a tela lê. */
  const filaRef = useRef<File[]>([])
  const itensDaLeva = useRef<ItemDaImportacao[] | null>(null)
  const falhaAoSalvar = useRef<ItemDaImportacao['motivo']>(undefined)
  const processando = useRef(false)
  const [resumoDaImportacao, setResumoDaImportacao] = useState<ItemDaImportacao[] | null>(null)
  const [celebrando, setCelebrando] = useState(false)
  const { t } = useT()

  /** Lê UM arquivo e para na prévia. Não mexe na fila.
   *
   *  ⚠️ **Um `catch` só, e nenhum toast de erro.** Antes eram dois blocos
   *  com seis ramos entre eles, e o ramo final — `toast.error('não consegui
   *  ler')` — engolia todo erro que ninguém tinha previsto. Hoje qualquer
   *  falha vai para o mesmo lugar: `classificarFalha`, que sabe distinguir
   *  as causas, e a fase `falhou`, que fica na tela. */
  const ler = useCallback(async (file: File) => {
    setEstado({ fase: 'lendo', nome: file.name })
    try {
      const { bytes, kind, result } = await lerDocumento(file)
      const v = validar(result)
      setEstado({ fase: 'pronto', kind, result, bytes, nome: file.name, ...(result.formato && { formato: result.formato }) })

      if (v.status === 'confere') {
        toast.success(t('importar.toastConfere', { n: v.contagem }))
        setCelebrando(true) // bateu ao centavo: momento de confete
      } else if (v.status === 'sem-gabarito') {
        toast.warning(t('importar.toastSemGabarito', { n: v.contagem }))
      } else {
        toast.error(t('importar.toastNaoFechou'))
      }
    } catch (err) {
      setEstado({ fase: 'falhou', falha: classificarFalha(err, file.name) })
    }
    // `t` fora das dependências de propósito: as frases de falha são
    // resolvidas na TELA, a partir das chaves guardadas no estado, então
    // trocar de idioma retraduz a falha que já está lá sem reler o PDF.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** No celular, `type` chega vazio ou `application/octet-stream` com
   *  frequência (arquivo vindo do WhatsApp, do Drive, de um gerenciador de
   *  arquivos), e o nome nem sempre traz a extensão. Recusar por aí barrava
   *  PDF legítimo com a frase errada — "isso não parece um PDF" sobre um
   *  extrato que era, sim, um PDF.
   *
   *  Quem decide de verdade são os BYTES, em `lerBytes`. Aqui só se
   *  descarta o que é declaradamente outra coisa (a foto que veio junto na
   *  seleção múltipla). */
  const ehDocumento = (f: File) =>
    ehOfx(f) ||
    /\.pdf$/i.test(f.name) ||
    f.type === 'application/pdf' ||
    f.type === '' ||
    f.type === 'application/octet-stream'

  const importar = useCallback(
    async (entrada: File | File[]) => {
      if (processando.current || estado.fase !== 'vazio') return
      const todos = Array.isArray(entrada) ? entrada : [entrada]
      const documentos = todos.filter(ehDocumento)
      const ignorados = todos.filter((file) => !ehDocumento(file))
      if (ignorados.length > 0) {
        toast.error(documentos.length === 0
          ? t('importar.formatoInvalido')
          : t('importar.ignorados', { n: ignorados.length }))
      }
      const itens: ItemDaImportacao[] = ignorados.map(({ name }) => ({ nome: name, estado: 'ignorado' }))
      if (documentos.length === 0) {
        if (todos.length > 1) setResumoDaImportacao(itens)
        return
      }

      const [primeiro, ...resto] = documentos
      processando.current = true
      filaRef.current = resto
      itensDaLeva.current = todos.length > 1 ? itens : null
      falhaAoSalvar.current = undefined
      setResumoDaImportacao(null)
      setProgresso({ atual: 1, total: documentos.length })
      try {
        await ler(primeiro)
      } finally {
        processando.current = false
      }
    },
    [estado.fase, ler, t],
  )

  const concluir = useCallback((navegar: boolean) => {
    const itens = itensDaLeva.current
    filaRef.current = []
    itensDaLeva.current = null
    falhaAoSalvar.current = undefined
    setProgresso(null)
    setEstado({ fase: 'vazio' })
    if (itens) setResumoDaImportacao(itens)
    else if (navegar) setRecemSalvo(true)
  }, [])

  const avancar = useCallback(async (item: ItemDaImportacao, navegar: boolean) => {
    itensDaLeva.current?.push(item)
    falhaAoSalvar.current = undefined
    const proximo = filaRef.current.shift()
    if (proximo) {
      setProgresso((p) => (p ? { ...p, atual: p.atual + 1 } : p))
      await ler(proximo)
    } else {
      concluir(navegar)
    }
  }, [concluir, ler])

  const salvar = useCallback(async () => {
    if (processando.current || estado.fase !== 'pronto') return
    processando.current = true
    setSalvando(true)
    try {
      const r = await salvarDocumento(estado.result, estado.kind, estado.bytes, estado.nome, regras)
      const competencia = estado.result.period ? isoLocal(estado.result.period.end).slice(0, 7) : undefined
      if (r.status === 'salvo') {
        toast.success(
          r.jaExistiam > 0
            ? t('salvar.okComExistentes', { n: r.inseridas, ja: r.jaExistiam })
            : t('salvar.okNovos', { n: r.inseridas }),
        )
        setSalvos((n) => n + 1)
        await avancar({ estado: 'salvo', nome: estado.nome, documentoId: r.documentId, competencia }, true)
      } else if (r.status === 'documento-duplicado') {
        toast.warning(t('salvar.duplicado', { data: dataLongaDe(new Date(r.importadoEm)) }))
        // A gravação anterior pode ter concluído e perdido só a resposta.
        setSalvos((n) => n + 1)
        await avancar({ estado: 'existente', nome: estado.nome, competencia }, true)
      }
    } catch (err) {
      const motivo = chaveDeErro(err, 'salvar.falha', 'importacao')
      falhaAoSalvar.current = motivo
      toast.error(t(motivo))
    } finally {
      processando.current = false
      setSalvando(false)
    }
  }, [estado, regras, t, avancar])

  const resolverSemSalvar = useCallback((item: ItemDaImportacao, navegar: boolean) => {
    if (processando.current) return
    processando.current = true
    void avancar(item, navegar).finally(() => { processando.current = false })
  }, [avancar])

  const limpar = useCallback(() => {
    if (estado.fase === 'pronto') resolverSemSalvar(itemDescartado(estado, falhaAoSalvar.current), true)
  }, [estado, resolverSemSalvar])

  const descartarFalha = useCallback(() => {
    if (estado.fase === 'falhou') resolverSemSalvar({
      nome: estado.falha.arquivo, estado: 'falhou', motivo: estado.falha.titulo,
    }, false)
  }, [estado, resolverSemSalvar])

  const cancelarFila = useCallback(() => {
    if (processando.current) return
    if (estado.fase === 'pronto') itensDaLeva.current?.push(itemDescartado(estado, falhaAoSalvar.current))
    if (estado.fase === 'falhou') itensDaLeva.current?.push({
      nome: estado.falha.arquivo, estado: 'falhou', motivo: estado.falha.titulo,
    })
    const restantes = filaRef.current.map(({ name }): ItemDaImportacao => ({ nome: name, estado: 'pendente' }))
    itensDaLeva.current?.push(...restantes)
    concluir(false)
    if (restantes.length > 0) toast.warning(t('fila.cancelada', { n: restantes.length }))
  }, [concluir, estado, t])
  const consumirRecemSalvo = useCallback(() => setRecemSalvo(false), [])
  const avisarRevisaoSalva = useCallback(() => setSalvos((n) => n + 1), [])

  const valor = useMemo(
    () => ({
      estado,
      regras,
      logado,
      salvando,
      recemSalvo,
      salvos,
      avisarRevisaoSalva,
      progresso,
      importar,
      salvar,
      limpar,
      descartarFalha,
      cancelarFila,
      consumirRecemSalvo,
      resumoDaImportacao,
    }),
    [
      estado,
      regras,
      logado,
      salvando,
      recemSalvo,
      salvos,
      avisarRevisaoSalva,
      progresso,
      importar,
      salvar,
      limpar,
      descartarFalha,
      cancelarFila,
      consumirRecemSalvo,
      resumoDaImportacao,
    ],
  )

  return (
    <Ctx.Provider value={valor}>
      {children}
      {/* Mora aqui porque quem dispara o confete é o `importar` acima. Vai
          para um Portal (ver Celebracao.tsx), então a posição na árvore não
          afeta o layout. */}
      <Celebracao ativo={celebrando} onFim={() => setCelebrando(false)} />
    </Ctx.Provider>
  )
}

/** Lança fora do provider, como o `useDados`: é erro de programação, e
 *  falhar alto no teste é melhor que uma tela de importação inerte. */
export function useImportacao(): FluxoImportacao {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useImportacao precisa estar dentro de <ImportacaoProvider>')
  return ctx
}

/** A variante que NÃO lança, para quem só quer saber se houve importação.
 *
 *  É a mesma distinção que o projeto já faz entre `useDados` (lança: uma
 *  página fora da árvore é erro) e `useDiscreto` (padrão seguro: um
 *  componente isolado num teste não deve quebrar por causa de um modo de
 *  exibição). Aqui a ausência é legítima e prevista: o `DadosProvider` é
 *  montado sem o de importação na folha de provas e em vários testes de
 *  página, e ali simplesmente não há importação para escutar. */
export function useImportacaoOpcional(): FluxoImportacao | null {
  return useContext(Ctx)
}
