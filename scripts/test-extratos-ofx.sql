-- Prova com extratos sintéticos nas duas ordens. Não grava dados persistentes.
begin;

create temporary table prova_de_extratos_ofx (id integer);
create function pg_temp.esta_importacao(
  p_arquivo text, p_hash text, p_data date, p_identidades text[],
  p_formato_ofx boolean, p_cobertura_declarada boolean, p_numero text default '1234-5',
  p_agencia text default '111', p_tem_periodo boolean default true, p_saldo_final bigint default null
) returns jsonb
language sql security invoker set search_path = ''
as $$
  select public.salvar_documento_atomico(
    jsonb_build_object('bank', 'bradesco', 'type', 'checking', 'agency', p_agencia, 'number', p_numero),
    jsonb_build_object(
      'doc_type', 'extrato', 'filename', p_arquivo, 'file_hash', p_hash,
      'period_start', case when p_tem_periodo then p_data end,
      'period_end', case when p_tem_periodo then p_data end, 'end_balance_cents', p_saldo_final,
      'conferencia', jsonb_build_object(
        'versao', 1, 'status', 'sem-gabarito', 'contagem', cardinality(p_identidades), 'comparacoes', '[]'::jsonb
      ) || case when p_formato_ofx then '{"formato":"ofx"}'::jsonb else '{}'::jsonb end
      || case when p_cobertura_declarada then jsonb_build_object('evidencia',
        jsonb_build_object('coverage_start', p_data, 'coverage_end', p_data)) else '{}'::jsonb end
    ),
    coalesce((select jsonb_agg(jsonb_build_object('date', p_data,
      'description', 'COMPRA EXEMPLO', 'amount_cents', 500, 'direction', 'out',
      'kind', 'expense', 'category_slug', 'outros', 'hash', chave))
      from unnest(p_identidades) as identidades(chave)), '[]'::jsonb)
  );
$$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000018"}', true);

do $$
declare
  v_saida jsonb;
  maio text[] := array[repeat('a',64), repeat('a',64)||'#2'];
  junho text[] := array[repeat('b',64), repeat('b',64)||'#2'];
  julho text[] := array[repeat('c',64)];
  agosto text[] := array[repeat('d',64)];
  setembro text[] := array[repeat('e',64)];
  recusou boolean;
begin
  v_saida := pg_temp.esta_importacao('maio.pdf', 'pdf-maio', '2026-05-03', maio, false, true);
  assert v_saida ->> 'inseridas' = '2';
  v_saida := pg_temp.esta_importacao('maio.ofx', 'ofx-maio', '2026-05-03', maio, true, false);
  assert v_saida ->> 'inseridas' = '0' and v_saida ->> 'jaExistiam' = '2';
  v_saida := pg_temp.esta_importacao('junho.ofx', 'ofx-junho', '2026-06-03', junho, true, false);
  assert v_saida ->> 'inseridas' = '2';
  v_saida := pg_temp.esta_importacao('junho.pdf', 'pdf-junho', '2026-06-03', junho, false, true);
  assert v_saida ->> 'inseridas' = '0' and v_saida ->> 'jaExistiam' = '2';
  assert (select count(*) from public.documents) = 4;
  assert (select count(*) from public.transactions) = 4, 'duas compras iguais devem continuar duas';
  assert (select count(*) from public.document_transactions) = 8, 'os dois documentos são provas';
  assert (select count(*) from public.documents where conferencia ->> 'formato' = 'ofx') = 2;

  perform pg_temp.esta_importacao('julho.pdf', 'pdf-julho', '2026-07-03', julho, false, true);
  recusou := false;
  begin
    perform pg_temp.esta_importacao('julho.ofx', 'ofx-julho', '2026-07-03',
      julho || (julho[1] || '#2'), true, false);
  exception when invalid_parameter_value then
    recusou := sqlerrm = 'Sobreposição de extratos OFX sem equivalência';
  end;
  assert recusou, 'diferença de multiplicidade precisa bloquear PDF seguido de OFX';

  perform pg_temp.esta_importacao('agosto.ofx', 'ofx-agosto', '2026-08-03', agosto, true, false);
  recusou := false;
  begin
    perform pg_temp.esta_importacao('agosto.pdf', 'pdf-agosto', '2026-08-03', array[repeat('f',64)], false, true);
  exception when invalid_parameter_value then
    recusou := sqlerrm = 'Sobreposição de extratos OFX sem equivalência';
  end;
  assert recusou, 'diferença de identidade precisa bloquear OFX seguido de PDF';

  recusou := false;
  begin
    perform pg_temp.esta_importacao('sem-periodo.pdf', 'pdf-sem-periodo', '2026-08-04', setembro, false, false, '1234-5', '111', false);
  exception when invalid_parameter_value then
    recusou := sqlerrm = 'Sobreposição de extratos OFX sem equivalência';
  end;
  assert recusou, 'período inferido do PDF não comprova separação do OFX';

  recusou := false;
  begin
    perform pg_temp.esta_importacao('outra-agencia.ofx', 'ofx-outra-agencia', '2026-09-03',
      setembro, true, false, '1234-5', '333');
  exception when invalid_parameter_value then
    recusou := sqlerrm = 'Sobreposição de extratos OFX sem equivalência';
  end;
  assert recusou, 'mesmo número em outra agência não pode ser misturado';

  recusou := false;
  begin
    perform pg_temp.esta_importacao('mesma-conta.ofx', 'ofx-mesma-conta', '2026-09-03',
      setembro, true, false, '0001234-5');
  exception when invalid_parameter_value then
    recusou := sqlerrm = 'Sobreposição de extratos OFX sem equivalência';
  end;
  assert recusou, 'conflito de representação da conta precisa bloquear';

  recusou := false;
  begin
    perform pg_temp.esta_importacao('sem-agencia.ofx', 'ofx-sem-agencia', '2026-09-03',
      setembro, true, false, '9876-1', null);
  exception when invalid_parameter_value then
    recusou := sqlerrm = 'Extrato OFX malformado';
  end;
  assert recusou, 'a gravação server-side exige agência explícita';
  assert (select count(*) from public.documents) = 6;
  assert (select count(*) from public.transactions) = 6;
  assert (select count(*) from public.accounts) = 1;

  -- Um PDF antigo com apenas saldo final, sem datas de cobertura gravadas,
  -- comprova que suas transações estão longe do OFX de novembro.
  perform pg_temp.esta_importacao('setembro-legado.pdf', 'pdf-setembro-legado', '2026-09-03',
    array[repeat('1',64)], false, false, '2222-8', '111', false, 1000);
  v_saida := pg_temp.esta_importacao('novembro.ofx', 'ofx-novembro', '2026-11-03',
    array[repeat('2',64)], true, false, '2222-8');
  assert v_saida ->> 'inseridas' = '1', 'histórico legado distante não deve travar o piloto';

  perform pg_temp.esta_importacao('outubro-legado.pdf', 'pdf-outubro-legado', '2026-10-03',
    array[repeat('3',64)], false, false, '3333-2', '111', false, 1000);
  recusou := false;
  begin
    perform pg_temp.esta_importacao('outubro.ofx', 'ofx-outubro', '2026-10-03',
      array[repeat('4',64)], true, false, '3333-2');
  exception when invalid_parameter_value then
    recusou := sqlerrm = 'Sobreposição de extratos OFX sem equivalência';
  end;
  assert recusou, 'uma transação dentro do OFX bloqueia mesmo sem gabarito e sem período no PDF antigo';
  assert (select count(*) from public.documents) = 9;
  assert (select count(*) from public.transactions) = 9;

  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000019"}', true);
  v_saida := pg_temp.esta_importacao('maio.ofx', 'ofx-maio', '2026-05-03', maio, true, false);
  assert v_saida ->> 'inseridas' = '2', 'o histórico de outro usuário não pode interferir';
  assert (select count(*) from public.documents) = 1;
end;
$$;

set constraints all immediate;
rollback;
