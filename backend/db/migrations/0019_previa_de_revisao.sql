-- Compara as evidências na mesma trava que protege o token de revisão.
begin;

create function public.prever_revisao_documento(
  p_conta jsonb, p_documento jsonb, p_transacoes jsonb, p_documento_esperado uuid
) returns jsonb
language plpgsql security invoker set search_path = pg_catalog, pg_temp
as $$
declare
  v_usuario uuid := public.usuario_da_importacao();
  v_conferencia_salva jsonb;
  v_fechamento_salvo date;
  v_previa jsonb;
begin
  if v_usuario is null then
    raise exception 'Sem sessão' using errcode = '28000';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_usuario::text, 0));
  select d.conferencia, d.next_close_date into v_conferencia_salva, v_fechamento_salvo
    from public.documents d
    where d.user_id = v_usuario and d.file_hash = p_documento ->> 'file_hash'
      and (p_documento_esperado is null or d.id = p_documento_esperado);

  if not found and p_documento_esperado is not null then
    return '{"status":"indisponivel","motivo":"pdf-diferente"}'::jsonb;
  end if;

  v_previa := public.revisar_documento_atomico(p_conta, p_documento, p_transacoes, null);
  if v_previa ->> 'status' is distinct from 'previa' then
    return v_previa;
  end if;

  return v_previa || jsonb_build_object(
    'antes', (v_previa -> 'antes') || jsonb_build_object(
      'evidencia', v_conferencia_salva -> 'evidencia',
      'proximoFechamento', v_fechamento_salvo,
      'statusConferencia', v_conferencia_salva ->> 'status'
    ),
    'depois', (v_previa -> 'depois') || jsonb_build_object(
      'evidencia', p_documento -> 'conferencia' -> 'evidencia',
      'proximoFechamento', (p_documento ->> 'next_close_date')::date,
      'statusConferencia', p_documento -> 'conferencia' ->> 'status'
    )
  );
end;
$$;

revoke all on function public.prever_revisao_documento(jsonb, jsonb, jsonb, uuid) from public, authenticated;
grant execute on function public.prever_revisao_documento(jsonb, jsonb, jsonb, uuid) to authenticated;

commit;
