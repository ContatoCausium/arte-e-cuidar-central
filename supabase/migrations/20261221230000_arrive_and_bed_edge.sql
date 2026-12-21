-- Chegada da equipe ao ambiente e aviso de quem está se levantando do leito.
-- As duas funções já existem: aqui só mudam os casos aceitos. As permissões de execução continuam as mesmas.

-- "arrive" registra a chegada da equipe ao ambiente: só depois do acionamento, uma vez por alerta, sem mudar o estado.
create or replace function public.act_on_incident(p_id uuid, p_action text, p_expected_version int, p_note text default null)
returns public.incidents language plpgsql security definer set search_path = public as $$
declare
  inc public.incidents;
  me text;
  next_status text;
  prev_status text;
begin
  select * into inc from public.incidents where id = p_id for update;
  if not found or not public.can_edit_unit(inc.unit_id, 'central') then
    raise exception 'Sem permissão para este incidente.';
  end if;
  if inc.version <> p_expected_version then
    raise exception 'Outra pessoa já mexeu neste alerta. Atualize a tela.';
  end if;
  select display_name into me from public.memberships where user_id = auth.uid() and organization_id = public.unit_org(inc.unit_id);
  prev_status := inc.status;
  next_status := case p_action
    when 'assign' then case when inc.status = 'open' then 'assigned' end
    when 'confirm' then case when inc.status = 'assigned' and inc.assignee = auth.uid() then 'confirmed' end
    when 'false_alarm' then case when inc.status = 'assigned' and inc.assignee = auth.uid() then 'false_alarm' end
    when 'escalate' then case when inc.status in ('assigned', 'confirmed') and inc.assignee = auth.uid() and coalesce(trim(p_note), '') <> '' then 'escalated' end
    when 'resolve' then case when inc.status in ('confirmed', 'escalated') and inc.assignee = auth.uid() then 'resolved' end
    when 'call' then case when inc.status in ('assigned', 'confirmed', 'escalated') and inc.assignee = auth.uid() and coalesce(trim(p_note), '') <> '' then inc.status end
    when 'arrive' then case when inc.status = 'escalated' and inc.assignee = auth.uid()
      and not exists (select 1 from public.incident_events e where e.incident_id = p_id and e.action = 'arrive') then inc.status end
    when 'note' then case when inc.status not in ('false_alarm', 'resolved') and coalesce(trim(p_note), '') <> '' then inc.status end
  end;
  if next_status is null then
    raise exception 'Ação % não permitida no estado %.', p_action, inc.status;
  end if;
  update public.incidents set
    status = next_status,
    assignee = case when p_action = 'assign' then auth.uid() else assignee end,
    version = version + 1
  where id = p_id returning * into inc;
  insert into public.incident_events (incident_id, actor, actor_name, action, note, from_status, to_status)
  values (p_id, auth.uid(), coalesce(me, 'Operador'), p_action, nullif(trim(p_note), ''), prev_status, next_status);
  return inc;
end $$;

-- Alerta de teste: sempre marcado como simulado, para treinar a equipe sem câmera ligada.
create or replace function public.create_test_incident(p_environment uuid, p_type text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  env public.environments;
  sev text;
  me text;
  new_id uuid;
begin
  select * into env from public.environments where id = p_environment;
  if not found or not public.can_edit_unit(env.unit_id, 'central') then raise exception 'Sem permissão.'; end if;
  if env.kind = 'banheiro' then raise exception 'Banheiro não recebe alertas.'; end if;
  sev := case p_type
    when 'fall' then 'critical' when 'person_on_floor' then 'critical' when 'bed_stand' then 'high' when 'bed_exit' then 'high'
    when 'bed_edge' then 'high'
    when 'no_motion' then 'medium' when 'camera_unstable' then 'low' when 'camera_offline' then 'medium' when 'low_quality' then 'low'
    when 'gateway_offline' then 'high' when 'service_degraded' then 'medium' end;
  if sev is null then raise exception 'Tipo de evento desconhecido.'; end if;
  select display_name into me from public.memberships where user_id = auth.uid() and organization_id = public.unit_org(env.unit_id);
  insert into public.incidents (unit_id, environment_id, type, severity, detected_at, model, simulated)
  values (env.unit_id, env.id, p_type, sev, now(), 'Alerta de teste', true) returning id into new_id;
  insert into public.incident_events (incident_id, actor, actor_name, action, note, to_status)
  values (new_id, auth.uid(), coalesce(me, 'Operador'), 'detected', 'Alerta de teste criado manualmente', 'open');
  return new_id;
end $$;
