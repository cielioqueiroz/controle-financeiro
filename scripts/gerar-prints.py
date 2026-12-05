"""Gera os prints do README a partir da folha de provas e da tela de acesso.

    npm run dev --workspace frontend      # em outro terminal
    python scripts/gerar-prints.py
    python scripts/gerar-prints.py http://127.0.0.1:5173 print-bancos-contas.png

Por que uma folha de provas e nao o app logado: os prints precisam ser
regeraveis por qualquer pessoa que clone o repositorio, e o app logado mostra
extrato de verdade. `frontend/demo.html` monta os mesmos componentes com dados
ficticios — inclusive o caso que motivou a escala robusta dos graficos (um
pagamento de emprestimo de R$ 41.653 no meio de compras de dezenas).

As imagens sao versionadas porque o build da Vercel nao roda Playwright, e o
GitHub precisa delas para renderizar o README.
"""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
DESTINO = RAIZ / "docs" / "img"
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5173"
CARTOES_BANCOS = '[data-prova="cartoes-bancos"]'
DETALHE_RELATORIO = '[data-prova="detalhe-relatorio"]'


def abrir_banco(pag):
    cartoes = pag.locator(CARTOES_BANCOS)
    cartoes.locator("summary").filter(has_text="Bradesco").click()
    cartoes.get_by_text("Cobertura parcial do extrato", exact=True).wait_for()


def abrir_bancos_desktop(pag):
    abrir_banco(pag)
    pag.locator(CARTOES_BANCOS).locator("summary").filter(has_text="Mercado Pago").click()


def abrir_evidencia(pag):
    pag.get_by_role("button", name="De onde vem Resultado", exact=True).click()
    detalhe = pag.locator(DETALHE_RELATORIO)
    detalhe.locator("summary").first.click()
    detalhe.get_by_role("button", name="Ver documento importado", exact=True).wait_for()


def abrir_dados_diarios(pag):
    pag.locator("summary").filter(has_text="Explorar o período").click()
    pag.locator('[data-prova="grafico-diario"] summary').click()
    pag.locator('[data-prova="dados-diario"] button').first.wait_for()


def abrir_confirmacao(pag):
    pag.get_by_role("button", name="Confirmar agora").click()


DESTINO.mkdir(parents=True, exist_ok=True)

# (arquivo, url, seletor do recorte ou None para a pagina inteira, largura,
#  preparo da pagina antes do print ou None)
#
# A tela de acesso le prefers-color-scheme. A folha de provas usa ?tema=claro
# para o modo claro e escuro por padrao.
ESQUEMA_ESCURO = {"print-acesso-escuro.png", "print-bancos-mobile.png"}
ROTA_BANCOS = "/demo.html?tela=documentos&amostra=meses&competencia=2026-10"

ALVOS = [
    ("print-acesso.png", "/", None, 1280, None),
    ("print-acesso-escuro.png", "/", None, 1280, None),
    ("print-graficos.png", "/demo.html", '[data-prova="graficos-painel"]', 1440, None),
    ("print-grafico-diario-mobile.png", "/demo.html?tela=painel&ref=2026-07&tema=claro",
     'section:has(> [data-prova="grafico-diario"])', 375, abrir_dados_diarios),
    ("print-saldos.png", "/demo.html", '[data-prova="saldos"]', 1280, None),
    # O carimbo e a tese do produto virando desenho: o app existe para bater
    # o total ao centavo, e este e o unico lugar onde os tres vereditos
    # aparecem lado a lado.
    ("print-carimbo.png", "/demo.html", '[data-prova="carimbo-conferencia"]', 1100, None),
    ("print-compromissos.png", "/demo.html", '[data-prova="compromissos"]', 1280, None),
    # O ranking unico, na visao por estabelecimento (a que abre primeiro).
    ("print-rankings.png", "/demo.html", '[data-prova="rankings"]', 1440, None),
    # O fluxo do periodo dos Relatorios. A amostra tem o emprestimo maior que
    # as entradas, entao o print mostra o "Faltou" hachurado a esquerda.
    ("print-fluxo-periodo.png", "/demo.html?tela=relatorios", '[data-prova="fluxo-periodo"]', 1280, None),
    # Aberto: o print precisa mostrar o CAMPO do codigo, que e a razao de a
    # faixa existir. Fechada, ela nao conta a historia toda.
    ("print-aviso-email.png", "/demo.html", '[data-prova="aviso-email"]', 1100, abrir_confirmacao),
    ("print-bancos-contas.png", ROTA_BANCOS + "&tema=claro", CARTOES_BANCOS, 1280, abrir_bancos_desktop),
    ("print-bancos-mobile.png", ROTA_BANCOS, CARTOES_BANCOS, 375, abrir_banco),
    ("print-resultado-e-caixa.png", "/demo.html?tela=situacao&amostra=caixa-com-cartao&mes=2026-07&tema=claro",
     '[data-prova="leituras-do-mes"]', 1280, None),
    ("print-relatorios-evidencias.png", "/demo.html?tela=relatorios&janela=3&amostra=comparavel&tema=claro",
     DETALHE_RELATORIO, 1280, abrir_evidencia),
]

pedidos = set(sys.argv[2:])
desconhecidos = pedidos - {alvo[0] for alvo in ALVOS}
if desconhecidos:
    sys.exit("Print desconhecido: " + ", ".join(sorted(desconhecidos)))

with sync_playwright() as p:
    nav = p.chromium.launch(headless=True)
    for nome, rota, seletor, largura, preparar in ALVOS:
        if pedidos and nome not in pedidos:
            continue
        pag = nav.new_page(
            viewport={"width": largura, "height": 900},
            device_scale_factor=2,
            color_scheme="dark" if nome in ESQUEMA_ESCURO else "light",
            # A folha de provas do README e em portugues. Sem `locale`, ela sai
            # no idioma da maquina de quem rodou o script.
            locale="pt-BR",
        )
        pag.goto(BASE + rota)
        pag.wait_for_load_state("networkidle")
        # As fontes proprias chegam depois do networkidle em borda fria, e um
        # print com fonte de fallback nao representa o produto.
        pag.wait_for_function(
            "document.fonts.status === 'loaded' && document.fonts.size > 0", timeout=15000
        )
        pag.wait_for_timeout(900)  # as barras entram com mola; espera assentar
        if preparar:
            preparar(pag)
            pag.wait_for_timeout(250)
        alvo = pag.locator(seletor) if seletor else pag
        alvo.screenshot(path=str(DESTINO / nome))
        print("ok:", nome)
        pag.close()
    nav.close()
