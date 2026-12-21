-- Central Inteligente de Monitoramento: base multi-organização.
-- Isolamento por organização e por unidade em RLS. Nenhum segredo de câmera fica no banco:
-- a senha do stream fica só no computador da unidade (edge); aqui guardamos apenas o nome da credencial.

create extension if not exists pgcrypto;

-- ——— Organização, pessoas e acesso ———
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create type public.role as enum ('owner', 'admin', 'gestor', 'supervisor', 'operator', 'auditor');

create table public.memberships (
  user_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  role public.role not null,
  display_name text not null,
  -- null = todas as unidades da organização
  unit_ids uuid[],
  -- { "central": "edit", "cameras": "view", ... }; ausente = sem acesso
  modules jsonb not null default '{}'::jsonb,
  status text not null default 'ativo' check (status in ('ativo', 'convidado', 'inativo')),
  created_at timestamptz not null default now(),
  primary key (user_id, organization_id)
);

-- ——— Cadastro ———
create table public.units (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  code text not null,
  name text not null,
  address text not null default '',
  phone text not null default '',
  status text not null default 'ativo' check (status in ('ativo', 'inativo')),
  created_at timestamptz not null default now(),
  unique (organization_id, code)
);

create type public.env_kind as enum ('quarto', 'banheiro', 'convivencia', 'corredor', 'outro');
create type public.privacy_gate as enum ('aprovado', 'pendente', 'bloqueado');

create table public.environments (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units (id) on delete restrict,
  name text not null,
  kind public.env_kind not null,
  beds int not null default 0 check (beds >= 0),
  -- banheiro nasce bloqueado e não pode receber câmera (ver trigger abaixo)
  privacy public.privacy_gate not null default 'pendente',
  status text not null default 'ativo' check (status in ('ativo', 'inativo')),
  created_at timestamptz not null default now()
);

-- ——— Edge e câmeras ———
create table public.edge_agents (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units (id) on delete restrict,
  name text not null,
  -- sha256 do token do agente; o token em si só existe no computador da unidade
  token_hash text not null unique,
  version text,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create type public.device_kind as enum ('CAMERA', 'DVR', 'NVR', 'EDGE');
create type public.device_health as enum ('online', 'unstable', 'offline', 'unknown');

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units (id) on delete restrict,
  environment_id uuid references public.environments (id) on delete restrict,
  code text not null,
  kind public.device_kind not null default 'CAMERA',
  vendor text not null default '',
  model text not null default '',
  -- conexão (sem senha): host na rede da unidade, porta RTSP, canal do gravador e caminho do stream
  source text check (source in ('DIRECT_IP', 'RECORDER_CHANNEL')),
  host text,
  rtsp_port int check (rtsp_port between 1 and 65535),
  recorder_id uuid references public.devices (id),
  channel int check (channel between 1 and 64),
  stream text not null default 'sub' check (stream in ('main', 'sub')),
  rtsp_path text,
  -- nome da credencial no edge (ex.: "gravador_quarto_teste"); nunca a senha
  credential_ref text,
  fps_target int not null default 5,
  zones jsonb,
  health public.device_health not null default 'unknown',
  last_frame_at timestamptz,
  last_heartbeat_at timestamptz,
  fps numeric,
  status text not null default 'ativo' check (status in ('ativo', 'inativo')),
  created_at timestamptz not null default now(),
  unique (unit_id, code)
);

create function public.block_bathroom_camera() returns trigger language plpgsql set search_path = public as $$
begin
  if new.environment_id is not null and exists (
    select 1 from public.environments e where e.id = new.environment_id and (e.kind = 'banheiro' or e.privacy = 'bloqueado')
  ) then
    raise exception 'Câmera em banheiro ou ambiente bloqueado não é permitida sem aprovação específica (e máscara nas partes íntimas).';
  end if;
  return new;
end $$;
create trigger devices_block_bathroom before insert or update on public.devices
  for each row execute function public.block_bathroom_camera();

-- ——— Detecção e incidentes ———
create table public.detections (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices (id) on delete restrict,
  unit_id uuid not null references public.units (id),
  type text not null,
  score numeric check (score >= 0 and score <= 1),
  model text not null,
  detected_at timestamptz not null,
  -- caminho no bucket privado "evidence"; pode ser nulo (evento sem imagem)
  snapshot_path text,
  created_at timestamptz not null default now()
);

create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units (id),
  environment_id uuid references public.environments (id),
  device_id uuid references public.devices (id),
  detection_id uuid references public.detections (id),
  type text not null,
  severity text not null check (severity in ('critical', 'high', 'medium', 'low')),
  status text not null default 'open' check (status in ('open', 'assigned', 'confirmed', 'escalated', 'false_alarm', 'resolved')),
  assignee uuid references auth.users (id),
  detected_at timestamptz not null,
  score numeric,
  model text not null,
  simulated boolean not null default false,
  version int not null default 1,
  created_at timestamptz not null default now()
);
create index incidents_open on public.incidents (unit_id, status, detected_at desc);

-- Linha do tempo: só cresce. Ninguém edita nem apaga.
create table public.incident_events (
  id bigint generated always as identity primary key,
  incident_id uuid not null references public.incidents (id),
  at timestamptz not null default now(),
  actor uuid references auth.users (id),
  actor_name text not null,
  action text not null,
  note text,
  from_status text,
  to_status text
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations (id),
  at timestamptz not null default now(),
  actor uuid references auth.users (id),
  actor_name text not null,
  area text not null,
  action text not null,
  target text,
  reason text,
  detail jsonb
);

-- ——— Funções de acesso ———
create function public.unit_org(u uuid) returns uuid language sql stable security definer set search_path = public as $$
  select organization_id from public.units where id = u
$$;

create function public.can_see_unit(u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m
    where m.user_id = auth.uid() and m.status = 'ativo' and m.organization_id = public.unit_org(u)
      and (m.unit_ids is null or u = any (m.unit_ids))
  )
$$;

create function public.module_level(org uuid, module text) returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select case when m.role = 'owner' then 'edit' else m.modules ->> module end
       from public.memberships m where m.user_id = auth.uid() and m.organization_id = org and m.status = 'ativo'),
    'none')
$$;

create function public.can_edit_unit(u uuid, module text) returns boolean language sql stable security definer set search_path = public as $$
  select public.can_see_unit(u) and public.module_level(public.unit_org(u), module) = 'edit'
$$;

-- ——— RLS ———
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.units enable row level security;
alter table public.environments enable row level security;
alter table public.edge_agents enable row level security;
alter table public.devices enable row level security;
alter table public.detections enable row level security;
alter table public.incidents enable row level security;
alter table public.incident_events enable row level security;
alter table public.audit_log enable row level security;

create policy org_read on public.organizations for select using (
  exists (select 1 from public.memberships m where m.user_id = auth.uid() and m.organization_id = id and m.status = 'ativo'));

create policy membership_self on public.memberships for select using (user_id = auth.uid()
  or public.module_level(organization_id, 'usuarios') in ('view', 'edit'));
create policy membership_admin on public.memberships for all
  using (public.module_level(organization_id, 'usuarios') = 'edit')
  with check (public.module_level(organization_id, 'usuarios') = 'edit');

create policy units_read on public.units for select using (public.can_see_unit(id));
create policy units_write on public.units for update using (public.can_edit_unit(id, 'cadastro'));

create policy env_read on public.environments for select using (public.can_see_unit(unit_id));
create policy env_write on public.environments for all using (public.can_edit_unit(unit_id, 'cadastro')) with check (public.can_edit_unit(unit_id, 'cadastro'));

create policy edge_read on public.edge_agents for select using (public.can_see_unit(unit_id) and public.module_level(public.unit_org(unit_id), 'cameras') <> 'none');

create policy dev_read on public.devices for select using (public.can_see_unit(unit_id));
create policy dev_write on public.devices for all using (public.can_edit_unit(unit_id, 'cameras')) with check (public.can_edit_unit(unit_id, 'cameras'));

create policy det_read on public.detections for select using (public.can_see_unit(unit_id) and public.module_level(public.unit_org(unit_id), 'deteccoes') <> 'none');

create policy inc_read on public.incidents for select using (public.can_see_unit(unit_id) and public.module_level(public.unit_org(unit_id), 'central') <> 'none');
-- mudanças de estado passam pela função act_on_incident (versão otimista + timeline)

create policy ev_read on public.incident_events for select using (
  exists (select 1 from public.incidents i where i.id = incident_id and public.can_see_unit(i.unit_id)));

create policy audit_read on public.audit_log for select using (public.module_level(organization_id, 'auditoria') <> 'none');

-- ——— Ação do operador: uma transação, com checagem de versão e timeline ———
create function public.act_on_incident(p_id uuid, p_action text, p_expected_version int, p_note text default null)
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
    when 'note' then inc.status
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

-- ——— Tempo real para a fila da Central ———
alter publication supabase_realtime add table public.incidents, public.incident_events, public.devices;

-- ——— Bucket privado de evidências (quadros já sem pessoas identificáveis fora do escopo aprovado) ———
insert into storage.buckets (id, name, public) values ('evidence', 'evidence', false) on conflict do nothing;
create policy evidence_read on storage.objects for select using (
  bucket_id = 'evidence' and public.can_see_unit(((storage.foldername(name))[1])::uuid));

-- ——— Cadastro de agente do edge: o token aparece uma única vez, para colar no computador da unidade ———
create function public.create_edge_agent(p_unit uuid, p_name text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare tok text;
begin
  if not public.can_edit_unit(p_unit, 'cameras') then raise exception 'Sem permissão.'; end if;
  tok := 'aec_edge_' || encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.edge_agents (unit_id, name, token_hash) values (p_unit, p_name, encode(extensions.digest(tok, 'sha256'), 'hex'));
  insert into public.audit_log (organization_id, actor, actor_name, area, action, target)
  select public.unit_org(p_unit), auth.uid(), m.display_name, 'cameras', 'Agente do edge criado', p_name
    from public.memberships m where m.user_id = auth.uid() and m.organization_id = public.unit_org(p_unit);
  return tok;
end $$;
