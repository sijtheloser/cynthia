-- Milestone 6 additive migration:
-- Adds profile first/last names, server-controlled password_configured state,
-- normalized email lookup indexes, updated auth sync triggers, and hardened
-- SECURITY INVOKER guard_profile_update() protecting password_configured.

alter table public.profiles
  add column if not exists first_name text not null default '' check (char_length(first_name) <= 60),
  add column if not exists last_name text not null default '' check (char_length(last_name) <= 60),
  add column if not exists password_configured boolean not null default false;

update public.profiles
set email = lower(btrim(email))
where email <> lower(btrim(email));

create index if not exists profiles_email_idx on public.profiles (email);
create index if not exists profiles_email_lower_idx on public.profiles (lower(email));

-- Backfill first_name and last_name from existing non-empty display_name values
-- without overwriting rows that already store explicit name parts.
update public.profiles
set
  first_name = left(
    split_part(regexp_replace(btrim(display_name), '\s+', ' ', 'g'), ' ', 1),
    60
  ),
  last_name = case
    when position(' ' in regexp_replace(btrim(display_name), '\s+', ' ', 'g')) > 0 then
      left(
        btrim(
          substring(
            regexp_replace(btrim(display_name), '\s+', ' ', 'g')
            from position(' ' in regexp_replace(btrim(display_name), '\s+', ' ', 'g')) + 1
          )
        ),
        60
      )
    else ''
  end
where first_name = ''
  and last_name = ''
  and display_name is not null
  and btrim(display_name) <> '';

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_first text := left(btrim(coalesce(new.raw_user_meta_data ->> 'first_name', '')), 60);
  v_last text := left(btrim(coalesce(new.raw_user_meta_data ->> 'last_name', '')), 60);
  v_display text := left(
    coalesce(
      nullif(btrim(concat_ws(' ', nullif(v_first, ''), nullif(v_last, ''))), ''),
      nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), '')
    ),
    120
  );
begin
  insert into public.profiles (id, email, first_name, last_name, display_name)
  values (
    new.id,
    lower(btrim(coalesce(new.email, ''))),
    v_first,
    v_last,
    v_display
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create or replace function public.handle_user_email_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_first text := nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'first_name', '')), 60), '');
  v_last text := nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'last_name', '')), 60), '');
  v_meta_display text := nullif(
    left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), 120),
    ''
  );
begin
  update public.profiles
  set
    email = lower(btrim(coalesce(new.email, ''))),
    first_name = coalesce(v_first, first_name),
    last_name = coalesce(v_last, last_name),
    display_name = coalesce(
      left(
        nullif(
          btrim(concat_ws(' ', nullif(coalesce(v_first, first_name), ''), nullif(coalesce(v_last, last_name), ''))),
          ''
        ),
        120
      ),
      v_meta_display,
      display_name
    ),
    updated_at = now()
  where id = new.id;
  return new;
end;
$$;

-- Hardened profile update guard (SECURITY INVOKER so current_user reflects the caller):
-- Exempts trusted DB/service_role contexts; blocks client tampering with role, email,
-- or password_configured while permitting users to update name and reader preferences.
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_trusted boolean :=
    current_user in ('postgres', 'supabase_admin', 'supabase_auth_admin', 'service_role')
    or coalesce(
      nullif(current_setting('request.jwt.claim.role', true), ''),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
      ''
    ) = 'service_role';
begin
  new.id := old.id;
  new.created_at := old.created_at;

  if not v_trusted then
    if new.role is distinct from old.role
      or new.email is distinct from old.email
      or new.password_configured is distinct from old.password_configured then
      raise exception 'permission denied: cannot modify protected profile fields'
        using errcode = '42501';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;
