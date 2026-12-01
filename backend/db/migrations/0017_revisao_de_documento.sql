-- A revisão usa o mesmo PDF, a mesma conta e a mesma trava da importação.
-- Preserva a identidade do documento e todas as transações já comprovadas.
begin;

create trigger document_transactions_travar_historico
  before insert or update or delete on public.document_transactions
  for each statement execute function public.travar_historico_usuario();

create function public.revisar_documento_atomico(
  p_conta jsonb, p_documento jsonb, p_transacoes jsonb, p_revisao text
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
declare
  v_usuario uuid := public.usuario_da_importacao();
  v_salvo public.documents%rowtype;
  v_atualizado public.documents%rowtype;
  v_conf jsonb := p_documento -> 'conferencia';
  v_indisponivel constant jsonb := '{"status":"indisponivel"}';
  v_atuais jsonb;
  v_pares jsonb;
  v_faltantes jsonb;
  v_mudancas jsonb;
  v_token text;
  v_ambiguo boolean;
  v_metadata boolean;
  v_conferencia boolean;
  v_entradas numeric;
  v_saidas numeric;
  v_total_fatura numeric;
  v_corrigidas integer;
  v_incluidas integer;
  v_associadas integer;
  v_contagem integer;
  v_alteracoes jsonb;
begin
  if v_usuario is null then
    raise exception 'Sem sessão' using errcode = '28000';
  end if;
  if jsonb_typeof(p_conta) is distinct from 'object'
    or jsonb_typeof(p_documento) is distinct from 'object'
    or jsonb_typeof(p_transacoes) is distinct from 'array'
    or coalesce(p_documento ->> 'file_hash', '') !~ '^[0-9a-f]{64}$'
    or coalesce(p_documento ->> 'content_hash_v2', '') !~ '^[0-9a-f]{64}$'
    or (p_revisao is not null and p_revisao !~ '^[0-9a-f]{64}$') then
    raise exception 'Revisão malformada' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_usuario::text, 0));
  select * into v_salvo from public.documents
    where user_id = v_usuario and file_hash = p_documento ->> 'file_hash';
  if not found then
    return v_indisponivel || '{"motivo":"documento-nao-encontrado"}';
  end if;
  if v_salvo.doc_type not in ('fatura', 'extrato')
    or v_salvo.doc_type is distinct from p_documento ->> 'doc_type'
    or v_salvo.bank is distinct from p_conta ->> 'bank'
    or not exists (
      select 1 from public.accounts a
      where a.id = v_salvo.account_id and a.user_id = v_usuario
        and a.bank = v_salvo.bank and a.type = p_conta ->> 'type'
        and coalesce(a.last4, '') = coalesce(p_conta ->> 'last4', '')
        and coalesce(a.number, '') = coalesce(p_conta ->> 'number', '')
        and (a.agency is null or p_conta ->> 'agency' is null or a.agency = p_conta ->> 'agency')
    ) then
    return v_indisponivel || '{"motivo":"conta-diferente"}';
  end if;
  if exists (
    select 1 from public.documents d
    where d.user_id = v_usuario and d.id <> v_salvo.id
      and (d.content_hash_v2 = p_documento ->> 'content_hash_v2'
        or d.content_hash = p_documento ->> 'content_hash'
        or coalesce(p_documento -> 'content_hashes_legados', '[]') ? d.content_hash)
  ) then
    return v_indisponivel || '{"motivo":"documento-equivalente"}';
  end if;

  if jsonb_typeof(v_conf) is distinct from 'object'
    or v_conf ->> 'versao' is distinct from '1'
    or v_conf ->> 'status' is distinct from 'confere'
    or v_conf ->> 'contagem' is distinct from jsonb_array_length(p_transacoes)::text
    or jsonb_typeof(v_conf -> 'comparacoes') is distinct from 'array' then
    return v_indisponivel || '{"motivo":"conferencia-insuficiente"}';
  end if;

  select count(distinct e.hash), coalesce(sum(greatest(-e.amount_cents::numeric, 0)), 0),
    coalesce(sum(greatest(e.amount_cents, 0)), 0),
    coalesce(sum(e.amount_cents) filter (where e.kind = 'expense'), 0)
    into v_contagem, v_entradas, v_saidas, v_total_fatura
    from jsonb_to_recordset(p_transacoes) as e(hash text, amount_cents bigint, kind text)
    where e.hash ~ '^[0-9a-f]{64}(#[1-9][0-9]*)?$' and e.amount_cents is not null
      and e.kind in ('expense', 'income', 'internal_transfer', 'card_payment');
  if v_contagem <> jsonb_array_length(p_transacoes) or exists (
    select 1 from jsonb_to_recordset(p_transacoes) as e(date date, description text, direction text, amount_cents bigint)
    where e.date is null or nullif(btrim(e.description), '') is null
      or e.direction is distinct from (case when e.amount_cents < 0 then 'in' else 'out' end)
  ) then
    raise exception 'Transações da revisão malformadas' using errcode = '22023';
  end if;
  if jsonb_array_length(v_conf -> 'comparacoes') = 0
    or (select count(distinct c.criterio) from jsonb_to_recordset(v_conf -> 'comparacoes') as c(criterio text))
      <> jsonb_array_length(v_conf -> 'comparacoes')
    or exists (
      select 1 from jsonb_to_recordset(v_conf -> 'comparacoes') as c(
        criterio text, "gabaritoCents" bigint, "extraidoCents" bigint, "diferencaCents" bigint
      )
      where c."diferencaCents" is distinct from 0
        or c."extraidoCents" is distinct from c."gabaritoCents"
        or c."gabaritoCents" is null
        or c."gabaritoCents" is distinct from (case
          when v_salvo.doc_type = 'fatura' and c.criterio = 'total-fatura'
            and v_total_fatura = (p_documento ->> 'declared_total')::bigint then v_total_fatura
          when c.criterio = 'entradas'
            and v_entradas = (p_documento ->> 'declared_income')::bigint then v_entradas
          when c.criterio = 'saidas'
            and v_saidas = (p_documento ->> 'declared_expense')::bigint then v_saidas
          when v_salvo.doc_type = 'extrato' and c.criterio = 'variacao-saldo'
            and v_saidas - v_entradas = (v_conf -> 'evidencia' ->> 'start_balance_cents')::numeric
              - (p_documento ->> 'end_balance_cents')::numeric then v_saidas - v_entradas
        end)
    ) then
    return v_indisponivel || '{"motivo":"conferencia-insuficiente"}';
  end if;

  -- Incluir a procedência primária no plano também detecta dado inconsistente:
  -- uma relação N:N nunca deve ocultar uma linha que ainda pertence ao PDF.
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'hash', t.hash, 'data', t.date, 'conta', t.account_id,
    'descricao', t.description, 'valor', t.amount_cents, 'direcao', t.direction,
    'parcela', t.installment, 'cambio', t.fx,
    'provaRegistrada', exists (
      select 1 from public.document_transactions dt
      where dt.transaction_id = t.id and dt.document_id = v_salvo.id and dt.user_id = v_usuario
    ),
    'outrasProvas', (
      select count(*) from public.document_transactions dt
      where dt.transaction_id = t.id and dt.user_id = v_usuario and dt.document_id <> v_salvo.id
    ) + case when t.document_id is distinct from v_salvo.id then 1 else 0 end,
    'categoria', t.category_slug, 'rotulo', t.label, 'natureza', t.kind,
    'vinculoManual', t.vinculo_manual, 'vinculoDocumento', t.vinculo_document_id,
    'vinculoTransacao', t.vinculo_transacao_id
  ) order by t.id), '[]') into v_atuais
  from public.transactions t
  where t.user_id = v_usuario and (
    t.document_id = v_salvo.id or exists (
      select 1 from public.document_transactions dt
      where dt.document_id = v_salvo.id and dt.transaction_id = t.id and dt.user_id = v_usuario
    )
  );

  -- O hash e a data exatos distinguem repetições conhecidas. Nas linhas sem
  -- essa prova, aceitar só correspondência única nos dois sentidos.
  with entradas as (
    select e.*, j.ord
    from jsonb_array_elements(p_transacoes) with ordinality as j(item, ord)
    cross join lateral jsonb_to_record(j.item) as e(
      date date, description text, amount_cents bigint, direction text, installment jsonb, fx jsonb, hash text
    )
  ), candidatas as (
    select e.ord, e.hash, e.date, s.id, s.data, s."outrasProvas", s."provaRegistrada",
      e.hash = s.hash and e.date = s.data as exata
    from entradas e join jsonb_to_recordset(v_atuais) as s(
      id uuid, hash text, data date, conta uuid, descricao text, valor bigint,
      direcao text, parcela jsonb, cambio jsonb, "outrasProvas" integer, "provaRegistrada" boolean
    ) on s.conta = v_salvo.account_id and s.valor = e.amount_cents and s.direcao = e.direction
      and s.parcela is not distinct from e.installment and s.cambio is not distinct from e.fx
      and btrim(regexp_replace(s.descricao, '\s+', ' ', 'g')) = btrim(regexp_replace(e.description, '\s+', ' ', 'g'))
      and s.data in (e.date, e.date - 1)
  ), exatas as (
    select * from candidatas where exata
  ), restantes as (
    select c.*, count(*) over (partition by c.id) as por_salva, count(*) over (partition by c.ord) as por_extraida
    from candidatas c where not exists (
      select 1 from exatas x where x.ord = c.ord or x.id = c.id
    )
  ), aceitas as (
    select ord, hash, date, id, data, "outrasProvas", "provaRegistrada" from exatas
    union all
    select ord, hash, date, id, data, "outrasProvas", "provaRegistrada" from restantes where por_salva = 1 and por_extraida = 1
  )
  select coalesce(jsonb_agg(to_jsonb(a) order by a.ord), '[]'),
    exists (select 1 from restantes where por_salva > 1 or por_extraida > 1)
    into v_pares, v_ambiguo from aceitas a;

  if v_ambiguo or jsonb_array_length(v_pares) <> jsonb_array_length(v_atuais) then
    return v_indisponivel || '{"motivo":"correspondencia-ambigua"}';
  end if;
  if exists (select 1 from jsonb_to_recordset(v_pares) as p(date date, data date, "outrasProvas" integer)
    where p.date <> p.data and p."outrasProvas" > 0) then
    return v_indisponivel || '{"motivo":"transacao-compartilhada"}';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(v_pares) as p(id uuid, date date, data date, hash text)
    join public.transactions t on t.user_id = v_usuario and t.hash = p.hash and t.id <> p.id
    where p.date <> p.data
  ) then
    return v_indisponivel || '{"motivo":"correspondencia-ambigua"}';
  end if;

  -- Uma transação ausente pode já ter sido salva por outro documento. O
  -- hash propõe a associação, mas os dados do banco ainda precisam coincidir.
  with entradas as (
    select e.*, j.ord
    from jsonb_array_elements(p_transacoes) with ordinality as j(item, ord)
    cross join lateral jsonb_to_record(j.item) as e(
      date date, description text, amount_cents bigint, direction text, kind text,
      installment jsonb, fx jsonb, hash text
    )
    where not exists (select 1 from jsonb_to_recordset(v_pares) as p(ord bigint) where p.ord = j.ord)
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'ord', e.ord, 'natureza', e.kind,
    'valor', e.amount_cents) order by e.ord), '[]'), coalesce(bool_or(
    (t.id is not null and (
      t.account_id is distinct from v_salvo.account_id or t.date <> e.date
      or t.amount_cents <> e.amount_cents or t.direction <> e.direction
      or t.installment is distinct from e.installment or t.fx is distinct from e.fx
      or btrim(regexp_replace(t.description, '\s+', ' ', 'g')) <> btrim(regexp_replace(e.description, '\s+', ' ', 'g'))
      or exists (select 1 from jsonb_to_recordset(v_pares) as p(id uuid) where p.id = t.id)
    )) or (t.id is null and exists (
      select 1 from public.transactions o
      where o.user_id = v_usuario and o.account_id = v_salvo.account_id
        and o.date in (e.date, e.date - 1) and o.amount_cents = e.amount_cents and o.direction = e.direction
        and o.installment is not distinct from e.installment and o.fx is not distinct from e.fx
        and btrim(regexp_replace(o.description, '\s+', ' ', 'g')) = btrim(regexp_replace(e.description, '\s+', ' ', 'g'))
        and not exists (select 1 from jsonb_to_recordset(v_pares) as p(id uuid) where p.id = o.id)
    ))
  ), false) into v_faltantes, v_ambiguo
  from entradas e left join public.transactions t on t.user_id = v_usuario and t.hash = e.hash;

  if v_ambiguo then
    return v_indisponivel || '{"motivo":"correspondencia-ambigua"}';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(v_faltantes) as f(natureza text, valor bigint)
    where not exists (
      select 1 from jsonb_to_recordset(v_conf -> 'comparacoes') as c(criterio text)
      where c.criterio = 'variacao-saldo' or (c.criterio = 'total-fatura' and f.natureza = 'expense')
        or (c.criterio = 'entradas' and f.valor < 0) or (c.criterio = 'saidas' and f.valor > 0)
    )
  ) then
    return v_indisponivel || '{"motivo":"conferencia-insuficiente"}';
  end if;

  v_atualizado := jsonb_populate_record(v_salvo, jsonb_build_object(
    'content_hash_v2', p_documento -> 'content_hash_v2',
    'period_start', p_documento -> 'period_start',
    'period_end', p_documento -> 'period_end',
    'declared_total', p_documento -> 'declared_total',
    'declared_income', p_documento -> 'declared_income',
    'declared_expense', p_documento -> 'declared_expense',
    'end_balance_cents', p_documento -> 'end_balance_cents',
    'next_close_date', p_documento -> 'next_close_date',
    'next_invoice_balance', p_documento -> 'next_invoice_balance',
    'total_open_balance', p_documento -> 'total_open_balance',
    'future_installments_total', p_documento -> 'future_installments_total',
    'conferencia', v_conf
  ));
  if (v_atualizado.period_start is null) <> (v_atualizado.period_end is null)
    or v_atualizado.period_start > v_atualizado.period_end
    or (v_salvo.doc_type = 'fatura' and v_atualizado.end_balance_cents is not null)
    or (v_salvo.doc_type = 'extrato' and v_atualizado.declared_total is not null) then
    return v_indisponivel || '{"motivo":"conferencia-insuficiente"}';
  end if;
  v_metadata := v_atualizado is distinct from v_salvo;
  v_conferencia := v_atualizado.conferencia is distinct from v_salvo.conferencia;

  select count(*) into v_corrigidas from jsonb_to_recordset(v_pares) as p(date date, data date)
    where p.date <> p.data;
  select count(*) filter (where f.id is null), count(*) filter (where f.id is not null)
    into v_incluidas, v_associadas from jsonb_to_recordset(v_faltantes) as f(id uuid);
  v_associadas := v_associadas + (select count(*)
    from jsonb_to_recordset(v_pares) as p("provaRegistrada" boolean) where not p."provaRegistrada");
  if not v_metadata and v_corrigidas + v_incluidas + v_associadas = 0 then
    return v_indisponivel || '{"motivo":"sem-mudancas"}';
  end if;

  v_alteracoes := jsonb_build_object(
    'documentId', v_salvo.id, 'datasCorrigidas', v_corrigidas,
    'transacoesIncluidas', v_incluidas, 'transacoesAssociadas', v_associadas
  );
  v_token := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(jsonb_build_array(
    v_salvo, v_atualizado, v_atuais, v_pares, v_faltantes, p_transacoes
  )::text, 'UTF8')), 'hex');

  if p_revisao is null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'tipo', m.tipo, 'dataAnterior', m.anterior, 'data', m.date,
      'descricao', m.description, 'valorCents', m.amount_cents
    ) order by m.date, m.ord, m.tipo), '[]') into v_mudancas
    from (
      select d.*, e.* from (
        select p.ord, 'data' as tipo, p.data as anterior
          from jsonb_to_recordset(v_pares) as p(ord integer, date date, data date) where p.date <> p.data
        union all
        select f.ord, case when f.id is null then 'incluida' else 'associada' end, null::date
          from jsonb_to_recordset(v_faltantes) as f(ord integer, id uuid)
        union all
        select p.ord, 'associada', null::date
          from jsonb_to_recordset(v_pares) as p(ord integer, "provaRegistrada" boolean) where not p."provaRegistrada"
      ) d cross join lateral jsonb_to_record(p_transacoes -> (d.ord - 1)) as e(
        date date, description text, amount_cents bigint
      )
      order by e.date, d.ord, d.tipo limit 100
    ) m;
    return v_alteracoes || jsonb_build_object(
      'status', 'previa', 'revisao', v_token, 'evidenciaAtualizada', v_conferencia, 'mudancas', v_mudancas,
      'antes', jsonb_build_object(
        'periodoInicio', v_salvo.period_start, 'periodoFim', v_salvo.period_end,
        'saldoFinalCents', v_salvo.end_balance_cents, 'transacoes', (
          select count(*) from public.document_transactions dt where dt.user_id = v_usuario and dt.document_id = v_salvo.id
        )
      ),
      'depois', jsonb_build_object(
        'periodoInicio', v_atualizado.period_start, 'periodoFim', v_atualizado.period_end,
        'saldoFinalCents', v_atualizado.end_balance_cents, 'transacoes', jsonb_array_length(p_transacoes)
      )
    );
  end if;
  if p_revisao <> v_token then
    return v_indisponivel || '{"motivo":"previa-desatualizada"}';
  end if;

  if v_corrigidas > 0 then
    update public.transactions t set date = p.date, hash = p.hash
      from jsonb_to_recordset(v_pares) as p(id uuid, date date, data date, hash text)
      where t.id = p.id and t.user_id = v_usuario and t.document_id = v_salvo.id and p.date <> p.data;
    get diagnostics v_contagem = row_count;
    if v_contagem <> v_corrigidas then
      raise exception 'Revisão de datas incompleta' using errcode = '23514';
    end if;
  end if;
  if v_incluidas > 0 then
    insert into public.transactions (
      user_id, account_id, document_id, date, description, amount_cents, direction,
      kind, category_slug, installment, fx, hash
    ) select v_usuario, v_salvo.account_id, v_salvo.id, e.date, e.description, e.amount_cents, e.direction,
      e.kind, e.category_slug, e.installment, e.fx, e.hash
      from jsonb_to_recordset(v_faltantes) as f(id uuid, ord integer)
      cross join lateral jsonb_to_record(p_transacoes -> (f.ord - 1)) as e(
        date date, description text, amount_cents bigint, direction text, kind text,
        category_slug text, installment jsonb, fx jsonb, hash text
      )
      where f.id is null;
  end if;
  -- Também repara uma relação primária que faltava. Nunca remove outra prova.
  insert into public.document_transactions (user_id, document_id, transaction_id)
    select v_usuario, v_salvo.id, p.id from jsonb_to_recordset(v_pares) as p(id uuid)
    union all
    select v_usuario, v_salvo.id, t.id
      from jsonb_to_recordset(v_faltantes) as f(id uuid, ord integer)
      join public.transactions t on t.user_id = v_usuario and t.hash = p_transacoes -> (f.ord - 1) ->> 'hash'
    on conflict do nothing;
  if (select count(*) from public.document_transactions dt
      where dt.user_id = v_usuario and dt.document_id = v_salvo.id) <> jsonb_array_length(p_transacoes) then
    raise exception 'Relação documento-transação incompleta' using errcode = '23514';
  end if;
  if v_metadata then
    update public.documents set
      content_hash_v2 = v_atualizado.content_hash_v2,
      period_start = v_atualizado.period_start, period_end = v_atualizado.period_end,
      declared_total = v_atualizado.declared_total, declared_income = v_atualizado.declared_income,
      declared_expense = v_atualizado.declared_expense, end_balance_cents = v_atualizado.end_balance_cents,
      next_close_date = v_atualizado.next_close_date, next_invoice_balance = v_atualizado.next_invoice_balance,
      total_open_balance = v_atualizado.total_open_balance,
      future_installments_total = v_atualizado.future_installments_total, conferencia = v_atualizado.conferencia
      where id = v_salvo.id and user_id = v_usuario;
  end if;
  return v_alteracoes || '{"status":"revisado"}';
end;
$$;

revoke all on function public.revisar_documento_atomico(jsonb, jsonb, jsonb, text) from public, authenticated;
grant execute on function public.revisar_documento_atomico(jsonb, jsonb, jsonb, text) to authenticated;

commit;
