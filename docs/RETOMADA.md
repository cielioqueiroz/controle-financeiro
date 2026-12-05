# Retomada — Capital Financeiro

Roteiro para quem pega o projeto sem o contexto das conversas anteriores (outro
agente, outro editor, ou o dono daqui a semanas). Atualizado em **05/12/2026**.
O histórico completo, com o porquê de cada decisão, está em
[`ESTADO-ATUAL.md`](./ESTADO-ATUAL.md); as regras de código, em
[`../AGENTS.md`](../AGENTS.md); os nomes do domínio, em
[`../CONTEXT.md`](../CONTEXT.md).

## Ordem de leitura

1. Este arquivo.
2. `AGENTS.md` (mapa, padrões, verificação, armadilhas) e `CONTEXT.md`.
3. O topo de `docs/ESTADO-ATUAL.md` (as últimas rodadas).
4. `docs/validacoes/2026-10-30-auditoria-somas-e-melhorias.md` (o roteiro de
   produto; quase tudo já foi entregue).

## Regras de trabalho do dono (valem sempre)

- **Responder em português do Brasil**, inclusive resumos e mensagens curtas.
- **Trabalho vai para BRANCH.** Push na `main` publica em produção (Vercel, ~1
  min, sem homologação). Branch nova sai do PR de que depende, ou da `main`.
- **Não commitar, dar push, mesclar nem aplicar migração no Neon sem pedido
  explícito do dono na conversa em andamento.** "Mesclar com CI verde" é conferir
  `gh pr checks` e mesclar à mão: `gh pr merge --auto` mescla na hora aqui, porque
  não há verificação obrigatória no repositório.
- PR único: merge commit `Merge #NN: <título>` e `--delete-branch`. PR empilhado:
  antes de mesclar a base, `gh pr edit <de cima> --base main`, senão o GitHub fecha
  o de cima.
- Mensagem de commit e corpo de PR vão por arquivo (`git commit -F`,
  `gh pr create --body-file`).
- Arquivos em **CRLF**: não troque o fim de linha. Edite em Python com
  `newline=''` (na leitura também) e confira `git ls-files --eol -m`. O `sed -i`
  do Git Bash regrava tudo em LF.
- Teste de domínio PRIMEIRO, reproduzindo o caso; depois mutação para provar que o
  teste pega o defeito.

## Estado em 05/12/2026

- O Painel abre no modo Essencial e permite expandir a análise no modo
  Completo. A escolha é local ao aparelho e ao perfil.
- Faturas e Minha situação financeira mostram a continuidade de saldo entre
  extratos da mesma conta, com datas e acesso aos documentos usados.
- O Fechamento do mês reúne as pendências por banco e conta. O Painel abre
  a mesma competência, e a importação em lote mostra quanto foi salvo e o
  resultado de cada arquivo, incluindo os que ficaram sem processamento.
- As nove melhorias do
  [plano de implementação](superpowers/plans/2026-12-04-melhorias-capital-financeiro.md)
  foram entregues. A ampliação do OFX segue na fila de trabalho.

## Entregas anteriores

- O #94 passou a pedir login em novas aberturas do site, inclusive depois
  de fechar e reabrir o navegador no mesmo perfil. A recarga da aba
  autenticada continua funcionando enquanto a sessão estiver válida. Ver
  [ADR-0034](./adr/0034-login-vale-na-aba-autenticada.md).
- O #95 (`d99eeb7` na `main`) corrigiu o contraste dos nomes dos bancos no
  login. Em produção, contraste, teclado e largura passaram em 375 e 1280 px
  nos dois temas.
- Os cartões indicam os dias sem cobertura declarada em meses encerrados e
  encaminham à importação ou revisão. Depois de salvar, o app volta ao
  banco e à competência. Faturas tem um atalho do topo para os filtros.
- O #92 (`5468be5`) destacou o Resultado, identificou os valores do gráfico
  financeiro e organizou a composição por documento. O domínio público da
  Vercel serviu o commit publicado automaticamente após o merge.
- O #90 (`0b5b1c8` na `main`) levou a visão por banco e conta à produção.
  Faturas, o Painel mensal e Relatórios mostram bancos e contas por competência, com lacunas
  de cobertura e links para os documentos. Saldos aparecem por extrato, na
  data comprovada de fechamento. Os indicadores e o fluxo dos Relatórios
  abrem as transações que compõem o valor selecionado. As jornadas afetadas
  passaram em 375 e 1280 px nos dois temas, incluindo teclado e modo discreto.
  O primeiro deploy dessa versão foi publicado manualmente após o merge.
- O #89 (`8463cb5`) colocou os filtros de banco, tipo e conferência de
  Faturas na URL. A soma por competência considera uma vez as despesas com
  múltiplas provas. Os diálogos informam o impacto real da exclusão e a
  contagem única do histórico completo.
- #87 e #88 detalharam Dias de fôlego com links para as evidências, ligaram
  a revisão ao documento em Faturas e acrescentaram a comparação local
  PDF/OFX ao piloto do Bradesco.
- O **#78** (`47dc511`) levou à `main` os logos dos sete bancos, a detecção
  de assinaturas anuais e a medição de contraste e daltonismo dos gráficos.
- A revisão de 30/11 confere fontes por conta nos comparativos financeiros
  e amplia os textos da linha do tempo. Ver o topo de
  [ESTADO-ATUAL.md](./ESTADO-ATUAL.md).
- **Neon (produção, branch `production`):** migrações 0001–**0019** aplicadas. A
  0014 (PIX/boleto que cita o emissor do cartão quita a fatura) foi aplicada em
  03/11, em transação única, com 6 → 10 quitações. O branch de teste
  `teste-0014-vinculo-pix-emissor` segue no Neon até o dono mandar apagar.
- A 0015 cria a relação N:N entre documentos e transações. Foi ensaiada numa
  branch derivada de produção e aplicada em 08/11, em transação única: 644
  transações, 644 relações primárias, nenhuma relação ausente ou entre usuários
  diferentes. Ela preserva a transação ao excluir uma prova quando há outra.
- A 0016 (identidade de documentos por datas civis) foi aplicada em 01/12.
  A Data API está com o cache de esquema atualizado. Ver
  [ADR-0031](./adr/0031-importacao-usa-datas-civis.md).
- As migrações 0017 e 0018 habilitaram a revisão do histórico pelo PDF
  original e a guarda de sobreposição do piloto OFX. Ver
  [ADR-0032](./adr/0032-revisao-conservadora-de-documentos.md) e
  [ADR-0033](./adr/0033-piloto-de-extratos-ofx.md).
- Entregue nesta rodada: #63 "Sem atípicos" nos Relatórios (só no donut) · #64
  Mercado Pago: o pagamento da fatura anterior vem positivo no bloco
  "Movimentações na fatura" · #65 meses recolhíveis em Faturas · #66 calendário
  prevê o valor reajustado · #67 extrato do Bradesco sem "Movimentação entre" ·
  #68 janela dos relatórios por documento + saldo do Bradesco sem "COD. LANC. 0" ·
  #69 migração 0014.
- #71: leitura interativa do fluxo do período, comparação mensal do Painel só
  entre meses com as mesmas fontes e categorias com estorno líquido no donut.
- **A "linha suspeita"** (a conferência que diverge aponta a linha que explica a
  diferença) e a correção de contraste dos selos de banco entraram no #70.
- #74: Trusted Types obrigatório na CSP, com política limitada aos workers do
  pdf.js e medição do motor de PDF sob a política real.
- #76: escolha direta de competência sem setas redundantes, leitura "Onde você
  gastou", fontes locais, revisão dos cálculos do painel e integridade N:N entre
  documentos e transações.

## Validação na conta real

- O extrato original do Bradesco de outubro/2026 foi revisado em produção
  pela aba Importar. O saldo final voltou ao histórico e as 15 transações
  do documento foram preservadas.
- O PDF do Mercado Pago de setembro fechou sem diferença. Os R$ 1.688,55
  de setembro e outubro estão vinculados como quitações das duas faturas.
- A conferência local comparou "Sobrou"/"Faltou" ao Resultado em 12 recortes.
  As duas faturas Nubank divergentes foram reprocessadas em 03/12. Em ambas,
  as compras extraídas fecham com o subtotal declarado no PDF, e o total a
  pagar diverge desse subtotal em um centavo. Um caso tem diferença positiva
  e o outro, negativa. A prévia explica os dois valores e mantém o bloqueio.
  Os testes reproduzem a diferença com valores fictícios.
- Em produção, uma conta de teste recebeu o código de confirmação, entrou
  com e-mail e senha, manteve a sessão ao recarregar e saiu.
- Em 03/12, outra conta de teste recebeu o código de confirmação e o
  link de recuperação. O link abriu a tela do app, a senha mudou, o token
  saiu da URL e o login com a nova senha funcionou.
- Depois do #94, o login com e-mail e senha foi validado em produção no
  Chromium. A aba autenticada manteve a sessão ao recarregar. Uma nova aba e
  a reabertura do navegador no mesmo perfil pediram login. Na recuperação,
  redefinir a senha voltou ao formulário e a senha nova funcionou.
- O login com Google foi validado em produção. A mesma aba voltou ao
  Painel e manteve a sessão na recarga. Outra aba pediu login e, após sair
  pelo menu, a recarga continuou no formulário. Ver o
  [registro da validação](validacoes/2026-12-03-login-google-producao.md).

## Entrega de 05/12/2026

O PR #106 entrou na `main` no commit `dec1157`. A Vercel confirmou esse
commit em `capital-financeiro.vercel.app`. No Neon, as migrações 0020 e 0021
foram aplicadas em uma transação, preservando as 684 transações e as
11 quitações existentes. O cache da Data API foi atualizado com a mesma
configuração.

- Relatórios abre a variação do Gasto real em centavos por categoria quando as
  duas janelas são comparáveis. Os dois lados usam o mesmo critério de gastos
  atípicos e mostram as transações e os comprovantes.
- Minha situação financeira mostra Resultado por competência e movimentação por
  conta na mesma seleção mensal. O caixa segue a data do extrato.
- Faturas e Lançamentos guardam favoritos no perfil local. A URL recebe os
  filtros ao abrir um favorito de período fixo ou atual.
- O resumo anual em Relatórios distingue ausência, cobertura parcial e meses
  documentados sem movimentação. O ano selecionado fica na URL.

- No fechamento, a revisão de vínculos mostra as opções comprovadas e o
  efeito no Resultado. Desfazer ou perder uma prova atualiza o vínculo.
- A revisão de estornos mostra cobrado, devolvido e líquido. As datas e
  competências registradas continuam sustentando os Relatórios.
- A prévia de regras preserva correções manuais e exige nova confirmação
  quando a versão do histórico muda.

- No [PR #108](https://github.com/cielioqueiroz/controle-financeiro/pull/108),
  publicado no commit `fd45a67`, os cartões dos bancos passaram a mostrar as
  contas a partir da primeira competência documentada. A grade mantém os
  meses anteriores para explicar o histórico. A mesma entrega acrescentou
  o ensaio PDF/OFX local do Banco do Brasil.

## Fila de trabalho

- A busca de 05/12/2026 nas pastas locais de extratos de junho a outubro não
  encontrou OFX ou QFX. Ampliar o piloto OFX quando houver pares reais
  PDF/OFX anonimizados da mesma conta e período. A prova inicial de equivalência OFX/PDF usa um
  par sintético e cobre as duas ordens de importação. O comando local
  `npm run --silent conferir:ofx` compara um PDF e um OFX sem gravar arquivos
  nem enviar dados bancários. A opção `--ensaio-bb` compara o mesmo recorte
  para o Banco do Brasil. A prova usa OFX sintético e o PDF anonimizado da
  suíte. O suporte no aplicativo depende do par real.

## Rotina de verificação

- `npm run verificar` (da RAIZ, ~6 a 10 min, em segundo plano) antes de dizer
  "pronto". `npm test` sozinho NÃO checa tipos.
- Mexeu em layout ou marcação: dev server + `medir-overflow.py` e `medir:a11y` em
  1280 e 375px (o CI não roda esses dois); rode um depois do outro, não junto com
  o `verificar` (disputam CPU). Use a folha de provas `/demo.html`. Para medir
  só as telas alteradas, passe a URL antes de `--jornadas <prefixo>`. Por
  exemplo, `--jornadas faturas-contas` seleciona a jornada nos dois temas.
  Use `--listar-jornadas` para descobrir os nomes. Sem filtro, ambos os
  medidores continuam rodando todas as jornadas.
- Mexeu no nome de um botão: `grep` em `scripts/` e `npm run build:login &&
  npm run medir:login`. Mexeu em cor ou em `domain/banks.ts`: `python
  scripts/medir-contraste.py` e `npm run medir:daltonismo`.
- Defeito de leitura de PDF: `npx tsx scripts/_prova-mp.ts <pdfs>` (pipeline real
  e conferência) e `scripts/_dump-mp.ts` (as linhas). São locais, ignorados pelo
  git. Os PDFs reais ficam fora do repositório.
- `node_modules` segue o lockfile da branch: ao trocar de branch, `npm install` da
  raiz. NÃO use `npm ci` (trava em EPERM com dev server aberto).
- O Bash desta máquina não alcança o GitHub: `git push` e `gh` pelo PowerShell.

## Lições desta rodada

- **O PDF do mesmo banco muda de um mês para o outro.** O Bradesco de outubro veio
  sem "Movimentação entre" e sem "COD. LANC. 0"; o Mercado Pago ganhou o bloco
  "Movimentações na fatura". Parser que depende de UMA frase do cabeçalho precisa
  de plano B pelos dados do próprio documento.
- **"Confere" não prova que o documento entrou completo.** O extrato do Bradesco
  foi salvo sem período e sem saldo, com a conferência fechando.
- **Migração de regra do banco:** `create or replace` com o corpo INTEIRO da
  versão anterior; ensaio em branch descartável do Neon; aplicar na produção em
  UMA transação, com autorização explícita; contar antes e depois.
- Mutação que sobrevive costuma ser defeito do TESTE (caso sem candidata, linha de
  R$ 0,00), não do código.
