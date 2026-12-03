# Google OAuth próprio

Preparado em 18/10/2026 para configurar credenciais próprias. A auditoria
de 08/09 registrou credenciais compartilhadas. Confira o provider no console
antes de usar esse registro para decidir uma mudança de configuração.

## O contrato do app

`frontend/src/ui/acesso/Auth.tsx` inicia o login no Neon Auth com
`prepararRetornoGoogle()`. A função vincula o parâmetro `retornoGoogle`
a uma tentativa na mesma aba. Depois da volta, o app consome a tentativa,
remove o parâmetro da URL e confirma a sessão no Neon antes de abrir o Painel.
`frontend/src/lib/neon.ts` configura o cliente com `VITE_NEON_AUTH_URL`.

Existem dois retornos distintos:

| Campo | Valor a conferir |
|---|---|
| `callbackURL` do app | Raiz de `https://capital-financeiro.vercel.app` com `?retornoGoogle=…` na tentativa |
| Redirect URI autorizado no Google | Callback do Auth da branch, copiado do diálogo do provider no Neon |

O segredo fica no provider hospedado, nunca em `VITE_*`, código, captura de tela
ou documento versionado. O app não precisa de uma nova variável de ambiente
para Client Secret.

## Procedimento a executar com o titular

1. Selecionar projeto e branch corretos no Neon e registrar a identificação do
   ambiente. Abrir o Google em **Settings → Auth → OAuth providers**; copiar o
   callback exato do diálogo. O formato documentado é a URL base do Auth da
   branch seguida de `/callback/google`; preservar o caminho e evitar barra
   duplicada. A página inicial do app não é esse callback.
2. No Google Cloud, selecionar o projeto do titular e criar um cliente OAuth do
   tipo **Web application**. Registrar em **Authorized redirect URIs** o valor
   copiado. O Google exige correspondência exata, inclusive esquema e barra
   final. [Contrato do Google](https://developers.google.com/identity/protocols/oauth2/web-server).
3. Preparar nome Capital Financeiro, suporte e contato em **Google Auth Platform
   → Branding**. Conferir público em **Audience** e usuários de teste enquanto
   o app estiver em teste. [Identidade do consentimento](https://developers.google.com/identity/openid-connect/openid-connect).
4. Conferir a origem de produção na lista de domínios confiáveis do Auth.
   Guardar Client ID e Secret no provider selecionado. Ensaiar primeiro com
   branch e conta de teste; só aplicar a produção em uma mudança explicitamente
   autorizada. [Procedimento do Neon](https://neon.com/docs/auth/guides/setup-oauth),
   [domínios confiáveis](https://neon.com/docs/auth/guides/configure-domains).

As instruções do Neon consultadas em 18/10/2026 confirmam que Google oferece
credenciais compartilhadas para desenvolvimento e recomendam próprias em
produção. A interface do provider deve ser conferida novamente no momento da
execução.

## Evidência de aceite

O [registro de 03/12/2026](validacoes/2026-12-03-login-google-producao.md) confirma o funcionamento do
login no ambiente publicado. A configuração de credenciais próprias e a
identidade visual do consentimento têm verificação separada.

- Abrir o site em navegador normal, em janela anônima, e escolher Google.
- Conferir identidade e permissões apresentadas; autorizar com a conta de teste.
- Confirmar que o retorno na mesma aba abre o Painel e que `retornoGoogle`
  sai da URL. Recarregar e conferir a mesma conta.
- Abrir uma nova aba, depois fechar e reabrir o navegador com o mesmo perfil.
  Nos dois casos, o app deve pedir login. Entrar, sair pelo menu e conferir
  que uma recarga continua no formulário de login.
- Registrar ambiente, data, resultado e identidade visual observada em
  `docs/validacoes/`, sem códigos, tokens ou segredos. Não presumir que apenas
  cadastrar credenciais garante o nome exibido pelo Google.

`INVALID_CALLBACKURL` aponta para a origem de retorno permitida pelo Auth;
`redirect_uri_mismatch` pede conferir o callback registrado no Google. A troca
de provider é configuração externa e permanece pendente até este ensaio.
