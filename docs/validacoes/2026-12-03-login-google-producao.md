# Login com Google em produção

Em 03/12/2026, o [Capital Financeiro](https://capital-financeiro.vercel.app)
estava no commit [d99eeb7](https://github.com/cielioqueiroz/controle-financeiro/commit/d99eeb75395158a620b6ef07920606316bbd5252).
O titular concluiu a autenticação do Google na aba de teste.

| Etapa | Resultado |
|---|---|
| Retorno do Google | O Painel abriu na mesma aba e o parâmetro `retornoGoogle` saiu da URL. |
| Recarregar a aba autenticada | O Painel permaneceu aberto. |
| Abrir outra aba no mesmo navegador | O formulário de login apareceu. |
| Sair pelo menu da conta e recarregar | A aba voltou ao formulário e permaneceu nele após a recarga. |

A reabertura do Chromium no mesmo perfil foi validada em produção com
uma conta de e-mail e senha no ensaio do [PR #94](https://github.com/cielioqueiroz/controle-financeiro/pull/94).
O [ADR-0034](../adr/0034-login-vale-na-aba-autenticada.md) descreve a regra
compartilhada pelos dois modos de autenticação.
