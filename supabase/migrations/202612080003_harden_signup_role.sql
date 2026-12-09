-- Harden handle_new_user() so client signup metadata can never self-assign elevated roles.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, role, full_name)
  values (
    new.id,
    'consumer',
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), 'Household User')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
