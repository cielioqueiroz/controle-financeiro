import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AnimatePresence } from 'motion/react'
import { toast } from 'sonner'
import { chaveDeErro } from './lib/erro-usuario'
import { NavPrincipal } from './navegacao/NavPrincipal'
import { NavLateral } from './navegacao/NavLateral'
import { DadosProvider, useDados } from './dados/DadosProvider'
import { ImportacaoProvider } from './dados/ImportacaoProvider'
// As sete páginas entram ESTÁTICAS, e isso foi MEDIDO, não presumido
// (13/08). Fatiar as quatro rotas secundárias com `lazy()` move 31 kB crus
// (~10 kB gzip) para fora da primeira pintura: 271,6 → 264,6 kB gzip, 2,6%.
// Em troca, cada navegação vira um download que pode falhar — e falha de
// chunk depois de um deploy já é problema conhecido aqui (`lib/chunk.ts`
// existe por causa disso, no PDF). Trocar 2,6% por uma tela que pode não
// abrir não se paga.
//
// O aviso de "chunk > 500 kB" do build é sobre o VENDOR, não sobre estas
// páginas: elas são ~3% do pacote. Ver o ESTADO-ATUAL para o que de fato
// pesa e por que não está ao nosso alcance hoje.
import { Faturas } from './paginas/Faturas'
import { Categorias } from './paginas/Categorias'
import { Painel } from './paginas/Painel'
import { Lancamentos } from './paginas/Lancamentos'
import { Recorrencias } from './paginas/Recorrencias'
import { Importacao } from './paginas/Importacao'
import { SituacaoFinanceira } from './paginas/SituacaoFinanceira'
import { Relatorios } from './paginas/Relatorios'
import { Cabecalho } from './ui/Cabecalho'
import { PaletaComandos } from './ui/PaletaComandos'
import { Tutorial } from './ui/Tutorial'
import { Ajuda } from './ui/ajuda/Ajuda'
import { EditarPerfil } from './ui/EditarPerfil'
import { Notificacoes } from './ui/Notificacoes'
import { AberturaTutorial } from './ui/AberturaTutorial'
import { AvisoDadosParciais } from './ui/AvisoDadosParciais'
import { AvisoVersaoNova } from './ui/AvisoVersaoNova'
import { TelaAcesso } from './ui/acesso/TelaAcesso'
import { AvisoConfirmarEmail } from './ui/acesso/AvisoConfirmarEmail'
import { Rodape } from './ui/Rodape'
import { Auth } from './ui/acesso/Auth'
import { comoChamar, marcarTutorialVisto, reabrirTutorial, lerApelido } from './lib/perfil'
import { useT } from './i18n/IdiomaProvider'
import { useDiscreto } from './dados/DiscretoProvider'
import { aplicarTema, useTema } from './lib/tema'
import { gravarPreferencias, sincronizarPreferencias } from './aplicacao/comandos/preferencias'
import { aquecerNeon, neonConfigurado, obterNeon } from './lib/neon'
import { lerTokenDaUrl } from './lib/url-token'
import { avisarSaida, ouvirSaida } from './lib/sessao-canal'
import { lerInicioDaSessao, limparRetornoGoogle, limparSessaoDaAba, marcarSessaoDaAba } from './lib/sessao-da-aba'
import { sessaoAindaVale, usuarioDaSessao, type UsuarioRemoto } from './lib/sessao-remota'
import { puxarRegras } from './aplicacao/consultas/regras'
import type { Regra } from './domain/categorize/regras'

async function sessaoDoSdk(): Promise<UsuarioRemoto | false | null> {
  const neon = await obterNeon().catch(() => null)
  if (!neon) return null
  const resposta = await neon.auth.getSession().catch(() => null)
  if (!resposta || resposta.error) return null
  if (!resposta.data?.session) return false
  const usuario = resposta.data.user
  return {
    id: usuario?.id,
    nome: usuario?.name ?? null, email: usuario?.email ?? null, emailVerificado: usuario?.emailVerified,
  }
}

export default function App() {
  const [logado, setLogado] = useState(false)
  const [usuario, setUsuario] = useState<UsuarioRemoto | null>(null)
  const versaoDaSessao = useRef(0)
  /** Regras aprendidas com as correções do usuário. Carregadas no login e
   *  recarregadas quando ele corrige uma compra, para que a prévia da
   *  próxima importação já reflita a correção. */
  const [regras, setRegras] = useState<Regra[]>([])
  /** Os dois modais de conta. Moravam no `Cabecalho` porque só o menu de
   *  conta os abria; o menu desceu para a `NavLateral` em 2026-08-31 e
   *  agora DOIS lugares o abrem (a calha no desktop, o cabeçalho no
   *  celular). Estado duplicado seria um tutorial aberto por um e fechado
   *  pelo outro. */
  const [mostrarTutorial, setMostrarTutorial] = useState(false)
  const [mostrarPerfil, setMostrarPerfil] = useState(false)
  const [mostrarAjuda, setMostrarAjuda] = useState(false)
  const [mostrarComandos, setMostrarComandos] = useState(false)
  /** O apelido e a cor do avatar são lidos do aparelho a cada pintura; quando
   *  a sincronização do login os troca, alguém precisa pedir a pintura. */
  const [, repintar] = useReducer((n: number) => n + 1, 0)

  // Quem decide abrir o tutorial sozinho é o `<AberturaTutorial/>`, lá
  // dentro do DadosProvider — a regra passou a depender de a conta ter ou
  // não lançamento, e essa resposta só existe abaixo das rotas. Aqui ficou
  // só o estado do modal, que dois lugares abrem (a calha e o cabeçalho).
  const { t } = useT()
  // Lido na montagem. Quem clica no link do e-mail quer redefinir, mesmo já
  // tendo sessão ativa — por isso o token vence o `logado` abaixo NA ENTRADA.
  // Essa precedência só vale até o fluxo de recuperação terminar: o próprio
  // Auth chama de volta (onRecuperacaoConcluida) para soltar o token quando
  // a redefinição acaba, por qualquer saída — daí o setter existir.
  const [tokenReset, setTokenReset] = useState(() => lerTokenDaUrl(window.location.search))
  const [inicioDaSessao] = useState(() => tokenReset ? 'abertura' : lerInicioDaSessao())

  /** Sem regras o app ainda funciona (cai nas globais), então falha aqui
   *  não interrompe nada — `puxarRegras` já devolve [] em erro. */
  const recarregarRegras = useCallback(async () => {
    const versao = versaoDaSessao.current
    const novas = await puxarRegras()
    if (versaoDaSessao.current === versao) setRegras(novas)
  }, [])

  const encerrarAba = useCallback(() => {
    versaoDaSessao.current += 1
    limparSessaoDaAba()
    setLogado(false)
    setUsuario(null)
    setRegras([])
  }, [])

  const aplicarSessaoDoSdk = useCallback((quem: UsuarioRemoto | false) => {
    if (!quem) {
      encerrarAba()
      return
    }
    marcarSessaoDaAba()
    setLogado(true)
    setUsuario(quem)
    void recarregarRegras()
  }, [encerrarAba, recarregarRegras])

  async function checarSessao() {
    const versao = ++versaoDaSessao.current
    const quem = await sessaoDoSdk()
    if (quem !== null && versaoDaSessao.current === versao) aplicarSessaoDoSdk(quem)
  }

  async function sair() {
    // Saudação pelo mesmo nome usado no cabeçalho, para a despedida soar
    // como continuação da conversa.
    const quem = comoChamar(usuario?.nome, usuario?.email)
    try {
      const resposta = await (await obterNeon())?.auth.signOut()
      if (resposta?.error) throw new Error(resposta.error.message)
      toast.success(t('header.ateLogo', { quem }), {
        description: t('header.sessaoEncerrada'),
      })
    } catch (err) {
      toast.error(t(chaveDeErro(err, 'erro.sair')))
    } finally {
      encerrarAba()
      avisarSaida()
    }
  }

  /** Os dados saíram pelo perfil. Com o login junto, é uma saída da conta
   *  como qualquer outra (e as outras abas caem também). Sem ele, a conta
   *  continua e recarregar é o jeito honesto de mostrá-la vazia: o histórico
   *  em memória, as regras e os providers ainda guardam o que foi apagado. */
  function dadosExcluidos(loginExcluido: boolean) {
    if (!loginExcluido) {
      window.history.replaceState(window.history.state, '', '/')
      window.location.reload()
      return
    }
    encerrarAba()
    void obterNeon()
      .then((neon) => neon?.auth.signOut())
      .catch(() => {})
    avisarSaida()
  }

  /** ## Em uma recarga autorizada, a mais rápida decide a tela
   *
   *  O SDK entra por import dinâmico (242 kB, quase todos `zod` — ver
   *  `lib/neon.ts`), e a primeira pintura não o espera. Mas quem já está
   *  logado não pode ver a tela de entrar enquanto o chunk baixa: seria
   *  trocar bytes por piscada, e piscada é justamente o que o script inline
   *  do `index.html` existe para evitar no tema.
   *
   *  Então saem DUAS perguntas ao mesmo tempo:
   *
   *  1. `usuarioDaSessao()` — `GET /get-session` por `fetch` puro, sem SDK.
   *     É uma requisição contra 242 kB de download, então ela chega primeiro
   *     e já dá para trocar de tela. **O piscar fica menor do que era antes
   *     desta mudança**, não maior.
   *  2. `sessaoDoSdk()` — o SDK de verdade, que é quem assina as consultas.
   *     A resposta do SDK substitui a primeira quando chega por último e
   *     torna a outra desnecessária quando chega primeiro.
   *
   *  ⚠️ **`null` não decide nada.** Rede fora devolve `null` de "não sei", e
   *  aí a tela continua no que estava até o SDK falar. */
  useEffect(() => {
    if (!neonConfigurado) return

    // Antecipa o download para quem vai digitar e-mail e senha.
    aquecerNeon()
    limparRetornoGoogle()
    if (inicioDaSessao === 'abertura') {
      limparSessaoDaAba()
      return
    }

    let vivo = true
    let sdkDecidiu = false
    const versao = versaoDaSessao.current
    if (inicioDaSessao === 'recarga') {
      void usuarioDaSessao().then((quem) => {
        if (!vivo || sdkDecidiu || quem === null || versaoDaSessao.current !== versao) return
        setLogado(Boolean(quem))
        setUsuario(quem || null)
      })
    }

    void sessaoDoSdk().then((quem) => {
      if (!vivo || quem === null || versaoDaSessao.current !== versao) return
      sdkDecidiu = true
      aplicarSessaoDoSdk(quem)
    })
    return () => {
      vivo = false
    }
  }, [aplicarSessaoDoSdk, inicioDaSessao])

  // Outra aba saiu da conta: esta cai junto.
  //
  // ⚠️ Derruba DIRETO, sem reconsultar a sessão. O SDK do Neon guarda a
  // sessão em memória e o `getSession` responde do cache sem tocar na rede
  // (é o mesmo cache que fez o aviso de e-mail confirmado não sumir em
  // 13/08): perguntar a ele aqui ouviria "ainda logado" e a aba continuaria
  // mostrando dado financeiro de uma conta sem sessão.
  //
  // O `signOut` em segundo plano limpa o SDK desta aba. Também tenta
  // encerrar a sessão remota se a saída original falhou.
  useEffect(() => {
    return ouvirSaida(() => {
      encerrarAba()
      void obterNeon()
        .then((neon) => neon?.auth.signOut())
        .catch(() => {})
      toast.info(t('header.saiuNoutraAba'))
    })
  }, [encerrarAba, t])

  // Rede de segurança do aviso acima: ao voltar para a aba, confere a sessão
  // NO SERVIDOR.
  //
  // Cobre o que o canal entre abas não alcança — a aba que o navegador
  // suspendeu e não recebeu a mensagem, e o logout feito noutro navegador ou
  // noutro aparelho, onde não existe canal comum.
  //
  // ⚠️ Só derruba com um "não há sessão" EXPLÍCITO (`false`). `null` é "não
  // sei" — rede fora, servidor intermitente — e deslogar quem está sem
  // internet trocaria um defeito por outro pior.
  //
  // O intervalo mínimo existe porque `visibilitychange` dispara a cada
  // alt-tab: sem ele, quem trabalha com duas janelas lado a lado geraria uma
  // requisição por troca de foco.
  useEffect(() => {
    if (!logado) return
    let ultima = Date.now()
    const INTERVALO = 10_000

    async function conferir() {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - ultima < INTERVALO) return
      ultima = Date.now()
      const versao = versaoDaSessao.current
      if ((await sessaoAindaVale()) === false && versaoDaSessao.current === versao) {
        encerrarAba()
        void obterNeon()
          .then((neon) => neon?.auth.signOut())
          .catch(() => {})
        toast.info(t('header.sessaoTerminou'))
      }
    }

    document.addEventListener('visibilitychange', conferir)
    window.addEventListener('focus', conferir)
    return () => {
      document.removeEventListener('visibilitychange', conferir)
      window.removeEventListener('focus', conferir)
    }
  }, [encerrarAba, logado, t])

  // Com Neon configurado e sem login → tela de entrar. Token de redefinição
  // na URL também leva ao card, mesmo com sessão ativa.
  const precisaLogin = neonConfigurado && (!logado || Boolean(tokenReset))

  useEffect(() => {
    function abrirComAtalho(event: KeyboardEvent) {
      if (!logado || tokenReset) return
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setMostrarComandos(true)
      }
    }
    window.addEventListener('keydown', abrirComAtalho)
    return () => window.removeEventListener('keydown', abrirComAtalho)
  }, [logado, tokenReset])

  // Saída antecipada: a tela de acesso não compartilha nada com a tela
  // logada além do fundo e dos toasts. Todos os hooks já rodaram acima —
  // este return não pode subir daqui, sob pena de quebrar a ordem deles.
  if (precisaLogin) {
    return (
      <div className="min-h-dvh">
        {/* <Notificacoes /> ocupa a MESMA posição neste <div> raiz nos dois
            returns (aqui e no de baixo). É a reconciliação posicional do
            React que deixa o toast "Até logo" sobreviver à transição
            logado→deslogado; mover um dos dois quebra isso em silêncio.
            (O <FundoAnimado/> em three.js dividia esta posição e saiu em
            2026-08-07 — era decoração de 515 kB.) */}
        <Notificacoes />
        <AvisoVersaoNova />
        <TelaAcesso>
          <Auth
            onAutenticado={checarSessao}
            tokenReset={tokenReset}
            onRecuperacaoConcluida={() => {
              setTokenReset(null)
              // F1: uma sessão de OUTRA conta pode continuar ativa neste
              // navegador (quem clicou no link não precisa ser quem estava
              // logado). Sem isto, precisaLogin vira false assim que o
              // token some e o Dashboard da sessão antiga reaparece por
              // cima — mesmo a UI tendo acabado de dizer "entre com a
              // senha nova". Aqui só forçamos o card de entrar a aparecer
              // sempre que a recuperação termina.
              encerrarAba()
            }}
          />
        </TelaAcesso>
      </div>
    )
  }

  return (
    <BrowserRouter>
      {/* Acima das <Routes> de propósito: é isso que faz um PDF já lido
          sobreviver a uma ida ao Painel e volta. Ver ImportacaoProvider. */}
      <ImportacaoProvider regras={regras} logado={logado}>
        {/* Duas colunas a partir de `lg`: a calha da NavLateral e o corpo.
            Abaixo disso a calha não existe e o `flex` não tem o que
            arranjar — por isso ele só liga em `lg`. */}
        <div className="min-h-dvh lg:flex">
          <Notificacoes />
          <AvisoVersaoNova />

          {logado && <SincronizarPreferencias onAplicadas={repintar} />}

          {logado && (
            <NavLateral
              usuario={usuario}
              onSair={sair}
              onVerTutorial={() => {
                reabrirTutorial()
                setMostrarTutorial(true)
              }}
              onEditarPerfil={() => setMostrarPerfil(true)}
            />
          )}

          {/* `min-w-0`: filho de flex não encolhe abaixo do min-content sem
              isto, e o corpo (que tem tabela e gráfico) empurraria a calha
              para fora da tela. Mesma armadilha do grid em Recorrências. */}
          <main className="relative z-10 mx-auto w-full min-w-0 max-w-[104rem] px-4 py-8 sm:px-6 sm:py-10 lg:px-10">
            <Cabecalho
              logado={logado}
              usuario={usuario}
              onSair={sair}
              onVerTutorial={() => {
                reabrirTutorial()
                setMostrarTutorial(true)
              }}
              onEditarPerfil={() => setMostrarPerfil(true)}
              onAbrirAjuda={() => setMostrarAjuda(true)}
              onAbrirComandos={() => setMostrarComandos(true)}
            />

            {logado && (
              <PaletaComandos
                key={mostrarComandos ? 'aberta' : 'fechada'}
                aberto={mostrarComandos}
                onFechar={() => setMostrarComandos(false)}
              />
            )}

            {/* Só com o servidor dizendo explicitamente `false`: quando o campo
                não vem (SDK antigo, sessão de outro provedor), a ausência de
                aviso é melhor que um alarme falso pedindo para confirmar algo
                que já está confirmado. */}
            {logado && usuario?.email && usuario.emailVerificado === false && (
              // Confirmou: o aviso some AQUI, na hora, sem rechecar a sessão.
              //
              // Rechecar era o que estava escrito até 13/08 — e não funcionava: o
              // `@neondatabase/auth` guarda a sessão em memória e o `beforeFetch`
              // do `getSession` responde do cache sem tocar na rede, com TTL igual
              // à validade do JWT. A recheca devolvia o mesmo `emailVerified:
              // false` de antes, e a faixa continuava na tela até o F5 (que zera a
              // memória do processo). Hoje seria pior: sobrescreveria este `true`
              // de volta para `false`.
              //
              // O 200 do `/email-otp/verify-email` é a confirmação: o servidor já
              // gravou. A próxima leitura real da sessão concorda — é por isso que
              // recarregar a página fazia o aviso sumir.
              <AvisoConfirmarEmail
                email={usuario.email}
                onConfirmado={() => setUsuario((u) => (u ? { ...u, emailVerificado: true } : u))}
              />
            )}

            {/* A horizontal continua sendo a navegação do celular: uma
                calha de 16rem num viewport de 390px levaria metade da tela.
                As duas leem a mesma ROTAS. */}
            {logado && (
              <div className="lg:hidden">
                <NavPrincipal />
              </div>
            )}

            {logado ? (
              // O provider fica DENTRO do ramo logado de propósito: ele busca o
              // histórico na montagem, e montá-lo deslogado (ou no modo "importa
              // e vê") seria uma ida ao banco sem sessão.
              <DadosProvider>
                <AvisosDoHistorico />
                <AberturaTutorial onAbrir={() => setMostrarTutorial(true)} />
                <Routes>
                  <Route path="/" element={<Painel key={usuario?.id} perfilId={usuario?.id} onAprendeu={recarregarRegras} />} />
                  <Route
                    path="/lancamentos"
                    element={<Lancamentos perfilId={usuario?.id} onAprendeu={recarregarRegras} />}
                  />
                  <Route path="/faturas" element={<Faturas perfilId={usuario?.id} />} />
                  <Route
                    path="/categorias"
                    element={<Categorias onAprendeu={recarregarRegras} />}
                  />
                  <Route path="/recorrencias" element={<Recorrencias />} />
                  <Route path="/minha-situacao-financeira" element={<SituacaoFinanceira />} />
                  <Route path="/relatorios" element={<Relatorios />} />
                  <Route path="/importar" element={<Importacao />} />
                  {/* URL desconhecida volta ao Painel em vez de tela branca. */}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </DadosProvider>
            ) : (
              // Modo "importa e vê": sem Neon configurado não há sessão, nem
              // histórico para navegar — só a importação avulsa.
              <Importacao />
            )}

            <Rodape className="mt-16" />
          </main>

          <AnimatePresence>
            {mostrarTutorial && logado && (
              <Tutorial
                nome={comoChamar(usuario?.nome, usuario?.email)}
                onFechar={() => {
                  marcarTutorialVisto()
                  setMostrarTutorial(false)
                }}
              />
            )}
            {mostrarAjuda && (
              <Ajuda
                onFechar={() => setMostrarAjuda(false)}
                onVerTutorial={() => {
                  reabrirTutorial()
                  setMostrarTutorial(true)
                }}
              />
            )}
            {mostrarPerfil && logado && (
              <EditarPerfil
                nomeAtual={usuario?.nome ?? ''}
                emailAtual={usuario?.email ?? null}
                apelidoAtual={lerApelido() ?? ''}
                onFechar={() => setMostrarPerfil(false)}
                onSalvo={checarSessao}
                onDadosExcluidos={dadosExcluidos}
              />
            )}
          </AnimatePresence>
        </div>
      </ImportacaoProvider>
    </BrowserRouter>
  )
}

function AvisosDoHistorico() {
  const { errosParciais, carregando, erro, recarregar } = useDados()
  if (carregando || erro) return null
  return <AvisoDadosParciais falhas={errosParciais} onTentar={() => void recarregar()} />
}

/** Traz as preferências da conta no login e leva de volta o que mudar.
 *
 *  Observa o idioma, o tema e o modo discreto **venham de onde vierem** — o
 *  perfil, o seletor e os dois botões do cabeçalho —, em vez de cada controle
 *  lembrar de gravar: o próximo botão que mexer nisso já sincroniza sem
 *  ninguém saber que este componente existe.
 *
 *  ⚠️ Nada sobe antes de a sincronização do login terminar. Subir antes
 *  escreveria o estado do APARELHO por cima do da conta, e a conta perderia
 *  exatamente o que o login veio buscar. A aplicação do que chegou também
 *  não sobe de volta: `enviado` guarda o que acabou de ser aplicado. */
function SincronizarPreferencias({ onAplicadas }: { onAplicadas: () => void }) {
  const { idioma, setIdioma } = useT()
  const { discreto, definir } = useDiscreto()
  const tema = useTema()
  const enviado = useRef<string | null>(null)

  useEffect(() => {
    let vivo = true
    void sincronizarPreferencias().then((p) => {
      if (!vivo) return
      if (p.idioma) setIdioma(p.idioma)
      // Tema nulo é "não escolheu": vale o escuro, e o aparelho não guarda
      // nada — guardar o padrão o transformaria em escolha.
      if (p.tema) aplicarTema(p.tema)
      else document.documentElement.dataset.theme = 'dark'
      if (p.discreto !== null) definir(p.discreto)
      enviado.current = [p.idioma ?? idioma, p.tema ?? 'dark', p.discreto ?? discreto].join('|')
      onAplicadas()
    })
    return () => {
      vivo = false
    }
    // Uma vez por login: o componente monta com o galho logado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (enviado.current === null) return
    const agora = [idioma, tema, discreto].join('|')
    if (agora === enviado.current) return
    enviado.current = agora
    void gravarPreferencias({ idioma, tema, discreto })
  }, [idioma, tema, discreto])

  return null
}
