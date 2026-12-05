"""Mede se a pagina rola HORIZONTALMENTE ao longo do tempo.

Uso:  python scripts/medir-overflow.py [url] [--jornadas PREFIXO ...]
      python scripts/medir-overflow.py --listar-jornadas
      # A medição precisa do `npm run dev`.

Existe porque o brilho decorativo da tela de login escalava ate 1.25 sem ser
recortado por ninguem, entrando no scrollWidth da pagina e criando uma barra
de rolagem lateral que aparecia e sumia no ritmo da animacao. Rode apos mexer
em qualquer decoracao de fundo, ou em layout.

POR QUE SO O EIXO HORIZONTAL CONTA COMO FALHA: rolagem vertical e o
comportamento normal de qualquer pagina com conteudo mais alto que a janela
(no app, o rodape fica abaixo da dobra em telas de 800px). Ja rolagem
horizontal nunca deveria acontecer neste layout — e o sintoma exato do bug
que esta ferramenta vigia. A altura e reportada apenas como informacao.

POR QUE JORNADAS, E NAO UM `goto` SO: ate 2026-08-31 este medidor fazia
`pagina.goto(URL)` e mais nada, entao media a tela de acesso e ACHAVA que
tinha medido o app. Quatro pecas — a faixa de diagnosticos, o interruptor do
modo discreto, a dica de sintaxe da busca e o editor de compra — so existem
depois de um clique ou de um foco, e por isso atravessaram TRES rodadas sem
medicao nenhuma, sempre reaparecendo na lista do "falta abrir no navegador".
Agora cada uma tem uma jornada aqui.

O alvo das jornadas e `/demo.html`, a folha de provas: os mesmos componentes
com dados ficticios, sem login e sem extrato de ninguem. So a jornada de
acesso usa `/`, que e o que existe deslogado.
"""
from argparse import ArgumentParser

from playwright.sync_api import sync_playwright, expect, Page

# 375 e nao 390: o celular mais estreito em uso. Em 390 o carimbo girado da
# conferencia cabia e o defeito de 375 passava verde (2026-11-02).
VIEWPORTS = [(1280, 800), (375, 812)]
INTERVALO_MS = 500

# (nome, rota, passos, PROVAS, amostras)
#
# Passos e provas usam o mesmo vocabulario (acao, alvo), e o alvo e o NOME
# ACESSIVEL do elemento — o mesmo que um leitor de tela anuncia. Se um botao
# perde o rotulo, a jornada quebra alto em vez de medir a tela errada em
# silencio.
#
# POR QUE TODA JORNADA TEM PROVA: medir depois de um clique que nao aconteceu
# devolve OK — o mesmo OK de uma tela sem defeito. Seria a versao em Playwright
# do "teste que passa dos dois jeitos" que este projeto ja registrou. A prova e
# a assercao de que a peca esta mesmo na tela ANTES de medi-la.
#
# A contagem de amostras nao e uniforme de proposito: a tela de acesso tem o
# fundo animado que motivou esta ferramenta e precisa dos 8 segundos; as
# demais so precisam da animacao de entrada assentar.
JORNADAS = [
    ("conferencia-parcial", "/demo.html?tela=conferencia&amostra=parcial", [],
     [("ver-texto", "Confere"), ("ver-texto", "Conferência parcial pelo único fluxo declarado no documento.")], 6),
    ("mes-e-categorias", "/demo.html?tela=painel&ref=2026-06",
     [("escolher-mes", "2026-07"), ("expandir", "Explorar o período"), ("focar-botao-parcial", "Supermercado")],
     [("mes-escolhido", "2026-07"), ("ver-texto", "Onde você gastou"), ("focado-botao-parcial", "Supermercado")], 6),
    ("mes-e-categorias-claro", "/demo.html?tela=painel&ref=2026-06&tema=claro",
     [("escolher-mes", "2026-07"), ("expandir", "Explorar o período"), ("focar-botao-parcial", "Supermercado")],
     [("mes-escolhido", "2026-07"), ("ver-texto", "Onde você gastou"), ("focado-botao-parcial", "Supermercado")], 6),
    ("grade-cobertura", "/demo.html?tela=documentos&amostra=grade-cobertura", [],
     [("ver-texto", "Mês coberto"), ("ver-texto", "Cobertura parcial"),
      ("ver-texto", "Período não comprovado"), ("ver-texto", "Antes da 1ª importação")], 4),
    ("faturas-contas", "/demo.html?tela=documentos&amostra=meses",
     [("ativar-cartao-banco", "Bradesco")],
     [("ver-secao", "cartoes-bancos"), ("ver-texto", "Conta corrente · Conta 2"),
      ("ver-texto", "Cobertura parcial do extrato"), ("ver-texto", "R$ 1.299,00")], 4),
    ("faturas-contas-claro", "/demo.html?tela=documentos&amostra=meses&tema=claro",
     [("ativar-cartao-banco", "Bradesco")],
     [("ver-secao", "cartoes-bancos"), ("ver-texto", "Conta corrente · Conta 2"),
      ("ver-texto", "Cobertura parcial do extrato"), ("ver-texto", "R$ 1.299,00")], 4),
    ("faturas-lacunas", "/demo.html?tela=documentos&amostra=meses&competencia=2026-10",
     [("ativar-cartao-banco", "Bradesco"), ("clicar", "Filtrar documentos")],
     [("focado-campo", "Banco"), ("ver-texto", "Importar extrato para a lacuna"),
      ("ver-texto", "Dias sem extrato com período declarado")], 4),
    ("faturas-lacunas-claro", "/demo.html?tela=documentos&amostra=meses&competencia=2026-10&tema=claro",
     [("ativar-cartao-banco", "Bradesco"), ("clicar", "Filtrar documentos")],
     [("focado-campo", "Banco"), ("ver-texto", "Importar extrato para a lacuna"),
      ("ver-texto", "Dias sem extrato com período declarado")], 4),
    ("painel-bancos", "/demo.html?tela=painel&amostra=saldo&p=mes&ref=2026-07",
     [("expandir", "Documentos do período"), ("ativar-cartao-banco", "Nubank")],
     [("ver-secao", "cartoes-bancos"), ("ver-texto", "Cobertura parcial do extrato")], 4),
    ("painel-bancos-claro", "/demo.html?tela=painel&amostra=saldo&p=mes&ref=2026-07&tema=claro",
     [("expandir", "Documentos do período"), ("ativar-cartao-banco", "Nubank")],
     [("ver-secao", "cartoes-bancos"), ("ver-texto", "Cobertura parcial do extrato")], 4),
    ("variacao-gasto", "/demo.html?tela=relatorios&amostra=comparavel&janela=3",
     [("expandir", "Outros")], [("ver-texto", "Período atual · mai 2026 — jul 2026"),
      ("ver-texto", "Período anterior · fev 2026 — abr 2026")], 4),
    ("variacao-gasto-claro", "/demo.html?tela=relatorios&amostra=comparavel&janela=3&tema=claro",
     [("expandir", "Outros")], [("ver-texto", "Período atual · mai 2026 — jul 2026"),
      ("ver-texto", "Período anterior · fev 2026 — abr 2026")], 4),
    ("resumo-anual", "/demo.html?tela=relatorios&amostra=comparavel&janela=3",
     [], [("ver-texto", "Resumo anual"), ("ver-texto", "Intervalo documentado · fev 2026 a jul 2026")], 4),
    ("resumo-anual-claro", "/demo.html?tela=relatorios&amostra=comparavel&janela=3&tema=claro",
     [], [("ver-texto", "Resumo anual"), ("ver-texto", "Intervalo documentado · fev 2026 a jul 2026")], 4),
    ("resultado-e-conta", "/demo.html?tela=situacao&amostra=caixa-com-cartao&mes=2026-07",
     [], [("ver-texto", "Resultado por competência"), ("ver-texto", "Movimentação em conta"), ("ver-texto", "Saídas")], 4),
    ("resultado-e-conta-claro", "/demo.html?tela=situacao&amostra=caixa-com-cartao&mes=2026-07&tema=claro",
     [], [("ver-texto", "Resultado por competência"), ("ver-texto", "Movimentação em conta"), ("ver-texto", "Saídas")], 4),
    ("favoritos-lancamentos", "/demo.html?tela=lancamentos&amostra=comparavel",
     [("expandir", "Filtros favoritos"), ("clicar", "Salvar os filtros atuais")], [("ver-texto", "Nome do favorito")], 4),
    ("favoritos-lancamentos-claro", "/demo.html?tela=lancamentos&amostra=comparavel&tema=claro",
     [("expandir", "Filtros favoritos"), ("clicar", "Salvar os filtros atuais")], [("ver-texto", "Nome do favorito")], 4),
    ("revisao-vinculos", "/demo.html?tela=revisao-vinculos",
     [("ativar-resumo", "Revisar vínculos e estornos"), ("ativar-resumo", "Transferência entre contas")],
     [("ver-texto", "PIX RECEBIDO EXEMPLO A"), ("ver-texto", "Efeito no Resultado por competência ao confirmar")], 4),
    ("revisao-vinculos-claro", "/demo.html?tela=revisao-vinculos&tema=claro",
     [("ativar-resumo", "Revisar vínculos e estornos"), ("ativar-resumo", "Transferência entre contas")],
     [("ver-texto", "PIX RECEBIDO EXEMPLO B")], 4),
    ("previa-regra", "/demo.html?tela=previa-regra",
     [("preencher-regra", "posto"), ("clicar", "Ver prévia do histórico")],
     [("ver-texto", "Transações que mudariam de categoria · 1"), ("ver-texto", "Exceções preservadas · 1")], 4),
    ("previa-regra-claro", "/demo.html?tela=previa-regra&tema=claro",
     [("preencher-regra", "posto"), ("clicar", "Ver prévia do histórico")],
     [("ver-botao", "Confirmar e aplicar ao histórico")], 4),
    ("relatorios-resultado", "/demo.html?tela=relatorios&janela=3",
     [("clicar", "De onde vem Resultado"), ("expandir-documento", "")],
     [("ver-secao", "detalhe-relatorio"), ("ver-botao", "Ver documento importado")], 4),
    ("relatorios-resultado-claro", "/demo.html?tela=relatorios&janela=3&tema=claro",
     [("clicar", "De onde vem Resultado"), ("expandir-documento", "")],
     [("ver-secao", "detalhe-relatorio"), ("ver-botao", "Ver documento importado")], 4),
    ("relatorios-contas", "/demo.html?tela=relatorios&amostra=extrato-parcial&janela=3&ref=2026-07",
     [("ativar-cartao-banco", "Nubank")],
     [("ver-secao", "cartoes-bancos"), ("ver-texto", "Cobertura parcial do extrato")], 4),
    ("relatorios-contas-claro", "/demo.html?tela=relatorios&amostra=extrato-parcial&janela=3&ref=2026-07&tema=claro",
     [("ativar-cartao-banco", "Nubank")],
     [("ver-secao", "cartoes-bancos"), ("ver-texto", "Cobertura parcial do extrato")], 4),
    ("vinculos-documentados", "/demo.html?tela=documentos&amostra=vinculos",
     [("ativar-resumo", "Conferir vínculos entre documentos")],
     [("ver-texto", "Pagamento no extrato"), ("ver-texto", "PIX recebido")], 6),
    ("vinculos-documentados-claro", "/demo.html?tela=documentos&amostra=vinculos&tema=claro",
     [("expandir", "Conferir vínculos entre documentos")],
     [("ver-texto", "Pagamento no extrato"), ("ver-texto", "PIX recebido")], 6),
    ("saldo-centralizado", "/demo.html?tela=situacao&amostra=saldo", [],
     [("ver-texto", "Último saldo importado"), ("ver-texto", "Ver contas e datas")], 6),
    ("saldo-contas", "/demo.html?tela=situacao&amostra=saldo&tema=claro",
     [("expandir", "Ver contas e datas")],
     [("ver-texto", "As contas têm extratos de datas diferentes. Esta soma não representa um saldo em tempo real.")], 6),
    ("saldo-origem", "/demo.html?tela=situacao&amostra=saldo",
     [("expandir", "Ver contas e datas"), ("clicar-link", "Ver documento importado")],
     [("ver-path", "/faturas"), ("focado-resumo", "Ver dados do documento")], 6),
    ("grafico-mes-origem", "/demo.html?tela=situacao&amostra=saldo",
     [("clicar-parcial", "mai 2026"), ("clicar-link", "Ver lançamentos de mai 2026"), ("clicar", "Ver documento importado")],
     [("ver-path", "/faturas"), ("focado-resumo", "Ver dados do documento")], 6),
    ("emoji-opcoes", "/demo.html",
     [("clicar", "Abrir editor de compra"), ("clicar-parcial", "Nova"), ("clicar", "Emoji da categoria")],
     [("ver-botao", "Emoji da categoria: 🏠")], 6),
    ("emoji-busca", "/demo.html?tema=claro",
     [("clicar", "Abrir editor de compra"), ("clicar-parcial", "Nova"), ("clicar", "Emoji da categoria"), ("buscar-emoji", "farmacia")],
     [("ver-botao", "Emoji da categoria: 💊")], 6),
    ("historico-paginado", "/demo.html?tela=lancamentos&amostra=grande&vista=todos",
     [("clicar", "Próxima")], [("ver-texto", "Exibindo 51–100 de 10000 transações")], 6),

    ("documento-selecionado", "/demo.html?tela=documentos&amostra=confere&documento=documento-ficticio&tema=claro", [],
     [("focado-resumo", "Ver dados do documento"), ("ver-texto", "Conferência original"),
      ("ver-texto", "extrato-exemplo-com-nome-longo-para-conferir-no-celular-junho-2026.pdf")], 6),
    ("documento-ausente", "/demo.html?tela=documentos&documento=ausente", [],
     [("ver-texto", "Este documento não está disponível no seu histórico."),
      ("ver-botao", "Ver todos os documentos")], 6),
    ("historico-incompleto", "/demo.html?tela=documentos&amostra=historico-incompleto",
     [("clicar", "Fatura · Mercado Pago · 16/10/2026 · out-mp.pdf")],
     [("ver-texto", "Histórico para revisar"),
      ("ver-texto", "10 de 17 lançamentos da leitura original vinculados")], 6),
    ("documento-conferencia-original", "/demo.html?tela=documentos&amostra=confere&tema=claro",
     [("expandir", "Ver dados do documento")], [("ver-texto", "Conferência original"), ("ver-texto", "Lido pelo app")], 6),
    ("documento-sem-gabarito-original", "/demo.html?tela=documentos&amostra=sem-gabarito",
     [("expandir", "Ver dados do documento")], [("ver-texto", "Conferência original"), ("ver-texto", "Sem gabarito")], 6),
    ("conferencia-diverge", "/demo.html?tela=conferencia", [],
     [("ver-texto", "Entradas e saídas divergem")], 6),
    ("conferencia-confere", "/demo.html?tela=conferencia&amostra=confere&tema=claro", [],
     [("ver-texto", "Confere com o banco")], 6),
    ("conferencia-sem-gabarito", "/demo.html?tela=conferencia&amostra=sem-gabarito", [],
     [("ver-texto", "Lido, sem total para conferir")], 6),
    # A divergencia que aponta a linha cujo valor e a diferenca.
    ("conferencia-linha-suspeita", "/demo.html?tela=conferencia&amostra=linha", [],
     [("ver-secao", "linha-suspeita")], 6),
    ("conferencia-linha-suspeita-claro", "/demo.html?tela=conferencia&amostra=linha&tema=claro", [],
     [("ver-secao", "linha-suspeita")], 6),
    ("documentos-detalhes", "/demo.html?tela=documentos&tema=claro",
     [("expandir", "Ver dados do documento")], [("ver-texto", "Valores declarados pelo documento")], 6),
    ("documentos-sem-transacoes", "/demo.html?tela=documentos&amostra=sem-transacoes",
     [("ativar-resumo", "Ver dados do documento")], [("focado-resumo", "Ver dados do documento"),
     ("ver-texto", "Não há totais declarados disponíveis neste registro. Isso não determina o resultado da conferência original.")], 6),
    ("relatorio-detalhe", "/demo.html?tela=relatorios&janela=3&tema=claro",
     [("clicar-parcial", "Supermercado"), ("expandir-documento", "")],
     [("ver-secao", "detalhe-relatorio"), ("ver-botao", "Ver documento importado")], 6),
    ("relatorio-origem-documento", "/demo.html?tela=relatorios&janela=3&tema=claro",
     [("clicar-parcial", "Supermercado"), ("expandir-documento", ""),
      ("clicar", "Ver documento importado")],
     [("ver-path", "/faturas"), ("focado-resumo", "Ver dados do documento"),
      ("ver-texto", "documento-exemplo-2026-07.pdf")], 6),
    ("lancamentos-busca-em-grupo", "/demo.html?tela=lancamentos&ref=2026-07&q=uber&cat=transporte",
     [("clicar", "Por dia"), ("clicar", "Por categoria")],
     [("ver-secao", "filtros-lancamentos"), ("pressionado", "Por categoria"),
      ("ver-texto", "Uber Trip"), ("ver-botao", "Limpar busca e categoria")], 6),
    ("lancamentos-limpar-busca-claro", "/demo.html?tela=lancamentos&ref=2026-07&vista=dia&q=sem-resultados&cat=transporte&tema=claro",
     [("clicar", "Limpar busca e categoria")],
     [("ver-secao", "filtros-lancamentos"), ("pressionado", "Por dia"), ("focado", "Procurar lançamento")], 6),
    ("documento-lancamentos", "/demo.html?tela=lancamentos&ref=2026-07&vista=todos",
     [("clicar", "Ver documento importado"), ("clicar-link", "Ver lançamentos deste documento"), ("clicar", "Por dia")],
     [("ver-path", "/lancamentos?documento="), ("ver-texto", "Lançamentos do documento"), ("pressionado", "Por dia")], 6),
    ("documento-lancamentos-voltar", "/demo.html?tela=lancamentos&ref=2026-07&vista=todos&tema=claro",
     [("clicar", "Ver documento importado"), ("clicar-link", "Ver lançamentos deste documento"), ("clicar-link", "Voltar ao documento")],
     [("ver-path", "/faturas"), ("focado-resumo", "Ver dados do documento")], 6),
    ("lancamento-comprovantes", "/demo.html?tela=lancamentos&amostra=comprovantes&ref=2026-07&vista=todos",
     [("clicar", "Ver comprovantes")],
     [("ver-texto", "Comprovantes da transação"), ("ver-texto", "extrato-julho.ofx"),
      ("ver-texto", "extrato-julho-primeiros-vinte-dias-com-nome-longo.pdf")], 6),
    ("lancamento-comprovante-secundario", "/demo.html?tela=lancamentos&amostra=comprovantes&ref=2026-07&vista=todos&tema=claro",
     [("clicar", "Ver comprovantes"), ("clicar-link", "Extrato · Nubank extrato-julho-primeiros-vinte-dias-com-nome-longo.pdf")],
     [("ver-path", "/faturas"), ("focado-resumo", "Ver dados do documento"),
      ("ver-texto", "extrato-julho-primeiros-vinte-dias-com-nome-longo.pdf")], 6),
    ("lancamento-origem-documento", "/demo.html?tela=lancamentos",
     [("clicar", "Ver documento importado")],
     [("ver-path", "/faturas"), ("focado-resumo", "Ver dados do documento")], 6),
    # U7: o detalhe "deste valor" aberto por um numero do cabecalho do Painel.
    ("painel-composicao-gasto", "/demo.html?tela=painel",
     [("clicar", "De onde vem Gasto real"), ("expandir-documento", "")],
     [("ver-secao", "detalhe-relatorio"), ("ver-botao", "Ver documento importado")], 6),
    ("painel-composicao-resultado-claro", "/demo.html?tela=painel&tema=claro",
     [("clicar", "De onde vem Resultado"), ("expandir-documento", "")],
     [("ver-secao", "detalhe-relatorio"), ("ver-botao", "Fechar")], 6),
    ("painel-composicao-documento", "/demo.html?tela=painel",
     [("clicar", "De onde vem Entradas"), ("expandir-documento", ""), ("clicar", "Ver documento importado")],
     [("ver-path", "/faturas"), ("focado-resumo", "Ver dados do documento")], 6),
    # 2.2: a alternancia "Sem atipicos" tira a compra atipica dos graficos.
    ("painel-sem-atipicos", "/demo.html?tela=painel",
     [("expandir", "Explorar o período"), ("clicar", "Sem atípicos")],
     [("ver-secao", "atipicos"), ("pressionado", "Sem atípicos")], 6),
    ("painel-sem-atipicos-claro", "/demo.html?tela=painel&tema=claro",
     [("expandir", "Explorar o período"), ("clicar", "Sem atípicos")],
     [("ver-secao", "atipicos"), ("pressionado", "Sem atípicos")], 6),
    # 2.6: o calendario do proximo mes, com as parcelas de um cartao abertas.
    ("recorrencias-calendario", "/demo.html?tela=recorrencias",
     [("expandir", "Parcelas na fatura Bradesco")],
     [("ver-secao", "calendario"), ("ver-texto", "Nenhuma fatura deste cartão foi importada, então o vencimento é desconhecido.")], 6),
    ("recorrencias-calendario-claro", "/demo.html?tela=recorrencias&tema=claro",
     [("expandir", "Parcelas na fatura Bradesco")],
     [("ver-secao", "calendario"), ("ver-texto", "Nenhuma fatura deste cartão foi importada, então o vencimento é desconhecido.")], 6),
    ("recorrencias-conferencia", "/demo.html?tela=recorrencias&amostra=recorrencias-conferencia", [],
     [("ver-secao", "conferencia-calendario"), ("ver-texto", "Valor diferente")], 6),
    ("recorrencias-valores-por-banco", "/demo.html?tela=recorrencias", [],
     [("ver-secao", "compromissos-por-banco")], 6),
    ("relatorios-dados-graficos", "/demo.html?tela=relatorios&janela=3&tema=claro",
     [("ativar-resumo", "Ver dados · Fluxo financeiro"), ("ativar-resumo", "Ver dados · Para onde foram as entradas"),
      ("ativar-resumo", "Ver dados · Por categoria")],
     [("ver-secao", "dados-fluxo"), ("ver-secao", "dados-fluxo-periodo"), ("ver-secao", "dados-categorias")], 6),
    ("caixa-semanal", "/demo.html?tela=situacao&amostra=caixa-com-cartao&mes=2026-07", [],
     [("ver-secao", "caixa-semanal"), ("ver-texto", "R$ 3.300,00")], 6),
    ("folego-cartao", "/demo.html?tela=painel&amostra=caixa-com-cartao", [("expandir", "Contas e compromissos")],
     [("ver-texto", "O cálculo reserva R$ 320,00 para as faturas fechadas na data do saldo.")], 6),
    ("continuidade-saldo-faturas", "/demo.html?tela=documentos&amostra=continuidade-saldo&competencia=2026-10",
     [("ativar-resumo", "Conferência entre extratos")],
     [("ver-secao", "conferencia-entre-extratos"), ("ver-botao", "Ver extrato anterior")], 4),
    ("fechamento-do-mes", "/demo.html?tela=documentos&amostra=continuidade-saldo&competencia=2026-10#fechamento-do-mes",
     [("clicar", "Conferir saldos")],
     [("ver-secao", "fechamento-do-mes"), ("ver-texto", "Dias sem cobertura nos extratos"),
      ("focado-resumo", "Conferência entre extratos"), ("ver-botao", "Ver extrato anterior")], 4),
    ("pendencias-no-painel", "/demo.html?tela=painel&amostra=continuidade-saldo&ref=2026-07-01&p=mes", [],
     [("ver-link", "Ver 1 pendência do mês")], 4),
    ("resumo-importacao-lote", "/demo.html?tela=importacao-lote", [],
     [("ver-secao", "resumo-da-importacao"), ("ver-texto", "Não processados"),
      ("ver-texto", "extrato-outubro.pdf")], 4),
    ("continuidade-saldo-caixa", "/demo.html?tela=situacao&amostra=continuidade-saldo&mes=2026-07&tema=claro",
     [("ativar-resumo", "Conferência entre extratos")],
     [("ver-secao", "conferencia-entre-extratos"), ("ver-link", "Ver extrato anterior")], 4),
    ("conferencia-entre-extratos", "/demo.html",
     [("ativar-resumo", "Conferência entre extratos")],
     [("ver-secao", "conferencia-entre-extratos")], 6),
    # Item 0: o perfil em tres abas. A de dados mede o painel de exclusao
    # aberto, que e o estado mais largo (campo + dois botoes).
    ("perfil-conta", "/demo.html?tela=perfil", [],
     [("aba-ativa", "Conta"), ("ver-botao", "Trocar senha"), ("ver-botao", "Vinho")], 6),
    ("perfil-conta-claro", "/demo.html?tela=perfil&tema=claro", [],
     [("aba-ativa", "Conta"), ("ver-botao", "Trocar senha")], 6),
    ("perfil-preferencias", "/demo.html?tela=perfil",
     [("aba", "Preferências")],
     [("aba-ativa", "Preferências"), ("ver-texto", "Período ao abrir")], 6),
    ("perfil-dados", "/demo.html?tela=perfil",
     [("aba", "Seus dados"), ("clicar", "Quero excluir")],
     [("aba-ativa", "Seus dados"), ("ver-botao", "Excluir tudo para sempre")], 6),
    ("perfil-dados-claro", "/demo.html?tela=perfil&tema=claro",
     [("aba", "Seus dados"), ("clicar", "Quero excluir")],
     [("aba-ativa", "Seus dados"), ("ver-botao", "Excluir tudo para sempre")], 6),
    ("fluxo-destaque", "/demo.html?tela=painel",
     [("expandir", "Explorar o período"), ("clicar", "Entradas")], [("ver-botao", "Entradas")], 6),
    ("relatorios-lacunas", "/demo.html?tela=relatorios&amostra=lacunas&janela=3",
     [("expandir", "Ver meses e documentos")], [("ver-texto", "Sem transações importadas")], 6),
    ("relatorios-comparacao", "/demo.html?tela=relatorios&amostra=comparavel&janela=3&tema=claro",
     [("expandir", "Ver meses e documentos")],
     [("ver-texto", "Os intervalos têm a mesma duração, transações em todos os meses e as mesmas fontes de documentos.")], 6),
    ("situacao-lacunas", "/demo.html?tela=situacao&amostra=lacunas&janela=3&comparar=1",
     [("expandir", "Ver meses e documentos")],
     [("ver-texto", "Histórico insuficiente"), ("ver-texto", "Sem transações importadas")], 6),
    ("situacao-comparacao", "/demo.html?tela=situacao&amostra=comparavel&janela=3&comparar=1&tema=claro",
     [("clicar-parcial", "jun 2026")],
     [("ver-texto", "Comparação disponível")], 6),
    ("situacao-fontes-diferentes", "/demo.html?tela=situacao&amostra=fontes-diferentes&janela=3&comparar=1", [],
     [("ver-texto", "Fontes diferentes")], 6),
    ("situacao-extrato-parcial", "/demo.html?tela=situacao&amostra=extrato-parcial&janela=3&comparar=1", [],
     [("ver-texto", "Cobertura incompleta")], 6),
    ("painel-variacao-estorno", "/demo.html?tela=painel&amostra=variacao-estorno&ref=2026-05", [],
     [("ver-texto", "R$ 200,00 acima do período anterior")], 6),
    ("relatorios-variacao-estorno", "/demo.html?tela=relatorios&amostra=variacao-estorno&janela=3&tema=claro", [],
     [("ver-texto", "R$ 600,00 acima do período anterior")], 6),
    ("situacao-variacao-estorno", "/demo.html?tela=situacao&amostra=variacao-estorno&janela=3&comparar=1", [],
     [("ver-texto", "R$ 600,00 acima do período anterior")], 6),
    ("alertas-painel", "/demo.html?tela=painel&amostra=alertas&ref=2026-07-15&p=mes", [],
     [("ver-texto", "Fatura paga a menor"), ("ver-texto", "Comprometimento de renda")], 6),
    ("alertas-painel-claro", "/demo.html?tela=painel&amostra=alertas&ref=2026-07-15&p=mes&tema=claro", [],
     [("ver-texto", "Fatura paga a menor"), ("ver-texto", "Comprometimento de renda")], 6),
    ("estados-painel", "/demo.html?tela=estados", [], [("ver-secao", "estados-painel"),
     ("ver-texto", "Parte dos dados está indisponível")], 6),
    ("painel-recolhido", "/demo.html?tela=painel", [],
     [("ver-texto", "Explorar o período"), ("oculto-texto", "Fluxo financeiro")], 6),
    ("painel-expandido", "/demo.html?tela=painel",
     [("clicar", "Completo")],
     [("ver-texto", "Fluxo financeiro"), ("ver-texto", "Próximos compromissos")], 6),
    ("painel-contas", "/demo.html?tela=painel&amostra=contas",
     [("expandir", "Contas e compromissos")],
     [("ver-texto", "O que você deve"), ("ver-texto", "Líquido de curto prazo"), ("ver-texto", "Dias de fôlego")], 6),
    ("painel-contas-claro", "/demo.html?tela=painel&amostra=contas&tema=claro",
     [("expandir", "Contas e compromissos")],
     [("ver-texto", "O que você deve"), ("ver-texto", "Líquido de curto prazo"), ("ver-texto", "Dias de fôlego")], 6),
    ("painel-ano-dias", "/demo.html?tela=painel&amostra=dias&p=ano&ref=2026-05",
     [("expandir", "Explorar o período"), ("expandir", "Saídas por dia")],
     [("ver-secao", "grafico-diario"), ("ver-secao", "dados-diario")], 6),
    ("painel-ano-dias-claro", "/demo.html?tela=painel&amostra=dias&p=ano&ref=2026-05&tema=claro",
     [("expandir", "Explorar o período"), ("expandir", "Saídas por dia")],
     [("ver-secao", "grafico-diario"), ("ver-secao", "dados-diario")], 6),
    ("painel-foco", "/demo.html?tela=painel",
     [("ativar-resumo", "Explorar o período")], [("focado-resumo", "Explorar o período"), ("ver-texto", "Fluxo financeiro")], 6),
    ("relatorios", "/demo.html?tela=relatorios",
     [("clicar", "3 meses")], [("ver-botao", "6 meses")], 6),
    ("relatorios-claro", "/demo.html?tela=relatorios&tema=claro",
     [("clicar", "6 meses")], [("ver-botao", "3 meses")], 6),
    # O fluxo do periodo: "Outras" abre varias categorias de uma vez, e a
    # amostra (emprestimo maior que as entradas) mostra o "Faltou".
    ("relatorios-fluxo", "/demo.html?tela=relatorios",
     [("clicar-parcial", "Outras 2 categorias")],
     [("ver-secao", "detalhe-relatorio"), ("ver-texto", "Faltou")], 6),
    # Os meses recolhiveis da lista de documentos, todos abertos.
    ("faturas-meses", "/demo.html?tela=documentos&amostra=meses",
     [("clicar", "Abrir todos os meses")], [("ver-botao", "Fechar todos os meses")], 6),
    ("faturas-meses-claro", "/demo.html?tela=documentos&amostra=meses&tema=claro",
     [("clicar", "Abrir todos os meses")], [("ver-botao", "Fechar todos os meses")], 6),
    ("relatorios-fluxo-claro", "/demo.html?tela=relatorios&tema=claro",
     [("clicar-parcial", "Outras 2 categorias")],
     [("ver-secao", "detalhe-relatorio"), ("ver-texto", "Faltou")], 6),
    # Nos Relatorios o "Sem atipicos" vale so para o donut.
    ("relatorios-sem-atipicos", "/demo.html?tela=relatorios",
     [("clicar", "Sem atípicos")],
     [("ver-secao", "atipicos"), ("pressionado", "Sem atípicos")], 6),
    ("relatorios-sem-atipicos-claro", "/demo.html?tela=relatorios&tema=claro",
     [("clicar", "Sem atípicos")],
     [("ver-secao", "atipicos"), ("pressionado", "Sem atípicos")], 6),
    ("painel-claro", "/demo.html?tela=painel&tema=claro",
     [("clicar", "Completo")],
     [("ver-texto", "Fluxo financeiro"), ("ver-texto", "Próximos compromissos")], 6),
    ("acesso", "/", [], [("ver-botao", "Entrar")], 16),
    ("folha-de-provas", "/demo.html", [], [("ver-secao", "compromissos")], 6),
    ("busca-operadores", "/demo.html",
     [("focar", "Procurar lançamento")], [("focado", "Procurar lançamento")], 6),
    # O rotulo do botao INVERTE quando o modo liga: e a prova mais barata de
    # que o clique surtiu efeito, e nao so de que o botao existia.
    ("modo-discreto", "/demo.html",
     [("clicar", "Esconder os valores")], [("ver-botao", "Mostrar os valores")], 6),
    ("editor-compra", "/demo.html",
     [("clicar", "Abrir editor de compra")], [("ver-texto", "Editar compra")], 8),
    # O bloco de falha da importacao. Entra aqui porque na tela real ele so
    # existe depois de um PDF dar errado, e por isso nasceria sem medicao —
    # o mesmo buraco das quatro pecas que motivaram as jornadas.
    ("falha-importacao", "/demo.html",
     [("clicar", "Ver detalhe técnico")], [("ver-secao", "falha-importacao")], 6),
]

SONDA = """
() => {
  const de = document.documentElement;
  const vw = de.clientWidth, vh = de.clientHeight;
  const out = [];
  for (const el of document.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    // So o eixo horizontal: elemento abaixo da dobra e normal, ao lado nao.
    if (r.right > vw + 1 || r.left < -1) {
      out.push({
        tag: el.tagName.toLowerCase(),
        cls: (el.className?.baseVal ?? el.className ?? '').toString().slice(0, 70),
        rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)],
      });
    }
  }
  // scrollWidth do BODY tambem: um modal em <Portal> vive fora do fluxo do
  // documento, e quando ele estoura e o body que cresce.
  return {vw, vh, scrollW: Math.max(de.scrollWidth, document.body.scrollWidth),
          scrollH: de.scrollHeight, culpados: out};
}
"""


def executar(pagina: Page, passos: list[tuple[str, str]]) -> None:
    """Leva a pagina ao estado que se quer medir.

    Falha alto: `get_by_*` sem match estoura o timeout do Playwright, e e
    isso que se quer. Jornada que nao encontra seu gatilho e peca que voltou
    a ficar sem medicao — o defeito que este arquivo existe para nao repetir.
    """
    for acao, alvo in passos:
        if acao == "escolher-mes":
            pagina.get_by_role("combobox", name="Escolher mês", exact=True).select_option(alvo)
        elif acao == "focar-botao-parcial":
            pagina.get_by_role("button").filter(has_text=alvo).first.focus()
        elif acao == "clicar-link":
            pagina.get_by_role("link", name=alvo, exact=True).first.click()
        elif acao == "preencher-regra":
            pagina.get_by_role("textbox").fill(alvo)
            pagina.get_by_role("combobox").select_option("viagem")
        elif acao == "buscar-emoji":
            pagina.get_by_role("searchbox").filter(visible=True).last.fill(alvo)
        elif acao == "clicar":
            pagina.get_by_role("button", name=alvo, exact=True).first.click()
        elif acao == "expandir":
            pagina.locator("summary").filter(has_text=alvo).click()
        elif acao in ("ativar-resumo", "ativar-cartao-banco"):
            raiz = pagina.locator('[data-prova="cartoes-bancos"]') if acao == "ativar-cartao-banco" else pagina
            resumo = raiz.locator("summary").filter(has_text=alvo)
            resumo.focus()
            resumo.press("Enter")
        elif acao == "clicar-parcial":
            pagina.get_by_role("button").filter(has_text=alvo).first.click()
        elif acao == "expandir-documento":
            pagina.locator('[data-prova="detalhe-relatorio"] summary').first.click()
        elif acao == "focar":
            pagina.get_by_label(alvo, exact=True).first.focus()
        elif acao == "aba":
            pagina.get_by_role("tab", name=alvo, exact=True).click()
        else:
            raise ValueError(f"acao desconhecida: {acao}")
        pagina.wait_for_timeout(400)  # a peca entra com mola; espera assentar


def conferir(pagina: Page, provas: list[tuple[str, str]]) -> None:
    """Prova que a peca esta na tela. Lanca se nao estiver."""
    for acao, alvo in provas:
        if acao == "mes-escolhido":
            expect(pagina.get_by_role("combobox", name="Escolher mês", exact=True)).to_have_value(alvo)
        elif acao == "focado-campo":
            expect(pagina.get_by_role("combobox", name=alvo, exact=True)).to_be_focused()
        elif acao == "focado-botao-parcial":
            expect(pagina.get_by_role("button").filter(has_text=alvo).first).to_be_focused()
        elif acao == "ver-link":
            expect(pagina.get_by_role("link", name=alvo, exact=True).first).to_be_visible()
        elif acao == "ver-botao":
            expect(pagina.get_by_role("button", name=alvo, exact=True).first).to_be_visible()
        elif acao == "pressionado":
            # O rotulo de uma alternancia nao muda com o clique; o aria-pressed
            # e a prova de que ela mudou de estado.
            expect(pagina.get_by_role("button", name=alvo, exact=True, pressed=True).first).to_be_visible()
        elif acao == "ver-texto":
            expect(pagina.get_by_text(alvo, exact=True).first).to_be_visible()
        elif acao == "oculto-texto":
            expect(pagina.get_by_text(alvo, exact=True).first).not_to_be_visible()
        elif acao == "focado-resumo":
            resumo = pagina.locator("summary").filter(has_text=alvo)
            expect(resumo).to_be_focused()
        elif acao == "ver-secao":
            expect(pagina.locator(f'[data-prova="{alvo}"]')).to_be_visible()
        elif acao == "aba-ativa":
            expect(pagina.get_by_role("tab", name=alvo, exact=True, selected=True)).to_be_visible()
        elif acao == "ver-path":
            rota = pagina.locator("main").get_attribute("data-rota-demo")
            if not rota or not rota.startswith(alvo):
                raise AssertionError(f"rota da demo {rota!r}, esperada {alvo!r}")
        elif acao == "focado":
            # `sr-only` tem caixa de 1px e o Playwright a considera visivel:
            # perguntar pelo foco e o unico jeito honesto de provar que a dica
            # de sintaxe saiu do estado escondido.
            rotulo = pagina.evaluate("() => document.activeElement?.getAttribute('aria-label')")
            if rotulo != alvo:
                raise AssertionError(f"foco em {rotulo!r}, esperado {alvo!r}")
        else:
            raise ValueError(f"prova desconhecida: {acao}")


def medir(pagina: Page, amostras: int) -> tuple[bool, dict]:
    falhou = False
    d = {}
    for i in range(amostras):
        pagina.wait_for_timeout(INTERVALO_MS)
        d = pagina.evaluate(SONDA)
        if d["scrollW"] > d["vw"]:
            falhou = True
            print(f"    t={i * INTERVALO_MS / 1000:4.1f}s  ESTOURO LATERAL  "
                  f"scrollW={d['scrollW']}/{d['vw']}")
            for c in d["culpados"]:
                print(f"        <{c['tag']}> {c['rect']}  class={c['cls']}")
    return falhou, d


def opcoes_da_medicao(descricao: str):
    parser = ArgumentParser(description=descricao)
    parser.add_argument("url", nargs="?", default="http://localhost:5173", help="URL do servidor Vite")
    modos = parser.add_mutually_exclusive_group()
    modos.add_argument("--jornadas", nargs="+", action="extend", metavar="PREFIXO",
                       help="medir as jornadas com os nomes ou prefixos informados")
    modos.add_argument("--listar-jornadas", action="store_true", help="listar os nomes disponíveis")
    args = parser.parse_args()

    if args.listar_jornadas:
        print("\n".join(jornada[0] for jornada in JORNADAS))
        parser.exit()

    base = args.url.rstrip("/")
    if args.jornadas is None:
        return base, JORNADAS

    selecionadas = set()
    for prefixo in args.jornadas:
        nomes = {nome for nome, *_ in JORNADAS if nome == prefixo or nome.startswith(prefixo + "-")}
        if not nomes:
            parser.error(f"Nenhuma jornada corresponde a {prefixo!r}. Use --listar-jornadas.")
        selecionadas.update(nomes)
    return base, [jornada for jornada in JORNADAS if jornada[0] in selecionadas]


def main() -> int:
    base, jornadas = opcoes_da_medicao("Mede a rolagem horizontal no Chromium.")
    falhou = False
    with sync_playwright() as p:
        navegador = p.chromium.launch(headless=True)
        for largura, altura in VIEWPORTS:
            print(f"\n=== viewport {largura}x{altura} ===")
            for nome, rota, passos, provas, amostras in jornadas:
                # Flag POR JORNADA. Se usassemos so a global, uma jornada
                # limpa depois de uma suja nao imprimiria nada — nem ESTOURO
                # nem OK — e pareceria que ela nem foi medida.
                # `locale` FIXO: as PROVAS das jornadas sao textos em
                # portugues ("Procurar lancamento", "Esconder os valores"), e o
                # app escolhe o idioma por `navigator.language`. Ver AGENTS 4.2.
                pagina = navegador.new_page(
                    viewport={"width": largura, "height": altura}, locale="pt-BR"
                )
                pagina.goto(base + rota)
                pagina.wait_for_load_state("networkidle")
                try:
                    executar(pagina, passos)
                    conferir(pagina, provas)
                except Exception as e:  # noqa: BLE001 — o motivo importa mais que o tipo
                    print(f"  [{nome}] GATILHO PERDIDO: {type(e).__name__}: "
                          f"{str(e).splitlines()[0]}")
                    print("      A peca voltou a ficar SEM MEDICAO. Conserte o "
                          "rotulo ou a jornada — nao ignore.")
                    falhou = True
                    pagina.close()
                    continue
                falhou_aqui, d = medir(pagina, amostras)
                if not falhou_aqui:
                    # A altura vai junto so como informacao: ver o rodape
                    # abaixo da dobra e esperado, nao e defeito.
                    print(f"  [{nome}] OK — sem rolagem lateral "
                          f"(altura da pagina {d['scrollH']}px)")
                falhou = falhou or falhou_aqui
                pagina.close()
        navegador.close()
    print("\nRESULTADO:", "ESTOUROU" if falhou else "OK — nenhum estouro")
    return 1 if falhou else 0


if __name__ == "__main__":
    raise SystemExit(main())
