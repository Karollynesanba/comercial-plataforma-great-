-- ===== Quadro Comercial =====

-- Função de acesso: perfil ativo com commercial_role ou admin
create or replace function public.is_commercial_quadro_user()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.is_active = true
      and (p.commercial_role is not null or public.has_role(p.id, 'admin'::public.app_role))
  );
$function$;

-- Tabelas
create table if not exists public.quadro_tarefas (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);

create table if not exists public.quadro_config (
  chave text primary key,
  valor jsonb not null,
  updated_at timestamptz not null default now()
);

-- updated_at automático
create or replace function public.quadro_set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists trg_quadro_tarefas_upd on public.quadro_tarefas;
create trigger trg_quadro_tarefas_upd before update on public.quadro_tarefas
for each row execute function public.quadro_set_updated_at();

drop trigger if exists trg_quadro_config_upd on public.quadro_config;
create trigger trg_quadro_config_upd before update on public.quadro_config
for each row execute function public.quadro_set_updated_at();

-- RLS
alter table public.quadro_tarefas enable row level security;
alter table public.quadro_config  enable row level security;

drop policy if exists quadro_tarefas_commercial_access on public.quadro_tarefas;
create policy quadro_tarefas_commercial_access on public.quadro_tarefas
  for all to authenticated
  using (public.is_commercial_quadro_user())
  with check (public.is_commercial_quadro_user());

drop policy if exists quadro_config_commercial_access on public.quadro_config;
create policy quadro_config_commercial_access on public.quadro_config
  for all to authenticated
  using (public.is_commercial_quadro_user())
  with check (public.is_commercial_quadro_user());

-- Tempo real
do $$
begin
  if not exists (select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'quadro_tarefas') then
    alter publication supabase_realtime add table public.quadro_tarefas;
  end if;
  if not exists (select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'quadro_config') then
    alter publication supabase_realtime add table public.quadro_config;
  end if;
end $$;

-- Bucket privado de anexos (PDF e CSV, até 20 MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('quadro-anexos', 'quadro-anexos', false, 20971520,
        array['application/pdf', 'text/csv'])
on conflict (id) do nothing;

drop policy if exists quadro_storage_access on storage.objects;
create policy quadro_storage_access on storage.objects
  for all to authenticated
  using (bucket_id = 'quadro-anexos' and public.is_commercial_quadro_user())
  with check (bucket_id = 'quadro-anexos' and public.is_commercial_quadro_user());

-- ===== fim =====
