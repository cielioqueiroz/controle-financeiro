-- Exercita a revisão com dados sintéticos e reverte todas as escritas.
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000017"}', true);

do $$
declare
  conta jsonb := '{"bank":"nubank","type":"credit_card","last4":"t017"}';
  conta_errada jsonb := '{"bank":"nubank","type":"credit_card","last4":"9999"}';
  antigo jsonb := jsonb_build_object('file_hash', repeat('a', 64), 'content_hash', repeat('b', 64),
    'doc_type', 'fatura', 'period_end', '2026-06-16', 'filename', 'original.pdf', 'declared_total', 600,
    'conferencia', '{"versao":1,"status":"sem-gabarito","contagem":1,"comparacoes":[]}'::jsonb);
  alterado jsonb := antigo || jsonb_build_object('content_hash_v2', repeat('c', 64),
    'period_start', '2026-05-17', 'period_end', '2026-06-17', 'filename', 'nome-renomeado.pdf',
    'conferencia', '{"versao":1,"status":"confere","contagem":3,"comparacoes":[
      {"criterio":"total-fatura","gabaritoCents":600,"extraidoCents":600,"diferencaCents":0}],
      "evidencia":{"coverage_start":"2026-05-17","coverage_end":"2026-06-10","fechamento_conferido":true}}'::jsonb);
  antiga jsonb := jsonb_build_object('date', '2026-06-01', 'description', 'Transação antiga',
    'amount_cents', 100, 'direction', 'out', 'kind', 'expense', 'category_slug', 'categoria-antiga', 'hash', repeat('d',64));
  corrigida jsonb := antiga || jsonb_build_object('date','2026-06-02','hash',repeat('e',64),'category_slug','ignorar');
  compartilhada jsonb := jsonb_build_object('date', '2026-06-03', 'description', 'Outra prova',
    'amount_cents', 200, 'direction', 'out', 'kind', 'expense', 'hash', repeat('f',64));
  faltante jsonb := jsonb_build_object('date', '2026-06-04', 'description', 'Parcela recuperada',
    'amount_cents', 300, 'direction', 'out', 'kind', 'expense', 'hash', repeat('1',64),
    'installment', '{"current":2,"total":3}'::jsonb);
  doc_id uuid;
  tx_id uuid;
  outro_doc_id uuid;
  resposta jsonb;
  previa text;
  txs jsonb := jsonb_build_array(corrigida, compartilhada, faltante);
begin
  resposta := public.salvar_documento_atomico(conta, antigo, jsonb_build_array(antiga));
  assert resposta ->> 'status' = 'salvo', 'preparação da importação histórica';
  doc_id := (resposta ->> 'documentId')::uuid;
  select t.id into strict tx_id from public.transactions t where t.document_id = doc_id;
  update public.transactions set label = 'nome manual', kind = 'internal_transfer' where id = tx_id;

  resposta := public.salvar_documento_atomico(conta, antigo || jsonb_build_object(
    'file_hash', repeat('2', 64), 'content_hash', null, 'period_end', '2026-07-17'
  ), jsonb_build_array(compartilhada));
  assert resposta ->> 'status' = 'salvo', 'preparação da outra prova';
  outro_doc_id := (resposta ->> 'documentId')::uuid;

  resposta := public.revisar_documento_atomico(conta_errada, alterado, txs, null);
  assert resposta ->> 'motivo' = 'conta-diferente', 'conta divergente deve bloquear';

  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000091"}', true);
  resposta := public.revisar_documento_atomico(conta, alterado, txs, null);
  assert resposta ->> 'motivo' = 'documento-nao-encontrado', 'o PDF de outro usuário não deve ser encontrado';
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000017"}', true);

  resposta := public.revisar_documento_atomico(conta, alterado, txs, null);
  assert resposta ->> 'status' = 'previa', 'prévia esperada';
  assert resposta #>> '{antes,periodoFim}' = '2026-06-16' and resposta #>> '{depois,periodoFim}' = '2026-06-17',
    'prévia precisa mostrar as datas comparadas';
  assert resposta ->> 'datasCorrigidas' = '1' and resposta ->> 'transacoesIncluidas' = '1'
    and resposta ->> 'transacoesAssociadas' = '1' and resposta ->> 'evidenciaAtualizada' = 'true',
    'contagens e evidência da prévia incorretas';
  assert resposta #>> '{mudancas,0,tipo}' = 'data' and resposta #>> '{mudancas,0,dataAnterior}' = '2026-06-01'
    and resposta #>> '{mudancas,1,tipo}' = 'associada' and resposta #>> '{mudancas,2,tipo}' = 'incluida',
    'alterações detalhadas precisam distinguir data, associação e inclusão';
  assert (select count(*) from public.transactions) = 2,
    'prévia não cria transações';
  assert (select period_end = date '2026-06-16' from public.documents where id = doc_id),
    'prévia não atualiza o documento';
  previa := resposta ->> 'revisao';
  assert previa ~ '^[0-9a-f]{64}$', 'prévia precisa vincular estado e plano';

  update public.transactions set label = 'rótulo revisado' where id = tx_id;
  resposta := public.revisar_documento_atomico(conta, alterado, txs, previa);
  assert resposta ->> 'motivo' = 'previa-desatualizada', 'mudança entre prévia e confirmação deve bloquear';

  resposta := public.revisar_documento_atomico(conta, alterado, txs, null);
  previa := resposta ->> 'revisao';
  resposta := public.revisar_documento_atomico(conta, alterado, txs, previa);
  assert resposta ->> 'status' = 'revisado' and resposta ->> 'documentId' = doc_id::text, 'revisão in-place';
  assert (select date = date '2026-06-02' and hash = repeat('e',64)
    and label = 'rótulo revisado' and category_slug = 'categoria-antiga'
    and vinculo_manual and kind = 'internal_transfer'
    from public.transactions where id = tx_id), 'data muda conservando identidade e edições manuais';
  assert (select filename = 'original.pdf' and file_hash = repeat('a',64) and content_hash = repeat('b',64)
    and content_hash_v2 = repeat('c',64) and period_end = date '2026-06-17'
    and conferencia #>> '{evidencia,fechamento_conferido}' = 'true'
    from public.documents where id = doc_id), 'identidades, evidência e datas do PDF';
  assert (select count(*) from public.transactions) = 3
    and (select count(*) from public.document_transactions where document_id = doc_id) = 3
    and (select count(*) from public.document_transactions where document_id = outro_doc_id) = 1,
    'preserva a outra prova e acrescenta somente uma transação';

  resposta := public.revisar_documento_atomico(conta, alterado, txs, previa);
  assert resposta ->> 'motivo' = 'sem-mudancas', 'confirmar duas vezes é inofensivo';
  resposta := public.salvar_documento_atomico(conta, alterado || jsonb_build_object(
    'file_hash', repeat('3', 64), 'content_hash', null
  ), txs);
  assert resposta ->> 'status' = 'documento-duplicado', 'uma nova exportação continua deduplicada';
end;
$$;

do $$
declare
  conta jsonb := '{"bank":"bradesco","type":"checking","last4":"t017"}';
  antiga jsonb := jsonb_build_object('date', '2026-06-01','description','Extrato compartilhado',
    'amount_cents',500,'direction','out','kind','expense','hash',repeat('4',64));
  corrigida jsonb := antiga || jsonb_build_object('date','2026-06-02','hash',repeat('5',64));
  base jsonb := jsonb_build_object('file_hash',repeat('6',64),'doc_type','extrato',
    'period_start','2026-06-01','period_end','2026-06-30','declared_expense',500,
    'conferencia','{"versao":1,"status":"sem-gabarito","contagem":1,"comparacoes":[]}'::jsonb);
  arquivo jsonb := base || jsonb_build_object('content_hash_v2',repeat('7',64),
    'conferencia','{"versao":1,"status":"confere","contagem":1,"comparacoes":[
      {"criterio":"saidas","gabaritoCents":500,"extraidoCents":500,"diferencaCents":0}]}'::jsonb);
  resposta jsonb;
begin
  resposta := public.salvar_documento_atomico(conta, base, jsonb_build_array(antiga));
  assert resposta ->> 'status' = 'salvo';
  resposta := public.salvar_documento_atomico(conta,
    base || jsonb_build_object('file_hash',repeat('8',64)), jsonb_build_array(antiga));
  assert resposta ->> 'jaExistiam' = '1';
  resposta := public.revisar_documento_atomico(conta, arquivo, jsonb_build_array(corrigida), null);
  assert resposta ->> 'motivo' = 'transacao-compartilhada', 'dois documentos impedem alterar a data';
  assert (select date = date '2026-06-01' from public.transactions where hash = repeat('4',64)),
    'data compartilhada continua intacta';

  resposta := public.revisar_documento_atomico(conta,
    jsonb_set(arquivo, '{conferencia,contagem}', '2'),
    jsonb_build_array(antiga, antiga || jsonb_build_object('hash',repeat('9',64),'date','2026-06-10',
      'amount_cents',-1,'direction','in','kind','income')), null);
  assert resposta ->> 'motivo' = 'conferencia-insuficiente', 'saídas não comprovam uma entrada ausente';

  resposta := public.revisar_documento_atomico(conta,
    jsonb_set(arquivo, '{conferencia,comparacoes,0,gabaritoCents}', '999'),
    jsonb_build_array(antiga), null);
  assert resposta ->> 'motivo' = 'conferencia-insuficiente', 'o servidor deve rejeitar a conferência inconsistente';

  arquivo := arquivo || '{"end_balance_cents":76543}'::jsonb;
  resposta := public.revisar_documento_atomico(conta, arquivo, jsonb_build_array(antiga), null);
  assert resposta ->> 'status' = 'previa' and resposta ->> 'datasCorrigidas' = '0'
    and resposta #> '{antes,saldoFinalCents}' = 'null'::jsonb
    and resposta #>> '{depois,saldoFinalCents}' = '76543',
    'um saldo final recuperado pode ser conferido pelos totais sem tocar na transação compartilhada';
  resposta := public.revisar_documento_atomico(conta, arquivo, jsonb_build_array(antiga), resposta ->> 'revisao');
  assert resposta ->> 'status' = 'revisado'
    and (select end_balance_cents = 76543 from public.documents where file_hash = repeat('6',64)),
    'saldo final foi recuperado na mesma importação';
end;
$$;

do $$
declare
  conta jsonb := '{"bank":"bb","type":"checking","last4":"t017"}';
  antiga jsonb := jsonb_build_object('date','2026-06-01','description','Mesmo texto e valor',
    'amount_cents',100,'direction','out','kind','expense','hash',repeat('0',64));
  txs jsonb := jsonb_build_array(antiga, antiga || jsonb_build_object('hash',repeat('0',64) || '#2'));
  novas jsonb := jsonb_build_array(
    antiga || jsonb_build_object('date','2026-06-02','hash',repeat('f',64)||'#2'),
    antiga || jsonb_build_object('date','2026-06-02','hash',repeat('f',64)||'#3')
  );
  base jsonb := jsonb_build_object('file_hash',repeat('9',64),'doc_type','extrato','declared_expense',200,
    'conferencia','{"versao":1,"status":"confere","contagem":2,"comparacoes":[
      {"criterio":"saidas","gabaritoCents":200,"extraidoCents":200,"diferencaCents":0}]}'::jsonb);
  resposta jsonb;
begin
  resposta := public.salvar_documento_atomico(conta, base, txs);
  assert resposta ->> 'status' = 'salvo';
  resposta := public.revisar_documento_atomico(conta,
    base || jsonb_build_object('content_hash_v2',repeat('f',64)), novas, null);
  assert resposta ->> 'motivo' = 'correspondencia-ambigua', 'não atribuir identidades a duas linhas indistinguíveis';
end;
$$;

do $bradesco$
declare
  conta jsonb := '{"bank":"bradesco","type":"credit_card","last4":"0173"}';
  compra jsonb := jsonb_build_object('date','2026-06-01','description','Compra Bradesco',
    'amount_cents',1000,'direction','out','kind','expense','hash',repeat('a',63)||'1');
  pagamento jsonb := jsonb_build_object('date','2026-06-05','description','Pagamento anterior',
    'amount_cents',-400,'direction','in','kind','card_payment','hash',repeat('a',63)||'2');
  txs jsonb := jsonb_build_array(compra, pagamento);
  base jsonb := jsonb_build_object('file_hash',repeat('a',63)||'3','doc_type','fatura','declared_total',1250,
    'declared_income',400,'declared_expense',1000,'period_start','2026-06-01','period_end','2026-07-15',
    'conferencia','{"versao":1,"status":"confere","contagem":2,"comparacoes":[
      {"criterio":"entradas","gabaritoCents":400,"extraidoCents":400,"diferencaCents":0},
      {"criterio":"saidas","gabaritoCents":1000,"extraidoCents":1000,"diferencaCents":0}]}'::jsonb);
  resposta jsonb;
begin
  resposta := public.salvar_documento_atomico(conta, base, txs);
  assert resposta ->> 'status' = 'salvo';
  resposta := public.revisar_documento_atomico(conta,
    base || jsonb_build_object('content_hash_v2',repeat('a',63)||'4'), txs, null);
  assert resposta ->> 'status' = 'previa', 'os dois fluxos são o gabarito da fatura Bradesco';
end;
$bradesco$;

do $parcelas$
declare
  caso record;
  conta jsonb;
  fatura jsonb;
  arquivo jsonb;
  ja_salvas jsonb;
  parcelas_anteriores jsonb;
  parcelas_atuais jsonb;
  pagamentos jsonb;
  comparacoes jsonb;
  linhas jsonb;
  total integer;
  resposta jsonb;
  doc_id uuid;
  outra_fatura uuid;
  quantidade_inicial integer;
  hash_atual text;
  previa text;
begin
  for caso in select * from (values
    ('bradesco', 1, 7), ('bradesco', 2, 5), ('bradesco', 3, 4),
    ('bradesco', 4, 5), ('mercadopago', 5, 7)
  ) casos(banco, numero, faltantes) loop
    conta := jsonb_build_object('bank', caso.banco, 'type', 'credit_card',
      'last4', (8000 + caso.numero)::text);
    fatura := jsonb_build_object('doc_type', 'fatura', 'period_start', '2026-06-01',
      'period_end', '2026-06-28', 'file_hash', repeat(md5('anterior-' || caso.numero), 2),
      'conferencia', jsonb_build_object('versao',1,'status','sem-gabarito','contagem',caso.faltantes,'comparacoes','[]'::jsonb));
    hash_atual := repeat(md5('atual-' || caso.numero), 2);
    pagamentos := jsonb_build_array(jsonb_build_object('date','2026-07-05',
      'description','Pagamento anterior', 'amount_cents',-400,'direction','in','kind','card_payment',
      'hash',repeat(md5('pagamento-' || caso.numero), 2)));
    ja_salvas := pagamentos || jsonb_build_array(jsonb_build_object('date','2026-07-05',
      'description','Outra compra', 'amount_cents',1000,'direction','out','kind','expense',
      'category_slug', 'outros', 'hash',repeat(md5('compra-preservada-' || caso.numero), 2)));

    -- A fatura anterior tem a mesma compra, data e valor, com outro número de parcela.
    select jsonb_agg(jsonb_build_object(
      'date','2026-05-01','description','Compra parcelada ' || n,
      'amount_cents', 100 + n, 'direction','out','kind','expense',
      'installment', jsonb_build_object('current',1,'total',4),
      'hash',repeat(md5(concat('chave-legada-', caso.numero, '-', n)),2)
    ) order by n) into parcelas_anteriores from generate_series(1, caso.faltantes) n;
    select jsonb_agg(item || jsonb_build_object(
      'installment', jsonb_build_object('current',2,'total',4),
      'hash',repeat(md5(concat('parcela-segunda-', caso.numero, '-', ord)),2)
    ) order by ord) into parcelas_atuais
      from jsonb_array_elements(parcelas_anteriores) with ordinality as p(item, ord);

    resposta := public.salvar_documento_atomico(conta, fatura, parcelas_anteriores);
    assert resposta ->> 'status' = 'salvo';
    outra_fatura := (resposta ->> 'documentId')::uuid;
    fatura := fatura || jsonb_build_object('file_hash',hash_atual,
      'period_start','2026-06-29','period_end','2026-07-28',
      'conferencia','{"versao":1,"status":"sem-gabarito","contagem":2,"comparacoes":[]}'::jsonb);
    resposta := public.salvar_documento_atomico(conta, fatura, ja_salvas);
    assert resposta ->> 'status' = 'salvo';
    doc_id := (resposta ->> 'documentId')::uuid;
    update public.transactions set label = 'Rótulo preservado' where document_id = doc_id and kind = 'expense';
    select count(*) into quantidade_inicial from public.transactions;

    linhas := ja_salvas || parcelas_atuais;
    select 1000 + sum((item ->> 'amount_cents')::int)
      into total from jsonb_array_elements(parcelas_atuais) as p(item);
    comparacoes := case when caso.banco = 'bradesco' then jsonb_build_array(
      jsonb_build_object('criterio','entradas','gabaritoCents',400,'extraidoCents',400,'diferencaCents',0),
      jsonb_build_object('criterio','saidas','gabaritoCents',total,'extraidoCents',total,'diferencaCents',0))
      else jsonb_build_array(jsonb_build_object('criterio','total-fatura',
        'gabaritoCents',total,'extraidoCents',total,'diferencaCents',0)) end;
    arquivo := fatura || jsonb_build_object('content_hash_v2',repeat(md5('revisao-' || caso.numero),2),
      'declared_total',total,'declared_income',400,'declared_expense',total,
      'conferencia',jsonb_build_object('versao',1,'status','confere','contagem',jsonb_array_length(linhas),
        'comparacoes',comparacoes));

    resposta := public.prever_revisao_documento(conta, arquivo, linhas, doc_id);
    assert resposta ->> 'status' = 'previa'
      and (resposta ->> 'transacoesIncluidas')::int = caso.faltantes
      and (resposta ->> 'transacoesAssociadas')::int = 0
      and (resposta #>> '{antes,transacoes}')::int = 2
      and (resposta #>> '{depois,transacoes}')::int = 2 + caso.faltantes,
      'cada parcela nova entra na prévia sem reutilizar a parcela anterior';
    assert (select count(*) from public.transactions) = quantidade_inicial, 'a prévia só lê';
    previa := resposta ->> 'revisao';
    resposta := public.revisar_documento_atomico(conta, arquivo, linhas, previa);
    assert resposta ->> 'status' = 'revisado';
    assert (select count(*) from public.transactions) = quantidade_inicial + caso.faltantes;
    assert (select count(*) from public.document_transactions where document_id = outra_fatura) = caso.faltantes;
    assert (select count(*) from public.document_transactions where document_id = doc_id) = 2 + caso.faltantes;
    assert (select label = 'Rótulo preservado' from public.transactions
      where document_id = doc_id and description = 'Outra compra'), 'preserva a personalização da transação anterior';
    resposta := public.prever_revisao_documento(conta, arquivo, linhas, doc_id);
    assert resposta ->> 'motivo' = 'sem-mudancas', 'repetir a revisão não duplica parcelas';
  end loop;
end;
$parcelas$;

set constraints all immediate;
rollback;
