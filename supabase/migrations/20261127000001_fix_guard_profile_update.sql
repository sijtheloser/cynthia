-- Fix privilege escalation in guard_profile_update():
-- Under SECURITY DEFINER owned by postgres, current_user always evaluated to 'postgres',
-- allowing authenticated callers to modify protected profile fields (role, email).
-- Running as SECURITY INVOKER ensures current_user reflects the invoking role
-- ('authenticated' vs trusted 'postgres', 'supabase_admin', 'supabase_auth_admin', 'service_role').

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
    if new.role is distinct from old.role or new.email is distinct from old.email then
      raise exception 'permission denied: cannot modify protected profile fields'
        using errcode = '42501';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;
