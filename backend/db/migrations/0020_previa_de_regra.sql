begin;

alter table public.transactions add column categoria_manual boolean not null default false;

create function public.registrar_categoria_manual() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if current_user = 'authenticated' and new.category_slug is distinct from old.category_slug then
    new.categoria_manual := true;
  end if;
  return new;
end;
$$;
revoke all on function public.registrar_categoria_manual() from public, authenticated;
create trigger transactions_registrar_categoria_manual before update of category_slug on public.transactions
  for each row execute function public.registrar_categoria_manual();

create trigger merchant_rules_travar_historico
  before insert or update or delete on public.merchant_rules
  for each statement execute function public.travar_historico_usuario();

create function public.recorte_para_regra_do_usuario(p_usuario uuid) returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with transacoes as (
    select t.id, t.date, t.description, t.kind, t.amount_cents, t.category_slug, t.categoria_manual,
      coalesce(a.bank, 'desconhecido') as bank
    from public.transactions t
    left join public.accounts a on a.id = t.account_id and a.user_id = p_usuario
    where t.user_id = p_usuario
  ), regras as (
    select r.id, r.padrao, r.match_type as tipo, r.categoria, r.prioridade, r.created_at
    from public.merchant_rules r where r.user_id = p_usuario
  ), recorte as (
    select jsonb_build_object(
      'transacoes', coalesce((select jsonb_agg(to_jsonb(t) order by t.date desc, t.id) from transacoes t), '[]'::jsonb),
      'regras', coalesce((select jsonb_agg(to_jsonb(r) - 'id' - 'created_at' order by r.created_at desc, r.id) from regras r), '[]'::jsonb)
    ) as dados
  )
  select dados || jsonb_build_object('versao', md5(dados::text)) from recorte
$$;
revoke all on function public.recorte_para_regra_do_usuario(uuid) from public, authenticated;

create function public.recorte_para_regra() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.user_id())::uuid;
begin
  if v_usuario is null then raise exception 'Sem sessão' using errcode = '28000'; end if;
  return public.recorte_para_regra_do_usuario(v_usuario);
end;
$$;
revoke all on function public.recorte_para_regra() from public;
grant execute on function public.recorte_para_regra() to authenticated;

create function public.aplicar_regra_ao_historico(p_regra jsonb, p_versao text, p_ids uuid[]) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.user_id())::uuid;
  v_recorte jsonb;
  v_total integer;
begin
  if v_usuario is null then raise exception 'Sem sessão' using errcode = '28000'; end if;
  if p_versao is null or p_ids is null or cardinality(p_ids) = 0 then
    raise exception 'Prévia inválida' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_usuario::text, 0));
  -- Transações, contas e regras usam a mesma trava nos gatilhos de escrita.
  v_recorte := public.recorte_para_regra_do_usuario(v_usuario);
  if v_recorte ->> 'versao' is distinct from p_versao then
    return jsonb_build_object('mudou', true, 'recorte', v_recorte);
  end if;
  perform public.salvar_regra_atomica(p_regra);
  update public.transactions t set category_slug = p_regra ->> 'categoria'
    where t.user_id = v_usuario and not t.categoria_manual and t.id = any(p_ids)
      and coalesce(t.category_slug, 'outros') <> p_regra ->> 'categoria';
  get diagnostics v_total = row_count;
  if v_total <> cardinality(p_ids) then
    raise exception 'O histórico não coincide com a prévia' using errcode = '22023';
  end if;
  return jsonb_build_object('mudou', false, 'total', v_total);
end;
$$;
revoke all on function public.aplicar_regra_ao_historico(jsonb, text, uuid[]) from public;
grant execute on function public.aplicar_regra_ao_historico(jsonb, text, uuid[]) to authenticated;

commit;
