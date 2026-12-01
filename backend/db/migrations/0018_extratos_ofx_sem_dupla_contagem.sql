-- A gravação de OFX exige equivalência de transações sobrepostas.
begin;

create or replace function public.salvar_documento_atomico(
  p_conta jsonb, p_documento jsonb, p_transacoes jsonb
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  v_usuario uuid := public.usuario_da_importacao();
  v_conta uuid;
  v_documento uuid;
  v_importado timestamptz;
  v_inseridas integer;
  v_associadas integer;
  v_hashes_legados text[] := '{}';
  v_ofx boolean := coalesce(p_documento -> 'conferencia' ->> 'formato' = 'ofx', false);
  v_inicio date;
  v_fim date;
  v_inicio_comum date;
  v_fim_comum date;
  v_inicio_pdf date;
  v_fim_pdf date;
  v_primeira_transacao date;
  v_ultima_transacao date;
  v_inicio_ofx date;
  v_fim_ofx date;
  v_pdf_evidencia jsonb;
  v_pdf_comprovado boolean;
  v_margem integer;
  v_existente record;
  v_numero text := p_conta ->> 'number';
  v_agencia text := p_conta ->> 'agency';
begin
  if v_usuario is null then
    raise exception 'Sem sessão' using errcode = '28000';
  end if;
  if jsonb_typeof(p_conta) is distinct from 'object'
    or jsonb_typeof(p_documento) is distinct from 'object'
    or jsonb_typeof(p_transacoes) is distinct from 'array' then
    raise exception 'Importação malformada' using errcode = '22023';
  end if;
  if (p_documento -> 'conferencia' ->> 'contagem')::integer
      is distinct from jsonb_array_length(p_transacoes)
    or (p_documento -> 'conferencia' ->> 'status') is null
    or p_documento -> 'conferencia' ->> 'status' not in ('confere', 'sem-gabarito') then
    raise exception 'Conferência ausente ou divergente' using errcode = '22023';
  end if;

  if v_ofx then
    v_inicio := (p_documento ->> 'period_start')::date;
    v_fim := (p_documento ->> 'period_end')::date;
    if p_conta ->> 'bank' is distinct from 'bradesco'
      or p_conta ->> 'type' is distinct from 'checking'
      or p_conta ->> 'last4' is not null
      or p_documento ->> 'doc_type' is distinct from 'extrato'
      or v_inicio is null or v_fim is null or v_inicio > v_fim
      or coalesce(v_agencia, '') !~ '^[0-9]{1,8}$'
      or coalesce(v_numero, '') !~ '^[0-9]{1,16}-[0-9]$'
      or exists (
        select 1 from pg_catalog.jsonb_to_recordset(p_transacoes) as t(date date, hash text, amount_cents bigint)
        where t.date is null or t.date not between v_inicio and v_fim or t.amount_cents is null
          or coalesce(t.hash, '') !~ '^[a-f0-9]{64}(#[2-9]|#[1-9][0-9]+)?$'
      )
      or (select count(distinct t.hash) from pg_catalog.jsonb_to_recordset(p_transacoes) as t(hash text))
        is distinct from pg_catalog.jsonb_array_length(p_transacoes)::bigint then
      raise exception 'Extrato OFX malformado' using errcode = '22023';
    end if;
  end if;

  if p_documento ? 'content_hashes_legados' then
    if jsonb_typeof(p_documento -> 'content_hashes_legados') is distinct from 'array' then
      raise exception 'Identidades legadas malformadas' using errcode = '22023';
    end if;
    if jsonb_array_length(p_documento -> 'content_hashes_legados') > 8 then
      raise exception 'Identidades legadas demais' using errcode = '22023';
    end if;
    select array(select jsonb_array_elements_text(p_documento -> 'content_hashes_legados'))
      into v_hashes_legados;
    if exists (select 1 from unnest(v_hashes_legados) as h(valor)
        where h.valor is null or h.valor !~ '^[0-9a-f]{64}$') then
      raise exception 'Identidade legada inválida' using errcode = '22023';
    end if;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_usuario::text, 0));

  select d.id, d.imported_at into v_documento, v_importado
    from public.documents d
    where d.user_id = v_usuario and (
      d.file_hash = p_documento ->> 'file_hash'
      or d.content_hash = p_documento ->> 'content_hash'
      or d.content_hash = any(v_hashes_legados)
      or d.content_hash_v2 = p_documento ->> 'content_hash_v2'
    ) limit 1;
  if found then
    return jsonb_build_object('status', 'documento-duplicado', 'importadoEm', v_importado);
  end if;

  insert into public.accounts (bank, type, last4, agency, number)
    values (p_conta ->> 'bank', p_conta ->> 'type', p_conta ->> 'last4',
      p_conta ->> 'agency', p_conta ->> 'number')
    on conflict do nothing returning id into v_conta;
  if v_conta is null then
    select a.id into strict v_conta from public.accounts a
      where a.user_id = v_usuario and a.bank = p_conta ->> 'bank'
        and a.type = p_conta ->> 'type'
        and coalesce(a.last4, '') = coalesce(p_conta ->> 'last4', '')
        and coalesce(a.number, '') = coalesce(p_conta ->> 'number', '');
  end if;

  -- O formato é gravado com a conferência, e PDF de abas anteriores continua
  -- sem marcador. Cotejar no mesmo lock que grava evita uma corrida PDF/OFX.
  if p_conta ->> 'bank' = 'bradesco' and p_conta ->> 'type' = 'checking'
    and p_documento ->> 'doc_type' = 'extrato' then
    if v_ofx and not exists (
      select 1 from public.accounts a where a.id = v_conta and a.user_id = v_usuario
        and a.agency is not null and ltrim(a.agency, '0') = ltrim(v_agencia, '0')
    ) then
      raise exception 'Sobreposição de extratos OFX sem equivalência' using errcode = '22023';
    end if;

    for v_existente in
      select d.id, d.account_id, d.period_start, d.period_end, d.conferencia, a.agency,
        coalesce(d.conferencia ->> 'formato' = 'ofx', false) as ofx
      from public.documents d join public.accounts a on a.id = d.account_id and a.user_id = d.user_id
      where d.user_id = v_usuario and d.bank = 'bradesco' and d.doc_type = 'extrato'
        and (v_ofx or d.conferencia ->> 'formato' = 'ofx')
        and (d.account_id = v_conta or a.number is null or v_numero is null
          or ltrim(a.number, '0') = ltrim(v_numero, '0'))
    loop
      v_inicio := (p_documento ->> 'period_start')::date;
      v_fim := (p_documento ->> 'period_end')::date;
      if v_existente.account_id is distinct from v_conta or v_existente.agency is null or v_agencia is null
        or ltrim(v_existente.agency, '0') is distinct from ltrim(v_agencia, '0') then
        raise exception 'Sobreposição de extratos OFX sem equivalência' using errcode = '22023';
      end if;

      if v_ofx <> v_existente.ofx then
        v_inicio_ofx := case when v_ofx then v_inicio else v_existente.period_start end;
        v_fim_ofx := case when v_ofx then v_fim else v_existente.period_end end;
        v_inicio_pdf := case when v_ofx then v_existente.period_start else v_inicio end;
        v_fim_pdf := case when v_ofx then v_existente.period_end else v_fim end;
        v_pdf_evidencia := case when v_ofx then v_existente.conferencia else p_documento -> 'conferencia' end -> 'evidencia';

        select min(datas.date), max(datas.date) into v_primeira_transacao, v_ultima_transacao
          from (
            select t.date from public.document_transactions dt
              join public.transactions t on t.id = dt.transaction_id and t.user_id = dt.user_id
              where v_ofx and dt.document_id = v_existente.id and dt.user_id = v_usuario
            union all
            select t.date from pg_catalog.jsonb_to_recordset(p_transacoes) as t(date date) where not v_ofx
          ) as datas;

        v_pdf_comprovado := v_inicio_pdf is not null and v_fim_pdf is not null and v_inicio_pdf <= v_fim_pdf
          and v_pdf_evidencia ->> 'coverage_start' is not distinct from to_char(v_inicio_pdf, 'YYYY-MM-DD')
          and v_pdf_evidencia ->> 'coverage_end' is not distinct from to_char(v_fim_pdf, 'YYYY-MM-DD');
        -- Datas legadas de PDF podem estar deslocadas em um dia. Seus limites
        -- e as datas das transações só provam separação fora dessa margem.
        v_margem := case when v_pdf_comprovado then 0 else 1 end;
        if greatest(v_inicio_pdf, v_fim_pdf, v_ultima_transacao) + v_margem < v_inicio_ofx
          or least(v_inicio_pdf, v_fim_pdf, v_primeira_transacao) - v_margem > v_fim_ofx then
          continue;
        end if;
        if not v_pdf_comprovado or v_primeira_transacao < v_inicio_pdf or v_ultima_transacao > v_fim_pdf then
          raise exception 'Sobreposição de extratos OFX sem equivalência' using errcode = '22023';
        end if;
      end if;

      if v_inicio is null or v_fim is null or v_inicio > v_fim
        or v_existente.period_start is null or v_existente.period_end is null
        or v_existente.period_start > v_existente.period_end then
        raise exception 'Sobreposição de extratos OFX sem equivalência' using errcode = '22023';
      end if;
      v_inicio_comum := greatest(v_inicio, v_existente.period_start);
      v_fim_comum := least(v_fim, v_existente.period_end);
      if v_inicio_comum > v_fim_comum then continue; end if;
      if exists (
        with anterior as (
          select t.date, t.amount_cents, t.hash
          from public.document_transactions dt
          join public.transactions t on t.id = dt.transaction_id and t.user_id = dt.user_id
          where dt.document_id = v_existente.id and dt.user_id = v_usuario
            and t.date between v_inicio_comum and v_fim_comum
        ), entrada as (
          select t.date, t.amount_cents, t.hash
          from pg_catalog.jsonb_to_recordset(p_transacoes) as t(date date, amount_cents bigint, hash text)
          where t.date between v_inicio_comum and v_fim_comum
        )
        (select * from anterior except select * from entrada)
        union all
        (select * from entrada except select * from anterior)
      ) then
        raise exception 'Sobreposição de extratos OFX sem equivalência' using errcode = '22023';
      end if;
    end loop;
  end if;

  insert into public.documents (
    account_id, file_hash, content_hash, content_hash_v2, bank, doc_type, period_start, period_end,
    declared_total, declared_income, declared_expense, filename, end_balance_cents,
    next_close_date, next_invoice_balance, total_open_balance,
    future_installments_total, conferencia
  ) values (
    v_conta, p_documento ->> 'file_hash', p_documento ->> 'content_hash', p_documento ->> 'content_hash_v2',
    p_conta ->> 'bank', p_documento ->> 'doc_type',
    (p_documento ->> 'period_start')::date, (p_documento ->> 'period_end')::date,
    (p_documento ->> 'declared_total')::bigint, (p_documento ->> 'declared_income')::bigint,
    (p_documento ->> 'declared_expense')::bigint, p_documento ->> 'filename',
    (p_documento ->> 'end_balance_cents')::bigint, (p_documento ->> 'next_close_date')::date,
    (p_documento ->> 'next_invoice_balance')::bigint, (p_documento ->> 'total_open_balance')::bigint,
    (p_documento ->> 'future_installments_total')::bigint, p_documento -> 'conferencia'
  ) returning id into v_documento;

  insert into public.transactions (
    account_id, document_id, date, description, amount_cents, direction, kind,
    category_slug, installment, fx, hash
  ) select v_conta, v_documento, t.date, t.description, t.amount_cents,
      t.direction, t.kind, t.category_slug, t.installment, t.fx, t.hash
    from jsonb_to_recordset(p_transacoes) as t(
      date date, description text, amount_cents bigint, direction text,
      kind text, category_slug text, installment jsonb, fx jsonb, hash text
    ) on conflict (user_id, hash) do nothing;
  get diagnostics v_inseridas = row_count;

  insert into public.document_transactions (document_id, transaction_id, user_id)
  select v_documento, t.id, v_usuario
    from public.transactions t
    join jsonb_to_recordset(p_transacoes) as entrada(hash text)
      on entrada.hash = t.hash
    where t.user_id = v_usuario
    on conflict do nothing;
  get diagnostics v_associadas = row_count;
  if v_associadas is distinct from jsonb_array_length(p_transacoes) then
    raise exception 'Relação documento-transação incompleta' using errcode = '23514';
  end if;

  return jsonb_build_object('status', 'salvo', 'documentId', v_documento,
    'inseridas', v_inseridas,
    'jaExistiam', jsonb_array_length(p_transacoes) - v_inseridas);
end;
$$;

commit;
