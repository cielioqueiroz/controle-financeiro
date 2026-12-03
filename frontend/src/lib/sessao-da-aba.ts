const CHAVE_ABA = 'cf:sessao-aba'
const CHAVE_GOOGLE = 'cf:retorno-google'
const PARAMETRO_GOOGLE = 'retornoGoogle'

type InicioDeSessao = 'abertura' | 'recarga' | 'google'

export function lerInicioDaSessao(): InicioDeSessao {
  try {
    const params = new URLSearchParams(window.location.search)
    const retorno = params.get(PARAMETRO_GOOGLE)
    if (retorno && !params.has('error') && sessionStorage.getItem(CHAVE_GOOGLE) === retorno) {
      return 'google'
    }

    const navegacao = window.performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined
    const descartada = 'wasDiscarded' in document && document.wasDiscarded === true
    // O navegador pode restaurar o storage da aba ao reiniciar. A autorização
    // gravada serve para recarregar o documento aberto, não para outra navegação.
    if (!descartada && navegacao?.type === 'reload' && sessionStorage.getItem(CHAVE_ABA) === '1') return 'recarga'
  } catch {
    // Com armazenamento indisponível, a próxima abertura pede login.
  }
  return 'abertura'
}

export function marcarSessaoDaAba(): void {
  try {
    sessionStorage.setItem(CHAVE_ABA, '1')
  } catch {
    // A sessão ainda vale durante esta montagem.
  }
}

export function limparSessaoDaAba(): void {
  try {
    sessionStorage.removeItem(CHAVE_ABA)
  } catch {
    // Com armazenamento indisponível, nenhuma abertura pode reusar a marca.
  }
}

export function prepararRetornoGoogle(): string {
  const tentativa = window.crypto.randomUUID()
  sessionStorage.setItem(CHAVE_GOOGLE, tentativa)
  const destino = new URL('/', window.location.origin)
  destino.searchParams.set(PARAMETRO_GOOGLE, tentativa)
  return destino.toString()
}

export function limparRetornoGoogle(): void {
  try {
    sessionStorage.removeItem(CHAVE_GOOGLE)
  } catch {
    // O parâmetro ainda pode ser removido da URL.
  }
  const atual = new URL(window.location.href)
  if (!atual.searchParams.has(PARAMETRO_GOOGLE)) return
  atual.searchParams.delete(PARAMETRO_GOOGLE)
  window.history.replaceState(window.history.state, '', atual)
}
