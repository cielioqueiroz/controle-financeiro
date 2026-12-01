import { expect, it } from 'vitest'
import { impactoDeApagarDocumento } from './provas-documentos'

it('conta apenas as transações comprovadas pelo documento excluído', () => {
  expect(impactoDeApagarDocumento([
    { document_id: 'alvo' },
    { document_id: 'alvo', document_ids: ['alvo', 'outro'] },
    { document_id: 'outro', document_ids: ['outro', 'alvo'] },
    { document_id: 'outro' },
  ], 'alvo')).toEqual({ apagadas: 1, mantidas: 2 })
})

it('permite apagar uma prova sem remover transações', () => {
  expect(impactoDeApagarDocumento([{ document_id: 'alvo', document_ids: ['alvo', 'outro'] }], 'alvo'))
    .toEqual({ apagadas: 0, mantidas: 1 })
})
