-- Exercita a prévia contextual com dados sintéticos e reverte a preparação.
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000019"}', true);

do $previa$
declare
  conta jsonb := '{"bank":"bb","type":"checking","number":"019-1"}';
  antiga jsonb := jsonb_build_object(
    'file_hash', repeat('1', 63) || '9', 'doc_type', 'extrato',
    'period_start', '2026-06-01', 'period_end', '2026-06-30', 'declared_expense', 500,
    'conferencia', '{"versao":1,"status":"sem-gabarito","contagem":1,"comparacoes":[]}'::jsonb
  );
  nova jsonb := antiga || jsonb_build_object(
    'content_hash_v2', repeat('2', 63) || '9', 'end_balance_cents', -500,
    'conferencia', '{"versao":1,"status":"confere","contagem":1,"comparacoes":[
      {"criterio":"variacao-saldo","gabaritoCents":500,"extraidoCents":500,"diferencaCents":0}],
      "evidencia":{"coverage_start":"2026-06-01","coverage_end":"2026-06-30","start_balance_cents":0}}'::jsonb
  );
  txs jsonb := jsonb_build_array(jsonb_build_object(
    'date', '2026-06-02', 'description', 'Compra de ensaio',
    'amount_cents', 500, 'direction', 'out', 'kind', 'expense', 'hash', repeat('3', 63) || '9'
  ));
  id_original uuid;
  id_estranho uuid;
  resposta jsonb;
  previa jsonb;
  registro_original jsonb;
begin
  resposta := public.salvar_documento_atomico(conta, antiga, txs);
  assert resposta ->> 'status' = 'salvo';
  id_original := (resposta ->> 'documentId')::uuid;
  select to_jsonb(d) into strict registro_original from public.documents d where d.id = id_original;

  previa := public.prever_revisao_documento(conta, nova, txs, id_original);
  assert previa ->> 'status' = 'previa' and previa ->> 'documentId' = id_original::text;
  assert previa #>> '{antes,statusConferencia}' = 'sem-gabarito'
    and previa #>> '{depois,statusConferencia}' = 'confere';
  assert previa #> '{antes,evidencia}' = 'null'
    and previa #>> '{depois,evidencia,coverage_end}' = '2026-06-30'
    and previa #> '{depois,evidencia,start_balance_cents}' = '0',
    'saldo inicial igual a zero é evidência';
  assert previa #> '{antes,proximoFechamento}' = 'null'
    and previa #> '{depois,proximoFechamento}' = 'null';
  assert previa #>> '{depois,saldoFinalCents}' = '-500';
  assert public.prever_revisao_documento(conta, nova, txs, null) = previa,
    'a prévia sem seleção usa o mesmo documento e o mesmo token';
  assert (select to_jsonb(d) = registro_original from public.documents d where d.id = id_original);
  assert (select count(*) = 1 from public.transactions);
  assert (select count(*) = 1 from public.document_transactions);

  resposta := public.prever_revisao_documento(conta, nova || jsonb_build_object('file_hash', repeat('4',64)), txs, id_original);
  assert resposta = '{"status":"indisponivel","motivo":"pdf-diferente"}',
    'selecionar um documento requer os bytes originais';

  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000119"}', true);
  resposta := public.salvar_documento_atomico(conta, antiga, txs);
  assert resposta ->> 'status' = 'salvo';
  id_estranho := (resposta ->> 'documentId')::uuid;
  resposta := public.prever_revisao_documento(conta, nova, txs, id_original);
  assert resposta = '{"status":"indisponivel","motivo":"pdf-diferente"}',
    'um documento de outro titular fica indisponível, inclusive com o mesmo hash';
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000019"}', true);
  assert public.prever_revisao_documento(conta, nova, txs, id_estranho)
    = '{"status":"indisponivel","motivo":"pdf-diferente"}';

  resposta := public.revisar_documento_atomico(conta, nova, txs, previa ->> 'revisao');
  assert resposta ->> 'status' = 'revisado',
    'o token da prévia contextual pode confirmar a revisão na RPC existente';
end;
$previa$;

do $fechamento$
declare
  conta jsonb := '{"bank":"nubank","type":"credit_card","last4":"t019"}';
  antiga jsonb := jsonb_build_object(
    'file_hash', repeat('5', 63) || '9', 'doc_type', 'fatura', 'period_end', '2026-06-16',
    'declared_total', 700, 'next_close_date', '2026-06-26',
    'conferencia', '{"versao":1,"status":"sem-gabarito","contagem":1,"comparacoes":[]}'::jsonb
  );
  nova jsonb := antiga || jsonb_build_object(
    'content_hash_v2', repeat('6', 63) || '9', 'period_start', '2026-05-27',
    'next_close_date', '2026-06-27',
    'conferencia', '{"versao":1,"status":"confere","contagem":1,"comparacoes":[
      {"criterio":"total-fatura","gabaritoCents":700,"extraidoCents":700,"diferencaCents":0}],
      "evidencia":{"coverage_start":"2026-05-27","coverage_end":"2026-06-10","fechamento_conferido":true}}'::jsonb
  );
  txs jsonb := jsonb_build_array(jsonb_build_object(
    'date', '2026-06-03', 'description', 'Compra do cartão de ensaio',
    'amount_cents', 700, 'direction', 'out', 'kind', 'expense', 'hash', repeat('7', 63) || '9'
  ));
  id_original uuid;
  previa jsonb;
begin
  id_original := (public.salvar_documento_atomico(conta, antiga, txs) ->> 'documentId')::uuid;
  previa := public.prever_revisao_documento(conta, nova, txs, id_original);
  assert previa ->> 'status' = 'previa', 'a fatura deve aceitar as novas evidências';
  assert previa #>> '{antes,proximoFechamento}' = '2026-06-26'
    and previa #>> '{depois,proximoFechamento}' = '2026-06-27';
  assert previa #>> '{depois,evidencia,fechamento_conferido}' = 'true';
  assert (select next_close_date = date '2026-06-26' from public.documents where id = id_original);
end;
$fechamento$;

do $permissoes$
begin
  assert has_function_privilege('authenticated',
    'public.prever_revisao_documento(jsonb,jsonb,jsonb,uuid)', 'execute');
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'anonymous') then
    assert not has_function_privilege('anonymous',
      'public.prever_revisao_documento(jsonb,jsonb,jsonb,uuid)', 'execute');
  end if;
  assert not (select prosecdef from pg_catalog.pg_proc where oid = 'public.prever_revisao_documento(jsonb,jsonb,jsonb,uuid)'::regprocedure);

  perform set_config('request.jwt.claims', '{}', true);
  begin
    perform public.prever_revisao_documento('{}', '{}', '[]', null);
    raise exception 'A prévia exige uma sessão';
  exception when invalid_authorization_specification then
    null;
  end;
end;
$permissoes$;

set constraints all immediate;
rollback;
