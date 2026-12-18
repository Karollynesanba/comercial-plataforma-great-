-- Keeps the existing shared Quadro data intact while restricting access to
-- signed-in, active commercial profiles only.

-- Align existing Supabase Auth accounts with the commercial roster. Accounts
-- that do not yet exist in auth.users are intentionally left untouched.
with commercial_roster(email, full_name, commercial_role) as (
  values
    ('pedro.henrique.56789@gmail.com', 'Pedro Henrique', 'CLOSER'::public.commercial_role),
    ('joseherbert103@gmail.com', 'Jose Herbert', 'SDR'::public.commercial_role),
    ('alanribeiropessoal@gmail.com', 'Alan', 'SDR'::public.commercial_role),
    ('cleristonfelipe711@gmail.com', 'Cleriston', 'SDR'::public.commercial_role),
    ('raulcadena.eng@gmail.com', 'Raul', 'SDR'::public.commercial_role),
    ('th1627272627@gmail.com', 'Thiago Henrique', 'SDR'::public.commercial_role),
    ('ph283a@gmail.com', 'Xavier', 'SDR'::public.commercial_role),
    ('joaovitordasilvacintra@gmail.com', 'João Vitor', 'SDR'::public.commercial_role),
    ('pedroojuann1@gmail.com', 'Pedro Juan', 'CLOSER'::public.commercial_role),
    ('brunogomrdtjf@gmail.com', 'Bruno', 'CLOSER'::public.commercial_role),
    ('cledinhosport10@gmail.com', 'Cled', 'CLOSER'::public.commercial_role)
)
insert into public.profiles (id, email, full_name, commercial_role, is_active)
select auth_user.id, roster.email, roster.full_name, roster.commercial_role, true
from commercial_roster roster
join auth.users auth_user on lower(auth_user.email) = roster.email
on conflict (id) do update
set email = excluded.email,
    full_name = excluded.full_name,
    commercial_role = excluded.commercial_role,
    is_active = true,
    updated_at = now();

create or replace function public.is_commercial_quadro_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles profile
    where profile.id = auth.uid()
      and profile.is_active is true
      and profile.commercial_role is not null
  );
$$;

alter table public.quadro_tarefas enable row level security;
alter table public.quadro_config enable row level security;

drop policy if exists quadro_tarefas_commercial_access on public.quadro_tarefas;
create policy quadro_tarefas_commercial_access
on public.quadro_tarefas
for all
to authenticated
using (public.is_commercial_quadro_user())
with check (public.is_commercial_quadro_user());

drop policy if exists quadro_config_commercial_access on public.quadro_config;
create policy quadro_config_commercial_access
on public.quadro_config
for all
to authenticated
using (public.is_commercial_quadro_user())
with check (public.is_commercial_quadro_user());

drop policy if exists quadro_storage_access on storage.objects;
create policy quadro_storage_access
on storage.objects
for all
to authenticated
using (
  bucket_id = 'quadro-anexos'
  and public.is_commercial_quadro_user()
)
with check (
  bucket_id = 'quadro-anexos'
  and public.is_commercial_quadro_user()
);
