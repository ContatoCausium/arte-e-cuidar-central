-- Dados iniciais da demonstração: a organização e as 4 unidades com nomes neutros.
-- Nenhum residente real. O quarto de teste cedido pelo Bruno entra como ambiente "Quarto de teste".
insert into public.organizations (id, name) values ('00000000-0000-4000-a000-000000000001', 'Arte & Cuidar') on conflict do nothing;
insert into public.units (id, organization_id, code, name) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000001', 'UN', 'Unidade Norte'),
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-a000-000000000001', 'US', 'Unidade Sul'),
  ('00000000-0000-4000-b000-000000000003', '00000000-0000-4000-a000-000000000001', 'UL', 'Unidade Leste'),
  ('00000000-0000-4000-b000-000000000004', '00000000-0000-4000-a000-000000000001', 'UO', 'Unidade Oeste')
on conflict do nothing;
insert into public.environments (unit_id, name, kind, beds, privacy) values
  ('00000000-0000-4000-b000-000000000001', 'Quarto de teste', 'quarto', 2, 'pendente'),
  ('00000000-0000-4000-b000-000000000001', 'Banheiro social', 'banheiro', 0, 'bloqueado');
-- O primeiro usuário (Filipi ou Bruno) vira proprietário com:
-- insert into public.memberships (user_id, organization_id, role, display_name)
--   values ('<id do usuário em auth.users>', '00000000-0000-4000-a000-000000000001', 'owner', 'Nome');
