-- Funções só para quem está logado; ninguém anônimo chama RPC.
do $$
declare f text;
begin
  foreach f in array array[
    'public.act_on_incident(uuid, text, int, text)', 'public.create_edge_agent(uuid, text)',
    'public.can_edit_unit(uuid, text)', 'public.can_see_unit(uuid)', 'public.module_level(uuid, text)', 'public.unit_org(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke execute on function public.block_bathroom_camera() from public, anon, authenticated;
