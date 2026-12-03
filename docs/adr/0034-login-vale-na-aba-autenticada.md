# 0034 — O login vale na aba autenticada

O app restaurava qualquer sessão ativa no Neon ao montar. O login por senha
também usava o comportamento de lembrar do SDK. Com isso, abrir o navegador
novamente podia abrir o Painel direto, inclusive com uma sessão antiga.

O login e o cadastro por e-mail passam `rememberMe: false` ao Neon Auth.
Depois de confirmar a sessão, o app registra uma marca sem credenciais no
`sessionStorage` da aba. A recarga na mesma aba pode consultar a sessão
remota. Uma nova navegação pede login mesmo se o navegador restaurar o
armazenamento de uma aba ou mantiver um cookie antigo.

O login Google usa um parâmetro de retorno vinculado à tentativa na própria
aba. A sessão só é aceita depois da consulta ao Neon. Sair da conta, perder
a sessão ou encerrar a recuperação retira a autorização da aba. A saída
continua sendo comunicada às outras abas.

Cookies e armazenamento podem ser restaurados pelo navegador. O app usa
também o tipo de navegação e evita depender de eventos de fechamento para
revogar a sessão. O medidor de login fecha e reabre um perfil Chromium com
um cookie persistente de controle e um Auth local que ainda oferece sessão.

Referência de navegador. [Cookies de sessão e restauração](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie).
