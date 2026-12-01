-- Banco ou branch descartável com migrações até 0016.
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000016"}', true);

do $$
declare
  conta jsonb := '{"bank":"nubank","type":"credit_card","last4":"t016"}';
  documento jsonb := '{"doc_type":"fatura","period_end":"2026-07-01","conferencia":{"versao":1,"status":"sem-gabarito","contagem":1,"comparacoes":[]}}';
  transacoes jsonb := '[{"date":"2026-07-01","description":"EXEMPLO","amount_cents":100,"direction":"out","kind":"expense","hash":"civil-1"}]';
  legado text := repeat('a', 64);
  compat text := repeat('b', 64);
  atual text := repeat('c', 64);
  resposta jsonb;
begin
  resposta := public.salvar_documento_atomico(conta,
    documento || jsonb_build_object('file_hash', 'civil-original', 'content_hash', legado), transacoes);
  assert resposta ->> 'status' = 'salvo', 'a RPC antiga precisa continuar aceitando o documento';

  resposta := public.salvar_documento_atomico(conta, documento || jsonb_build_object(
    'file_hash', 'civil-reexportado', 'content_hash', compat, 'content_hash_v2', atual,
    'content_hashes_legados', jsonb_build_array(compat, legado)), transacoes);
  assert resposta ->> 'status' = 'documento-duplicado', 'o hash legado equivalente não foi reconhecido';
  assert (select count(*) from public.documents) = 1, 'criou outro documento para o mesmo conteúdo';

  resposta := public.salvar_documento_atomico(conta, documento || jsonb_build_object(
    'file_hash', 'civil-novo', 'content_hash', compat, 'content_hash_v2', atual), transacoes);
  assert resposta ->> 'status' = 'salvo', 'conteúdo diferente precisa ser salvo';
  assert resposta ->> 'jaExistiam' = '1', 'uma transação compartilhada precisa continuar compartilhada';
  assert exists (select 1 from public.documents where file_hash = 'civil-novo'
    and content_hash = compat and content_hash_v2 = atual and period_end = date '2026-07-01'),
    'faltou preservar as duas identidades e o dia do documento';

  resposta := public.salvar_documento_atomico(conta, documento || jsonb_build_object(
    'file_hash', 'civil-novo-reexportado', 'content_hash', repeat('d', 64), 'content_hash_v2', atual), transacoes);
  assert resposta ->> 'status' = 'documento-duplicado', 'a versão civil não deduplicou';
  resposta := public.salvar_documento_atomico(conta,
    documento || jsonb_build_object('file_hash', 'civil-aba-antiga', 'content_hash', compat), transacoes);
  assert resposta ->> 'status' = 'documento-duplicado', 'a aba antiga perdeu a identidade compatível';

  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000017"}', true);
  resposta := public.salvar_documento_atomico(conta, documento || jsonb_build_object(
    'file_hash', 'civil-outro-usuario', 'content_hash', compat, 'content_hash_v2', atual,
    'content_hashes_legados', jsonb_build_array(legado)), transacoes);
  assert resposta ->> 'status' = 'salvo', 'uma identidade de outro usuário bloqueou a importação';
end;
$$;
rollback;
