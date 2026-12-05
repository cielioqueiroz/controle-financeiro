import { useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Dropzone } from '../ui/Dropzone'
import { FalhaImportacao } from '../ui/FalhaImportacao'
import { ResumoDaImportacao } from '../ui/ResumoDaImportacao'
import { ResultadoImport } from '../ui/ResultadoImport'
import { RevisaoImportacao } from '../ui/RevisaoImportacao'
import { prepararRevisaoDocumento } from '../aplicacao/comandos/importacao'
import { lerDocumentoPdf } from '../domain/pdf/ler-documento'
import { useImportacao } from '../dados/ImportacaoProvider'
import { enderecoDoFechamento, lerAlvoDaCobertura, voltarParaCobertura, type AlvoDaCobertura } from '../dados/alvo-da-cobertura'
import { rotuloPeriodo } from '../dados/periodo'
import { temaDoBanco } from '../domain/banks'
import { useT } from '../i18n/IdiomaProvider'

/** Importar um PDF: soltar o arquivo e conferir a prévia antes de salvar.
 *
 *  O estado da importação NÃO mora aqui, e sim no `ImportacaoProvider`, que
 *  fica acima das rotas: ele sobrevive à navegação (sair para o Painel e
 *  voltar não pode perder um PDF já lido esperando confirmação). Esta
 *  página é a superfície, não a dona. */
export function Importacao() {
  const [params] = useSearchParams()
  const selecionado = params.get('revisar')
  const alvo = lerAlvoDaCobertura(params)
  const { t } = useT()
  const competencia = params.get('competencia')
  const voltaAoFechamento = params.get('fechamento') === '1' && competencia && /^\d{4}-(0[1-9]|1[0-2])$/.test(competencia)
    ? enderecoDoFechamento(competencia) : null
  const retorno = voltaAoFechamento ?? (alvo ? voltarParaCobertura(alvo) : null)
  return (
    <>
      {alvo && retorno
        ? <OrientacaoDaCobertura alvo={alvo} revisao={selecionado !== null} retorno={retorno} />
        : voltaAoFechamento && (
          <div className="mx-auto mt-6 max-w-2xl">
            <Link to={voltaAoFechamento} className="acao-painel">{t('fechamento.voltar')}</Link>
          </div>
        )}
      {selecionado === null ? <ImportacaoNormal retorno={retorno} />
        : <RevisaoDoHistorico key={selecionado} selecionado={selecionado} retorno={retorno} />}
    </>
  )
}

function OrientacaoDaCobertura({ alvo, revisao, retorno }: { alvo: AlvoDaCobertura; revisao: boolean; retorno: string }) {
  const { t } = useT()
  const banco = temaDoBanco(alvo.banco).nome
  const conta = alvo.conta === null ? t('cobertura.contaDesconhecida') : t('cobertura.conta', { n: alvo.conta })
  const competencia = rotuloPeriodo('mes', new Date(`${alvo.competencia}-01T12:00:00`))

  return (
    <section className="cartao mx-auto mt-6 flex max-w-2xl flex-wrap items-center justify-between gap-3 p-4" data-prova="alvo-cobertura">
      <div>
        <h2 className="font-display text-lg text-tinta">
          {t(revisao ? 'bancos.revisarPeriodo' : alvo.tipo === 'fatura' ? 'bancos.importarFaturaFaltante' : 'bancos.importarExtratoFaltante')}
        </h2>
        <p className="mt-1 text-sm text-tinta-fraca">
          {banco} · {conta}{!revisao && <> · <time dateTime={alvo.competencia}>{competencia}</time></>}
        </p>
      </div>
      <Link to={retorno} className="acao-painel">{t(retorno.endsWith('#fechamento-do-mes') ? 'fechamento.voltar' : 'bancos.voltarCobertura')}</Link>
    </section>
  )
}

function RevisaoDoHistorico({ selecionado, retorno }: { selecionado: string; retorno: string | null }) {
  const { t } = useT()
  const { logado, avisarRevisaoSalva, regras, salvando } = useImportacao()
  const navigate = useNavigate()
  const valido = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(selecionado)
  const documento = selecionado.toLowerCase()
  return (
    <div className="mx-auto mt-6 max-w-4xl space-y-4">
      {!retorno && <Link to={valido ? `/faturas?documento=${documento}` : '/faturas'} className="acao-painel">
        {t('revisao.voltarHistorico')}
      </Link>}
      {logado && valido ? (
        <RevisaoImportacao aoRevisar={() => {
          avisarRevisaoSalva()
          if (retorno) navigate(retorno, { replace: true })
        }} desabilitada={salvando}
          prepararArquivo={async (arquivo) => {
            const { kind, result, bytes } = await lerDocumentoPdf(arquivo)
            return prepararRevisaoDocumento(result, kind, bytes, arquivo.name, regras, documento)
          }} />
      ) : (
        <p role="status" className="cartao p-5 text-sm text-tinta-fraca">{t('revisao.selecaoIndisponivel')}</p>
      )}
    </div>
  )
}

function ImportacaoNormal({ retorno }: { retorno: string | null }) {
  const {
    estado,
    regras,
    logado,
    salvando,
    recemSalvo,
    avisarRevisaoSalva,
    progresso,
    importar,
    salvar,
    limpar,
    descartarFalha,
    cancelarFila,
    consumirRecemSalvo,
    resumoDaImportacao,
  } = useImportacao()
  const { t } = useT()
  const navigate = useNavigate()

  // Gravou: leva ao Painel, que é onde o dado recém-importado aparece.
  // Quem navega é esta página, não o App: o App cria o BrowserRouter, então
  // está FORA dele e não pode usar useNavigate.
  //
  // O flag é consumido junto com a navegação. Sem isso, voltar depois a
  // /importar para trazer outro extrato remontaria este efeito com o flag
  // ainda ligado e chutaria a pessoa para o Painel de novo.
  useEffect(() => {
    if (!recemSalvo) return
    consumirRecemSalvo()
    navigate(retorno ?? '/', { replace: true })
  }, [recemSalvo, navigate, consumirRecemSalvo, retorno])

  if (estado.fase === 'falhou') {
    const restantes = progresso ? progresso.total - progresso.atual : 0
    return (
      <div className="mx-auto mt-6 max-w-2xl">
        <FalhaImportacao falha={estado.falha} restantes={restantes} onTentarOutro={descartarFalha} onCancelarFila={cancelarFila} />
      </div>
    )
  }

  if (estado.fase === 'pronto') {
    return (
      <div className="mx-auto mt-6 max-w-4xl">
        <ResultadoImport
          kind={estado.kind}
          result={estado.result}
          regras={regras}
          podeSalvar={logado}
          salvando={salvando}
          onSalvar={salvar}
          onLimpar={limpar}
          progresso={progresso}
          onCancelarFila={cancelarFila}
          revisao={logado && !estado.result.formato && (
            <RevisaoImportacao
              desabilitada={salvando}
              preparar={() => prepararRevisaoDocumento(estado.result, estado.kind, estado.bytes, estado.nome, regras)}
              aoRevisar={() => {
                avisarRevisaoSalva()
                if (retorno) navigate(retorno, { replace: true })
              }}
            />
          )}
        />
      </div>
    )
  }

  return (
    <div className="mx-auto mt-6 max-w-2xl">
      {estado.fase === 'vazio' && resumoDaImportacao && <ResumoDaImportacao itens={resumoDaImportacao} focar />}
      <Dropzone onArquivos={importar} ocupado={estado.fase === 'lendo'} />
      {/* Enquanto lê o 3º de 5, a pessoa precisa saber que ainda há fila —
          senão a espera parece travamento. */}
      {progresso && estado.fase === 'lendo' && (
        <p className="tabular mt-4 text-center text-xs text-tinta-tenue">
          {t('fila.progresso', { n: progresso.atual, total: progresso.total })}
        </p>
      )}
    </div>
  )
}
