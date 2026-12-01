# Estado atual do projeto — retomada

## Atalhos para revisar e conferir evidências — 2026-12-01

- Em Faturas, a revisão abre diretamente no PDF selecionado. A prévia
  discrimina mudanças de cobertura, saldo de abertura, fechamento e
  conferência. A migração 0019 prova a identidade do PDF sob a trava da revisão.
- Dias de fôlego leva à evidência já identificada e encaminha lacunas para
  Importação. A revisão visual preserva os critérios do cálculo.
- O comando local `conferir:ofx` compara os dois formatos e imprime somente
  o resultado, o recorte comparado e contagens. A ampliação do piloto depende
  de uma amostra real de exportação correspondente ao PDF.

## Revisão do histórico, Dias de fôlego e piloto OFX — 2026-12-01

- A aba Importar compara uma importação com o PDF original e mostra as
  alterações de período, saldo e transações antes da confirmação. A escrita
  é atômica e exige correspondência inequívoca. Ver
  [ADR-0032](./adr/0032-revisao-conservadora-de-documentos.md).
- Dias de fôlego mostra quais contas, períodos, faturas ou quitações
  impedem a estimativa. A fórmula e as condições de cálculo são as mesmas.
- O piloto OFX aceita extratos Bradesco de conta corrente em reais. A
  deduplicação foi comprovada nas duas ordens com um par sintético OFX/PDF.
  Ver [ADR-0033](./adr/0033-piloto-de-extratos-ofx.md).
- As migrações 0017 e 0018 passaram em uma branch do Neon e entraram em
  produção. A prévia do PDF original do Bradesco de outubro recuperou o
  saldo e manteve as 15 transações na branch de ensaio. A fatura do Mercado
  Pago de setembro conferiu na releitura e as quitações de setembro e
  outubro totalizam R$ 1.688,55 em vínculos no histórico carregado.

## Datas civis na importação — 2026-12-01

- A importação usa o dia do calendário para gravar transações e identificar
  documentos. O mesmo PDF continua a ser reconhecido por uma aba antiga.
- A prévia indica conferência parcial quando o banco só declara um dos
  fluxos. O saldo final pode ser guardado mesmo sem saldo inicial.
- Migração 0016 aplicada no Neon em 01/12. Os três roteiros SQL passaram em
  uma branch de ensaio. Os 27 documentos e as 644 transações existentes
  foram preservados em produção.
- Os casos de compatibilidade e o tratamento do histórico estão na
  [ADR-0031](./adr/0031-importacao-usa-datas-civis.md).

## Comparações financeiras por conta — 2026-11-30

- O Painel, Relatórios e Situação financeira conferem se as competências
  comparadas têm as mesmas contas e tipos de documento. O extrato de uma
  conta parada conta quando foi importado. A variação desaparece se a
  fonte mudar, e a Situação financeira explica o motivo.
- Rótulos e valores da linha do tempo passaram de 9–11 para 12 px.
- A [ADR-0027](./adr/0027-comparacao-exige-as-mesmas-fontes.md) registra a
  diferença entre a cobertura da comparação e o fechamento da janela.
- A revisão de Dias de fôlego depende de datas que provem o período real das
  faturas. O vencimento, usado na competência, não prova cobertura diária.

## Cópia completa dos dados — 2026-11-06

- A aba "Seus dados" do perfil agora baixa um JSON versionado com perfil,
  contas, documentos, transações, regras, categorias pessoais, preferências e
  falhas registradas. O CSV de transações continua disponível separadamente.
- A leitura passava pela sessão autenticada e pela RLS das sete tabelas. A
  migração 0015 acrescenta `document_transactions` à cópia integral. Categorias
  globais ficam fora porque não pertencem à pessoa.
- Cada consulta exige a contagem exata do banco; se a Data API truncar uma
  resposta, o download falha em vez de entregar silenciosamente uma cópia
  incompleta. Os PDFs originais não entram porque nunca saem do aparelho.

## Trusted Types na CSP — 2026-11-06

- A CSP agora exige Trusted Types nos sinks de script e permite somente a
  política `default`. Ela não converte HTML nem código: aceita exclusivamente o
  worker versionado do pdf.js e o blob próprio usado pelos polyfills.
- O medidor de CSP passou a exigir as diretivas e a provar o bloqueio de HTML
  cru, política adicional, script externo, inline e `eval`.
- O medidor de PDF agora serve o build com a CSP real. O motor abriu o PDF
  sintético nos quatro cenários, inclusive Chrome 118 e os dois polyfills.
- Decisão e limites em `docs/adr/0024-trusted-types-sem-politica-html.md`.

## Alertas de recorrência e fixture do Mercado Pago — 2026-11-05

- O alerta `valor-mudou` só compara o último total quando houve uma ocorrência
  naquela competência. Salário e férias com a mesma descrição deixam de parecer
  um reajuste de R$ 3.000 para R$ 11.900. O calendário já aplicava essa proteção.
- A fatura real do Mercado Pago de outubro virou fixture anonimizado com seis
  páginas e 291 itens. O teste do parser usa esse documento completo para provar
  o pagamento anterior como crédito e a conferência de R$ 867,79 ao centavo.
- O gerador ganhou a entrada da nova amostra e termos adicionais na auditoria de
  anonimização. Os testes focados de recorrência, calendário e parser passaram.

## Fluxo interativo, comparação mensal e estornos por categoria — 2026-11-05

- #71 mesclado na `main`. O fluxo do período mostra nome, valor e percentual ao
  passar o mouse ou focar uma faixa; o toque fixa o destaque no celular.
- O Painel só compara meses com as mesmas fontes por banco e tipo de documento.
  Documento importado sem transações conta como fonte presente.
- O donut distribui as saídas positivas e lista categorias que ficaram negativas
  como estornos, com o gasto líquido identificado à parte.
- `npm run verificar` passou localmente e o PR teve todos os checks verdes.
  Overflow e axe locais não concluíram porque o ambiente recusou a conexão com o
  servidor de desenvolvimento.

## A divergência aponta a linha suspeita — 2026-11-03

- Em `feat/divergencia-aponta-linha-2`, a partir da `main` (`97fa842`, já com
  tudo até o #69). Primeira melhoria do relatório de 03/11, escolhida pelo
  dono. Nasceu da fatura do Mercado Pago de outubro: a prévia dizia "O total
  não fechou" e a diferença (R$ 820,76) era exatamente o valor de uma linha —
  com a linha na tela, o dono teria achado o problema sozinho.
- `domain/validate/suspeitas.ts`: `linhasSuspeitas(result, comparacao)`.
  Entre as linhas que ENTRAM naquela soma (o espelho de `compararGabaritos`),
  aponta a de valor igual à diferença (`igual`) e, só no total da fatura e
  na variação do saldo, a de valor igual à metade (`dobro`: sinal trocado).
  Mais de três candidatas é chute e não aponta nada; diferença para menos em
  entradas ou saídas é linha não lida, e também não. Termo **Linha
  suspeita** no `CONTEXT.md`.
- A prévia (`ConferenciaDocumento`) mostra um quadro por tipo, com data,
  descrição como está no PDF e valor (`conferencia.suspeitaIgual1/N` e
  `suspeitaDobro1/N`, três dicionários). O documento já salvo não tem as
  linhas, então não mostra.
- 12 casos de domínio e 2 de tela; 9 mutações morreram (duas sobreviveram
  na primeira rodada por defeito do teste: um caso sem candidata nenhuma e
  outro sem a linha de R$ 0,00 — corrigidos).
- Folha de provas: `?tela=conferencia&amostra=linha`, e jornadas
  `conferencia-linha-suspeita` e `-claro`.
- **Achado do medidor:** a amostra é a primeira prévia do Mercado Pago que
  o `medir:a11y` viu, e ele reprovou o selo do banco (`color-contrast`,
  2,71:1). O texto claro `#F5F3EF` sobre o `accent` reprovava em quatro
  bancos — Mercado Pago, Sicoob (2,51), Sicredi (3,0) e "Documento" (3,31) —
  e pinta também o botão "Salvar no histórico" da prévia. Os quatro passaram
  a `tinta: '#0d1319'` (o `carvao-950` do tema escuro): 5,09 a 6,71:1. O
  `medir-contraste.py` agora mede o selo de todos os bancos; com o claro de
  volta no Mercado Pago, ele reprova.
## O PIX que paga a fatura nomeando o emissor — 2026-11-03

- Em `feat/vinculo-pix-emissor`, a partir da `main` (`98ebb38`, já com o
  #68). Achado ao investigar "Transferências" em R$ 94 mil no fluxo do
  período: o `Transferência` do Bradesco é majoritariamente PIX a terceiros
  (R$ 40 mil e 43 mil em julho e agosto), que são gasto de verdade. Mas as
  faturas do Mercado Pago de setembro (R$ 820,76) e de outubro (R$ 867,79)
  foram pagas por "PIX QR CODE ESTATICO DES: MERCADO PAGO INSTITUI", e a
  quitação da 0009 só reconhece "fatura" na descrição: o PIX ficou como
  gasto, e o mesmo dinheiro contou pela fatura e pelo extrato.
- **Migração 0014:** só a condição da descrição muda. PIX ou boleto que cita
  o emissor DAQUELE cartão (Mercado Pago, Nubank) também quita; valor
  inteiro, vencimento a até sete dias e unicidade continuam exigidos. Termina
  recalculando o histórico de todo usuário.
- **Ensaio em branch descartável do Neon** (`teste-0014-vinculo-pix-emissor`,
  cópia da produção, só ele foi tocado): antes, os três PIX eram `expense`;
  depois, `card_payment` com `quitacao-fatura` (agosto, setembro e outubro).
  Vínculos de quitação: 6 na produção, 10 no branch — os 4 novos são os
  PIX ao Mercado Pago (3) e um ao Nubank de julho (R$ 4.831,70, "NU
  PAGAMENTOS", fatura de 20/07 do mesmo valor). Casos novos em
  `scripts/test-vinculos-historico.sql` (PIX ao emissor, a outro emissor, a
  uma pessoa, compra que cita o emissor); rodados no branch, e o primeiro
  FALHA com a função da 0009 — o teste distingue as duas regras.
- **Aplicada na produção em 03/11/2026**, com autorização do dono, numa
  transação só (função, revogação de EXECUTE e recálculo), no branch
  `production` do Neon. Antes: 6 quitações, 2 PIX do Mercado Pago como gasto
  (R$ 820,76 e R$ 867,79). Depois: 10 quitações, 0 PIX como gasto, nenhum
  acesso indevido à função; os 4 vínculos novos são os do ensaio, e os 6
  antigos ficaram. Nada foi reimportado: o recálculo corrigiu setembro,
  outubro e julho sozinho. O branch de teste `teste-0014-vinculo-pix-emissor`
  segue no Neon até o dono mandar apagar.

## Outubro fora dos Relatórios e saldo do Bradesco parado — 2026-11-03

- Em `fix/outubro-janela-e-saldo`, a partir da `main` (`23c1dba`, já com o
  #67). Depois de importar outubro, Relatórios, Situação financeira e a
  linha do tempo seguiram em setembro, e o saldo do Bradesco em 30/09.
- **Janela:** `competenciasForaDaJanela` decidia a presença de uma fonte
  (banco + tipo) pelas TRANSAÇÕES. O extrato do Mercado Pago de outubro foi
  importado sem nenhuma (conta parada; conferido no Neon, só leitura), a
  fonte "sumiu", e outubro inteiro saiu da janela — nas duas telas, que
  usam `analisarRelatorio`. Agora a fonte também está presente quando há
  DOCUMENTO dela no mês (`period_end`, a régua da competência). As telas
  passam `docsSaldo` no mesmo recorte de banco das transações; a Situação
  reaproveita essa lista nos saldos.
- **Saldo:** o mesmo extrato do Bradesco de outubro veio sem a linha
  "COD. LANC. 0" do saldo inicial, e o parser descartava o `balance`
  inteiro — `end_balance_cents` gravado nulo, e a Situação mostrando o
  saldo de setembro. Sem a linha, o saldo inicial sai da primeira linha com
  saldo: o saldo dela mais o que saiu até ali. No PDF real, o inicial de
  outubro é exatamente o final de setembro mais o primeiro débito.
- O extrato do Bradesco de outubro já salvo continua sem saldo: o dono o
  apaga e reimporta. A janela não pede reimportação.
- Testes: 3 de domínio na janela, 1 de tela nos Relatórios, 2 no parser
  (fixture de junho sem a linha "COD. LANC."); 6 mutações morreram.

## Extrato do Bradesco sem período no cabeçalho — 2026-11-03

- Em `fix/bradesco-extrato-sem-periodo`, a partir da `main` (`815040f`).
  O dono importou os seis PDFs de outubro, viu cinco na lista de Faturas e
  o Bradesco "faltando" na cobertura; ao reimportar, "já foi importado".
- **Causa:** o extrato do "Bradesco Celular" de outubro veio com o
  cabeçalho `Extrato de: Agência: … | Conta: …`, SEM o
  `| Movimentação entre: 01/09/2026 e 30/09/2026` que o de setembro tinha.
  O parser só lia o período dessa frase: o documento foi salvo com
  `period_start`/`period_end` nulos (conferido no Neon, só leitura), caiu
  no grupo "sem período" — fechado, no fim da lista, desde o #65 — e fora
  da cobertura de outubro. A conferência fechava, então nada avisava.
- **Correção:** sem o período declarado, o período é o das próprias
  transações (primeira e última data — 02/10 a 28/10 no PDF real). A
  continuação do extrato ("Últimos Lançamentos") segue usando só o
  declarado. E o grupo "sem período" da lista passa a começar aberto: é
  anomalia, não pode sumir.
- O documento já salvo sem período fica como está: o dono o apaga (agora
  visível) e reimporta.
- Teste com o fixture de junho e o cabeçalho cortado como o de outubro;
  as mutações (sem o recurso, mínimo/máximo invertidos, grupo fechado)
  morreram. PDFs reais de setembro e outubro conferem.

## Calendário prevê o valor reajustado — 2026-11-03

- Em `feat/calendario-reajuste`, a partir da `main` (`7cc78a3`, já com o
  #64 e o #65). Item 2 da retomada: o calendário do próximo mês previa toda recorrência pela
  mediana, e um aluguel reajustado em agosto só apareceria com o valor novo
  depois de se repetir mais dois meses.
- **A régua é o próprio alerta `valor-mudou`** (`alertasDe`), não uma nova:
  série fixa, mudança de 10% e R$ 5 ou mais. Com o alerta, o item entra
  com o último valor e ganha `valorAnteriorCents`; a tela diz "Valor novo
  do último mês; antes era R$ X." (`cal.valorMudou`, três dicionários). Sem
  o alerta, segue a mediana — inclusive a conta variável, que oscila por
  natureza. Os totais "Deve sair"/"Deve entrar" somam o valor previsto.
- **Achado na folha de provas:** o salário da amostra de julho são DUAS
  entradas (R$ 3.000 + R$ 8.900), e o alerta acusa "mudou de R$ 3.000,00
  para R$ 11.900,00". Seguir o alerta faria o calendário prever R$ 11.900
  todo mês. Por isso o último valor só vale quando o último mês teve UMA
  cobrança (`ocorrenciasNaUltima`, campo novo de `Recorrencia`); com duas
  (salário e férias, cobrança em dobro), segue a mediana. O alerta em si
  continua acusando a soma — isso é da tela de alertas e ficou como está.
- Uma observação só não separa reajuste de ponto fora da curva; a frase
  "antes era" deixa a troca à vista.
- Teste de domínio com 5 casos (saída, entrada, duas cobranças, abaixo do
  limiar, conta variável) e 1 de tela em `Recorrencias.calendario.test.tsx`;
  10 mutações morreram todas.
## Meses recolhíveis na lista de documentos — 2026-11-03

- Em `feat/faturas-meses-recolhiveis`, a partir da `main` (`f704e08`, já
  com o #64). Pedido do dono: com todos os meses abertos, a lista de
  Faturas confundia na hora de analisar.
- Cada mês virou um botão (`aria-expanded`) com o nome do mês, quantos
  documentos tem e o gasto real somado deles. Mês fechado não desenha os
  documentos. Começa aberto só o mês mais recente e o do documento que
  chegou por link (`?documento=`, de Relatórios, Painel e Situação) — quem
  clicou em "Ver documento importado" precisa vê-lo. O que a pessoa abriu ou
  fechou à mão vence; um link novo para um mês fechado o reabre. Botão
  "Abrir/Fechar todos os meses" quando há mais de um.
- Botão com `aria-expanded`, e não `<details>`: o jsdom não esconde o
  conteúdo de um `<details>` fechado, e os testes não distinguiriam aberto
  de fechado.
- `ConteudoDocumentos` ganhou `carregarDocumentos` (padrão:
  `puxarDocumentos`) para a folha de provas: sem banco, a consulta devolve
  vazio. Amostra nova `?tela=documentos&amostra=meses`, com três meses, e
  jornadas `faturas-meses` e `-claro`.
- 5 testes novos em `Documentos.agrupamento.test.tsx`; 6 mutações morreram.

## Fatura do Mercado Pago com pagamento anterior — 2026-11-03

- Em `fix/mercadopago-pagamento-fatura`, a partir da `main` (`4fc1ab5`).
  O dono importou a fatura de outubro/2026 e a conferência divergiu em
  R$ 820,76: as 16 compras somavam exatamente o "Total a pagar" (R$ 867,79),
  e a sobra era a linha "16/09 Pagamento da fatura de setembro/2026
  R$ 820,76", lida como compra.
- **Causa:** a fatura que paga a anterior abre a tabela com um bloco
  "Movimentações na fatura", ANTES do bloco "Cartão Visa [****]", e o
  pagamento vem ali SEM sinal. O parser decidia pagamento por valor
  negativo (`natureza`), e o fixture é a primeira fatura, que não tem
  pagamento anterior — o caso nunca tinha aparecido.
- **Correção:** o sinal vem do bloco. Entre o título "Movimentações na
  fatura" e o cabeçalho do cartão, todo lançamento é crédito (`-|valor|`);
  `natureza` o classifica como `pagamento` (ou estorno, compra negativa).
  O resumo da fatura chama o bloco de "Pagamentos e créditos devolvidos".
- **Setembro tinha o mesmo defeito:** o PDF de setembro tem o mesmo bloco
  (pagamento de agosto, R$ 621,34). Com o parser da `main`, ele diverge
  pelo mesmo valor; com a correção, confere. Agosto (primeira fatura) e o
  extrato de setembro seguem conferindo.
- Teste com as linhas da fatura de outubro (nome e cartão trocados, compras
  resumidas), não fixture novo: o gerador regera todos os documentos de
  referência de uma vez e precisa de todos os PDFs originais. 3 casos;
  das 4 mutações, 3 morreram — a que sobreviveu (bloco aberto desde o
  início) é equivalente nos layouts reais, em que o título do bloco ou o
  cabeçalho do cartão vem antes da primeira linha.
- Conferido contra os PDFs reais de agosto, setembro e outubro.

## "Sem atípicos" nos Relatórios — 2026-11-03

- Em `feat/relatorios-sem-atipicos`, a partir da `main` (`9fcd46f`). Item 1
  da retomada: levar o "Sem atípicos" do Painel (#55) aos Relatórios.
- **Decisão do dono (03/11): só o donut.** O fluxo do período promete que o
  "Sobrou" é o card de Resultado, e a compra atípica é dinheiro que saiu de
  verdade; tirá-la exigiria outro rótulo ("Sobrou sem atípicos"). Despesas,
  maiores saídas e estabelecimentos também continuam com ela.
- Mesmo `?atipicos=fora` do Painel, então a escolha atravessa as duas telas.
  A régua é o histórico inteiro (`todas`), como no Painel; o recorte é o
  intervalo do relatório. O donut recebe `rotuloTotal` ("sem atípicos") e o
  texto ao lado da alternância diz o que continua com a compra
  (`atipicos.foraDonut1`/`N`, nos três dicionários) — o "Fora dos gráficos"
  do Painel seria falso aqui, porque o fluxo segue com ela.
- O detalhe de uma categoria continua listando todas as transações dela,
  inclusive a atípica: o detalhe abre também pelo fluxo, que a conta.
- `paginas/Relatorios.atipicos.test.tsx`, 4 casos; 5 mutações (donut ignora
  o pedido, fluxo também sem atípicos, sem `rotuloTotal`, URL vale sem
  atípicos, texto do Painel) morreram todas.

## WCAG 2.5.3 e axe-core 4.14 — 2026-11-02

- Em `fix/wcag-253`, a partir da `main` (`df74d93`, já com o #61). Item
  pendente desde o #59, que deixou o axe-core em 4.13 de propósito.
- O axe 4.14 liga a regra `label-content-name-mismatch` e reprovou 19
  jornadas. Uma sonda listou 22 elementos em cinco peças: a legenda do donut,
  as linhas do ranking por estabelecimento, as faixas agrupadas de
  compromissos, os cartões de mês da Situação financeira e o botão "Conta"
  da calha, que mostra o nome da pessoa e se chamava "Conta".
- Em todas, o `aria-label` saiu e o nome passou a vir do texto visível. O que
  só o leitor de tela precisa ouvir entrou num `sr-only` depois do texto:
  "do total. Ver lançamentos." no donut (o patch guardado em
  `.claude/wcag-253-donut.patch`, refeito à mão porque o #61 mexeu no
  contexto), "Ver lançamentos." no ranking e ", Conta" na calha. Chaves
  `donut.rotuloFatia`, `estab.rotulo`, `comp.grupoRotulo` e
  `situacao.selecionarMes` saíram dos três dicionários.
- **Achado:** no jsdom o nome saía colado ("SupermercadoR$ 2.100,00100%"),
  porque sem CSS os `span` são inline. No navegador o grid e o flex separam
  as partes, e por isso o axe passava. Os botões tocados ganharam `{' '}`
  entre as partes, fora do `sr-only` (dentro dele o espaço some do nome).
  Regra nova no AGENTS §3.
- axe-core subiu para 4.14 no mesmo PR, como o roteiro pedia.
- **O CI pegou o que a rodada local não rodou:** o `medir:login` clicava em
  `button[aria-label="Conta"]`, e a variante da calha (lg+, o viewport do
  medidor) deixou de ter o atributo. O cenário "sair" estourou o tempo. Agora
  o medidor procura pelo nome acessível. Mexer no nome de um botão que um
  medidor procura é mexer no medidor: antes de tirar um `aria-label`,
  `grep` em `scripts/`.

## Fluxo do período nos Relatórios — 2026-11-02

- Em `feat/sankey-relatorios`, a partir da `main` (`fc2056a`). Item 2.5 da
  auditoria das somas de 30/10, com o desenho decidido pelo dono.
- `domain/fluxo-periodo.ts`: `fluxoDoPeriodo(txs)` sobre o mesmo período do
  relatório (`relatorio.atual`), com a regra de `agregar`. Origens: entradas
  por banco, **Estornos** (a soma das categorias que terminaram negativas,
  conferência 1.6) e **Faltou**. Destinos: as oito maiores categorias,
  **Outras** e **Sobrou**. Os dois lados fecham no mesmo total, e o sobrou é
  o `saldoCents`. Termo **Fluxo do período** no glossário.
- "Outras" só aparece com duas categorias ou mais: com nove categorias, a
  nona aparece pelo nome, porque juntar uma só esconderia o nome sem
  economizar linha.
- O desenho passa por um **total no meio**. Ligar cada banco a cada
  categoria afirmaria qual conta pagou o quê, e o documento não diz.
- `ui/graficos/GraficoFluxoPeriodo.tsx`, SVG próprio sem texto (em 375px
  não haveria onde pôr). Como no donut, as duas listas são a legenda e o
  equivalente acessível; categoria, "Outras" e "Estornos" abrem o detalhe
  (tipo novo `categorias`, slugs separados por vírgula). O nome dos botões
  começa pelo texto visível, sem `aria-label` (WCAG 2.5.3). Faltou é
  hachurado: toda cor lisa já é de alguma categoria. Nó que existe mostra
  "<1%", nunca "0%".
- Teste de domínio com 13 casos (sobra, falta, empate, categoria negativa,
  estorno que só abate, mais de 8, exatamente 9, sem entradas, só entradas,
  vínculos, vazio); passou de primeira, e 8 mutações morreram todas.
- Medidor: jornadas `relatorios-fluxo` e `-claro` (clicam "Outras 2
  categorias" e provam o detalhe e o "Faltou"). Overflow e a11y verdes em
  1280 e 375px; `npm run verificar` completo verde.
- README: parágrafo e print novo (`docs/img/print-fluxo-periodo.png`, alvo
  novo no `gerar-prints.py`). Os prints foram todos regerados, e com isso o
  `print-rankings.png` deixou de mostrar caixa alta.

## Editar perfil mais completo — 2026-11-02

- Em `feat/editar-perfil`, a partir da `main` (`1aadffd`, já com o #56).
  Pedido do dono: "muito simples, quero mais opções". Itens escolhidos por
  ele: conta, preferências, apelido sincronizado e dados (LGPD).
- O modal virou três abas (`ui/EditarPerfil.tsx` é a moldura; as abas moram
  em `ui/perfil/`):
  - **Conta**: avatar com cor escolhida (8 tokens `--color-avatar-*`, todos
    acima de 5,4:1 com a inicial branca, cobrados pelo `medir-contraste.py`),
    apelido, nome, e-mail só leitura e trocar senha com a atual
    (`changePassword` com `revokeOtherSessions`). Conta só do Google ganha
    o link que cria a senha, o mesmo da recuperação.
  - **Preferências**: idioma, tema claro/escuro, modo discreto e o período
    com que as telas abrem. Valem na hora, sem "Salvar". Sem "Sistema" no
    tema: a regra de 04/09 continua.
  - **Seus dados**: CSV de todas as transações (`lib/exportar-csv.ts`: `;`,
    vírgula decimal, BOM e neutralização de fórmula) e excluir conta e dados
    com a palavra digitada.
- **Sincronizar exigiu tabela nossa.** `neon_auth.user` não tem campo livre
  e o Auth é gerenciado, então o apelido não cabe "na metadata do Auth" como
  a proposta dizia. Migração `0013_preferencias.sql`, ADR-0023, termo
  **Preferências** no glossário. Sem ela o perfil grava no aparelho e avisa
  "salvo só neste aparelho".
- No login, `SincronizarPreferencias` (no `App`) traz a conta, aplica no
  idioma, no tema e no discreto e passa a levar de volta qualquer mudança
  desses três, venha do perfil ou dos botões do cabeçalho. A primeira
  conversa de um aparelho sobe o que só ele sabia; depois, nulo no servidor
  é escolha (o apelido apagado noutro aparelho não volta do cache).
- Período padrão: `lerFiltros(search, padrao)` só usa o padrão na URL nua.
  Link com `ref` e sem `p` continua sendo mês, que é como `escreverFiltros`
  o escreve.
- Excluir apaga os dados pessoais pela Data API (documentos primeiro; as
  relações de `document_transactions` caem por cascata) e só
  depois tenta `deleteUser`. Se o servidor recusar (o better-auth só abre a
  rota com `deleteUser.enabled`), a tela diz que o login continua. Se apagar
  os dados falhar, o login não é tocado.
- O tema saiu do `ThemeToggle` para `lib/tema.ts`, com `useTema()` lendo o
  próprio `data-theme`: o botão do cabeçalho troca de ícone quando é o
  perfil quem muda o tema. `DiscretoProvider` ganhou `definir(b)`.
- Folha de provas: `?tela=perfil`. Medidor: ação `aba`, prova `aba-ativa` e
  cinco jornadas `perfil-*`. Roteiro manual: §7.
- Mesclado como #57 (`a8e9efb`), com deploy de produção no ar. A 0013 foi
  aplicada na produção a pedido do dono, como `neondb_owner`, numa transação.
  Conferido depois: RLS ligado, `authenticated` com SELECT, INSERT, UPDATE e
  DELETE, nenhum outro papel além do dono, duas políticas, zero linhas.
- **A tabela nova não aparece na Data API até recarregar o cache de schema**
  (armadilha nova no AGENTS.md §4.3). O recarregamento pela API do Neon foi
  negado pelo modo automático, por mexer em recurso compartilhado; fica para
  o dono, no console. Até lá o perfil segue em "salvo só neste aparelho".
- Cache da Data API recarregado no console (sincronização conferida).
- §7 rodado pelo dono em 2026-11-02, numa conta de teste: o aviso foi
  "Conta e dados excluídos", então **o Neon liga o `deleteUser`**. O banco
  não guardou rastro nenhum do teste — conta, sessões e linhas saíram
  juntas, que é o resultado certo. Registrado no ADR-0023.

## Calendário do próximo mês — 2026-11-02

- Em `feat/calendario-proximo-mes`, a partir da `main`. Item 2.6 da
  auditoria das somas de 30/10.
- `domain/calendario.ts`: `calendarioDoProximoMes(txs, docs)` junta as duas
  projeções que o app já fazia. As recorrências ativas entram no dia típico,
  e o dia 31 vira o último dia de um mês curto. As parcelas do mês entram
  somadas por cartão, no dia de vencimento da última fatura daquele banco.
  Recorrência exclui parcela, então nada aparece duas vezes.
- O mês é o seguinte à competência mais recente com dado, a régua dos
  alertas de recorrência, e não o relógio: o resultado não muda na virada
  do mês, que é o que desarranjou o mapa de cobertura nos medidores.
- Recorrência ativa: apareceu na competência mais recente ou na anterior.
  A tolerância de um mês existe porque a competência mais recente costuma
  ser a da fatura, que vence no mês seguinte ao último extrato. Com dois
  meses de falta, já é o alerta de "sumiu" falando.
- Cartão sem fatura importada: as parcelas ficam num grupo "sem dia", no
  fim, com a explicação.
- Na tela, na página de Recorrências, logo abaixo da lista: uma agenda que
  mostra só os dias com alguma coisa, e não uma grade de sete colunas, que
  em 375px daria 45px por dia. O cabeçalho mostra o total que deve sair e o
  que deve entrar. As parcelas de cada cartão abrem num `<details>`.
- A folha de provas ganhou `?tela=recorrencias`, e o medidor ganhou duas
  jornadas (`recorrencias-calendario` e `-claro`).
- Quatro casos antigos de `Recorrencias.test.tsx` procuravam os nomes
  ("Netflix", "Spotify", "GELADEIRA") com `getByText`. Agora o nome aparece
  na lista e no calendário, e eles passam a usar `getAllByText`.

## Siglas curtas como palavra inteira — 2026-11-02

- Em `fix/regras-palavra`, a partir da `main`. Pendência deixada pelo #47,
  que fez o mesmo com `TIM`.
- `OI`, `GOL`, `UCI` e `TED` eram regras `contains` com espaço no fim
  (`'OI '`). O espaço só delimita um lado: a regra casava no fim de outra
  palavra ("ACOUGUE BOI GORDO" virava telecom, "SALAO LUCI" virava lazer,
  "UNITED AIRLINES" virava transferência) e falhava quando a sigla fechava
  a descrição ("RECARGA OI" ficava em `outros`). Agora são regras
  `palavra`, com a mesma categoria e a mesma prioridade, cada uma logo
  depois do bloco de onde saiu: nenhum desempate entre categorias muda.
- Comparado nos 12 fixtures, as 448 transações antes e depois: só mudaram
  as quatro "ENVIO TED" do extrato GovConta da Caixa, que caíam em `outros`
  e agora caem em `transferencia`, como "PIX ENVIADO".
- Vale para importações futuras; o que já está gravado não é
  recategorizado.

## Gasto atípico × rotina — 2026-11-02

- Em `feat/atipicos`, empilhada sobre `feat/origem-cabecalho` (PR #53),
  porque as duas mexem no Painel. Item 2.2 da auditoria das somas de 30/10.
- `domain/atipicos.ts`: `gastosAtipicos(recorte, historico)` devolve as
  compras do recorte que são atípicas. A régua de cada uma é a mediana das
  OUTRAS compras avulsas da mesma categoria no histórico inteiro, e não só
  no recorte, que num mês pode ter duas. São duas condições juntas, como em
  `diagnosticos.ts`: pelo menos 5× a mediana **e** pelo menos R$ 300. Só a
  proporção faria a farmácia de R$ 60 gritar contra uma mediana de R$ 10, e
  só o valor marcaria toda compra grande de quem gasta muito. Com menos de
  cinco outras compras na categoria, cala.
- Nunca é atípico: parcela (é compromisso futuro), recorrência (o aluguel é
  rotina por definição, por maior que seja perto do material de
  construção), dívida, estorno, entrada e vínculo. Parcela e dívida também
  ficam fora da régua: com elas, a mediana subiria e esconderia a compra
  grande.
- No Painel, em "Explorar o período": a alternância "Sem atípicos"
  (`aria-pressed`, `?atipicos=fora` na URL), só quando o recorte tem algum
  atípico. Ela tira as compras atípicas do gráfico de categorias e do
  ritmo diário. A linha ao lado diz quantas são, quanto somam e o critério.
  O centro do donut passa a dizer "sem atípicos", e não "gasto real".
- O gasto real do topo, os diagnósticos e o pico das leituras continuam com
  as compras atípicas: atípico é leitura, não exclusão.
- Na folha de provas, o Atacadão de R$ 456,00 já é atípico contra o
  supermercado. Duas jornadas novas no medidor (`painel-sem-atipicos` e
  `-claro`), com uma prova nova, `pressionado`, que confere o
  `aria-pressed`: o rótulo de uma alternância não muda com o clique.
- Não entrou: o donut dos Relatórios e a média diária fora do Painel.

## De onde vem cada número do cabeçalho — 2026-11-02

- Em `feat/origem-cabecalho`, a partir da `main`. Item U7 da auditoria das
  somas de 30/10.
- Entradas, gasto real e resultado, no topo do Painel, ganham o botão "De
  onde vem". Ele abre o mesmo detalhe "transações e documentos deste valor"
  dos Relatórios (`DetalheRelatorio`), com as transações agrupadas por
  documento e o botão que leva ao documento importado.
- `domain/agrupar.ts`: `composicaoDoNumero` diz quais transações formam cada
  número e quanto cada uma **contribui** para ele, no sinal do número. Nas
  entradas o valor aparece positivo, como no tile. No resultado, a entrada
  soma e a despesa subtrai, e a coluna fecha com o total. A regra é a de
  `agregar`: vínculo não entra em nenhum dos três. O teste confere que o
  total de cada composição é o número que o `agregar` dá.
- O termo novo é **Composição** no `CONTEXT.md`. "Origem" ficou fora do
  código porque o glossário a reserva contra a confusão com Procedência, e
  "parcela" porque é `installment`.
- O número aberto mora na URL (`?composicao=gasto`), como o detalhe dos
  Relatórios: recarregar mantém, e trocar o recorte mostra a composição do
  número novo. O mesmo botão abre e fecha (`aria-expanded`); "Fechar" devolve
  o foco ao botão. O nome acessível é "De onde vem: Gasto real", que contém o
  texto visível.
- Sem entradas no recorte, o tile das entradas não ganha botão: abrir um
  detalhe vazio seria um clique que não leva a nada.
- O `DetalheRelatorio` aceita a contribuição, o texto explicativo e o rótulo
  de fechar. Sem eles, faz o que fazia nos Relatórios.
- Visto em 375px: o resumo de cada documento quebrava a linha no hífen,
  com "2026-" numa linha e "07" na outra, e com o "-" de um valor negativo
  separado de "R$ 35.769,65". A competência já quebrava assim nos
  Relatórios; o valor negativo só existe na composição do resultado. Os dois
  ganharam `whitespace-nowrap`. O `<span>` da competência parte o texto do
  `<summary>`, e o `getByText` olha só os nós de texto diretos: dois testes
  (`Relatorios.test`, `origem-documento.test`) passaram a achar o resumo
  pelo texto inteiro do `<summary>`. O texto na tela é o mesmo.
- Três jornadas novas no medidor de overflow, e por isso no a11y:
  `painel-composicao-gasto`, `painel-composicao-resultado-claro` e
  `painel-composicao-documento`.

## Pacote de 375px — 2026-11-02

- Em `fix/layout-375`, a partir da `main` (já com o U3, #51).
- **Medidores em 375px.** `medir-overflow.py` e `medir-a11y.py` rodavam em
  390px e passaram a rodar em 375px, a largura do celular mais estreito em
  uso. O que cabe em 375 cabe em 390.
- **Lista de transações.** Em 375px, a vista "Todos" de Lançamentos dava
  19px para o nome ("C…"): data, ícone, os dois botões de 44px e o valor
  levavam o resto dos 325px da linha. Abaixo de `sm`, o nome vai para uma
  segunda linha com a largura inteira (310px), e a primeira fica com data,
  ícone, botões e valor. A ordem no DOM não muda, então o leitor de tela lê
  data, nome, botões e valor como antes. No desktop a linha é a mesma.
- **Próximos compromissos.** Em três colunas, o mês (5.5rem) e o valor
  deixavam 48px para "4 parcelas a vencer", uma palavra por linha. Agora
  mês, contagem e "competência prevista" ficam empilhados à esquerda, com o
  valor à direita.
- **Carimbo da folha de provas.** Os 13px de lado eram só da entrada: o
  carimbo começa em `scale(1.4)`, e no primeiro quadro o "Diverge", o mais
  largo da galeria, ia de −13 a 388px. Com a animação terminada, nenhuma
  tela rola de lado em 375px. A galeria ganhou `overflow-x-clip`. Na tela
  real da conferência o carimbo fica dentro da linha (0–295px), e por isso
  ela não mudou. O medidor mede depois de a entrada de 0,45s terminar, então
  não vê esse caso.

## Descrição do banco em caixa de título — 2026-11-02

- Em `feat/descricao-caixa-titulo`, a partir da `main`. Item U3 da auditoria
  das somas de 30/10.
- `domain/normalize/descricao.ts`: `caixaDeTitulo` desce a caixa só do texto
  sem nenhuma minúscula ("SUPERMERCADO SAO LUIZ" → "Supermercado Sao Luiz").
  Deixa conectivos em minúscula ("Oficina do Carro") e mantém sem mexer as
  palavras sem vogal ("MP", "SP", "BR"), as siglas com vogal (`TED`, `IOF`…)
  e as palavras com dígito, que costumam ser código. `nomeExibido` usa o
  rótulo do usuário como ele escreveu e, sem rótulo, a descrição em caixa de
  título.
- Mora em `domain/normalize/`, ao lado de `formatBRL` e do percentual, porque
  o domínio já escolhe o nome a exibir nos agregados: compromissos,
  recorrências (e seus alertas), ranking de estabelecimentos e o diagnóstico
  de concentração. Aplicar na UI depois dessa escolha não distinguiria o
  rótulo da descrição, e um rótulo escrito em caixa alta seria reescrito.
- Nada muda no que é gravado: a Descrição, a chave do estabelecimento, as
  regras e o hash de dedupe leem o texto cru. A busca continua casando sem
  diferença de caixa.
- A descrição crua continua à vista onde se audita: no detalhe "transações e
  documentos deste valor" (linha abaixo do nome, quando ele difere), na
  prévia da importação e no editor da compra.
- O PDF do relatório não lista descrições; ele não muda.
- Achado fora do escopo: em 375px a vista "Todos" de Lançamentos deixa um
  caractere para a descrição ("C…"), porque os botões de documento e de
  edição e o valor ocupam a linha. Já era assim antes; o U3 só não aparece
  ali no celular.

## Auditoria de 30/10 na main — 2026-11-01

- Os PRs #39 a #49 entraram juntos na `main`, a pedido do dono, por uma
  branch de integração (`integracao/auditoria-30-10`) mesclada em ordem e
  verificada antes de um push só, com um deploy só.
- Conflitos resolvidos: o topo deste diário (todas as entradas mantidas,
  da mais nova para a mais antiga), dois `describe` novos no fim de
  `Relatorios.test.tsx` (#40 e #46) e as amostras `alertas` (#45) e
  `contas` (#48) na folha de provas. O `declared_total` que o #45 trouxe
  faltava no teste de contas do #48, e a integração não compilava sem ele.
- Verificado na integração: `npm run verificar` completo, `medir:login`
  (5 cenários, porque o #39 atualiza o better-auth), overflow e a11y.
- O medidor de overflow pegou o que o CI não roda: desde o #40, quatro
  jornadas da folha de provas perdiam o gatilho. Julho tinha a fatura e não
  o extrato, e o #40 deixa esse mês final fora da janela, levando junto as
  compras de supermercado e a comparação. A folha agora tem o extrato de
  julho, como um histórico real teria.
- O a11y pegou a grade do mapa de cobertura (#43) rolando sem foco em
  390px. Ela calcula os meses a partir de `new Date()`, ganhou uma coluna
  com a virada para novembro e deixou de caber. Agora é uma região nomeada
  com `tabIndex={0}`, e o anel de foco da regra base vale para ela.
- **Pendente no Neon:** a migração `0012_estorno_de_fatura.sql` NÃO foi
  aplicada. O frontend novo grava estorno como `expense` negativo sem
  depender dela; ela só corrige o histórico já salvo (estornos antigos do
  Bradesco e do Mercado Pago ainda gravados como `income`). Aplicar só com
  pedido.
- **Pendente na conta:** mover o empréstimo já salvo para "Dívidas" pela
  recategorização em lote. A regra nova vale para importações futuras.
- O #37 (Dependabot) ficou de fora.

## Rótulos em caixa-alta com piso de 12px — 2026-11-01

- Em `feat/legibilidade`, a partir de `feat/dias-de-folego` (PR #48). Item
  U2 da auditoria das somas de 30/10.
- A `.rotulo` tinha 11px (12px dentro de cartão), e 18 usos a forçavam para
  10px ou 9px com `!text-[10px]` e `!text-[9px]`. Outros 26 rótulos em
  caixa-alta e cor tênue estavam escritos à mão com 9 a 11px. Agora todos
  têm 12px: a `.rotulo` nasce com `0.75rem`, e os rótulos escritos à mão
  usam `text-xs`.
- `ui/legibilidade.test.ts` varre `ui/`, `paginas/` e `navegacao/` e
  reprova `.rotulo` encolhida e caixa-alta abaixo de 12px. Cada tela nova
  copiava o tamanho da vizinha; sem o teste, o piso voltaria.
- Ajustes que o tamanho novo pediu: o dia das Recorrências passou de `w-11`
  para `w-14` ("DIA 28" não cabia), e o título de Compromissos futuros usa a
  `.rotulo` condensada, porque em mono com espaçamento máximo quebrava em
  duas linhas em 375px.
- Conferido em 375px contra o estado anterior: a folha de provas já rolava
  13px de lado por causa do carimbo girado da conferência, e as quebras de
  "Confere", "Próximas faturas" e do cabeçalho da lista também já
  existiam. O medidor roda em 390px e não vê o carimbo.
- Contraste: só o tamanho mudou, nenhuma cor. WCAG pede 4,5:1 para todo
  texto abaixo de 18px, então subir de 10 para 12px não muda a régua.

## Dias de fôlego e o que é seu × o que você deve — 2026-11-01

- Em `feat/dias-de-folego`, a partir de `feat/ajustes-pequenos` (PR #47).
  Itens 2.4 e U4 da auditoria das somas de 30/10.
- `domain/folego.ts`: o **líquido de curto prazo** soma os saldos e tira o em
  aberto declarado pelos cartões. As parcelas futuras ficam de fora, e o
  cartão que só declara essas parcelas é nomeado na tela. Os **dias de
  fôlego** dividem o líquido (ou o saldo, sem em aberto) pelo gasto real
  médio diário dos últimos 90 dias até a data do saldo.
- A janela usa a data real e encolhe para o histórico que existe: dividir
  por 90 dias que ninguém importou faria o fôlego parecer maior. Com menos
  de 30 dias de histórico, ou sem gasto, o fôlego não aparece.
- O fôlego parte do líquido porque a média de gasto já conta as compras no
  cartão. Partir do saldo cheio contaria duas vezes o em aberto, que ainda
  vai sair das contas.
- Painel, "Contas e compromissos": saldo e fatura em grupos separados ("O
  que é seu" e "O que você deve"), com uma coluna abaixo de 420px. Em 375px
  os cartões de fatura tinham 143px e o valor quebrava no meio. Abaixo deles
  ficam o líquido e o fôlego (`ui/Folego.tsx`).
- Folha de provas: `?tela=painel&amostra=contas`, com duas jornadas novas
  no medidor de overflow e no a11y.
- Fica de fora: "Próximos compromissos" ainda quebra "4 parcelas a vencer"
  letra a letra em 375px. Já era assim, e o #44 mexe nessa peça.

## Ajustes pequenos de leitura — 2026-11-01

- Em `feat/ajustes-pequenos`, a partir de `feat/consumo-dividas-telas`
  (PR #46). Cinco correções que sobraram da revisão das telas da auditoria
  de 30/10.
- **Percentual por idioma.** Relatórios, Minha situação, o comparativo e o
  Painel fixavam a vírgula com `toFixed(1).replace('.', ',')`. Agora passam
  por `domain/normalize/percentual.ts`, que lê a locale ativa e que o PDF
  também usa.
- **Mês no vermelho.** A leitura de economia dizia "Sobrou -R$ 500,00". Com
  resultado negativo, a frase passa a ser "Faltaram R$ 500,00: as saídas
  superaram as entradas em X%", com os dois números positivos.
- **Pontos de atenção.** "Maior categoria" e "Pico de gasto" existem em todo
  mês com gasto e passam a ser leitura neutra, dentro de "Explorar o
  período". A faixa de atenção fica só com o que alarma, e some quando não
  há nada a apontar.
- **`TIM` como palavra inteira.** O novo tipo de regra `palavra` existe só nas
  regras globais, porque o CHECK de `merchant_rules.match_type` não o aceita.
  Ele impede que "ULTIMO" e "ESTIMATIVA" caiam em Telecom.
- **Resultado em 375px.** O rodapé do comparativo era uma grade de duas
  metades de 135px, e "-R$ 33.469,65" quebrava em três linhas. Agora é um
  flex que não parte valores: os dois cabem lado a lado, e a taxa desce de
  linha se não couber.

## Consumo e dívidas fora do Painel — 2026-11-01

- Em `feat/consumo-dividas-telas`, a partir de `feat/categoria-dividas` (PR
  #41). Completa o item 1.4 da auditoria das somas de 30/10: Relatórios,
  Minha situação financeira e o PDF mostravam só o gasto real total.
- `ui/DetalheGasto` é a abertura que o tile do Painel já tinha, agora usada
  também no cartão "Despesas" dos Relatórios e na linha das despesas do
  comparativo de Minha situação. Some sem dívida. O Painel não a repete no
  comparativo, porque o tile acima já abre.
- PDF: `montarDadosRelatorio` leva `consumoCents` e `dividasCents`, e uma
  linha sob o bloco "Saídas" diz "Consumo R$ X · Dívidas R$ Y" quando há
  dívida. O percentual por categoria continua sobre o gasto real inteiro.
- Fica igual: "Mês mais caro" e as comparações entre janelas medem o gasto
  real total.

## Alertas que o documento já permite — 2026-11-01

- Em `feat/alertas-documento`, a partir de `feat/categoria-dividas` (PR #41),
  porque o comprometimento usa a categoria `dividas`. Item 2.3 da auditoria
  das somas de 30/10. Entra depois do #41.
- **Fatura paga a menor** (`domain/link/quitacao-parcial.ts`): a fatura com
  "Total a pagar" cujo pagamento encontrado ficou abaixo dele. Primeiro lê o
  pagamento registrado na fatura seguinte do mesmo cartão; sem ele, o extrato,
  com a unicidade da 0009 (um pagamento na janela de duas faturas em aberto
  não é de nenhuma) e só se o extrato cobre o vencimento. Janela de 15 dias
  antes do vencimento e 7 depois. Sem pagamento nenhum, cala. Nada é gravado.
- Para isso `puxarSaldos` passa a ler `declared_total` (coluna que já existe,
  sem migração).
- **Juros de atraso:** diagnóstico `juros-atraso`, separado de "taxas altas",
  sem limiar. Pede cobrança (juros, multa, IOF, encargo) e motivo (rotativo,
  mora, atraso, cheque especial) em palavra inteira; "multa" sozinha só vale
  dentro da fatura. "Juros" sem qualificativo não acusa.
- **Comprometimento de renda** (`domain/comprometimento.ts`): (parcelas +
  dívidas) ÷ entradas do mesmo recorte, só em Mês e Ano e só com parcela ou
  dívida no recorte. Até 30% vai para as leituras como positivo; acima, para
  "Pontos de atenção". O texto diz que a faixa não é norma do Banco Central.
- Demo: `?tela=painel&amostra=alertas&ref=2026-07-15&p=mes`, e duas jornadas
  novas nos medidores (`alertas-painel` e a clara).

## Barras, meses recolhidos e um ranking só — 2026-10-30

- Em `feat/ui-graficos-rankings`, a partir da `main` (`1c58b36`) com o
  commit de dependências do PR #39. Itens U1, U5 e U6 da auditoria das somas
  de 30/10.
- **U1:** quando a maior categoria passa de dois terços do gasto, o donut sai
  e a lista vira o gráfico. As barras usam a escala robusta dos outros
  gráficos, e a que passa do teto ganha a serrilha de corte. O percentual
  escrito continua sendo do total. A frase de cima diz por que o desenho
  mudou. 60/40 continua donut.
- **U5:** em Compromissos futuros, meses seguidos com as mesmas parcelas
  (cartão, descrição, total de parcelas e valor) viram uma linha: "nov 2026 –
  abr 2027 · 6 meses · R$ 450,00/mês". Aberta, mostra a faixa "4–9/10". O
  gráfico ao lado continua abrindo o mês, e o grupo abre se o mês está nele.
  A regra mora em `ui/compromissos-agrupados.ts`.
- **U6:** "Maiores saídas" e "Onde mais saiu dinheiro" viraram um cartão,
  "Para onde o dinheiro foi", com a alternância "Por estabelecimento / Por
  compra". Por estabelecimento abre primeiro. A escolha não vai para a URL:
  não muda o recorte. README, `gerar-prints.py` e AGENTS acompanham.
- Os prints do README (`docs/img/print-rankings.png`) não foram regerados.

## Mapa do que falta importar — 2026-10-30

- Em `feat/mapa-cobertura`, a partir da `main` (`1c58b36`) com o commit de
  dependências do PR #39. É o item 2.1 da auditoria das somas de 30/10.
- `coberturaDocumentos` monta a grade fonte (banco + tipo de documento) ×
  competência (mês do fim do período) dos últimos 12 meses. Cada célula está
  importada, faltando, em curso ou antes da primeira importação da fonte. O
  mês corrente nunca "falta": o extrato dele pode nem existir ainda, que é o
  caso do relatório de 30/10.
- A página Faturas abre com "O que falta importar": a grade, a legenda e o
  número de documentos faltando nos meses já fechados. A grade rola dentro do
  cartão em telas estreitas; a página não.
- Limite conhecido: uma conta encerrada aparece faltando até sair da janela,
  porque o histórico não sabe que ela fechou. Sem migração.

## Quitação sem fatura avisada na Procedência — 2026-10-30

- Em `fix/quitacao-sem-fatura`, a partir da `main` (`1c58b36`) com o commit
  de dependências do PR #39. Corrige o item 1.5 da auditoria das somas de
  30/10: com só o extrato importado, a quitação sai do gasto real (certo,
  contra a dupla contagem), mas as compras daquela fatura também não estão
  nele, e a tela não dizia nada.
- `quitacoesSemFatura` soma os `card_payment` de extrato sem
  `vinculo_document_id`, a evidência que a 0009 grava quando acha a fatura
  (ADR-0021). A Procedência mostra uma linha de ressalva com o valor no
  Painel, em Relatórios e no detalhe do relatório.
- A frase diz "podem não estar", não "não estão": pagamento parcial também
  fica sem evidência, com a fatura importada e as compras contadas. O
  pagamento registrado dentro da própria fatura não entra no aviso.
- Sem migração: só leitura de colunas que já existem.

## Gasto real em consumo e dívidas — 2026-10-30

- Em `feat/categoria-dividas`, a partir da `main` (`1c58b36`) com o commit
  de dependências do PR #39. Corrige o item 1.4 da auditoria das somas de
  30/10: a parcela de empréstimo caía em "Taxas bancárias" e era 91% do mês.
- Nova categoria `dividas`, com regra global para empréstimo, financiamento,
  consignado, crédito pessoal, "débito por dívida" e renegociação. Prioridade
  105: acima de telecom, porque o padrão `TIM` casava dentro de "EMPRESTIMO"
  e mandava a parcela para Telecom. IOF e juros subiram para 106 e continuam
  encargo, até na descrição de um empréstimo.
- `agregar` devolve `consumoCents` e `dividasCents`, que somam o gasto real.
  O Painel abre o tile do gasto real nessas duas linhas quando há dívida. Os
  diagnósticos e a leitura "maior categoria" passam a medir o consumo.
- **Sem migração:** o catálogo vive no código e `category_slug` é texto. O
  histórico já salvo mantém a categoria antiga; regra nova vale para
  importações futuras, e o que já está salvo se move pela recategorização em
  lote da edição de uma transação.
- Ficam para depois: Relatórios, Minha situação financeira e o PDF ainda
  mostram só o gasto real total; o donut ainda desenha a dívida como fatia
  (item U1).

## Relatório sem o mês incompleto — 2026-10-30

- Em `fix/relatorio-mes-incompleto`, a partir da `main` (`1c58b36`). É
  independente do PR #39. Corrige o item 1.3 da auditoria das somas de 30/10,
  cujo relatório chega à `main` com o PR #39.
- `analisarRelatorio` tira do fim da janela o mês em que falta uma fonte
  (banco + tipo de documento) que o mês anterior tem. Ele devolve
  `foraDaJanela`, e Relatórios e Minha situação financeira dizem qual mês saiu
  e que documento falta. Regra e limites estão na
  [spec 002](./specs/002-comparacao-por-competencia.md#mês-final-incompleto--2026-10-30).
- Com a fatura de novembro importada antes do extrato, a taxa de economia volta
  a ser 33,3% em vez de 4,2%. O caso tem teste de domínio e de tela.

## Estorno de fatura e projeção de parcelas — 2026-10-30

- Em `fix/estorno-e-parcelas`, a partir da `main` (`1c58b36`). Corrige os itens
  1.1 e 1.2 da [auditoria das somas](./validacoes/2026-10-30-auditoria-somas-e-melhorias.md),
  ambos reproduzidos antes por testes que falhavam.
- **Estorno:** o Bradesco e o Mercado Pago gravavam o estorno como `income`, e
  ele inflava o gasto real e as entradas juntos. Agora ele é `compra` negativa,
  como no Nubank (termo **Estorno** no `CONTEXT.md`). O estorno real do fixture
  do Bradesco (−R$ 56,79) continua conferindo, porque a conferência dele é por
  sinal. No Mercado Pago o fixture não tem estorno: incluí-lo no total da
  fatura com sinal negativo segue a fórmula do Nubank e **não foi provado
  contra um PDF real com estorno**.
- **Migração `0012` (dados), NÃO aplicada no Neon.** Converte os estornos já
  gravados. Ensaiada num PostgreSQL 18.1 descartável (0001–0012, 9 cenários):
  converte os estornos do Bradesco e do Mercado Pago de todos os usuários;
  preserva o PAGTO desligado à mão, o crédito do Mercado Pago que não é estorno,
  o PIX de extrato e a escolha manual; reaplicar não muda nada.
- **Projeção de parcelas:** a série agora é banco + estabelecimento + número de
  parcelas + competência da 1ª parcela. O rótulo deixou de partir a série (a
  conta de outubro dobrava), duas compras na mesma loja deixaram de se fundir,
  e a série quitada (6/6) não reprojeta mais a última parcela a partir da 5/6.

## Migrações de vínculos e regras em produção — 2026-10-20

- Após autorização explícita no chat, 0009–0011 foram aplicadas juntas na
  produção, antes do frontend do [PR #38](https://github.com/cielioqueiroz/controle-financeiro/pull/38).
  Contas (8), documentos (21), transações (500), valores e descrições
  preservados. Cinco evidências de vínculo registradas, sem mudança de natureza.
- Esquema, CHECKs, RLS e privilégios conferidos após commit. Helpers privados
  bloqueados; RPC de regras disponível para authenticated. Backup sem compute
  válido até 27/10; a cota de snapshots estava esgotada.
- Código `5486a3c` aprovado nos três jobs do CI. O PR acompanha a integração e
  o deploy; a continuação documental registra a migração efetiva.
- [Aplicação, recuperação e evidências](./validacoes/2026-10-20-producao-vinculos-regras.md).
  As seções abaixo preservam o estado de cada etapa anterior à publicação.

## Vínculos e regras com Neon real — 2026-10-20

- Migrações 0009–0011 aplicadas e ensaiadas juntas na branch de teste
  `codex-integridade-20261016`, com expiração em 23/10. Auth, JWT, SDK e Data
  API reais aprovaram 50 asserções e as provas de interface, RLS e rede. O
  validador anterior da RPC também passou novamente nas 21 verificações.
- O ensaio encontrou dois defeitos na 0009: um `\n` literal inválido no fim
  do arquivo e o EXECUTE concedido por default privilege do Neon ao helper
  interno. A migração agora revoga explicitamente PUBLIC e `authenticated`
  nos três helpers privados. Chamada direta com JWT real retorna 403/42501.
- Os arquivos completos das migrações 0001–0011 também passaram num PostgreSQL
  local descartável com o default privilege do Neon; as provas SQL da 0008 e
  0009 passaram. A leitura real preservou referências de vínculos, regras,
  centavos e conferência dos três fixtures novos da Caixa/BB.
- `npm run verificar` passou novamente após a correção: tipos, 1.270 testes,
  lint, caminhos, build e CSP. Não houve mudança visual nesta continuação.
- Produção ainda não recebeu 0009–0011. Continuam externos a esta prova:
  conferência visual dos PDFs originais, revisão nativa, entrega de e-mail e
  OAuth com credenciais próprias.
- [Resultados, limites e validador reproduzível](./validacoes/2026-10-20-vinculos-regras-neon.md).

## Vínculos, regras e novos layouts — 2026-10-18

- Em `codex/vinculos-regras-pendencias`, três frentes começaram a partir do
  inventário: a migração 0009 reconcilia fatura/pagamento e transferências entre
  contas no histórico, com evidência recíproca e respeito à correção manual; a
  0010 permite regras de categoria com os operadores já usados na busca; a
  0011 adiciona o banco Caixa para extratos GovConta. O parser do BB agora lê os
  layouts 2023 e A. A ajuda e as descrições foram alinhadas em pt/en/es.
- A página Faturas apresenta as pontas dos vínculos e permite abrir cada
  documento. Regras novas valem para importações futuras. Foram acrescentadas
  3 fixtures anonimizadas (12 no total), mantendo os PDFs locais fora do git.
- A suíte completa passou com dois workers: 147 arquivos e 1.270 testes. Também
  passaram typecheck, lint, caminhos, build, geração/auditoria dos fixtures e
  contraste nos dois temas. Um teste de navegação encontrou o nome do PDF em
  dois pontos; a consulta foi ajustada para mirar o painel correto e os 11
  testes de vínculos/navegação passaram.
- Na execução inicial de 18/10, `npm run verificar`, CSP, `medir:a11y` e
  overflow não concluíram porque o `uv` não conseguiu obter Playwright do PyPI
  por falha de DNS e o Chromium via Node não acessava o Vite local. [Atualização
  de 20/10](#validacoes-locais-concluidas--2026-10-20): essas provas agora
  passaram após instalar Playwright no cache do workspace.
  Os testes SQL das migrações 0009 e 0010 passaram em PostgreSQL descartável
  com RLS e concorrência. A 0011 foi ensaiada numa branch Neon temporária
  isolada, e o CHECK foi conferido aceitando os oito bancos suportados e
  recusando valores fora do catálogo; essa branch temporária foi descartada sem
  aplicar mudanças à branch pai.
- A revisão do diff encontrou e corrigiu cinco bordas dos parsers: valor Caixa
  zero sem C/D, compilação BB A com outro emissor ou página sem estrutura
  compatível e datas impossíveis no movimento e período. Os testes focados dos
  dois parsers passaram (31 testes), junto com typecheck forçado, lint, build e
  checagem de caminhos.
- A prova de 0009–0011 pela Data API na branch de teste foi concluída em 20/10;
  aplicar as migrações na produção antes de publicar o frontend. Continuam
  manuais: recebimento real de e-mail, OAuth com credenciais próprias, revisão
  nativa de inglês e espanhol e validação com conta real. Edições de `kind` anteriores à 0009 não
  eram identificáveis como manuais; a ADR-0021 descreve esse limite.
- Planos: [vínculos](./superpowers/plans/2026-10-18-vinculos-historico.md),
  [regras com operadores](./superpowers/plans/2026-10-18-regras-operadores.md),
  [parsers Caixa/BB](./superpowers/plans/2026-10-18-parsers-caixa-bb-antigo.md)
  e [validação/documentação](./superpowers/plans/2026-10-18-validacao-documentacao-bancos.md).
  Especificação comum:
  [pendências](./superpowers/specs/2026-10-18-pendencias-design.md).

## Validações locais concluídas — 2026-10-20

- `npm run verificar` passou nos seis gates: typecheck, suíte completa (147
  arquivos/1.270 testes), lint, caminhos, build e CSP.
- O medidor de overflow aprovou 40 jornadas em 1280×800 e 390×844, sem
  rolagem lateral. O axe-core aprovou as mesmas 40 jornadas em ambos os
  tamanhos, sem violações `critical` ou `serious`.
- `npm run build:login` passou e o medidor com Auth sintético aprovou os cinco
  cenários: sem sessão, login aceito, login recusado, sessão existente e sair.
  Isso não substitui teste com Neon real, recebimento de e-mail, OAuth ou RLS.
- A migração 0011 foi testada em branch Neon temporária e depois cancelada; a
  branch foi removida sem aplicar a migração na branch pai. Antes de ativar o
  frontend, aplicar 0009, 0010 e 0011 na produção. A aplicação e leitura via
  Data API na branch de teste foram concluídas no ensaio de 20/10 acima.

## Gráfico de fluxo acessível e redesenhado — 2026-10-18

- Os dois modos de leitura ficam sempre selecionáveis, inclusive quando há
  meses sem transações. O acumulado soma apenas competências documentadas e
  mantém as lacunas vazias; o texto deixa claro que isso não é saldo bancário.
- O fluxo mensal agora compara entradas e saídas em barras agrupadas, com a
  linha do resultado do período. O acumulado usa uma linha própria para evitar
  escalas sobrepostas. O contraste do chip de categoria selecionada também
  escolhe tinta legível para a cor aplicada.
- Testes do gráfico e da paleta passaram (10 testes). O medidor visual aprovou
  os dois temas e as janelas de 3/6/12 meses em desktop e celular; overflow e
  axe passaram nas 37 jornadas nos dois tamanhos. Medição de contraste passou
  nos temas claro e escuro. `npm run verificar` passou nos seis gates.

## Classificação dos erros de recuperação de senha — 2026-10-18

- `/reset-password` só marca o link como inválido quando a resposta traz o
  código `INVALID_TOKEN` do Better Auth. Outros erros HTTP exibem mensagem de
  servidor, sem limpar o token nem encerrar o formulário; falhas de conexão
  continuam separadas. Typecheck, lint, build e suíte completa passaram
  (142 arquivos, 1.204 testes). A consulta de `npm audit` não conseguiu chegar
  ao registry por falta de DNS neste ambiente.

## Proteção dos previews — 2026-10-18

- A Vercel agora exige Vercel Authentication nos deploys de preview
  (`ssoProtection.deploymentType = preview`). A configuração foi lida de volta
  pela API após a alteração; produção permanece fora do escopo de proteção.

## Setup compartilhado dos testes — 2026-10-18

- O import de `@testing-library/jest-dom/vitest` saiu de 73 specs e agora é
  carregado pelo `setupFiles` do Vitest (`frontend/src/test-setup.ts`). A API
  de matchers continua disponível para toda a suíte, sem imports repetidos.
  Typecheck de testes e app, lint, build de produção e suíte completa passaram
  (142 arquivos, 1.202 testes). O agregador `verificar:rapido` não iniciou:
  `uv` não conseguiu gravar no cache Python protegido pelo sandbox; a checagem
  de caminhos também não iniciou porque o launcher local do Python foi bloqueado.

## Continuação — saldo, categorias e jornadas — 2026-10-18

- Branch `codex/refino-saldos-navegacao`, base `c787cf4`. O saldo importado
  agora aparece centralizado, com explicação e detalhes expansíveis por conta,
  data e documento. Gráficos levam às transações do mês e preservam os filtros;
  listas longas mostram 50 linhas por página, mantendo busca e totais do recorte.
- Categorias podem ser pesquisadas e editadas (nome, emoji e cor); o seletor de
  emoji é pesquisável, navegável por teclado e traduzido em pt/en/es. Também
  foram compartilhados estilos de campos/cartões/ações e extraídas análises
  mensais para o domínio.
- Typecheck, lint, caminhos, build e suíte completa passaram (1.202 testes).
  A primeira execução dos testes bateu em `EPERM` no diretório temporário padrão;
  com `TEMP/TMP/TMPDIR` no workspace, a suíte passou. Contraste foi aprovado
  nos dois temas. Axe no componente do seletor passou; CSP e os medidores completos
  de axe/overflow aguardam ambiente que permita Chromium acessar servidor local.
- Plano: [refino do saldo e jornadas](./superpowers/plans/2026-10-17-refino-saldos-navegacao.md).
  Decisão: [ADR-0020](./adr/0020-saldo-documental-e-paginacao-visual.md).
  Evidências: [validação da rodada](./validacoes/2026-10-17-refino-saldos-navegacao.md).

## Personalização de categorias e gráficos — 2026-10-17

- Em `codex/categorias-graficos`, o usuário pode escolher emoji ao criar categoria
  e editar nome, emoji e cor das categorias padrão sem mudar seus slugs. Isso
  conserva as transações e regras existentes; a restauração remove a
  personalização e não exige migração. Decisão: [ADR-0019](./adr/0019-personalizacao-de-categorias-sem-mudar-o-slug.md).
- O saldo atual cabe em uma linha e mantém o alinhamento do cartão. A linha
  financeira virou uma série mensal de barras com resultado positivo/negativo;
  meses sem documento seguem explicitamente sem dados. Comparativo acima de
  100% agora informa que a despesa excedeu a renda.
- Typecheck, suíte (320,9s), lint, caminhos e build passaram. A primeira
  execução do gate CSP ficou presa após o build; executado isoladamente em
  seguida, aprovou a jornada de login e todas as sondas. Axe: 30 jornadas em
  desktop e celular sem violações graves/críticas. Overflow: as mesmas 30
  jornadas nos dois tamanhos sem estouro lateral. O gatilho da comparação
  mensal foi atualizado para acompanhar seu rótulo acessível completo.
- Evidência: [categorias e gráficos](./validacoes/2026-10-17-categorias-graficos.md).

## Continuação — origem nas transações — 2026-10-17

- Em `codex/demo-origem`, a tela de transações agora permite chegar ao documento
  importado em todas as vistas (categoria, dia e lista). A navegação preserva
  os filtros da URL; voltar restaura a tela anterior. Relatórios mantém o fluxo
  da rodada anterior, e a demo acompanha a navegação interna do `MemoryRouter`.
- O medidor cobre as duas origens (Relatórios e Transações). A nova jornada de
  Transações passou em desktop/celular, sem overflow e sem violações graves ou
  críticas do axe. As 29 jornadas anteriores passaram nas duas medidas.
- `npm run verificar` passou nos seis gates no estado final. Teste integrado
  também cobre abrir a fatura de origem e voltar pelo histórico.
- Evidência: [origem nas transações](./validacoes/2026-10-17-origem-nas-transacoes.md).

## Continuação — origem dos valores — 2026-10-17

Autorização integral do usuário nesta conversa cobre concluir e publicar as
rodadas após revisão e verificações, sem novas confirmações intermediárias.

- PR #33 integrado em `95397b0`, após os três jobs do CI aprovarem. Vercel
  confirmou esse commit como READY no domínio de produção; migração já aplicada.
- Em `codex/origem-dos-valores`, Relatórios oferece ação até o documento em
  Faturas, com seleção na URL, abertura/foco dos dados e retorno ao detalhe.
  Preserva período, banco e janela; documento indisponível tem estado próprio,
  distinto de carregamento e falha. Textos em pt/en/es e aparência preservada.
- Testes relacionados: 32/32 aprovados. Verificação completa aprovada nos seis
  passos; 28 jornadas em desktop/celular sem overflow ou violações graves de
  acessibilidade. Revisão final sem achados críticos/importantes. Um ajuste menor
  da demo foi adiado. [Entrega, prints e decisões](./validacoes/2026-10-17-origem-dos-valores.md).
- Envio em `9375e11`, [PR #34](https://github.com/cielioqueiroz/controle-financeiro/pull/34).
  O PR registra o CI e a integração; este diário registra as provas anteriores ao envio.

## Envio e correção do CI — 2026-10-17

- Rodada de integridade commitada em `3ba4f8f`, enviada para
  `codex/integridade-importacao-leitura`; [PR #33 integrado](https://github.com/cielioqueiroz/controle-financeiro/pull/33).
- O CI aprovou aplicação e medidores, mas apontou três dependências vulneráveis.
  Atualizadas somente DOMPurify (3.4.17), source-map-js (1.2.2) e undici (7.30.1).
  `npm audit` passou com zero vulnerabilidades; verificação completa aprovada
  nos seis passos (tipos, testes, lint, caminhos, build e CSP).
  Evidências: [correção do audit](./validacoes/2026-10-17-audit.md).
- A próxima rodada, origem dos valores, começou em `codex/origem-dos-valores`:
  design e plano escritos, builder check sem pendências, testes de URL/retorno
  e seleção do documento. Trabalho preservado em stash durante a correção do CI.
- Após autorização integral no chat, migração `0008` aplicada em uma transação
  na produção (`br-polished-brook-ace866df`) e conferida: coluna JSONB anulável,
  funções invoker, permissões restritas e RLS ativo nas seis tabelas. Não houve
  escrita de documentos ou transações de usuários. CI atualizado aprovado e
  merge publicado em `95397b0`.

## Rodada de integridade — 2026-10-16

Implementação e verificações concluídas; fechamento registrado em 17/10/2026.
Execução autorizada no chat, branch `codex/integridade-importacao-leitura`,
base `eda094f`. Commit e push desta rodada autorizados pelo usuário em
17/10/2026. Integração em `main` ocorreu após a migração de produção.
Plano e critérios em
[integridade da importação e leitura](./superpowers/plans/2026-10-16-integridade-importacao-leitura.md).

- Gravação preparada no cliente e concluída pela RPC transacional da migração
  `0008`. Conferência divergente bloqueia salvar; sem gabarito continua permitido.
- Novos documentos guardam a conferência original, com comparações e contagem
  anteriores a vínculos/deduplicação. Legado continua desconhecido.
- Leitura principal exige contagem exata válida e igual ao resultado; centavos
  fora do inteiro seguro são recusados. Recargas antigas não sobrescrevem novas.
- Falhas auxiliares de categorias/saldos mantêm o histórico, mas exibem aviso
  traduzido e nova tentativa. Os saldos da consulta anterior não são reaproveitados
  quando a nova consulta falha.
- Duplicata também dispara releitura: recupera a gravação cuja resposta HTTP se
  perdeu e documentos importados por outra aba. Teste integrado cobre a recuperação.
- Migração ensaiada na branch Neon `codex-integridade-20261016`
  (`br-billowing-mud-ac8q493y`), expiração em 23/10/2026, e posteriormente
  aplicada e conferida em produção em 17/10/2026 (registro acima).
- SQL real aprovado como `authenticated`: falha/rollback, nova tentativa,
  duplicata, sobreposição e RLS entre dois usuários sintéticos. Duas chamadas
  simultâneas também foram exercitadas: uma salva, outra duplicada; uma conta,
  um documento e duas ocorrências idênticas preservadas. Privilégios das funções
  conferidos. Nenhum documento sem transações encontrado na fotografia inicial.
- `npm run verificar` final aprovado nos seis passos: tipos, suíte completa,
  lint sem avisos, caminhos, build e CSP contra esse build. Execução concluída
  em 16/10 e resultado reconferido em 17/10, sem mudanças posteriores no código do app.
- Contraste aprovado nos dois temas. As 26 jornadas passaram em 1280×800 e
  390×844 sem overflow e sem violações critical/serious no axe. Conferência
  original inspecionada visualmente no celular.
- Review independente concluído: nenhum crítico; um achado importante na
  recuperação de duplicata foi corrigido e testado.
- Validação HTTP real aprovada em 17/10: Auth, SDK, concorrência, rollback, RLS
  com dois usuários sintéticos, conferência no histórico e PDF pela interface.
  Resposta perdida depois do commit foi recuperada sem F5: Painel de R$ 24,68
  para R$ 32,57. 21 verificações; sem chamadas ao Neon de produção. Evidências em
  [validação da RPC real](./validacoes/2026-10-17-rpc-real.md).
- O endereço local 127.0.0.1:5178 foi autorizado somente no Auth da branch de
  teste. A migração foi posteriormente autorizada, aplicada e conferida em
  produção, conforme registro de 17/10 acima.

Prévias novas: `http://127.0.0.1:5177/demo.html?tela=documentos&amostra=confere`
e `&amostra=sem-gabarito`; legado sem `amostra`. Falhas parciais em
`/demo.html?tela=estados`. Dados fictícios, sem acesso ao banco.

## Retomada para o próximo chat — 2026-10-16

**Rodada de 2026-10-16 integrada no commit `eda094f`:** conferência das importações
mais clara. A prévia compara o gabarito
com a leitura e mostra a diferença por critério: entradas, saídas, variação de
saldo ou total da fatura. Diferenças opostas de entradas e saídas continuam
divergentes e não apresentam um carimbo com diferença zero.

A lista de documentos agora revela nome do PDF, período completo e gabaritos,
com o gasto real salvo identificado separadamente. Falha ao consultar documentos
oferece nova tentativa; contagem indisponível e ausência de transações não viram
gasto zero. Os textos de recorte vazio explicam que isso também não prova
documento faltando. Traduções atualizadas em português, inglês e espanhol.

**Limitação preservada:** o histórico não guarda o resultado da conferência
original. A interface explica isso; não infere um carimbo a partir do gasto real,
que já passou por vínculos e deduplicação. Não houve migração de banco nesta
rodada. Decisão e caminho para persistência futura na
[ADR-0017](./adr/0017-conferencia-original-nao-e-recalculada-pelo-gasto-salvo.md).

**Rodada de 2026-10-15 integrada no commit `eda094f`:** Painel simplificado.
Entradas, Gasto real e
Resultado vêm primeiro; diagnósticos e leituras em tom de alerta ficam visíveis.
Gráficos, rankings e PDF estão em **Explorar o período**; saldos e parcelas futuras
em **Contas e compromissos**, acessível também quando o recorte não tem transações.
As seções usam controles nativos expansíveis e preservam os filtros da URL.

**Rodada publicada em 2026-10-14:** design system, relatórios, gráficos,
Minha situação financeira e correção do verificador foram reunidos na `main`
após pedido explícito de commit e push. A fila abaixo contém recomendações
ainda pendentes, não funcionalidades entregues.

- Workspace: `D:\Projetos_Programacao\controle-financeiro`.
- Estado conferido antes da rodada de integridade: checkout limpo em `main`,
  no commit `eda094f`, também apontado por `origin/main` localmente.
- Última verificação completa, em 16/10: `npm run verificar` aprovado em tipos,
  testes, lint, caminhos, build e CSP. Contraste aprovado nos dois temas; layout
  sem overflow e axe sem violações critical/serious nas 24 jornadas, em 1280×800
  e 390×844. Incluem os três resultados da conferência, detalhes de documentos,
  ausência de transações, foco por teclado e os dois temas. As iniciais do banco
  usam a tinta do tema sobre o fundo suave: o roxo institucional como texto
  nesse fundo reprovou no tema escuro (2,25:1) e foi corrigido.
  Testes da rodada cobrem diferenças opostas, gabarito zero, saldo, consulta com
  nova tentativa e gasto indisponível quando falha a consulta das transações.
  A rodada anterior continua coberta por Painel recolhido, expandido e tema claro.
  Os testes cobrem navegação aos lançamentos com período e banco, Voltar,
  exportação dentro da seção e compromissos acessíveis no recorte vazio.
  Na amostra fictícia de celular, a página recolhida mede 1.467 px, contra
  5.657 px com os detalhes abertos. Reexecutar os medidores pertinentes após
  novas alterações; estes resultados não validam mudanças futuras.
- Prévia sem login e com dados fictícios:
  `http://127.0.0.1:5175/demo.html?tela=painel`.
  Conferência: `http://127.0.0.1:5175/demo.html?tela=conferencia` (também
  `&amostra=confere` ou `&amostra=sem-gabarito`). Documentos:
  `http://127.0.0.1:5175/demo.html?tela=documentos` (também
  `&amostra=sem-transacoes`).
  Acrescentar `&tema=claro` para o tema claro.
  Conferir se o servidor continua ativo. Se necessário, iniciar da raiz com
  `npm run dev --workspace frontend -- --host 127.0.0.1 --port 5175 --strictPort`.
- Continuar em branch. **Commit/push exigem pedido explícito atual**; push em
  `main` publica em produção. A autorização desta rodada não cobre a próxima.

### Próxima rodada recomendada

1. **Detalhamento dos valores nas demais telas.** O caminho Relatórios →
   documento em Faturas → Voltar foi concluído na rodada de 17/10. Expandir o caminho
   gráfico → transações → documento, preservando período e banco. Relatórios já
   oferece esse detalhe por categoria, estabelecimento e maior saída; reutilizar
   o comportamento onde fizer sentido. Não prometer abrir o PDF original: o app
   não o armazena.

### Melhorias seguintes

2. **Consolidar design system e regras compartilhadas.** Aplicar os mesmos
   botões, filtros, tabelas, espaçamentos e estados às telas restantes; extrair
   cálculos financeiros dos componentes para funções de domínio testadas.
   Preservar IBM Plex e a nova paleta, sem iniciar outro redesenho geral ou uma
   reorganização de pastas sem necessidade concreta.

**Adiado, não aprovado para implementação:** RAG e fine-tuning. Priorizar
diagnósticos determinísticos e explicáveis, vinculados aos documentos. IA não
deve substituir cálculo financeiro nem conferência.

> **Continuação local 2026-10-14 — verificador:** `scripts/verificar.py` encerra
> na primeira falha. Assim, CSP só mede o `dist` quando o build desta execução
> passou. `scripts/test_verificar.py` simula falha do build, exige código de
> saída 1 e confirma que CSP não roda; também prova a ordem no caminho aprovado.
> `npm run verificar` passou após a mudança: tipos, testes, lint, caminhos,
> build e CSP, nessa ordem.

> **Continuação local 2026-10-14 — Minha situação financeira:** a tela agora
> usa `analisarRelatorio` para janelas consecutivas por competência. Meses sem
> transações aparecem como lacunas, com resumo ausente; a comparação só mostra
> valores quando ambos os intervalos têm transações em todos os meses. Janela,
> comparação e mês destacado ficam na URL; o saldo acompanha o banco escolhido.
> Carregamento, erro com nova tentativa e vazio foram alinhados às outras telas.
> Testes da tela cobrem lacunas, virada do ano, histórico curto, banco, saldo
> filtrado e URL. `npm run verificar` passou em 14/10 após a mudança da tela.
> Overflow e axe-core passaram nas 17 jornadas da prévia fictícia, incluindo
> lacunas e comparação desta tela, em 1280×800 e 390×844.

Referências para continuar: [design system](./DESIGN-SYSTEM.md),
[spec 001](./specs/001-consistencia-painel-relatorios.md),
[spec 002](./specs/002-comparacao-por-competencia.md) e
[ADR-0016](./adr/0016-relatorios-comparam-janelas-de-calendario.md).
As pendências históricas de banco real, amostras de novos bancos e validação
manual continuam registradas abaixo; não foram resolvidas por esta rodada visual.

> **Refino local 2026-10-13 — gráficos e procedência:** esmeralda/coral/azul,
> categorias com identidade estável por slug, fluxo alinhado à área interativa,
> destaque por mouse/teclado/toque, nomes completos e títulos sem repetição nos
> relatórios. Clique em categoria, estabelecimento ou maior saída abre as
> transações do intervalo agrupadas por documento, com retorno ao gráfico.
> `medir:graficos` cobre geometria e cores renderizadas nos dois temas.
> Foi desenvolvido na branch `codex/design-system-estados`, sem
> commit/push/deploy naquela etapa.
> Revisão em **2026-10-14**: a cor do resultado acompanha o modo de leitura
> (acumulado ou mês), evitando marcar um acumulado positivo como déficit.
> Testes de interação, contraste e geometria aprovados nos dois temas;
> auditorias de layout e acessibilidade cobrem 15 jornadas em desktop e celular.

> **Etapa local 2026-10-13 — consistência visual:** branch
> `codex/design-system-estados`. Painel e Relatórios adotam cards compartilhados,
> rótulos mais legíveis e estados de carregamento/vazio/erro. Relatórios passa a
> apresentar falhas com recuperação, procedência calculada e janela na URL.
> Escopo e critérios: [spec 001](./specs/001-consistencia-painel-relatorios.md).
> Convenções: [design system](./DESIGN-SYSTEM.md). Esta nota não indica deploy.

> **Continuação 2026-10-13 — relatórios por competência:** janelas de calendário,
> comparação condicionada a meses com transações nos dois intervalos, detalhe
> de documentos por mês e lacunas explícitas no gráfico. Regras puras em
> `domain/relatorios.ts`; [spec 002](./specs/002-comparacao-por-competencia.md) e
> [ADR-0016](./adr/0016-relatorios-comparam-janelas-de-calendario.md).

> Documento de continuidade. Última atualização: **2026-10-16** (conferência das importações e fila de melhorias). Os registros datados abaixo preservam o contexto das rodadas anteriores.
> Leia isto antes de continuar. O README explica o projeto; aqui está **onde paramos**,
> **o que já foi decidido** e **o que vem a seguir**.

> **Regra de retenção** (desde 2026-09-06): as **três rodadas mais recentes**
> ficam aqui; as anteriores vão para [`HISTORICO.md`](./HISTORICO.md), sem
> edição. O que descreve o estado — retomada, fila do que falta, onde o código
> está — nunca sai daqui. O arquivo tinha 2.693 linhas e era o primeiro a ser
> lido numa retomada: a rodada de hoje competia em pé de igualdade com a de 12
> de agosto.

> **Atualização 2026-08-29:** a migração `0003_integridade_referencias_por_usuario.sql` foi aplicada e conferida na branch `production` do Neon (`neondb`). A função e os dois gatilhos de integridade entre usuários estão ativos.

> **Atualização 2026-09-01:** a migração `0005_deduplicacao_por_conteudo.sql` foi aplicada e conferida na branch `production` do Neon (`neondb`). A importação agora calcula `content_hash` a partir do conteúdo financeiro normalizado, ignorando nome e metadados variáveis do PDF; Documentos anteriores à migração também são comparados pelos dados já persistidos.

## Rodada 2026-09-08 — a `Promise.try`, e o polyfill que nunca rodou

O item que abria a fila de código era pequeno: *"medir se a `Promise.try` é
alcançável no pdf.js"*. Ele era pequeno mesmo. O que ele destampou não era.

Ao fim: **1.035 testes (119 arquivos)**, `npm run verificar` verde nos seis
passos, `npm run medir:pdf` verde nos **quatro** cenários novos.

### 1. A `Promise.try` é alcançável, e falha pior que a de 04/09

Medida por sonda, não por dedução: um contador embrulhando as duas APIs, na
página e dentro do worker, durante uma importação de verdade.

| API | thread principal | worker |
|---|---|---|
| `Promise.withResolvers` | 12 chamadas | 6 chamadas |
| `Promise.try` | **0** | **4** |

Ela é usada **só dentro do worker** — o `MessageHandler` do pdf.js a usa para
despachar ação e stream —, e o piso dela é mais alto que o da outra: Chrome
**128** / Safari **18.2**, contra Chrome 119 / Safari 17.4. Todo aparelho entre
esses dois pisos (Chrome 119–127, iOS 17.4–18.1) importava PDF hoje, em
produção, e quebrava.

⚠️ **E quebrava mudo.** O `TypeError` estoura numa thread que ninguém escuta:
não vira toast, não vira erro, não vira nada — a tela fica em **"Lendo o
documento…" para sempre**. O defeito de 04/09 ao menos dizia a frase errada.

### 2. O medidor não alcançava o worker — e por isso passava verde

O primeiro cenário escrito (`delete Promise.try` na página, no molde do que já
existia) passou **verde**, com o defeito presente e reproduzível. O
`add_init_script` do Playwright roda em página e frame; **worker é outra thread,
com outro `globalThis`** — e o worker era o único lugar onde a API é chamada.

A frase do cabeçalho do `medir-pdf.py` dizia, desde 04/09, que a segunda passada
"cobre o worker". Nunca cobriu. Hoje cada cenário apaga a API nos **dois**
contextos: init script na página, e um prelude prependido ao arquivo do worker
pelo próprio servidor do medidor.

⚠️ **O prelude apaga só o que for NATIVO** (`[native code]` no `toString`).
Um `delete` cego apagaria o polyfill que o app acabou de instalar naquele mesmo
global, e o cenário nunca poderia passar — mediria sabotagem, não aparelho
antigo.

### 3. O defeito de verdade: o polyfill do worker nunca rodou

Com o medidor enxergando o worker, o cenário da `withResolvers` — que passava
desde 04/09 — **ficou vermelho**. Não era regressão: era a primeira medição
honesta.

O `carregarPdfjs()` fazia, nesta ordem:

```
polyfillAqui()                          // remenda a thread principal
urlDoWorker(url)  →  if (!faltaWithResolvers()) return url   // "não falta!"
```

O gate perguntava *"falta a API?"* **depois** de a própria função ter posto a
API ali. A resposta era sempre "não falta", o worker recebia a URL crua, e o
`blob:` com o polyfill — as seis linhas que o `AGENTS.md` e o comentário do
`load.ts` descrevem em detalhe — **nunca foi criado uma única vez**. Confirmado
espionando o `new Worker`: URL do arquivo, `{type:"module"}`, zero blobs.

Dois defeitos que se cancelavam num verde: o medidor não alcançava a thread que
precisava do desvio, e a thread que precisava do desvio não o recebia. Nenhum
dos dois era visível pelo outro.

A pergunta agora é feita **antes** do polyfill e viaja como parâmetro:

```ts
const precisaDeDesvio = faltaApiDePromise()   // antes de remendar
polyfillAqui()
… urlDoWorker(worker.default, precisaDeDesvio)
```

### 4. O que mudou no código

- **`POLYFILL_PROMISE`** (era `POLYFILL_WITH_RESOLVERS`) cobre as duas APIs, e
  cada uma por si: um Chrome 126 tem a `withResolvers` nativa e precisa só da
  `try`. Trocar a implementação do navegador pela nossa em quem não pediu seria
  o preço errado.
- **O gate virou `faltaApiDePromise()`** — falta **qualquer** uma das duas. O
  antigo só perguntava pela `withResolvers`, e um Chrome 119–127 a tem: ele
  seguia sem polyfill nenhum.
- **`urlDoWorker(url, precisa)`** recebe a decisão em vez de refazê-la.
- O `import` do Blob **continua estático**, e agora com o porquê escrito: ele é
  içado, então o worker de verdade avalia antes do polyfill — e está certo,
  porque foi medido que o `pdf.worker.min.mjs` não toca nessas APIs na
  avaliação, só ao tratar mensagem, que chega em tarefa posterior. Trocar por
  `import()` dinâmico **é pior**: o corpo do Blob terminaria antes de o worker
  registrar o `onmessage`, e as primeiras mensagens do pdf.js seriam entregues
  a um global sem ouvinte.

### 5. O CI achou o de sempre: teste que media o ambiente

O PR subiu verde aqui e **reprovou no CI**, em dois casos. Não era instabilidade:
os testes do polyfill abriam com `expect(faltaPromiseTry()).toBe(false)` — uma
linha que mede o **ambiente**, não o código. O ambiente de teste do CI não tem
`Promise.try`; o daqui tem.

É a armadilha do `.env.test` de 06/09 com outra roupa, e a mesma frase serve
para as duas: **o que difere entre a máquina do dono e o CI vira teste que só
passa aqui**. Agora cada caso estabelece o estado que vai medir, e quando
precisa de "a API já existe" instala uma **sentinela** — que serve melhor que a
nativa, porque dá para afirmar identidade sobre ela ("não sobrescreveu"
vira `toBe(sentinela)`).

Conferido nos dois runtimes: com as APIs nativas e com as duas apagadas no topo
do arquivo, os 17 casos passam.

### 6. As provas, nos dois sentidos

`load.test.ts` foi de 5 para 12 casos no bloco do polyfill — a `Promise.try` tem
os três que o `MessageHandler` exige (repassa argumentos, transforma exceção
síncrona em promise rejeitada, adota a promise devolvida). **Tirando o polyfill
da `try` e estreitando o gate, 5 testes ficam vermelhos.**

E no navegador, cada defeito foi reintroduzido de propósito:

| o que foi desfeito | o que o `medir:pdf` disse |
|---|---|
| o gate voltar a se perguntar sozinho | cenários 2, 3 e 4 **vermelhos** |
| tirar o polyfill da `Promise.try` | cenário 2 verde, 3 e 4 **vermelhos** |
| nada (código como está) | os quatro **verdes** |

A segunda linha é o que justifica quatro cenários em vez de um: o vermelho diz
**qual** das duas APIs faltou.

### 7. O PR #9 caiu, e a fila de PRs zerou

O último motivo do #9 estar vermelho era o mesmo buraco de higiene do sonner que
o PR #12 tratou em 07/09 — só que noutro arquivo. O #12 consertou
`RecuperarSenha.test.tsx` porque foi lá que o sonner 2.0.8 reclamou; **o buraco
nunca foi daquele arquivo**. A fila de toasts é de MÓDULO, e o `cleanup()` da
Testing Library só desmonta a árvore.

Com a árvore de dependências exata do #9 instalada, `Auth.confirmacao.test.tsx`
reprovava com *"Found multiple elements with the text: /código de 6 dígitos
para …/"* — o toast do caso anterior seguia montado. `Auth.test.tsx` ainda não
reclamava e entrou pelo mesmo motivo. São os três arquivos que importam
`sonner`; agora os três limpam a fila (PR #15).

O #9 então passou, e as **duas provas que o `verificar` não faz** foram
refeitas — desta vez com o medidor que enxerga o worker, o que as torna bem mais
fortes que as de 07/09:

- `npm run medir:pdf`: **OK nos quatro cenários** com o `pdfjs-dist` 6.3.289;
- o grep do piso: as mesmas duas APIs de `Promise` (ambas com polyfill agora) e
  nada acima de `structuredClone` (Chrome 98). **O #9 não sobe o piso.**

Mergeado por rebase. **Zero PRs abertos**, `main` linear, CI verde, produção no
ar com o pdf.js novo.

### 8. Os testes de UI que faltavam, e a dívida de i18n que apareceu debaixo

As cinco peças que nenhum teste cobria ganharam rede: `Diagnosticos`,
`BarraFiltros`, `CompromissosFuturos` e as duas listas que faltavam (por dia e
por categoria). São 42 casos, cada um mirando uma **regra** — a faixa de
diagnósticos que some vazia, o filtro de banco que não aparece com um banco só,
o `NaN` que não pode chegar à tela, o subtotal que separa gasto de entrada.
Provados por cinco mutações, uma por componente.

Duas armadilhas de teste saíram daí, e ficaram escritas no próprio arquivo:

- o **`AnimatePresence` mantém o nó no DOM enquanto ele sai**, então fechar
  exige `waitForElementToBeRemoved` — um `queryByText` logo após o clique ainda
  o encontra, e o teste passaria igual se o fechamento não existisse;
- **valor de fixture igual ao total da seção** faz o teste passar mesmo se a
  soma sumir da tela.

⚠️ **E apareceu que "i18n 100%" era falso desde 13/08.** Ver o parágrafo da
retomada: a conferência daquele dia procurou chave faltando, e o que restava não
era chave faltando — eram textos que nunca passaram por `t()`, invisíveis a um
`grep` por `t('`. Estava todo em `ui/listas/`, e traduzir não bastava: faltava
**repintar**, porque a locale mora num estado de módulo.

### 9. A rede de testes do login passou a existir

A [ADR-0008](./adr/0008-o-login-nao-tem-rede-de-testes.md) abria dizendo que
"uma regressão de login passa verde do começo ao fim, e só o usuário, entrando
com conta real, descobre". **Isso deixou de ser verdade inteira em 08/09.**

`scripts/medir-login.py` sobe um **Auth de mentira** em `127.0.0.1:4599`, serve
o `dist` no mesmo endereço e dirige a tela num Chromium. O SDK de verdade roda —
com o `better-auth` e o `zod` que ele arrasta —, e o que está sendo medido é o
diálogo dele, endpoint por endpoint. O protocolo foi descoberto **espiando**, não
lendo documentação: `GET /get-session` na montagem, `POST /sign-in/email` com o
que foi digitado, e `get-session` de novo.

Cinco cenários: sem sessão, login aceito, login recusado, sessão já existente e
sair. Provados nos dois sentidos por mutação no app:

| mutação | o que reprovou |
|---|---|
| `sair` deixa de avisar o servidor | só o cenário "sair" |
| o app para de perguntar se há sessão | 4 dos 5 |
| o `Auth` para de avisar a recusa | só "login recusado" |

⚠️ **Três coisas que a construção ensinou, e que estão no cabeçalho do script:**

1. **A conta do cenário não pode estar vazia.** O `AberturaTutorial` abre
   sozinho quando `todas.length === 0`, e o modal cobre a tela: todo clique
   depois do login estourava o tempo contra o overlay. A Data API de mentira
   devolve uma transação — é o estado fiel de quem já usa o app.
2. **O medidor mede o `dist`, não o código.** Uma mutação que não compilava
   deixou o build falhar, e os cinco cenários passaram verdes contra o build
   anterior. Mesma armadilha do `medir-csp.py`.
3. **"Algum toast" não é asserção.** O cenário de recusa exigia apenas que
   houvesse um toast, e passava verde com o app engolindo a recusa do servidor
   (havia outro toast na tela). Agora exige a **frase**.

⚠️ **O que ele NÃO cobre continua no roteiro manual**: o Neon de verdade, a
entrega de e-mail, o OAuth do Google e o RLS. Ele prova que o app faz a sua
parte, não que o servidor faz a dele — e por isso a ADR-0008 foi **atualizada,
não revogada**.

Achado de lambuja: o `.env.semlogin.local` é **gitignored**, então o
`build:semlogin` depende da máquina do dono (num clone limpo ele passa por
acaso, porque a ausência das `VITE_*` leva ao mesmo modo). O `.env.login` não
repete o erro — é versionado, com dois endereços de localhost e nenhum segredo.

### 10. O modo "importa e vê" também dependia da máquina

O achado de lambuja virou conserto. Numa máquina com `.env.local` de valores
reais — a do dono —, um `build:semlogin` **sem** o `.env.semlogin.local` caía nos
valores reais e não era semlogin nenhum. Medido: os **dois** valores vazaram para
o bundle.

A consequência era pior que o desperdício: o `medir-pdf.py` mediria um app
**pedindo login**, e diria *"nenhum desfecho conhecido em 25s"* — que não é a
mesma frase que "o app está na tela de acesso". O medidor do motor de PDF
passaria a medir a tela de entrar sem ninguém notar.

`.env.semlogin` agora é versionado e vazio por definição. Provado nos dois
sentidos, com o `.local` escondido: com o arquivo novo, 0 de 2 valores no bundle
e `medir:pdf` OK; sem ele, 2 de 2.

### 11. Os medidores entraram no CI, e o CI achou o defeito deles

`medir:pdf` e `medir:login` ficam fora do `verificar` porque cada um precisa de
um build com `VITE_*` próprias — mas **ficar fora do `verificar` não é motivo
para ficar fora do CI**. Job `medidores`, em paralelo, 1m31s.

E o job novo reprovou de primeira, com o melhor tipo de vermelho:

```
[FALHOU] motor atual: nenhum desfecho conhecido em 25s.
   Tela: Your statement becomes a chart | ... | I can't read this document yet.
```

O app **funcionou nos quatro cenários** e disse a frase certa. Quem estava errado
era o medidor: ele procura os desfechos por **texto em português**, e o app
escolhe o idioma por `navigator.language` — no runner, `en-US`.

⚠️ **Cinco scripts tinham a mesma exposição, e nenhum fixava o locale:**
`medir-pdf`, `medir-overflow` (as provas das jornadas são frases em português),
`medir-a11y` (importa as `JORNADAS` do overflow, então herda), `medir-csp` e
`gerar-prints` — este último geraria a folha de provas do README **em inglês**.
Todos ganharam `locale='pt-BR'`.

**Medidor cujo veredito depende do idioma da máquina não mede o app: mede a
máquina.**

### 12. A mesma armadilha, quatro vezes num dia

Vale registrar junto, porque o padrão é mais útil que os quatro casos:

| onde | o que presumia | quem pegou |
|---|---|---|
| casos do polyfill | que o runtime tem `Promise.try` | o CI |
| listas | que o `IdiomaProvider` começa em `pt` | eu, escrevendo o teste |
| `medir-login` | que o Chromium fala português | eu, antes de subir o CI |
| cinco medidores | que o Chromium fala português | o CI |

**Teste e medidor não presumem o ambiente: estabelecem o que vão medir.** Nas
duas vezes em que essa regra foi seguida antes de subir, o vermelho não chegou ao
CI; nas duas em que não foi, o CI cobrou.

### 13. O `zod` saiu da primeira pintura, e a piscada ENCOLHEU

O item estava na fila desde 31/08 e ficou parado por uma objeção que **não era
técnica** — está em [ADR-0014](./adr/0014-o-sdk-do-neon-sai-da-primeira-pintura.md).

| | antes | depois | em produção |
|---|---|---|---|
| chunk principal | 1.037 kB | 694 kB | **720 kB** |
| gzip | ~304 kB | 218 kB | **220 kB** |

Quem decidia se a tela era a de entrar ou a do Painel era o **SDK**, e adiá-lo
adiaria a decisão: quem já está logado veria a tela de entrar por **mais** tempo.
Piscada é o que o script inline do `index.html` já existe para evitar no tema.

**A saída foi que a pergunta não precisa do SDK.** `GET /get-session` é uma
requisição com o cookie da sessão, e o `sessao-remota.ts` já a fazia por `fetch`
puro desde 09-04 — ele ganhou o `usuarioDaSessao()`, que devolve do mesmo
endpoint o que a tela precisa. Na montagem saem duas perguntas em paralelo, e a
do SDK sobrescreve a outra por construção.

Medido com `npm run medir:piscada` (novo), 3G emulado, mediana de 5:

| medida | antes | depois | ganho |
|---|---|---|---|
| a tela aparece | 13.840 ms | 9.867 ms | **−3.973 ms** |
| o Painel aparece | 14.214 ms | 10.234 ms | **−3.980 ms** |
| **a piscada** | 382 ms | 366 ms | −16 ms |

**Quatro segundos antes, com a piscada igual.** A objeção caiu por medição.

⚠️ Isto é mexer em autenticação, e a ADR-0008 manda para o roteiro manual. Foi
feito com a rede que nasceu no mesmo dia — `medir:login` verde nos cinco
cenários, antes e depois. **A ADR-0014 não revoga a ADR-0008**: o que o medidor
não cobre (o Neon de verdade, o OAuth, o RLS) continua pedindo o roteiro.

Uma armadilha de teste ficou registrada: os 17 mocks de `lib/neon` ganharam
`obterNeon` por **`Object.assign`, e não spread** — o spread **lê o getter na
hora**, e vários mocks usam getter justamente para ser preguiçosos.

### 14. O vínculo recebe um documento por vez — e a primeira medição do impacto errou

Investigando a **conciliação em duas colunas**, o que apareceu foi outra coisa:
`vinculos.test.ts` chama `vincular(docs)` com os quatro fixtures na **mesma
lista**, e o app nunca faz isso. Tanto a gravação (`persist/salvar.ts`) quanto a
prévia (`domain/insights.ts`) chamam `vincular([umDocumentoSó])`.

Dois dos quatro caminhos dependem de cruzar documentos e não disparam: a
**quitação de fatura** (a lista de faturas está vazia quando o que entra é o
extrato) e os **pares entre contas** (exige `accountKey` diferente). São **6
vínculos com os documentos juntos contra 4 um a um**.

⚠️ **O primeiro commit disse que isso custava R$ 8.324,24 ao gasto real, e
estava ERRADO.** O erro foi medir `gastoReal()`, que filtra por `link`, quando
quem decide o que é gasto na leitura é o **`kind` gravado** — `agrupar.ts` faz
`t.kind !== 'expense'`, e o `kindParaBanco` já devolve `card_payment` quando o
parser marcou a transação como `pagamento`, **independentemente do link**.

Medido pelo critério da leitura: **R$ 41.012,25 dos dois jeitos, diferença
zero** — e esse é o número de referência do `AGENTS.md` para os quatro
documentos, o que confirma que a segunda medição está no lugar certo.

**Afirmação sobre o dinheiro do usuário tem que ser medida do jeito que o app
mede.** A primeira não foi, e a correção está em `61e4ae8`.

O que continua valendo, e é o que sustenta o item da fila:

1. **O `linkNote` se perde.** "Quitação da fatura nubank" é a explicação que a
   tela mostra, e ela não é produzida.
2. **A rede de segurança sumiu.** Os dois caminhos que não disparam são
   justamente os que **não dependem de o parser ter acertado o `kind`**. O
   número está certo hoje porque uma segunda via o segura; o dia em que um
   parser novo não marcar `pagamento`, ou em que a transferência entre contas
   próprias não for reconhecida pelo nome do titular, a dupla contagem aparece —
   e não haverá nada atrás.

✅ **E o conserto não exige migração**: `documents` já guarda `declared_total`,
`bank` e `doc_type`, que é tudo o que os dois caminhos precisam. Falta o `holderName`,
que a migração `0006` minimizou — mas ele só serve ao caminho que já funciona.

### 15. A primeira auditoria do banco em produção

Com o MCP do Neon, o banco foi conferido **contra o que as migrações prometem**
— e não contra o que está escrito em `backend/db/migrations/`, que é a diferença
que o `AGENTS.md` insiste em separar. Projeto `controle-financeiro`
(`round-mountain-04690211`), branch `production`, São Paulo, Postgres 18.

**As sete migrações estão aplicadas, e cada uma foi verificada pelo efeito:**

| migração | o que se conferiu | resultado |
|---|---|---|
| `0003` integridade | função + gatilhos entre usuários | 2 gatilhos, em `documents` e `transactions` |
| `0004` Mercado Pago | o CHECK de `accounts.bank` | os 6 bancos + `desconhecido` |
| `0005` dedup por conteúdo | a coluna `content_hash` | existe |
| `0006` grants por coluna | UPDATE em `transactions` | **só** `category_slug`, `kind` e `label` |
| `0007` registro de falhas | o privilégio que "vem de graça" | `client_errors` **sem UPDATE** — o `revoke` pegou |

**RLS ligado nas seis tabelas**, todas com política (`client_errors` tem três).

**O app está em uso de verdade**, e isso muda o peso de algumas pendências:

| | |
|---|---|
| documentos | **14** (3 meses de Nubank e Bradesco, jun–ago) |
| transações | **360** |
| regras aprendidas | **69** |
| falhas registradas | **0** |
| usuários | 6, sendo **5 com e-mail confirmado** |

✅ **Duas pendências da lista já estavam cumpridas, e ninguém tinha marcado:**

1. **"Importar os PDFs do Mercado Pago pelo app"** — está feito: 1 extrato (21
   transações) e 1 fatura (9). Era "a prova que falta" desde 31/08.
2. **"Criar uma conta de verdade e ver o e-mail de confirmação chegar"** — cinco
   e-mails foram confirmados. A entrega do remetente do Neon funciona.

⚠️ **Um achado novo: o login com Google usa credenciais COMPARTILHADAS.** O
provider está como `type: "shared"`, ou seja, as credenciais de demonstração do
Neon, e não um Client ID do Google Cloud Console do dono — que é o que o
[`SETUP-NEON.md`](./SETUP-NEON.md) descreve. O documento diz, sobre não ter as
credenciais próprias: *"o botão 'Continuar com o Google' aparece mas não
completa"*. O botão **está no ar**. Ou ele não completa, ou completa mostrando o
nome do Neon na tela de consentimento em vez de "Capital Financeiro" — e as duas
saídas são ruins na mesma medida.

**O resto da configuração está como o documentado:** a Data API ativa com
`db_max_rows` **vazio** (é o que o `puxarTudo` protege pedindo `count: 'exact'`),
o Auth com o nome **"Capital Financeiro"** e o `trusted_domains` com só o domínio
da Vercel.

## Rodada 2026-09-07 — o PR #9 destravado pelas duas pontas, e o primeiro fluxo por PR

A primeira rodada inteira em branch: três PRs abertos, conferidos pelo CI e
mergeados por **rebase**, para a `main` continuar linear. Ao fim: `main` em
`b60dd75`, publicada, CI verde, **1.029 testes (119 arquivos)**.

O alvo era o **PR #9** do Dependabot, vermelho por **dois** motivos que não têm
nada a ver um com o outro. Os dois caíram.

### 1. Os 6 avisos do `oxlint` 1.81 (PR #10)

O 1.81 liga três regras novas do plugin `react`, e o lint roda com
`--deny-warnings`: aviso é erro. Cada um pedia um conserto diferente.

| Arquivo | Regra | O que era |
|---|---|---|
| `Auth.tsx` (2×) | `react/refs` | `refs` era um `Record` de três `useRef`, e ler `refs.email` para entregar ao `ref=` é acesso a ref **durante a pintura**. Viraram três refs soltas; o `Record` desceu para dentro de `submeter`, o único lugar onde o campo a focar é escolhido em tempo de execução |
| `AvisoVersaoNova.tsx` | `react/refs` | `ocupadoRef.current` era escrito no corpo do componente. A escrita foi para um efeito |
| `ThemeToggle.tsx` | `react/set-state-in-effect` | o efeito de montagem lia o `localStorage`, chamava `setState` e reestampava o `data-theme` |
| `GraficoCategorias.tsx` | `react/immutability` | o acumulado do donut era somado dentro do `map` do JSX. Virou `geometriaDonut`, função pura que deriva arco e offset antes de desenhar |
| `DadosProvider.tsx` | `react/set-state-in-effect` | **aqui a regra está errada**: buscar na montagem é sincronizar com um sistema externo, que é o caso de uso do efeito. Suprimido na linha, com o porquê escrito |

⚠️ **O `ThemeToggle` mudou de comportamento** — deixou de estampar o `data-theme`
ao montar. Quem faz isso é o script inline do `index.html` (e o do `demo.html`),
pela MESMA regra, antes da primeira pintura: o efeito só reescrevia o que já
estava lá, ao preço de uma renderização em cascata por montagem. Como a leitura
do `localStorage` saiu de um efeito e foi para a pintura, `temaInicial` ganhou o
mesmo `try/catch` que o script inline sempre teve — sem ele, armazenamento
bloqueado deixaria de derrubar só o botão e passaria a derrubar a árvore.

Era o único dos cinco arquivos **sem teste**, e é o único que mudou de
comportamento: ganhou `ThemeToggle.test.tsx`, 5 casos, dois deles **provados nos
dois sentidos** contra a fonte antiga.

### 2. A fila do sonner vazava entre os testes (PR #12)

Seis testes de `RecuperarSenha` reprovavam com o sonner 2.0.8. A causa não era o
sonner nem o componente: **a fila de toasts do sonner é de MÓDULO**, e o
`cleanup()` do Testing Library só desmonta a árvore. Do **quarto** toast do
arquivo em diante, o `<Toaster>` — 3 visíveis por padrão — empilhava o novo atrás
dos velhos e nunca o pintava. O `findByText` estourava o tempo procurando um
texto que o componente produzia direitinho.

Dava para ver no DOM que o próprio erro despeja: o `data-title` visível era o
toast de **outro** teste, ainda montado.

Um `afterEach` com `toast.dismiss()`. O 2.0.8 só mudou *quando* a fila é
esvaziada — o buraco de higiene sempre esteve ali, e o conserto passa nas duas
versões.

### 3. As duas provas que o `verificar` não faz

O #9 sobe o `pdfjs-dist` de 6.2.108 para 6.3.289, e o `AGENTS.md` §3 manda provar
isso à parte. Feito com a árvore de dependências **exata** do #9 instalada:

- **`npm run medir:pdf`** — OK nos dois cenários, inclusive o que apaga
  `Promise.withResolvers` antes de qualquer script;
- **o `grep` do piso de API** — o #9 **não sobe o piso do navegador**. A única
  diferença é que a 6.3.289 deixou de usar `Object.values`.

⚠️ **Achado anterior ao #9 — FECHADO em 08/09, e era pior do que parecia.** A
`Promise.try` já estava no bundle de produção, com piso mais alto que o da
`withResolvers`, e o `load.ts` só remendava a segunda. Medido: ela é
alcançável (4 chamadas por importação, todas no worker), e ao medir isso
apareceu que o polyfill do worker **nunca havia rodado**. Ver a rodada de 08/09.

### 4. O `AGENTS.md` mandava commitar direto na `main`

A regra mudou em 06/09, e a **linha 7** do `AGENTS.md` continuava dizendo
*"Trabalha-se direto na `main`, sem branch de feature"*. O `ESTADO-ATUAL.md`
tinha sido corrigido na mesma rodada; ele não — e é o primeiro arquivo que
qualquer agente lê. É a armadilha que o próprio `CLAUDE.md` descreve sobre si
mesmo: duas cópias da mesma regra divergem, e a errada é sempre a que se leu.

## Rodada 2026-09-06 — a auditoria, e o CI que mostrou que a suíte só passava aqui

Começou como "me traga uma análise deste projeto" e virou a rodada mais longa até
hoje: auditoria de segurança de 20 pontos, o caminho de escrita ganhando teste
pela primeira vez, três medidores novos e o primeiro CI do repositório — que na
primeira execução provou seu valor achando um defeito de anos.

**Estado ao fim da rodada:** `main` em `6cde9b2`, publicada e com CI verde. Os dois
últimos commits (testes de `CarrosselBancos` e `Dropzone`) estão na branch
`testes-ui-restantes`, **ainda sem merge**.

### 1. O caminho por onde o dinheiro entra não tinha um teste

`persist/salvar.ts` — 286 linhas onde se encontram dedupe, vínculo, categorização
e o discriminador `#2` — era o **único** ponto por onde dado entra no banco, e não
tinha nenhum teste. Os três que existiam em `persist/` cobriam os arquivos puros,
que já eram os fáceis.

Hoje tem 21, com um dublê do cliente Neon (`persist/neon-falso.ts`). Dois defeitos
reais caíram junto:

- **`file_hash` era comparado e NUNCA selecionado.** `doc.file_hash` era sempre
  `undefined`, então aquele lado do `||` jamais era verdadeiro. Ficava mascarado
  porque o mesmo arquivo também produz o mesmo `content_hash` — mudaria de figura
  no dia em que `hashConteudoDocumento` mudasse de fórmula, e o sintoma seria
  **dupla contagem**.
- **O `.or()` montava o filtro por interpolação de string.** Os valores são hashes
  nossos, então não havia injeção; o padrão é que estava errado. Virou dois `.eq()`
  pelo builder. De quebra, a consulta parou de puxar **todo documento legado com
  as transações aninhadas** a cada importação (há zero documentos legados no banco
  — a ramificação estava morta).

### 2. A leitura ganhou a metade que faltava da promessa

A **Conferência** cobre a extração. A leitura do banco não tinha equivalente, e era
o único trecho do caminho do dinheiro sem um. `puxarTudo` passou a pedir
`{ count: 'exact' }` e a recusar a resposta quando vêm menos linhas do que o banco
declara (`RecorteIncompletoError`). O `as number` virou conferência de forma em
runtime. Termo novo no `CONTEXT.md`: **Integridade do recorte**.

⚠️ O `db_max_rows` da Data API está **vazio** hoje — conferido. É um campo de
formulário no console do Neon, e ligá-lo trunca toda leitura **sem erro**.

### 3. A fronteira das telas deixou de ser promessa

`aplicacao/` eram 17 linhas de reexportação que ~30 arquivos contornavam, enquanto
dois ADRs prometiam que ela era a fronteira. Virou regra de lint
(`no-restricted-imports`), conferida com uma violação proposital. E `persist/`
virou só o adaptador: 501 linhas puras de regra de dinheiro (`agrupar`, `saldos`,
`aberto`) foram para `domain/`. Ver [ADR-0013](./adr/0013-a-fronteira-das-telas-deixa-de-ser-promessa.md).

### 4. Minimizar em vez de criptografar

Três colunas eram escritas e **nunca lidas**: `transactions.raw` (360 de 360),
`accounts.holder_name` (6 de 7) e `transactions.counterparty_doc` (0 de 360). Dado
sensível sem consumidor é risco puro. A migração `0006` apagou o que havia e trocou
o GRANT de tabela por **GRANT de coluna** — `UPDATE` em `transactions` agora só
alcança `label`, `category_slug` e `kind`, o que faz a frase de abertura do README
virar regra do Postgres em vez de convenção do TypeScript.
Ver [ADR-0014](./adr/0014-minimizar-em-vez-de-criptografar.md).

### 5. O app passou a saber quando quebra

Não havia telemetria nenhuma: em 04/09 o app quebrou no celular de uma parente e a
única razão de alguém ter descoberto foi ela ter contado. A migração `0007` criou
`client_errors`, escrita pelo cliente pela Data API com RLS — sem backend, sem
credencial nova, sem SaaS. Guarda **classe do erro, contexto, rota (sem a query),
build e navegador reduzido**; sem mensagem, sem pilha, sem nome de arquivo, sem
valor. Há teste asseverando cada ausência.
Ver [ADR-0015](./adr/0015-registro-de-falhas-do-cliente.md).

⚠️ **Limite declarado:** sem sessão não há JWT, então falha em tela deslogada não é
registrada.

### 6. Três medidores novos

| comando | o que prova |
|---|---|
| `npm run medir:pdf` | o motor de PDF abre um arquivo num Chromium de verdade, inclusive com `Promise.withResolvers` apagado (em 08/09 virou quatro cenários, e passou a apagar dentro do worker também) |
| `npm run medir:a11y` | axe-core (WCAG 2.1 A/AA) nas MESMAS jornadas do medidor de overflow |
| `npm run medir:peso` | atribui os bytes do chunk principal por sourcemap |

Os três foram **provados nos dois sentidos** — cada um reprova quando o defeito que
ele vigia é reintroduzido de propósito.

O `medir:peso` **corrigiu o ADR-0007**: "o SDK do Neon é 39%" nomeava o alvo errado.
O SDK sozinho dá ~7%; o `zod` que ele arrasta dá **23,4%**. E a animação
(`motion-dom` + `framer-motion`, 12,6%) pesa mais que o SDK inteiro.

### 7. O CI nasceu e achou um defeito de anos no primeiro push

Não havia CI nenhum — a única rede era alguém lembrar de rodar `npm run verificar`.
Agora roda a cada push, mais `npm audit` e `gitleaks`.

E ele ficou **vermelho no primeiro commit**, enquanto o mesmo comando estava verde
na máquina do dono. A causa: **cinco testes de `lib/sessao-remota.test.ts` liam o
`.env.local` REAL**, que é gitignored. Ou seja, **a suíte só passava aqui** — um
clone limpo veria cinco vermelhos. Consertado com um `.env.test` versionado
(valores `.invalid`, RFC 2606).

⚠️ **Duas lições caras desta rodada, ambas já no `AGENTS.md` §4:**
- **Ligar um bot é publicação, não configuração.** O `dependabot.yml` entrou na
  `main` e abriu **7 PRs em dois minutos**. A config corrigida ignora major e
  limita a 1 PR.
- **Tabela nova nasce com privilégio que ninguém concedeu.** A `client_errors`
  apareceu com `UPDATE` apesar do `grant` listar só três: o banco tem
  `DEFAULT PRIVILEGES`. Conceder não tira o que veio de graça.

### 8. Documentação

`ESTADO-ATUAL.md` tinha 2.693 linhas e era o primeiro arquivo de uma retomada.
Ganhou **regra de retenção**: as três rodadas mais recentes ficam, o resto vai para
[`HISTORICO.md`](./HISTORICO.md) sem edição. Os dois prompts que descreviam um
produto em Next.js + Supabase saíram.

## 🚀 Retomada em 30 segundos

**O app está no ar e saudável** em https://capital-financeiro.vercel.app —
**1.087 testes (126 arquivos)**, `npm run verificar` verde nos seis passos e
**zero PRs abertos** (o #9 do Dependabot caiu em 08/09, com o `pdfjs-dist` em
6.3.289 e as duas provas à parte refeitas).

⚠️ **O fluxo mudou em 2026-09-06: trabalho vai para BRANCH, não direto na
`main`.** Todo push na `main` publica em produção em ~1 min, e o dono pediu
para ver antes. **Não commitar nem dar push sem pedido explícito na conversa em
andamento** — uma autorização dada semanas atrás não cobre publicar trabalho que
ninguém viu.

⚠️ **Rebobinar o git NÃO reverte a Vercel.** Desfazer um deploy exige *Instant
Rollback* ou *Promote* no painel. E enquanto um rollback estiver ativo, push na
`main` **não promove sozinho**.

**Há CI desde 2026-09-06** (`.github/workflows/verificar.yml`), em **três
jobs**: `verificar` (os seis passos), `seguranca` (`npm audit` + `gitleaks`) e,
desde 08/09, `medidores` — o `medir:pdf` e o `medir:login`, que precisam de
builds próprios e por isso ficam fora do `verificar`. Ele achou um defeito de
anos no primeiro commit (rodada de 09-06, item 7) e, no primeiro dia dos
medidores, achou que **eles** dependiam do idioma da máquina.

**Seis medidores fora do `verificar`**, cada um provado nos dois sentidos:
`medir-contraste.py` (cor), `medir-overflow.py` (layout), `npm run medir:a11y`
(marcação, mesmas jornadas do overflow) e `npm run medir:pdf` (o motor de PDF
abre arquivo, em **quatro** pisos de navegador — e desde 08/09 apagando a API
também DENTRO do worker, que é onde ela é usada) e `npm run medir:login` (o
login, contra um Auth de mentira, em cinco cenários — a rede que a ADR-0008
dizia não existir). Mais dois de peso e tempo: `npm run medir:peso`, que atribui
os bytes do bundle, e `npm run medir:piscada`, que mede em 3G quanto tempo quem
já está logado vê a tela de entrar.

**O desenho é o "livro-razão"** (IBM Plex, raio, cartão com sombra) desde a
reversão de 31/08 — ver [ADR-0012](./adr/0012-o-livro-razao-volta-e-a-calha-lateral-nasce.md).
A navegação é a **calha lateral** a partir de `lg`; abaixo disso, a barra
horizontal. **Não sugerir voltar ao "impresso e terminal".**

**Seis bancos, nove parsers.** O Mercado Pago entrou em 31/08 (fatura e
extrato), com a migração `0004` aplicada e conferida em produção.

✅ **As quatro peças que "nenhum medidor alcançava" agora são medidas** — o
editor de compra, a dica de sintaxe da busca, os diagnósticos e o modo discreto
viraram jornadas de `medir-overflow.py` (31/08). Peça interativa nova **entra na
lista `JORNADAS`**, senão volta a não ser medida por ninguém.

✅ **`npm audit`: zero falhas** (31/08). O SDK do Neon está em `0.7.0-beta` desde
28/08, e as 5 falhas que restavam eram do `@vercel/node`, que saiu junto com a
Fatia 1b. Vermelho no `audit` voltou a significar descuido, não decisão.

⚠️ **O repositório é PÚBLICO** desde 25/08. Nada vazou (a varredura de 13/08 vale:
nunca houve `.env`, PDF ou credencial versionados), mas a regra "nunca commitar
PDF real" mudou de peso. Ver a rodada de 31/08, item 5.

**O QUE DEPENDE DE VOCÊ — ninguém mais pode fazer:**

| O que | Por que está parado |
|---|---|
| **`allow_localhost: true` em produção** | Desligar quebra o login no `npm run dev`. Decisão de produto |
| **Cadastro sem verificação de e-mail** | `require_email_verification: false` + sem captcha: qualquer um cria conta com e-mail alheio |
| **CORS do Neon Auth** | Reflete QUALQUER origem com credenciais. **Não tem conserto no repositório** — é chamado para o Neon |
| **Pentest da Strix** | A CLI está instalada; falta Docker de pé + `STRIX_LLM`/`LLM_API_KEY` |
| **Login com Google usa credenciais COMPARTILHADAS** | Conferido em 08/09: o provider está como `shared`, e não com um Client ID do Google Cloud Console. Ou o botão não completa, ou completa mostrando o nome do Neon na tela de consentimento |
| **Rodar o [`VALIDACAO-MANUAL.md`](./VALIDACAO-MANUAL.md)** | Precisa de conta real e caixa de entrada real — substitui o teste de login que não existe |
| **Amostra da Caixa / layout A do BB** | O extrato da Caixa veio como imagem, e o app lê texto |
| **Revisão de en/es** | As traduções são minhas; falta olho de nativo |

**O QUE DÁ PARA ESCREVER EM CÓDIGO** (a fila voltou a existir em 31/08, depois
de ter acabado em 13/08):

| O que | Tamanho |
|---|---|
| **Vincular contra o HISTÓRICO, não só contra o documento que entra** — hoje dois dos quatro caminhos nunca disparam (item 14 da rodada de 08/09) | médio, e **sem migração**: `documents` já tem `declared_total`, `bank` e `doc_type`. Mexe na gravação, que é o caminho do dinheiro |
| **Conciliação em duas colunas** — depende do item acima: sem registrar com quem casou, não há o que pôr na segunda coluna | rodada inteira |
| **Regra de categorização com operadores** | exige migração de `merchant_rules`; o avaliador (`consulta.ts`) já está pronto |

✅ **O `zod` saiu em 08/09** — ver o item 13 da rodada e a
[ADR-0014](./adr/0014-o-sdk-do-neon-sai-da-primeira-pintura.md). O chunk
principal caiu de 1.037 kB para 694 kB, e a objeção de produto (a piscada) caiu
por medição: o app aparece 4 s antes em 3G e a piscada não mudou.

> Os testes de UI e o `zod` vêm da prancheta de 31/08. Duas propostas daquela lista
> morreram na reversão do desenho: a régua do banco (o argumento era gastar a
> única exceção de raio zero, e não há mais raio zero) e a impressão de verdade
> (era "a piada funcionando" num app que parecia impresso).

> A **Fatia 1b** saiu daqui: foi descartada em 31/08, com
> [ADR-0011](./adr/0011-backend-serverless-descartado.md). Não está parada — não
> existe mais.

**O que o usuário precisa conferir na próxima vez que abrir** (nesta ordem):

1. ~~**Criar uma conta de verdade e ver o e-mail de confirmação chegar.**~~
   ✅ **Aconteceu** — a auditoria de 08/09 achou 5 e-mails confirmados de 6
   contas. A entrega do remetente do Neon funciona.
2. **O card "Próximas faturas" do Bradesco** — a fileira de saldos agora mostra
   um card por banco com o número que cada um declara (ver a rodada de 12/08).
3. **O gráfico de saídas por dia**, que ocupou a metade vazia do painel.

**Antes de dizer que algo está pronto**, rode **`npm run verificar`** (17/08).
Um comando só: typecheck, testes, lint, caminhos em string, build e CSP, na
ordem certa e falhando alto. Cor e layout continuam à mão (`medir-contraste.py`,
`medir-overflow.py`) porque um precisa de escolha e o outro do `dev` de pé.
**`npm test` NÃO checa tipos** — essa armadilha já mordeu quatro vezes.

⚠️ **A dívida de i18n NÃO tinha acabado**, e este parágrafo dizia que sim
desde 13/08 — "conferida arquivo a arquivo, não presumida". A conferência
daquele dia procurou **chave faltando**, e o que restava não era chave faltando:
eram textos que nunca tinham passado por `t()`. Ficaram invisíveis porque
`grep` por `t('` não acha o que nunca foi escrito assim.

O resto era todo em `ui/listas/`, achado em 08/09 ao escrever os testes das
listas: dois arrays de dias e meses cravados em português no `cabecalhoDia`, as
quatro colunas do `CabecalhoLancamentos` (Data, Descrição, Categoria, Valor) e
as duas frases de estado vazio. Os nomes de data agora saem do `Intl` na locale
ativa, como o `mesAbrev` já fazia, e as frases viraram seis chaves `lista.*` nos
três dicionários.

⚠️ **Traduzir não bastava: faltava repintar.** `cabecalhoDia` lê a locale de um
estado de MÓDULO, e estado de módulo não inscreve componente nenhum — é a mesma
armadilha do `formatBRL` direto, que deixou 74 valores sem o modo discreto em
31/08. Quem inscreve é o `useT()`, e é por isso que ele entrou na `ListaPorDia`
mesmo onde a frase já viria certa.

Agora a afirmação tem prova em vez de conferência: `listas.i18n.test.tsx` troca
o idioma **com a tela montada** e exige que o texto acompanhe — cinco casos, e
devolver o array de dias derruba o do cabeçalho.

## ⚠️ A REFORMA (leia antes de tudo)

**A estrutura de pastas mudou.** O que era `src/` agora é `frontend/src/`.
Monorepo com npm workspaces: `frontend/` (app React) e `backend/`
(migrations SQL hoje; a API é a Fatia 1b). `scripts/` continua na raiz.
`neon/migrations/` virou `backend/db/migrations/`.

Spec: `docs/superpowers/specs/2026-08-07-reforma-arquitetura-e-design-design.md`
Plano da fatia 1a: `docs/superpowers/plans/2026-08-07-reforma-fatia-1a-arquitetura.md`

**Duas armadilhas novas desta mudança:**

1. **`vite.config.ts` tem `envDir: '..'`.** O `.env.local` fica na RAIZ, não em
   `frontend/`. Sem isso o Vite não acharia as `VITE_*` e elas virariam
   `undefined` **em silêncio** — `neonConfigurado` daria false e o app cairia
   no modo "importa e vê", sem login e sem erro de build para denunciar.
2. **`tests/fixtures/` foi para `frontend/tests/fixtures/`** de propósito: 13
   testes fazem `readFileSync('tests/fixtures/…')` relativo ao CWD, e com o
   Vitest rodando de `frontend/` eles continuam resolvendo sem edição. Os
   scripts da raiz, esses sim, apontam para `frontend/tests/fixtures/`.

### Estado das fatias

| Fatia | O que é | Estado |
|---|---|---|
| 1a | `frontend/` + `backend/` com workspaces | ✅ **no ar** (07/08) |
| 4a | seletor de idioma fora da UI (código i18n intacto) | ✅ **no ar** (07/08) |
| 2 | router + páginas de navegação (a 7ª, "Datas", saiu em 12/08) | ✅ **no ar** (07/08) |
| 3 | design "livro-razão" + gráficos interativos | ✅ **no ar** (07/08) |
| 4b | CSP completa, medida contra o build | ✅ **no ar** (09/08) |
| 1b | backend real (Vercel Functions) | ❌ **descartada** (31/08) — [ADR-0011](./adr/0011-backend-serverless-descartado.md) |

~~**A fatia 1b é o único item aberto da reforma**~~ — **descartada em
2026-08-31**. O código chegou a ser escrito em 28/08 e nunca foi commitado; o
cliente segue falando direto com a Data API, que funciona, com RLS, como sempre
funcionou. O porquê está na [ADR-0011](./adr/0011-backend-serverless-descartado.md).
**A reforma acabou: as seis fatias estão resolvidas.**

**Decisões da reforma:** nginx/apache foi **descartado** (o app está na
Vercel, não há servidor próprio nem painel de banco exposto); o backend será
**real**, em Vercel Functions, com o RLS preservado via
`set_config('request.jwt.claims')` numa role sem BYPASSRLS.

**567 testes (75 arquivos)**, build e lint limpos, medidor de overflow OK,
contraste OK nos dois temas, CSP aprovada nas duas jornadas e contra o site no ar.

## Onde o código está

- **Nome do sistema:** **Capital Financeiro** (era "Controle Financeiro", passou por
  "PayPulse" e voltou atrás — ver armadilha de domínio no fim).
- **Branch:** `main`, direto. A `feat/ingestao-documentos` foi mesclada (PR #1) e
  aposentada — **não se trabalha mais nela**.
- **Remoto:** `git@github.com:cielioqueiroz/controle-financeiro.git`
  (o repositório mantém o nome antigo de propósito: renomear quebraria caminhos).
- **No ar:** **https://capital-financeiro.vercel.app** — projeto `capital-financeiro`
  na Vercel, conectado ao GitHub. **Todo push na `main` publica sozinho** em ~1 min.
- **Pastas:** monorepo npm — `frontend/` (o app React, onde vivem os testes e o
  `index.html`), `backend/` (por ora só `db/migrations/`), `scripts/` na raiz.
- `npm test` = **567 testes verdes** (75 arquivos), `npm run build` e `npm run lint` OK.

## Como validar rapidamente que nada quebrou

```bash
npm test && npm run build && npm run lint      # os três, sempre: test NÃO checa tipos
npx tsx scripts/diagnostico.ts "D:/extratos/junho2026"   # PDFs reais, fora do repo
python scripts/medir-overflow.py                          # com npm run dev rodando
python scripts/medir-contraste.py                         # WCAG dos pares em uso
python scripts/medir-csp.py                               # DEPOIS de npm run build
```

**O `medir-csp.py` mede o `dist/`, não o código.** Rodar sem `npm run build`
antes aprova o build anterior — e ele nem reclama, porque um `dist` velho é um
`dist` válido. Duas jornadas cobrem o app inteiro, porque a tela depende de o
build ter ou não as `VITE_*`:

```bash
npm run build && python scripts/medir-csp.py             # tela de acesso + login real
# e a de importação, que precisa de um build SEM Neon (modo "importa e vê"):
cd frontend && VITE_NEON_DATA_API_URL= VITE_NEON_AUTH_URL= npx vite build --outDir /tmp/dist-anon
python scripts/medir-csp.py --dist /tmp/dist-anon --pdf .amostras-bancos/bb-cmbf.pdf
```

**Depois do deploy, uma terceira medição**, que é a única que prova que a
Vercel entrega os headers — até a borda dela aplicar, o `vercel.json` é uma
intenção. Nesse modo o script lê a CSP **da resposta do servidor**, não do
repositório (divergência entre as duas é justamente o que se quer descobrir),
e confere que `/.env`, `/.git/config` e `/scripts/*` não respondem 200:

```bash
python scripts/medir-csp.py --url https://capital-financeiro.vercel.app
```

**Números de referência** (se algum mudar sem motivo, algo regrediu). O
diagnóstico **soma o que a pasta tem**, sem filtrar competência — número de
referência sem o conjunto de arquivos ao lado não é reproduzível, e foi o que
gerou a dúvida das "Entradas" que durou de 05 a 09/08:

| Medida | Valor esperado | Conjunto |
|---|---|---|
| Gasto real total | **R$ 41.012,25** | os 4 PDFs de `D:/extratos/junho2026` |
| Entradas | **R$ 50.281,18** | idem |
| Vinculado (fora da conta) | **R$ 23.353,68** | idem |
| Supermercado | **R$ 918,46** (27 lançamentos) | idem |
| Fatura Nubank — total declarado | R$ 8.324,24 | idem |
| Fatura Bradesco — total declarado | R$ 5.529,44 | idem |
| Compromissos futuros | 34 parcelas · R$ 5.265,30 | idem |
| Gasto real / Entradas | R$ 40.955,46 / R$ 45.441,75 | **só os 3 PDFs de junho** |
| Extrato BB de amostra (`bb-cmbf.pdf`) | **94 lançamentos**, bate ao centavo | — |
| Testes | **567** (75 arquivos) | — |

Conta de teste no Neon: `teste.migracao@exemplo.com` (senha **não** versionada).
⚠️ **Essa conta nunca recebe e-mail** — `exemplo.com` é domínio reservado. Serve
para logar, nunca para testar e-mail. Para isso use uma conta com caixa real.
Existe também uma conta criada via Google (sem senha própria, então não serve
para testar redefinição), e uma conta criada com e-mail e senha justamente para
testar a recuperação.

---

## ✅ Pronto e verificado

**Ingestão e cálculo**
- 4 parsers (fatura + extrato × Nubank + Bradesco), cada um conferindo o total contra o gabarito do PDF.
- Categorização por regras (30 categorias) + **aprendizado ligado em 2026-07-29** (corrigir a categoria de uma compra ensina o app para as próximas importações, via `merchant_rules`); dedupe por hash de documento e de transação.
- Vínculos entre documentos removem a dupla contagem (fatura × extrato).
- **Competência**: Mês/Ano agrupam pela fatura (`documents.period_end`); Dia/Semana pela data real.

**Persistência (Neon)**
- Data API + Neon Auth + RLS. Schema em `neon/migrations/0001_schema_inicial.sql`.
- Salvar, puxar tudo, apagar documento (cascade) ou tudo, editar transação, categorias do usuário.

**Interface**
- Dashboard por Dia/Semana/Mês/Ano com tiles, donut por categoria, evolução mês a mês e compromissos futuros.
- Lançamentos por categoria (drill-down) e por dia (com subtotais).
- Filtro por banco (Total geral / Nubank / Bradesco).
- Editar compra e criar categorias personalizadas.
- Painel de Documentos (apagar fatura ou tudo).
- Login com nome + apelido, saudação, tutorial guiado.
- **Editar perfil** (2026-07-24): menu da conta → "Editar perfil" troca o apelido da
  saudação (local) e o nome completo (Neon Auth via `updateUser`), com prévia ao vivo.
  Componente `src/ui/EditarPerfil.tsx` (6 testes). Tutorial ganhou o passo "Do seu jeito".
- Tema claro/escuro, responsivo, toasts no topo-centro.
- "Baixar PDF" via `window.print()` + `@media print` — **veja a ressalva no item 3 da fila**.

**Entregue em 2026-07-18**
- **Validação do acesso** — o toast nomeia exatamente os campos vazios e o foco pula para o primeiro (`src/ui/auth-validacao.ts`, puro e testado). Corrigido também um `if (!neon) return` que ficava no topo de `submeter` e engolia a validação em silêncio.
- **Olho de revelar senha**, com teste que prova o `type="button"` (validado por mutação: removi o atributo, o teste falhou; restaurei, passou).
- **Fundo animado** de partículas em three.js (`src/ui/FundoAnimado.tsx` + `src/ui/fundo/particulas.ts`), na camada `#bg-animation` (`position: fixed`, `z-index: 0`).
- **Logotipo** `src/ui/Marca.tsx` — "Capital" em tinta, "Financeiro" em âmbar, com salto em onda no hover (hover no pai, atraso por letra).
- **Paleta âmbar** substituindo o verde neon; **toasts** com presença de diálogo; **campos do login** com raio de 12px, hover e foco âmbar; **assinatura do rodapé** maior e na cor da marca.
- **Card de compartilhamento** (Open Graph) + `public/og.png` 1200×630, gerado por `scripts/gerar-og.py` a partir de `scripts/og-card.html`.
- **Deploy completo na Vercel**, com login funcionando.

---

**Entregue em 2026-07-19 — recuperação de senha (código pronto, falta verificar no navegador)**
- Fluxo em dois passos dentro do card do acesso: pedir o link e definir a nova senha.
- `lib/recuperar-senha.ts` (HTTP puro), `lib/url-token.ts`, `ui/RecuperarSenha.tsx`,
  `validarNovaSenha` e `emailValido` em `ui/auth-validacao.ts`.
- Extraídos para não duplicar: `ui/IconeOlho.tsx` e `ui/estilos-campo.ts`.
- **211 → 275 testes.** Ver a seção de armadilhas para o que quase escapou.

---

## 🚧 Fila do que falta — em ordem

> **Fila histórica:** para a prioridade atual de desenvolvimento, começar pela
> seção **Retomada para o próximo chat — 2026-10-14**, no início deste arquivo.
> Os estados datados abaixo não são uma auditoria atual de produção.

> **Estado em 2026-08-29:** a correção de integridade da migração `0003` foi aplicada
> em produção. O que permanece na fila são três frentes, duas dependentes de
> configuração/amostra e uma de validação manual:
>
> 1. **Fatia 1b (backend real)** — precisa da `DATABASE_URL` do Neon (role
>    `authenticated`, sem BYPASSRLS) no `.env.local` da raiz. Sem ela não há o
>    que testar contra o banco.
> 2. **Mais bancos** — parada desde 2026-07-23 por falta de amostra: a Caixa só
>    veio como imagem (o app lê texto), e o layout A do BB (2020) espera um PDF
>    nesse formato aparecer.
> 3. **Conferir logado, no navegador** — as telas das rodadas de agosto (as sete
>    páginas, os gráficos novos) foram exercidas por teste de componente e pelo
>    Chromium sem sessão. A senha da conta de teste não é versionada, então
>    quem valida contra dado real é o usuário.
>
> A fila histórica abaixo fica como registro do que foi decidido em cada item.

> **Atualização 2026-07-24 (fim da sessão):** o usuário concluiu e **testou** os itens
> **0** (recuperação de senha ponta a ponta), **1** (nome no e-mail — trocou o
> *Application Name* no Neon) e **5** (filtro por banco e categorias personalizadas
> conferidos logado). Itens **2** (PDF real + compartilhar) e **4** (saldo por conta)
> foram entregues nesta sessão, junto do **polimento de design** (erro coeso, foco por
> teclado, alvos de toque, donut sticky, ações no topo-direito). **Atualização
> 2026-07-29: o item 3 (i18n) foi CONCLUÍDO** — resta só "mais bancos" (bloqueada até
> vir amostra de PDF de texto). As migrações `0002` e `0003` já foram aplicadas e
> conferidas em produção.
> O envio por **e-mail** (antigo passo 3 do item 2) foi **descartado**.
> Spec/plano do design em `docs/superpowers/specs/2026-07-24-polimento-design-design.md`.

### 0. ~~Verificar a recuperação de senha no navegador~~ ✅ FEITO E TESTADO (2026-07-24)

⚠️ **Atualização 2026-07-23:** o login automático pós-reset foi **removido** (agora
sempre volta ao card de entrar com o e-mail preenchido). Isso muda o roteiro abaixo:
o passo 4 já não "entra direto", e o passo 7 (F1: reset com sessão de outra conta
ativa) precisa ser refeito contra o comportamento novo. O usuário verificou modais e
rolagem em 2026-07-23, mas **não** o fluxo de troca de senha real ponta a ponta.

O código está no ar e revisado; o fluxo de e-mail real ainda não foi exercido no navegador.

⚠️ **Este roteiro troca a senha de verdade** da conta de teste — não é
ambiente de teste. Anote a senha que usar.

Roteiro, em ordem (**1 e 2 já feitos em 2026-07-19**, o servidor sobe em
`http://localhost:5173/` e o medidor deu OK em 1280×800 e 390×844):

1. ~~`npm run dev`, `Ctrl+Shift+R` (nasceram arquivos novos).~~ ✅
2. ~~`python scripts/medir-overflow.py` — sem rolagem lateral.~~ ✅
3. "Esqueceu a senha?" → pedir link para a conta de teste.
4. Abrir o link **no mesmo navegador** → trocar a senha → deve entrar direto,
   e o `?token=` deve sumir da barra de endereços.
5. Limpar `localStorage.removeItem('cf:email-reset')` antes de abrir outro link
   → a senha troca e o card volta ao login com aviso.
6. Reabrir um link já usado → "Este link expirou ou já foi usado." + botão de
   pedir outro.
7. **O caso que mais importa:** estando logado, abrir um link de redefinição e
   concluir. Tem que aparecer o card de login, não o dashboard. Foi um bug real
   (F1 do review final) e é onde um possível piscar do card apareceria.

Aproveite a sessão logada para conferir o **item 5** desta fila (filtro por banco
e categorias personalizadas, que nunca foram validados contra o banco).

### 1. ~~Nome errado no e-mail de redefinição~~ ✅ FEITO (2026-07-24 — Application Name trocado no Neon)

O e-mail sai como **"controle-financeiro"**, não "Capital Financeiro". Não é código.

**Onde corrigir (confirmado no painel em 2026-07-24):** *Neon → Auth → Configuration
→ Project Info → **Application Name***. O campo diz explicitamente *"This name appears
in verification emails and auth communications."* Trocar para **"Capital Financeiro"**
e salvar. **Não** é o "Sender address" (`auth@mail.myneon.app`, compartilhado) nem o
nome do projeto Neon/Vercel — é um texto de exibição, seguro de mudar (não toca URL de
Auth, JWKS ou domínio). Passo manual do usuário; nada a fazer no repositório.

Vale prioridade porque **é o único e-mail que pedimos ao usuário para confiar**,
e chegar sob um nome que ele não reconhece tem forma de phishing.

### 2. Relatório: PDF de verdade → compartilhar — ✅ CONCLUÍDO (2026-07-24)

Spec/plano em `docs/superpowers/specs|plans/2026-07-24-relatorio-pdf-compartilhar*`.

- **PDF real**: `src/lib/relatorio-pdf.ts` gera um Blob com **jsPDF + jspdf-autotable**
  (cabeçalho, totais, saldo por conta, tabela por categoria), a partir de
  `montarDadosRelatorio` (pura, testada). jsPDF entra por **import dinâmico** — fica em
  chunk próprio, fora do bundle inicial.
- **Compartilhar/baixar**: `src/lib/compartilhar.ts` — `navigator.share` com o arquivo no
  celular; download no desktop; cancelar a folha não é erro.
- O botão virou **"Baixar / Compartilhar PDF"** e o `window.print()` saiu de cena.
  (O CSS `@media print` e o bloco `somente-impressao` ficaram órfãos — limpeza trivial
  quando/se incomodar.)

**E-mail: descartado do roadmap (decisão do usuário, 2026-07-24).** Era o passo 3
(botão de enviar por e-mail via serverless + Resend). Não será feito.

### 3. i18n pt/en/es — ✅ COMPLETO (fatia final 2026-07-29)

**Fatia final (2026-07-29):** modais (EditarPerfil, EditarCompra, Documentos,
Confirmacao) e Tutorial 100% por `t()`; `Documentos` formata período/data pela
locale ativa (`mesAbrev`/`dataLongaDe`, fim do array `MESES` fixo) e as contagens
ganharam singular (`docs.contDoc1`/`docs.contLanc1`); destaque de números do
"apagar tudo" preservado por `realcarNumeros` (independe do idioma). Teste de
modal em en: `src/ui/Tutorial.i18n.test.tsx`. **Todas as superfícies + toasts
traduzidos; en/es seguem aguardando revisão do usuário nativo.**

Botão de idioma trocando **todo** o texto do sistema, **feito por fatias**.
Spec/plano em `docs/superpowers/specs|plans/2026-07-24-i18n-mecanismo-e-login*`.

**Entregue (fatia 1 — mecanismo + tela de acesso):**
- `src/i18n/idioma.ts` (detecção + storage `cf:idioma`), dicionários `pt/en/es`
  (pt = fonte da verdade; en/es tipados, chave faltando quebra o build),
  `IdiomaProvider` + `useT` (**default pt** → componentes funcionam sem provider, os
  testes atuais não precisaram de wrapper), `SeletorIdioma` (PT/EN/ES) no cabeçalho.
- Tela de acesso 100% traduzida (Auth, RecuperarSenha, CampoSenha, CarrosselBancos,
  TelaAcesso, Rodape). **en/es são minhas traduções — o usuário nativo revisa.**

**Deferido dentro da fatia:** a mensagem composta de "campos faltando"
(`mensagemCamposFaltando`) e os erros vindos de `lib/recuperar-senha`/`validarNovaSenha`
ficam em pt por ora (gramática de lista por idioma) — `auth-validacao.ts` intacto.

**Entregue (fatia 2 — dashboard, 2026-07-24):**
- **Moeda por locale**: `domain/normalize/locale.ts` (var de módulo + setter) →
  `formatBRL` usa a locale ativa (BRL sempre, só formata, **não converte**).
- **Datas por locale**: `domain/normalize/data.ts` (`mesAbrev`/`dataLonga` via `Intl`) —
  Dashboard, SaldoConta, CompromissosFuturos e o PDF.
- **Nomes das 30 categorias** traduzidos (`nomeCategoria` + mapa en/es em `categorias.ts`);
  categoria do usuário nunca traduz. Aplicado no donut, listas e PDF.
- **Chrome do dashboard + saudação do header + menu da conta** traduzidos (~45 chaves).
- `IdiomaProvider` aplica os setters de locale/categoria durante o render.

**Próximas fatias (em ordem sugerida):**
1. **Modais**: EditarCompra (inclui a grade de categorias), Documentos, EditarPerfil,
   Confirmação; e o **Tutorial**.
2. Toasts/erros ainda em pt (o deferido da fatia 1: campos-faltando e erros da lib de
   recuperação), quando valer o esforço da gramática de lista por idioma.

### 4. Saldo bancário por conta — ✅ CONCLUÍDO (migração conferida em produção 2026-07-29)

Implementado nesta rodada (spec/plano em `docs/superpowers/specs|plans/2026-07-24-saldo-bancario*`):
- Os **5 parsers de extrato** expõem `ParseResult.balance.final` (Nubank e Bradesco
  ganharam nesta rodada; BB/Sicredi/Sicoob já tinham). Cada um conferido contra a amostra.
- `persist/saldos.ts` — `saldosPorConta` deriva o saldo atual por conta (extrato de
  maior `period_end`), puro e testado.
- `salvar.ts` grava `documents.end_balance_cents`; `puxarSaldos()` lê. **Defensivo**:
  antes da migração, o insert refaz sem a coluna e a leitura volta `[]` — importar e o
  painel nunca quebram; a fileira de saldo só não aparece.
- `ui/SaldoConta.tsx` + fileira no Dashboard acima do filtro de banco.

✅ **Migração aplicada e conferida em produção (2026-07-29):**
`documents.end_balance_cents` existe e `accounts_bank_check` aceita
nubank/bradesco/bb/sicredi/sicoob/desconhecido (verificado via
`pg_get_constraintdef` no SQL Editor do Neon). Saldo por conta ativo.

### 5. ~~Verificações que nunca foram feitas contra o banco~~ ✅ FEITO E TESTADO (2026-07-24)

Duas features foram implementadas numa sessão em que a rede **perdeu o DNS do Neon**, e
ficaram validadas só por typecheck:
- **Filtro por banco** (Total geral / Nubank / Bradesco)
- **Categorias personalizadas** (criar categoria no editor de compra)

Ao retomar: logar (local ou produção) e conferir as duas na prática. O DNS voltou a
resolver em 2026-07-18.

---

## ⚠️ Notas de armadilha — mudaram para o `CLAUDE.md`

As ~35 armadilhas de ferramenta e ambiente que viviam aqui (o `vi.stubEnv` que não
alcança `import.meta.env`, o hash de CSP em CRLF, o canvas em HiDPI, a Deployment
Protection da Vercel) foram para [`CLAUDE.md`](../CLAUDE.md) em 2026-08-17, **sem
perda de conteúdo**.

O motivo: elas mordem *toda* sessão de trabalho neste repositório, e num arquivo que
o agente carrega sozinho elas chegam **antes** do erro. Aqui dependiam de alguém
rolar 1.500 linhas de diário até encontrá-las — que é exatamente como elas foram
redescobertas na marra, mais de uma vez.

---

## O que quase escapou na recuperação de senha (2026-07-19)

Vale ler antes de escrever o próximo plano. **Os dois bugs mais graves da rodada
vieram do código de exemplo do próprio plano**, transcrito fielmente pelos
implementadores. Plano detalhado não substitui review.

1. **`salvarSenha` sem `try/catch`.** Se o `signIn.email` *lançasse* em vez de
   devolver `error`, o usuário ficava com a senha já trocada, o token já apagado
   e o botão travado em `…` — sem toast, sem saída. O `Auth.tsx` já tratava a
   mesma chamada como lançável; o exemplo não.
2. **`tokenReset` era `const` sem setter**, então `precisaLogin` ficava `true`
   para sempre: quem redefinia a senha continuava vendo o formulário de nova
   senha, com o cabeçalho já dizendo que estava logado. **Nenhum teste pegava.**

Mais dois, achados só no review final, que **nenhum review por tarefa poderia
ver** porque só emergem com as peças montadas:

3. Com **sessão ativa**, um reset concluído sem login automático mostrava o
   dashboard enquanto o toast dizia "Entre com a senha nova".
4. O e-mail guardado em `cf:email-reset` era **entrada de uma chamada de
   autenticação sem verificação**. Duas contas da casa com a mesma senha → o
   auto-login entrava na conta errada, e a saudação usa o apelido local, então
   nem o cabeçalho denunciava. Hoje o registro tem carimbo de tempo e vale 1h,
   o mesmo tempo de vida do token.

E duas lições sobre testes:
- **Teste que passa dos dois jeitos é pior que nenhum.** O teste do olho de
  revelar clicava com os campos vazios: passaria igual se o botão fosse
  `type="submit"`. Encher os campos primeiro foi o que o tornou real.
- **Asserção positiva não guarda promessa negativa.** O teste "não afirma que o
  e-mail existe" só conferia a presença da frase condicional — enquanto a tela
  dizia "Enviamos um link" logo acima. O bug e o teste conviviam.

---

## Decisões de design já tomadas (não reabrir sem motivo)

> Só decisões **visuais** ficam aqui: são baratas de reverter e não valem um ADR.
> As nove decisões duras — competência, vínculo, PDF no cliente, Neon, escopo
> retrospectivo, parser por banco, code-splitting, SDK do Neon e o descarte do
> shadcn/ui — foram para [`docs/adr/`](./adr/) em 2026-08-17.

- **`--color-marca` (âmbar) é separada de `--color-confere`.** A marca é identidade
  (logotipo, favicon, moeda, foco); o "confere" carrega **semântica** de "o total bate".
  Âmbar já era a cor de `--color-ressalva`: unificar faria o toast de sucesso parecer aviso.
- **O "confere" continua verde**, porém oliva dessaturado (`#6b8f4e`). Verde=certo /
  vermelho=errado é leitura aprendida; trocar prejudicaria a compreensão.
- **Cada tema tem seus próprios tons.** Âmbar claro não tem contraste sobre creme, então o
  tema claro usa versões escurecidas de marca, confere, ressalva e falha.
- **Partículas leem `--color-particula` e `--particula-alfa`**, variáveis próprias por tema,
  com **blending normal** nos dois — aditivo só clareia e apagaria cor escura.
- **O tutorial diz "Bem-vindo(a) ao seu controle financeiro"** — frase comum, não marca.
  Fica em português mesmo depois do rename.

---

## Melhorias futuras mapeadas (não urgentes)

**Adiados de propósito no review final da recuperação de senha (2026-07-19).**
Todos avaliados, nenhum bloqueia:
- ~~`limparTokenDaUrl` não tem teste direto~~ ✅ **resolvido**: `lib/url-token.test.ts`
  tem o `describe` próprio dele (conferido em 13/08).
- ~~**`CampoSenha` ficou duplicado**~~ ✅ **resolvido (2026-07-24)**: extraído para
  `src/ui/CampoSenha.tsx` e usado em `Auth.tsx` e `RecuperarSenha.tsx`.
- ~~**Mesma frase, severidade diferente**: senha curta é `toast.warning` no login e
  `toast.error` na recuperação~~ ✅ **resolvido (2026-08-13)**: `error` nos dois.
- ~~**`tsconfig.app.json` e `tsconfig.test.json` são quase-duplicatas**~~ ✅
  **resolvido (2026-07-24)**: criado `tsconfig.base.json` com as 15 chaves comuns;
  os dois o estendem e só sobrescrevem `tsBuildInfoFile`, `types` e `include/exclude`.
- ~~Classificação de erro do `/reset-password`~~ ✅ **resolvido em 18/10**:
  reconhece `INVALID_TOKEN` e separa erros HTTP de falhas de conexão; testes de
  domínio e UI cobrem o comportamento.

- ~~Refinar as policies de RLS para `auth.uid()`~~ ✅ **avaliado em 18/10**:
  essa função é do padrão Supabase e não é a identidade usada por este projeto.
  No Neon, as policies usam `(select auth.user_id())::uuid`, que também permite
  ao otimizador tratar a identidade como valor por instrução; ver o schema
  inicial e a [ADR-0004](./adr/0004-neon-no-lugar-de-supabase.md). Não trocar
  por `auth.uid()` sem mudança de provedor.
- Chaves próprias do Google OAuth (hoje usa as compartilhadas do Neon; só então será
  necessário mexer nos redirect URIs do Google Cloud Console).
- ~~Code-splitting do bundle~~ ❌ **MEDIDO E RECUSADO (2026-08-13)**: fatiar as rotas
  rende **2,6%** de gzip e cria uma falha de navegação depois de cada deploy. O peso é do
  SDK do Neon (**39%** da primeira pintura, medido com build A/B), que precisa carregar no
  boot e importa `zod` estaticamente. Detalhes e a tabela na rodada de 13/08, item 7.
  **Não reabrir sem número novo.**
- Proteger **só os deploys de preview** na Vercel, mantendo a produção aberta.
- ~~Promover `@testing-library/jest-dom/vitest` para `setupFiles` global~~ ✅
  **resolvido em 18/10**: import central em `frontend/src/test-setup.ts`, com
  73 specs sem a repetição individual.
- ~~`mensagemCamposFaltando([])` com lista vazia gera texto com espaço duplo~~ ✅ **sem
  objeto**: a função não existe mais (conferido em 13/08).

---

## Onde ficam os specs e planos

`docs/superpowers/specs/` e `docs/superpowers/plans/` — cada rodada tem o seu par:
2026-07-18 (ajustes do formulário de acesso; fundo animado + rename + card OG) e
2026-07-19 (`*-recuperacao-de-senha*`). O plano da recuperação guarda, na Task 0, o
formato real do link confirmado contra o servidor.

O ledger de execução fica em `.superpowers/sdd/progress.md` (git-ignored) — é ele que
registra, por tarefa, o que cada review achou e o que foi adiado de propósito.
