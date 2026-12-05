-- Executar após 0020 e 0021, numa branch de ensaio. Os dados fictícios são revertidos.
begin;
set local role authenticated;

do $$
declare
  usuario uuid := gen_random_uuid();
  outro uuid := gen_random_uuid();
  conta_a uuid := gen_random_uuid();
  conta_b uuid := gen_random_uuid();
  cartao_a uuid := gen_random_uuid();
  cartao_b uuid := gen_random_uuid();
  doc_a uuid := gen_random_uuid();
  doc_b uuid := gen_random_uuid();
  doc_alternativo uuid := gen_random_uuid();
  fatura_a uuid := gen_random_uuid();
  fatura_b uuid := gen_random_uuid();
  pix uuid := gen_random_uuid();
  pix_a uuid := gen_random_uuid();
  pix_b uuid := gen_random_uuid();
  pagamento uuid := gen_random_uuid();
  compra uuid := gen_random_uuid();
  estorno_a uuid := gen_random_uuid();
  estorno_b uuid := gen_random_uuid();
  estorno_excessivo uuid := gen_random_uuid();
  debito uuid := gen_random_uuid();
  devolucao uuid := gen_random_uuid();
  revisao uuid;
  revisao_outra uuid;
  previa jsonb;
  dados jsonb;
  regra jsonb := '{"padrao":"EXEMPLO","match_type":"consulta","categoria":"viagem","prioridade":1000}';
begin
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', usuario)::text, true);
    insert into public.accounts (id, bank, type, last4) values
      (conta_a, 'nubank', 'checking', '0001'), (conta_b, 'bradesco', 'checking', '0002'),
      (cartao_a, 'nubank', 'credit_card', '0003'), (cartao_b, 'bradesco', 'credit_card', '0004');
    insert into public.documents (id, account_id, file_hash, bank, doc_type, period_start, period_end, declared_total)
    values
      (doc_a, conta_a, 'a', 'nubank', 'extrato', '2026-10-01', '2026-10-31', null),
      (doc_b, conta_b, 'b', 'bradesco', 'extrato', '2026-10-01', '2026-10-31', null),
      (doc_alternativo, conta_a, 'outro', 'nubank', 'extrato', '2026-10-01', '2026-10-21', null),
      (fatura_a, cartao_a, 'f1', 'nubank', 'fatura', '2026-09-01', '2026-10-10', 4800),
      (fatura_b, cartao_b, 'f2', 'bradesco', 'fatura', '2026-09-01', '2026-10-11', 4800);
    insert into public.transactions (id, account_id, document_id, date, description, amount_cents, direction, kind, category_slug, hash)
    values
      (pix, conta_a, doc_a, '2026-10-15', 'PIX ENVIADO', 2200, 'out', 'expense', 'transferencia', 'pix'),
      (pix_a, conta_b, doc_b, '2026-10-15', 'PIX RECEBIDO', -2200, 'in', 'income', 'transferencia', 'pix-a'),
      (pix_b, conta_b, doc_b, '2026-10-16', 'PIX RECEBIDO', -2200, 'in', 'income', 'transferencia', 'pix-b'),
      (pagamento, conta_a, doc_a, '2026-10-10', 'PAGAMENTO DE FATURA', 4800, 'out', 'expense', 'transferencia', 'pgto'),
      (compra, cartao_a, fatura_a, '2026-09-20', 'LOJA EXEMPLO', 12000, 'out', 'expense', 'outros', 'compra'),
      (estorno_a, cartao_a, fatura_a, '2026-09-22', 'ESTORNO LOJA EXEMPLO', -3000, 'in', 'expense', 'outros', 'estorno-a'),
      (estorno_b, cartao_a, fatura_a, '2026-09-23', 'ESTORNO LOJA EXEMPLO', -1000, 'in', 'expense', 'outros', 'estorno-b'),
      (estorno_excessivo, cartao_a, fatura_a, '2026-09-24', 'ESTORNO LOJA EXEMPLO', -9000, 'in', 'expense', 'outros', 'estorno-excessivo'),
      (debito, conta_b, doc_b, '2026-10-21', 'LOJA EXEMPLO', 6300, 'out', 'expense', 'outros', 'debito'),
      (devolucao, conta_b, doc_b, '2026-10-22', 'ESTORNO LOJA EXEMPLO', -6300, 'in', 'income', 'outros', 'devolucao');
    insert into public.document_transactions (user_id, document_id, transaction_id)
      select usuario, t.document_id, t.id from public.transactions t
      union all select usuario, doc_alternativo, pix;

    dados := public.ler_revisoes_vinculos('2026-10');
    assert (select count(*) from jsonb_array_elements(dados -> 'candidatos') c where c ->> 'tipo' = 'transferencia') = 2;
    assert (select count(*) from jsonb_array_elements(dados -> 'candidatos') c where c ->> 'tipo' = 'quitacao') = 2;

    revisao := public.confirmar_revisao_vinculo('transferencia', pix, pix_a);
    assert revisao = public.confirmar_revisao_vinculo('transferencia', pix, pix_a);
    assert (select vinculo_transacao_id from public.transactions where id = pix_a) = pix;
    assert (select kind from public.transactions where id = pix_b) = 'income';
    perform public.desfazer_revisao_vinculo(revisao);
    assert (select kind from public.transactions where id = pix) = 'expense';
    assert (select kind from public.transactions where id = pix_a) = 'income';
    revisao := public.confirmar_revisao_vinculo('transferencia', pix, pix_b);
    assert public.salvar_documento_atomico('{}', '{"file_hash":"a","conferencia":{"status":"sem-gabarito","contagem":0}}', '[]')
      ->> 'status' = 'documento-duplicado';
    update public.transactions set label = 'Rótulo de ensaio' where id = pix;
    assert (select vinculo_transacao_id from public.transactions where id = pix) = pix_b;

    revisao_outra := public.confirmar_revisao_vinculo('quitacao', pagamento, fatura_b);
    assert (select vinculo_document_id from public.transactions where id = pagamento) = fatura_b;
    perform public.desfazer_revisao_vinculo(revisao_outra);
    assert (select kind from public.transactions where id = pagamento) = 'expense';

    perform public.confirmar_revisao_vinculo('estorno', estorno_a, compra);
    perform public.confirmar_revisao_vinculo('estorno', estorno_b, compra);
    dados := public.ler_revisoes_vinculos(null, compra);
    assert jsonb_array_length(dados -> 'escolhas') = 2;
    assert (select (c ->> 'cabe')::boolean from jsonb_array_elements(dados -> 'candidatos') c
      where c ->> 'origem' = estorno_excessivo::text) = false;
    assert (select sum(amount_cents) from public.transactions where id in (compra, estorno_a, estorno_b) and kind = 'expense') = 8000;
    begin
      perform public.confirmar_revisao_vinculo('estorno', estorno_excessivo, compra);
      raise exception 'Estorno acima do limite foi confirmado';
    exception when invalid_parameter_value then null;
    end;

    perform public.confirmar_revisao_vinculo('estorno', devolucao, debito);
    assert (select kind from public.transactions where id = devolucao) = 'income';

    previa := public.recorte_para_regra();
    assert jsonb_array_length(previa -> 'transacoes') = 10;
    update public.transactions set category_slug = 'servicos' where id = estorno_a;
    dados := public.aplicar_regra_ao_historico(regra, previa ->> 'versao', array[compra]);
    assert (dados ->> 'mudou')::boolean;
    assert (select category_slug from public.transactions where id = compra) = 'outros';
    dados := public.aplicar_regra_ao_historico(regra, dados #>> '{recorte,versao}', array[compra]);
    assert not (dados ->> 'mudou')::boolean;
    assert (select category_slug from public.transactions where id = estorno_a) = 'servicos';
    assert (select category_slug from public.transactions where id = compra) = 'viagem';

    perform set_config('request.jwt.claims', jsonb_build_object('sub', outro)::text, true);
    assert jsonb_array_length(public.recorte_para_regra() -> 'transacoes') = 0;
    assert jsonb_array_length(public.ler_revisoes_vinculos('2026-10') -> 'escolhas') = 0;
    assert not exists (select 1 from public.revisoes_vinculos);
    perform public.desfazer_revisao_vinculo(revisao);
    begin
      perform public.aplicar_regra_ao_historico(regra, public.recorte_para_regra() ->> 'versao', array[compra]);
      raise exception 'Aplicação aceitou transação de outro usuário';
    exception when invalid_parameter_value then null;
    end;
    assert jsonb_array_length(public.recorte_para_regra() -> 'regras') = 0;
    begin
      perform public.confirmar_revisao_vinculo('transferencia', pix, pix_b);
      raise exception 'Confirmação aceitou transação de outro usuário';
    exception when no_data_found then null;
    end;

    perform set_config('request.jwt.claims', jsonb_build_object('sub', usuario)::text, true);
    assert (select vinculo_transacao_id from public.transactions where id = pix) = pix_b;
    delete from public.documents where id = doc_a;
    set constraints all immediate;
    assert (select document_id from public.transactions where id = pix) = doc_alternativo;
    assert (select kind from public.transactions where id = pix) = 'expense';
    assert (select kind from public.transactions where id = pix_b) = 'income';
    assert not (select (r ->> 'sustentada')::boolean from jsonb_array_elements(public.ler_revisoes_vinculos('2026-10') -> 'escolhas') r
      where r ->> 'id' = revisao::text);
    raise exception using errcode = 'CF001', message = 'Ensaio concluído';
  exception when sqlstate 'CF001' then null;
  end;
end;
$$;

rollback;
