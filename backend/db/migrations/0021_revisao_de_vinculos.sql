begin;

create table public.revisoes_vinculos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  tipo text not null check (tipo in ('transferencia', 'quitacao', 'estorno')),
  origem uuid not null,
  contraparte uuid,
  prova_origem uuid not null,
  prova_destino uuid not null,
  competencia text not null,
  desfeito boolean not null default false,
  check ((tipo = 'quitacao') = (contraparte is null)),
  check (contraparte is null or contraparte <> origem)
);
alter table public.revisoes_vinculos enable row level security;
create policy revisoes_vinculos_do_usuario on public.revisoes_vinculos
  for select to authenticated using ((select auth.user_id())::uuid = user_id);
revoke all on public.revisoes_vinculos from public, authenticated;
grant select on public.revisoes_vinculos to authenticated;
create index revisoes_vinculos_usuario_idx on public.revisoes_vinculos (user_id, tipo, origem);

-- Os ids das provas permanecem após exclusão para explicar a perda de sustentação.
-- Só as RPCs escrevem nesta tabela e conferem as duas pontas sob a trava do usuário.
create function public.texto_para_vinculo(p_texto text) returns text
language sql immutable security invoker set search_path = ''
as $$
  select translate(upper(p_texto),
    'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'AAAAAEEEEIIIIOOOOOUUUUC')
$$;

create function public.candidatos_de_quitacao(p_usuario uuid)
returns table (origem uuid, fatura uuid)
language sql stable security invoker set search_path = ''
as $$
  select t.id, f.id
  from public.transactions t
  join public.accounts a on a.id = t.account_id and a.user_id = p_usuario and a.type = 'checking'
  join public.documents e on e.id = t.document_id and e.user_id = p_usuario and e.doc_type = 'extrato'
  join public.documents f on f.user_id = p_usuario and f.doc_type = 'fatura'
    and f.declared_total = t.amount_cents and f.declared_total > 0
    and f.period_end between t.date - 7 and t.date + 7
  join public.accounts c on c.id = f.account_id and c.user_id = p_usuario and c.type = 'credit_card'
  where t.user_id = p_usuario and not t.vinculo_manual
    and t.vinculo_kind_original in ('expense', 'card_payment')
    and (
      public.texto_para_vinculo(t.description) ~ '(PAGAMENTO DE FATURA|PAGAMENTO FATURA|PAGTO FATURA|GASTOS CARTAO DE CREDITO)'
      or (public.texto_para_vinculo(t.description) ~ '(^|[^A-Z])(PIX|BOLETO)([^A-Z]|$)'
        and public.texto_para_vinculo(t.description) ~ case c.bank
          when 'mercadopago' then '(MERCADO ?PAGO)'
          when 'nubank' then '(NU PAGAMENTOS|NUBANK)'
        end)
    )
$$;

create function public.candidatos_de_transferencia(p_usuario uuid)
returns table (origem uuid, contraparte uuid)
language sql stable security invoker set search_path = ''
as $$
  with elegiveis as (
    select t.id, t.account_id, t.date, t.amount_cents
    from public.transactions t
    join public.accounts a on a.id = t.account_id and a.user_id = p_usuario and a.type = 'checking'
    join public.documents d on d.id = t.document_id and d.user_id = p_usuario and d.doc_type = 'extrato'
    where t.user_id = p_usuario and not t.vinculo_manual and t.kind <> 'card_payment'
      and t.vinculo_kind_original in ('expense', 'income') and t.amount_cents <> 0
      and public.texto_para_vinculo(t.description) ~ '(^|[^A-Z])(PIX|TED|DOC|TRANSFERENCIA)([^A-Z]|$)'
  )
  select a.id, b.id from elegiveis a
  join elegiveis b on a.account_id <> b.account_id and a.amount_cents::numeric = -(b.amount_cents::numeric)
    and b.date between a.date - 2 and a.date + 2
  where a.amount_cents > 0
$$;

create function public.descricao_para_estorno(p_texto text) returns text
language sql immutable security invoker set search_path = ''
as $$
  select btrim(regexp_replace(
    regexp_replace(public.texto_para_vinculo(p_texto),
      '^(ESTORNO|CANCELAMENTO|REEMBOLSO|CREDITO)( DE| DA| DO)?([: -]+)|([: -]+)(ESTORNO|CANCELAMENTO|REEMBOLSO)$', '', 'g'),
    '[^A-Z0-9]+', ' ', 'g'))
$$;

create function public.candidatos_de_estorno(p_usuario uuid)
returns table (origem uuid, contraparte uuid, cabe boolean)
language sql stable security invoker set search_path = ''
as $$
  select e.id, c.id, c.amount_cents::numeric >= -(e.amount_cents::numeric)
  from public.transactions e
  join public.transactions c on c.user_id = p_usuario and c.account_id = e.account_id
    and c.date between e.date - 365 and e.date and c.kind = 'expense' and c.amount_cents > 0
  join public.documents d on d.id = c.document_id and d.user_id = p_usuario
  join public.documents f on f.id = e.document_id and f.user_id = p_usuario and f.doc_type = d.doc_type
  where e.user_id = p_usuario and e.amount_cents < 0 and (
    f.doc_type = 'fatura' and e.kind = 'expense'
    or f.doc_type = 'extrato' and e.kind in ('income', 'expense') and
      public.texto_para_vinculo(e.description) ~ '^(ESTORNO|CANCELAMENTO|REEMBOLSO)([ :.-]+)|([ :.-]+)(ESTORNO|CANCELAMENTO|REEMBOLSO)$'
  )
    and length(public.descricao_para_estorno(e.description)) >= 4
    and public.descricao_para_estorno(e.description) = public.descricao_para_estorno(c.description)
$$;

create function public.revisao_tem_provas(r public.revisoes_vinculos) returns boolean
language sql stable security invoker set search_path = ''
as $$
  select exists (select 1 from public.document_transactions dt
    where dt.user_id = r.user_id and dt.transaction_id = r.origem and dt.document_id = r.prova_origem)
    and case when r.tipo = 'quitacao' then
      exists (select 1 from public.documents d where d.user_id = r.user_id and d.id = r.prova_destino)
    else exists (select 1 from public.document_transactions dt
      where dt.user_id = r.user_id and dt.transaction_id = r.contraparte and dt.document_id = r.prova_destino)
    end
$$;

create function public.revisao_sustentada(r public.revisoes_vinculos) returns boolean
language sql stable security invoker set search_path = ''
as $$
  select not r.desfeito and public.revisao_tem_provas(r) and case r.tipo
    when 'quitacao' then exists (select 1 from public.candidatos_de_quitacao(r.user_id) q
      where q.origem = r.origem and q.fatura = r.prova_destino)
    when 'transferencia' then exists (select 1 from public.candidatos_de_transferencia(r.user_id) t
      where t.origem = r.origem and t.contraparte = r.contraparte)
    else exists (select 1 from public.candidatos_de_estorno(r.user_id) e
      where e.origem = r.origem and e.contraparte = r.contraparte and e.cabe)
  end
$$;

create or replace function public.reconciliar_vinculos_usuario(p_usuario uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_usuario is null then return; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_usuario::text, 0));

  update public.transactions set kind = vinculo_kind_original,
    vinculo_document_id = null, vinculo_transacao_id = null, vinculo_criterio = null
    where user_id = p_usuario and vinculo_criterio is not null;

  update public.transactions t set kind = 'card_payment',
    vinculo_document_id = r.prova_destino, vinculo_criterio = 'quitacao-fatura'
    from public.revisoes_vinculos r
    where t.user_id = p_usuario and r.user_id = p_usuario and r.tipo = 'quitacao'
      and t.id = r.origem and public.revisao_sustentada(r);

  update public.transactions t set kind = 'internal_transfer', vinculo_criterio = 'transferencia-pareada',
    vinculo_transacao_id = case when t.id = r.origem then r.contraparte else r.origem end
    from public.revisoes_vinculos r
    where t.user_id = p_usuario and r.user_id = p_usuario and r.tipo = 'transferencia'
      and t.id in (r.origem, r.contraparte) and public.revisao_sustentada(r);

  with candidatos as (
    select q.*, count(*) over (partition by q.origem) as por_transacao, count(*) over (partition by q.fatura) as por_fatura
    from public.candidatos_de_quitacao(p_usuario) q
    where not exists (select 1 from public.revisoes_vinculos r where r.user_id = p_usuario and r.tipo <> 'estorno'
      and (q.origem in (r.origem, r.contraparte) or r.tipo = 'quitacao' and not r.desfeito and r.prova_destino = q.fatura))
  )
  update public.transactions t set kind = 'card_payment', vinculo_document_id = c.fatura, vinculo_criterio = 'quitacao-fatura'
    from candidatos c where t.user_id = p_usuario and t.id = c.origem and c.por_transacao = 1 and c.por_fatura = 1;

  with candidatos as (
    select p.*, count(*) over (partition by p.origem) as por_origem, count(*) over (partition by p.contraparte) as por_contraparte
    from public.candidatos_de_transferencia(p_usuario) p
    where not exists (select 1 from public.revisoes_vinculos r where r.user_id = p_usuario and r.tipo <> 'estorno'
      and (p.origem in (r.origem, r.contraparte) or p.contraparte in (r.origem, r.contraparte)))
  )
  update public.transactions t set kind = 'internal_transfer', vinculo_criterio = 'transferencia-pareada',
    vinculo_transacao_id = case when t.id = c.origem then c.contraparte else c.origem end
    from candidatos c where t.user_id = p_usuario and t.id in (c.origem, c.contraparte)
      and c.por_origem = 1 and c.por_contraparte = 1;
end;
$$;

revoke all on function public.texto_para_vinculo(text), public.descricao_para_estorno(text),
  public.candidatos_de_quitacao(uuid), public.candidatos_de_transferencia(uuid), public.candidatos_de_estorno(uuid),
  public.revisao_tem_provas(public.revisoes_vinculos), public.revisao_sustentada(public.revisoes_vinculos)
  from public, authenticated;

create function public.estornos_confirmados(p_usuario uuid, p_compra uuid) returns numeric
language sql stable security invoker set search_path = ''
as $$
  select coalesce(sum(-(t.amount_cents::numeric)), 0)
  from public.revisoes_vinculos r
  join public.transactions t on t.id = r.origem and t.user_id = p_usuario
  where r.user_id = p_usuario and r.tipo = 'estorno' and r.contraparte = p_compra
    and public.revisao_sustentada(r)
$$;
revoke all on function public.estornos_confirmados(uuid, uuid) from public, authenticated;

create function public.ler_revisoes_vinculos(p_competencia text default null, p_transacao uuid default null) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.user_id())::uuid;
begin
  if v_usuario is null then raise exception 'Sem sessão' using errcode = '28000'; end if;
  return (
    with quitacoes as (
      select q.*, count(*) over (partition by q.origem) as por_origem, count(*) over (partition by q.fatura) as por_destino
      from public.candidatos_de_quitacao(v_usuario) q
    ), transferencias as (
      select p.*, count(*) over (partition by p.origem) as por_origem, count(*) over (partition by p.contraparte) as por_destino
      from public.candidatos_de_transferencia(v_usuario) p
    ), candidatos as (
      select 'quitacao'::text as tipo, q.origem, q.fatura as destino, true as cabe from quitacoes q
        where q.por_origem > 1 or q.por_destino > 1
      union all
      select 'transferencia', p.origem, p.contraparte, true from transferencias p
        where p.por_origem > 1 or p.por_destino > 1
      union all
      select 'estorno', e.origem, e.contraparte, e.cabe and
        c.amount_cents::numeric - public.estornos_confirmados(v_usuario, c.id) >= -(t.amount_cents::numeric)
      from public.candidatos_de_estorno(v_usuario) e
      join public.transactions c on c.id = e.contraparte and c.user_id = v_usuario
      join public.transactions t on t.id = e.origem and t.user_id = v_usuario
    ), escolhas as (
      select r.*, public.revisao_sustentada(r) as sustentada
      from public.revisoes_vinculos r where r.user_id = v_usuario and not r.desfeito
    ), abertas as (
      select c.tipo, c.origem, c.destino, c.cabe
      from candidatos c
      join public.transactions t on t.id = c.origem and t.user_id = v_usuario
      join public.documents d on d.id = t.document_id and d.user_id = v_usuario
      where (p_competencia is null or to_char(coalesce(d.period_end, t.date), 'YYYY-MM') = p_competencia)
        and (p_transacao is null or p_transacao in (c.origem, c.destino))
        and not exists (select 1 from escolhas r where
          (c.tipo = 'estorno' and r.tipo = 'estorno' and c.origem = r.origem)
          or (c.tipo <> 'estorno' and r.tipo <> 'estorno' and
            (c.origem in (r.origem, r.contraparte)
              or c.tipo = 'transferencia' and c.destino in (r.origem, r.contraparte)
              or c.tipo = 'quitacao' and r.tipo = 'quitacao' and c.destino = r.prova_destino)))
    )
    select jsonb_build_object(
      'candidatos', coalesce((select jsonb_agg(to_jsonb(a) order by a.tipo, a.origem, a.destino) from abertas a), '[]'::jsonb),
      'escolhas', coalesce((
        select jsonb_agg(to_jsonb(r) - 'user_id' - 'desfeito' order by r.tipo, r.origem, r.id)
        from escolhas r
        where (p_competencia is null or r.competencia = p_competencia or not r.sustentada)
          and (p_transacao is null or p_transacao in (r.origem, r.contraparte)
            or r.tipo = 'estorno' and r.contraparte in (select e.contraparte from escolhas e
              where e.tipo = 'estorno' and e.origem = p_transacao))
      ), '[]'::jsonb)
    )
  );
end;
$$;

create function public.confirmar_revisao_vinculo(p_tipo text, p_origem uuid, p_destino uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.user_id())::uuid;
  v_origem public.transactions;
  v_destino public.transactions;
  v_revisao public.revisoes_vinculos;
  v_prova uuid;
  v_data date;
  v_id uuid;
begin
  if v_usuario is null then raise exception 'Sem sessão' using errcode = '28000'; end if;
  if p_tipo is null or p_tipo not in ('quitacao', 'transferencia', 'estorno') then
    raise exception 'Tipo de revisão inválido' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_usuario::text, 0));
  select r.id into v_id from public.revisoes_vinculos r
    where r.user_id = v_usuario and not r.desfeito and r.tipo = p_tipo and r.origem = p_origem
      and coalesce(r.contraparte, r.prova_destino) = p_destino and public.revisao_sustentada(r);
  if v_id is not null then return v_id; end if;

  select * into strict v_origem from public.transactions t where t.user_id = v_usuario and t.id = p_origem;
  if p_tipo = 'quitacao' then
    v_prova := p_destino;
  else
    select * into strict v_destino from public.transactions t where t.user_id = v_usuario and t.id = p_destino;
    v_prova := v_destino.document_id;
  end if;
  select d.period_end into v_data from public.documents d where d.user_id = v_usuario and d.id = v_origem.document_id;
  v_revisao.user_id := v_usuario;
  v_revisao.tipo := p_tipo;
  v_revisao.origem := p_origem;
  v_revisao.contraparte := v_destino.id;
  v_revisao.prova_origem := v_origem.document_id;
  v_revisao.prova_destino := v_prova;
  v_revisao.competencia := to_char(coalesce(v_data, v_origem.date), 'YYYY-MM');
  v_revisao.desfeito := false;

  if not public.revisao_sustentada(v_revisao)
    or not exists (
      select 1 from jsonb_to_recordset(public.ler_revisoes_vinculos(v_revisao.competencia, null) -> 'candidatos')
        as c(tipo text, origem uuid, destino uuid, cabe boolean)
      where c.tipo = p_tipo and c.origem = p_origem and c.destino = p_destino and c.cabe
    ) then
    raise exception 'As provas mudaram durante a revisão' using errcode = '22023';
  end if;

  insert into public.revisoes_vinculos (user_id, tipo, origem, contraparte, prova_origem, prova_destino, competencia)
    values (v_usuario, p_tipo, p_origem, v_destino.id, v_origem.document_id, v_prova, v_revisao.competencia)
    returning id into v_id;
  if p_tipo <> 'estorno' then perform public.reconciliar_vinculos_usuario(v_usuario); end if;
  return v_id;
end;
$$;

create function public.desfazer_revisao_vinculo(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.user_id())::uuid;
  v_tipo text;
begin
  if v_usuario is null then raise exception 'Sem sessão' using errcode = '28000'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_usuario::text, 0));
  update public.revisoes_vinculos r set desfeito = true
    where r.user_id = v_usuario and r.id = p_id and not r.desfeito returning tipo into v_tipo;
  if v_tipo <> 'estorno' then perform public.reconciliar_vinculos_usuario(v_usuario); end if;
end;
$$;

revoke all on function public.ler_revisoes_vinculos(text, uuid),
  public.confirmar_revisao_vinculo(text, uuid, uuid), public.desfazer_revisao_vinculo(uuid) from public;
grant execute on function public.ler_revisoes_vinculos(text, uuid),
  public.confirmar_revisao_vinculo(text, uuid, uuid), public.desfazer_revisao_vinculo(uuid) to authenticated;

do $$
declare v_usuario uuid;
begin
  for v_usuario in select distinct user_id from public.transactions loop
    perform public.reconciliar_vinculos_usuario(v_usuario);
  end loop;
end;
$$;

commit;
