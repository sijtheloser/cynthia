-- Phase 2 additive performance migration:
-- 1. Adds portrait_has_thumb flag (default false) and partial/descending indexes on public.saints.
-- 2. Adds public.get_catalog_version() RPC reporting published catalog counts & latest updated_at.
-- 3. Restricts get_catalog_version() execute permission to authenticated and service_role.

alter table public.saints
  add column if not exists portrait_has_thumb boolean not null default false;

create index if not exists saints_portrait_path_idx
  on public.saints (portrait_path)
  where portrait_path is not null;

create index if not exists saints_updated_at_idx
  on public.saints (updated_at desc);

create or replace function public.get_catalog_version()
returns table (
  saints_count integer,
  saints_max_updated_at timestamptz,
  daily_prayers_count integer,
  daily_prayers_max_updated_at timestamptz,
  saint_prayers_count integer,
  saint_prayers_max_updated_at timestamptz,
  saint_novenas_count integer,
  saint_novenas_max_updated_at timestamptz,
  standalone_novenas_count integer,
  standalone_novenas_max_updated_at timestamptz,
  latest_updated_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  with
    saints_agg as (
      select
        count(*)::integer as cnt,
        max(s.updated_at) as max_updated_at
      from public.saints s
      where s.status = 'published'
    ),
    daily_prayers_agg as (
      select
        count(*)::integer as cnt,
        max(dp.updated_at) as max_updated_at
      from public.daily_prayers dp
      where dp.status = 'published'
    ),
    saint_prayers_agg as (
      select
        count(*)::integer as cnt,
        max(sp.updated_at) as max_updated_at
      from public.saint_prayers sp
      inner join public.saints s on s.id = sp.saint_id
      where s.status = 'published'
    ),
    saint_novenas_agg as (
      select
        count(*)::integer as cnt,
        max(sn.updated_at) as max_updated_at
      from public.saint_novenas sn
      inner join public.saints s on s.id = sn.saint_id
      where s.status = 'published'
    ),
    standalone_novenas_agg as (
      select
        count(*)::integer as cnt,
        max(stn.updated_at) as max_updated_at
      from public.standalone_novenas stn
      where stn.status = 'published'
    )
  select
    sa.cnt as saints_count,
    sa.max_updated_at as saints_max_updated_at,
    dpa.cnt as daily_prayers_count,
    dpa.max_updated_at as daily_prayers_max_updated_at,
    spa.cnt as saint_prayers_count,
    spa.max_updated_at as saint_prayers_max_updated_at,
    sna.cnt as saint_novenas_count,
    sna.max_updated_at as saint_novenas_max_updated_at,
    stna.cnt as standalone_novenas_count,
    stna.max_updated_at as standalone_novenas_max_updated_at,
    greatest(
      sa.max_updated_at,
      dpa.max_updated_at,
      spa.max_updated_at,
      sna.max_updated_at,
      stna.max_updated_at
    ) as latest_updated_at
  from saints_agg sa
  cross join daily_prayers_agg dpa
  cross join saint_prayers_agg spa
  cross join saint_novenas_agg sna
  cross join standalone_novenas_agg stna;
$$;

revoke all on function public.get_catalog_version() from public;
revoke all on function public.get_catalog_version() from anon;
grant execute on function public.get_catalog_version() to authenticated, service_role;
