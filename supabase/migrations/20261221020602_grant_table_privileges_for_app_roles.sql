-- Grant explicit table privileges for service_role and authenticated on RLS-protected public tables.
-- Keeps anon without direct table privileges (unauthenticated previews use SECURITY DEFINER OG RPCs).

grant select, insert, update, delete on table
  public.profiles,
  public.saints,
  public.saint_prayers,
  public.saint_novenas,
  public.daily_prayers,
  public.standalone_novenas,
  public.user_favourites,
  public.user_novena_progress,
  public.user_standalone_novena_progress
to service_role;

grant select, update on table public.profiles to authenticated;

grant select, insert, update, delete on table
  public.saints,
  public.saint_prayers,
  public.saint_novenas,
  public.daily_prayers,
  public.standalone_novenas,
  public.user_favourites,
  public.user_novena_progress,
  public.user_standalone_novena_progress
to authenticated;

grant usage, select on all sequences in schema public to authenticated, service_role;
