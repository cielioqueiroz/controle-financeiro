# 💰 Capital Financeiro

**Importe a fatura ou o extrato do banco e veja para onde o seu dinheiro foi.**

O Capital Financeiro é um app retrospectivo de finanças pessoais. Ele lê o
documento no navegador, confere os valores declarados pelo banco e organiza
as transações do histórico. O arquivo original fica no seu aparelho.

<p align="center">
  <a href="https://capital-financeiro.vercel.app"><strong>Abrir o app</strong></a> ·
  <a href="#em-imagens">Ver as telas</a> ·
  <a href="#documentos-compatíveis">Documentos compatíveis</a> ·
  <a href="#como-rodar">Rodar localmente</a>
</p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-1b5e8f">
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-1b5e8f">
  <img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-1b5e8f">
  <img alt="Neon com Postgres e RLS" src="https://img.shields.io/badge/Neon-Postgres%20%2B%20RLS-1b5e8f">
</p>

## Em imagens

Todas as capturas usam dados fictícios da [folha de provas](frontend/demo.html),
que monta os mesmos componentes da interface.

### Bancos e contas por competência

No histórico de **Faturas**, abra um banco para ver as contas, os documentos
e as lacunas de cobertura. Quando o período declarado permite identificar os
  dias faltantes, o cartão mostra as datas e o atalho para importar outro
  extrato. Registros com datas indisponíveis podem levar à revisão pelo PDF.
Cada saldo vem com a data de fechamento e o atalho
para o extrato que o sustenta. A competência e os filtros do histórico
ficam na URL. A mesma visão aparece no Painel mensal e nos Relatórios.

![Cartões por banco no histórico, com duas contas correntes do Bradesco, saldos datados e cobertura parcial](docs/img/print-bancos-contas.png)

<details>
  <summary>Ver os cartões no celular em tema escuro</summary>

  <p align="center">
    <img src="docs/img/print-bancos-mobile.png" width="325" alt="Cartão do Bradesco aberto no celular, com contas, datas de saldo e links aos documentos">
  </p>
</details>

### Fechamento do mês

Em **Faturas**, escolha a competência para ver o que precisa de atenção por
banco e conta. Cada pendência abre a ação correspondente, como importar o
extrato, revisar o PDF original ou conferir a diferença de saldo entre dois
extratos. O Painel leva ao fechamento da competência selecionada quando há
pendências.

![Fechamento do mês com diferença de saldo, dias sem cobertura e atalhos por conta](docs/img/print-fechamento-mensal.png)

### Gráficos do Painel

As saídas por dia abrem o recorte daquele dia. Em **Ver dados**, também dá
para escolher a data pela lista de valores. No fluxo financeiro, os controles de
destaque ficam ao lado dos valores da competência em leitura.

<details>
  <summary>Ver os gráficos no desktop e no celular</summary>

  ![Categorias, saídas por dia e fluxo financeiro no tema escuro](docs/img/print-graficos.png)

  <p align="center">
    <img src="docs/img/print-grafico-diario-mobile.png" width="300" alt="Gráfico de saídas por dia com a lista de datas e valores aberta no celular">
  </p>
</details>

### Do Resultado ao documento

Em **Relatórios**, escolha uma janela de 3, 6 ou 12 meses. A composição de um
indicador abre as transações agrupadas por documento. No gráfico **Para onde
foram as entradas**, os itens **Sobrou** e **Faltou** levam à composição do
Resultado do mesmo período. Em **O que mudou nos gastos**, cada categoria
abre os dois recortes quando há cobertura comparável. O **Resumo anual** mostra
os meses documentados e seus comprovantes.

![Composição do Resultado em Relatórios, com um documento aberto e o atalho para consultá-lo](docs/img/print-relatorios-evidencias.png)

### Resultado e caixa no mesmo mês

Em **Minha situação financeira**, escolha uma competência para comparar
o Resultado com a movimentação semanal em conta. Cada coluna abre os
documentos que sustentam seus valores.

![Resultado por competência ao lado de entradas e saídas semanais de uma conta fictícia](docs/img/print-resultado-e-caixa.png)

## O que você pode fazer

| Onde | O que ver |
| --- | --- |
| **Importação** | Prévia com conferência, indicação de linha suspeita em caso de divergência e revisão de importações antigas pelo PDF original. Ao importar em lote, veja o resultado e os documentos disponíveis por arquivo. |
| **Painel** | O modo Essencial destaca Entradas, Gasto real e Resultado. O modo Completo abre gráficos, rankings e contas. A escolha fica neste aparelho por perfil. |
| **Lançamentos e Categorias** | Busca e filtro por categoria nas três vistas do histórico. A vista e os filtros ficam no link. Os favoritos guardam os filtros no perfil deste aparelho. Cada transação dá acesso aos documentos que a comprovam. As correções ensinam as próximas importações. Uma regra nova pode ser conferida em prévia antes de aplicar ao histórico. |
| **Faturas** | Histórico de faturas e extratos, cobertura por competência, conferência, origem dos valores e filtros favoritos. Cada documento abre os lançamentos que comprova. O fechamento abre a revisão de transferências, quitações e estornos com os comprovantes. A exclusão identifica quais transações têm outro comprovante. |
| **Recorrências** | Cobranças recorrentes, alertas de mudança de valor, próximas parcelas e calendário do mês seguinte. |
| **Minha situação financeira** | Resultado por competência ao lado da movimentação semanal por conta, com comprovantes em ambas as leituras. Inclui saldos datados, conferência de saldos entre extratos e dias de fôlego quando há cobertura. |
| **Relatórios** | Evolução mensal, taxa de economia, fluxo das entradas às categorias e acesso aos documentos de origem. |

Os comparativos mensais exigem contas, tipos de documento e cobertura
equivalentes. O app identifica os meses com dados ausentes. A interface tem
tema claro, tema escuro, modo discreto e traduções em português, inglês e
espanhol. O Painel também exporta um relatório em PDF.

## Documentos compatíveis

O PDF precisa conter texto selecionável e corresponder a um layout reconhecido.

| Banco | PDF | OFX |
| --- | --- | --- |
| Nubank | Fatura de cartão e extrato | — |
| Bradesco | Fatura de cartão e extrato | Piloto para conta corrente em reais |
| Banco do Brasil | Extratos nos layouts 2023 e A | — |
| Sicredi | Extrato | — |
| Sicoob | Extrato | — |
| Mercado Pago | Fatura de cartão e extrato | — |
| Caixa | Extrato GovConta | — |

O piloto compara transações de extratos sobrepostos. Quando PDF e OFX
comprovam as mesmas transações, cada documento fica disponível no histórico e
os valores entram uma vez nos cálculos. O utilitário local `conferir:ofx`
compara documentos da mesma conta e período. A opção `--ensaio-bb` permite
avaliar um par do Banco do Brasil localmente. [Detalhes do piloto](docs/adr/0033-piloto-de-extratos-ofx.md)

## Como funciona

```mermaid
flowchart LR
    A["PDF ou OFX"] --> B["Leitura no navegador"]
    B --> C["Prévia e conferência"]
    C -->|"confere ou sem gabarito, identificado"| D["Importação atômica"]
    C -->|"diverge"| E["Gravação bloqueada"]
    D --> F[("Neon Postgres com RLS")]
    F --> G["Painel, histórico e Relatórios"]
```

1. **Cada valor tem procedência.** Quando o documento declara valores para
   conferência, o app compara o lido com o gabarito ao centavo. A conferência
   é parcial quando só há como verificar as entradas ou só as saídas.
2. **O mês segue a competência.** Na fatura, vale o vencimento. No extrato,
   vale o mês em que o período termina. Dia e semana seguem a data da transação.
3. **Gasto real desconta os vínculos.** Quitações de fatura e transferências
   identificadas entre contas próprias ficam fora do gasto real.
4. **Uma transação pode ter várias provas.** Os cálculos usam a transação uma
   vez. Ao excluir um documento, o histórico preserva a transação quando
   outra prova existe. [Relação entre documento e transação](docs/adr/0026-documento-e-transacao-tem-relacao-muitos-para-muitos.md)
5. **As parcelas futuras são projeções.** O cálculo usa o histórico importado
   e é atualizado conforme novas faturas entram.

## Arquitetura e privacidade

Monorepo npm com **React 19, TypeScript, Vite 8 e Tailwind CSS v4**. O
`frontend/` concentra as telas, as regras de domínio e o adaptador da Data
API do Neon. `backend/db/migrations/` versiona o esquema SQL. `scripts/`
reúne os medidores, os geradores de capturas e as ferramentas de diagnóstico.

- **`frontend/src/domain/`** contém regras puras de dinheiro, leitura de
  documentos, categorização, vínculos e cálculos.
- **`frontend/src/aplicacao/`** concentra as consultas e comandos usados pelas
  telas. **`frontend/src/persist/`** adapta essas operações à Data API.
- **`frontend/src/dados/`, `paginas/` e `ui/`** cuidam dos filtros da URL, do
  recorte e da apresentação. A interface usa Instrument Sans, IBM Plex Mono
  para os valores e gráficos em SVG próprio.

Os arquivos originais ficam no seu aparelho. O Neon recebe os dados extraídos
e os registros necessários para consultar documentos, transações e
conferências. O login usa Neon Auth, e as oito tabelas têm políticas RLS.
Categorias globais ficam disponíveis para leitura. A Vercel aplica a CSP
definida em `vercel.json`, com origens explícitas para o Neon e Trusted Types.

[Regras do repositório](AGENTS.md) · [Glossário do domínio](CONTEXT.md) ·
[Decisões de arquitetura](docs/adr/)

## Como rodar

Use Node.js 24, a versão do ambiente de CI, e npm. Rode na raiz do repositório.

```bash
npm install
npm run dev
```

Abra o endereço informado pelo Vite. Em `/demo.html`, a folha de provas
mostra as telas com dados fictícios. Sem as variáveis do Neon, o app também
pode ler documentos e mostrar a prévia no modo **importa e vê**, sem gravar
o histórico.

Use um `.env.local` na raiz para habilitar login e persistência com seu
projeto Neon. Siga as instruções de configuração do Auth, da Data API e das
migrações. [Configuração do Neon](docs/SETUP-NEON.md)

## Verificação e capturas

Os medidores usam `uv` e Chromium. Instale o navegador uma vez e rode a
verificação na raiz do repositório.

```bash
uv run --with playwright python -m playwright install chromium
npm run verificar
```

`npm run verificar` executa checagem de tipos, testes, lint, verificação de
caminhos, build e medição de CSP. O GitHub Actions também roda os medidores
de abertura de PDF e login com serviços simulados. [Workflow no GitHub](https://github.com/cielioqueiroz/controle-financeiro/actions/workflows/verificar.yml)

Com o servidor local no ar, gere as imagens com o comando abaixo.

```bash
uv run --with playwright python scripts/gerar-prints.py http://localhost:5173
```

Use a porta que o Vite informou. Para gerar apenas uma captura, acrescente
o nome do PNG ao comando. Os medidores de largura e acessibilidade usam
as mesmas jornadas a 375 e 1280 px.
[Rotina de verificação](docs/RETOMADA.md#rotina-de-verificação) ·
[Validação dos serviços reais](docs/VALIDACAO-MANUAL.md)

O retorno do login com Google já foi validado em produção.
[Registro da validação](docs/validacoes/2026-12-03-login-google-producao.md)

## Próximos passos

- Ampliar a cobertura dos leitores com pares reais PDF/OFX anonimizados
  da mesma conta e período.

[Estado do projeto](docs/ESTADO-ATUAL.md) · [Roteiro para retomar](docs/RETOMADA.md)

## Autor

**Cielio Queiroz** · [portfólio](https://cielio-portfolio.vercel.app/)

## Licença

Projeto de uso livre para fins pessoais e de estudo.
