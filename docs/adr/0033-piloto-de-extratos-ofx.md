# Piloto de extratos OFX do Bradesco

Data 2026-12-01

O leitor roda no navegador e aceita um extrato de conta corrente em reais por
arquivo. A versão inicial exige identificação explícita do Bradesco, da
agência e do número da conta com dígito. Aceita OFX SGML 1.x e XML 2.x dentro
do subconjunto testado. Arquivos com correções retroativas, outros tipos de
conta ou campos sem suporte são recusados.

Os centavos seguem a convenção do projeto. O dia de cada transação é o dia
escrito em DTPOSTED, e DTEND é exclusivo. O intervalo de busca do OFX não
comprova cobertura contínua para Dias de fôlego. Quando o OFX declara somente
o saldo final, a prévia permanece sem gabarito para conferir os fluxos.

A migração 0018 marca o formato dentro da conferência. No mesmo bloqueio que
grava o documento, verifica a equivalência dos registros no intervalo em
comum entre extratos. Se a conta, as datas, a descrição normalizada ou a
multiplicidade não permitem comprovar o reaproveitamento, a gravação avisa
sobre a sobreposição. Quando a equivalência é comprovada, as relações dos
documentos usam as mesmas transações. A guarda vale nas duas ordens de
importação e também para PDFs enviados por abas anteriores.

A prova usa um par OFX/PDF sintético e a
[especificação OFX Banking 2.3](https://financialdataexchange.org/wp-content/uploads/2025/12/OFX-Banking-Specification-v2.3.pdf).
O [simulador do Bradesco](https://www.institucional.bradesco.com.br/simulador_bradesco_net_empresa/conteudo/perfil_corporate/extrato/exportar_extrato_arquivo.asp)
confirma a opção de exportação OFX. Uma amostra bancária real anonimizada
continua necessária para confirmar outras variantes de exportação.

Para confrontar dois extratos autorizados no computador, use o PDF e o OFX
da mesma conta e do mesmo período.

```powershell
npm run --silent conferir:ofx -- "<extrato.pdf>" "<extrato.ofx>"
```

O comando usa os leitores do aplicativo e compara a quantidade de
ocorrências de cada transação pela chave de deduplicação. A comparação
exige um PDF com período declarado e conferência pelos totais de entradas
e saídas ou pelos saldos declarados. A saída informa o resultado, o tipo
de recorte, as contagens e a conferência do saldo final. O saldo só pode
ser conferido quando os dois extratos o informam para a mesma data de
fechamento. A saída omite os valores bancários. `--silent` evita que o npm
ecoe os caminhos dos arquivos. A leitura é local e dispensa conta no aplicativo.

O código de saída zero confirma a equivalência das transações no período
integral. Saldos finais comparáveis e divergentes ou uma equivalência
limitada à sobreposição produzem código de saída um. Um saldo sem gabarito
fica identificado na saída. Mantenha os extratos reais fora do Git e use
apenas dados anonimizados em testes versionados.

## Ensaio local do Banco do Brasil

Para comparar um extrato PDF e um OFX da mesma conta e do mesmo período:

```powershell
npm run --silent conferir:ofx -- --ensaio-bb "<extrato.pdf>" "<extrato.ofx>"
```

O ensaio usa o código 001, conforme a
[lista do Banco Central](https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.pdf).
O perfil experimental usa agência e conta com dígito numérico explícito. A
prova automatizada gera um OFX sintético a partir da leitura do extrato BB
anonimizado que já está nos testes. Ela cobre conta, transações, período e
saldo final. Para habilitar a importação no aplicativo, ainda é necessário
confrontar um OFX exportado pelo banco com o PDF correspondente e verificar
o reaproveitamento das transações nas duas ordens de importação.
