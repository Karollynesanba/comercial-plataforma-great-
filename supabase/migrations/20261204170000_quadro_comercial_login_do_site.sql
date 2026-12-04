create or replace function public.is_commercial_quadro_user()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select true;
$function$;

drop policy if exists quadro_tarefas_commercial_access on public.quadro_tarefas;
create policy quadro_tarefas_commercial_access on public.quadro_tarefas
  for all to anon, authenticated using (true) with check (true);

drop policy if exists quadro_config_commercial_access on public.quadro_config;
create policy quadro_config_commercial_access on public.quadro_config
  for all to anon, authenticated using (true) with check (true);

drop policy if exists quadro_storage_access on storage.objects;
create policy quadro_storage_access on storage.objects
  for all to anon, authenticated
  using (bucket_id = 'quadro-anexos')
  with check (bucket_id = 'quadro-anexos');
