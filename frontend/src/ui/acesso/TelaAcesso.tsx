import type { ReactNode } from 'react'
import { Marca } from '../Marca'
import { MoedaLogo } from '../MoedaLogo'
import { FundoAcesso } from './FundoAcesso'
import { ThemeToggle } from '../ThemeToggle'
import { Rodape } from '../Rodape'
import { BancosAcesso } from './BancosAcesso'
import { useT } from '../../i18n/IdiomaProvider'

/** Frase de quem ainda não entrou — usada aqui embaixo e também no header
 *  do App quando não há Neon configurado (o modo "importa e vê" também é
 *  visitante anônimo, então vê a mesma frase de deslogado, não a saudação).
 *  Sem tag h1 nem classes de framing: cada chamador decide isso, porque o
 *  card de acesso e o header usam tamanhos de fonte diferentes. */
export function FraseDeslogado() {
  const { t } = useT()
  return (
    <>
      {t('acesso.frase1')}{' '}
      <br />
      <span className="text-tinta-fraca">{t('acesso.frase2')}</span>
    </>
  )
}

/** Tela inteira enquanto ninguém está logado: marca e tema no topo, frase à
 *  esquerda e card à direita em telas largas, tudo empilhado no celular.
 *
 *  Existe porque o <header> do App serve ao estado LOGADO — largura total,
 *  saudação, menu de conta. A tela de acesso herdava esse cabeçalho e caía
 *  embaixo dele, o que produzia uma página de 1044px num viewport de 800px
 *  com as laterais vazias.
 *
 *  A altura usa dvh, não vh: em navegador de celular a barra de endereço
 *  retrátil faz 100vh ser maior que a área visível, o que traria de volta
 *  exatamente a rolagem que este componente remove. */
export function TelaAcesso({ children }: { children: ReactNode }) {
  return (
    <div className="relative z-10 flex min-h-dvh flex-col px-4 py-3 sm:px-6 lg:px-10">
      <FundoAcesso />
      <header className="mx-auto flex w-full max-w-[104rem] items-center justify-between gap-4">
        <p className="flex items-center gap-2.5">
          <MoedaLogo size={32} animar={false} />
          <Marca />
        </p>
        <ThemeToggle />
      </header>

      <main className="mx-auto grid w-full max-w-5xl flex-1 content-center items-center gap-6 py-6 sm:gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-16">
        <div className="surgir">
          <h1 className="font-display text-2xl leading-[1.12] text-tinta sm:text-4xl lg:text-[2.625rem]">
            <FraseDeslogado />
          </h1>
          <div className="mt-8 hidden lg:block">
            <BancosAcesso />
          </div>
        </div>

        {children}
      </main>

      <Rodape />
    </div>
  )
}
