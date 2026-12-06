-- Milestone 7 additive migration:
-- 1. Relaxes saints_published_completeness to allow portrait_path is null
--    (Marian monogram hero fallback) while retaining the immutable <uuid>.jpg regex check.
-- 2. Adds public.standalone_novenas and public.user_standalone_novena_progress.
-- 3. Adds narrow SECURITY DEFINER public.get_standalone_novena_og_preview(p_slug text).
-- 4. Enables RLS and adds InitPlan policies for standalone novenas and per-user progress.

-- ---------------------------------------------------------------------------
-- 1. Optional-Portrait Publish Constraint on public.saints
-- ---------------------------------------------------------------------------

alter table public.saints
  drop constraint if exists saints_published_completeness;

alter table public.saints
  add constraint saints_published_completeness check (
    status = 'draft'
    or (
      btrim(name) <> ''
      and btrim(background) <> ''
      and cardinality(life) >= 1
    )
  );

-- ---------------------------------------------------------------------------
-- 2. Standalone / General Devotion 9-Day Novenas
-- ---------------------------------------------------------------------------

create table public.standalone_novenas (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (btrim(title) <> '' and char_length(title) <= 160),
  subtitle text check (subtitle is null or char_length(subtitle) <= 180),
  when_prayed text check (when_prayed is null or char_length(when_prayed) <= 180),
  opening text[] not null check (
    array_ndims(opening) = 1 and cardinality(opening) >= 1 and array_position(opening, null) is null
  ),
  closing text[] not null default array['Pray one Our Father, one Hail Mary and one Glory Be.'] check (
    array_ndims(closing) = 1 and cardinality(closing) >= 1 and array_position(closing, null) is null
  ),
  invocation text not null check (btrim(invocation) <> '' and char_length(invocation) <= 200),
  days jsonb not null check (public.is_valid_novena_days(days)),
  sort_order integer not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index standalone_novenas_status_sort_idx
  on public.standalone_novenas (status, sort_order, slug);

create trigger standalone_novenas_set_updated_at
  before update on public.standalone_novenas
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Per-User Standalone Novena Progress & Optional Private Intention
-- ---------------------------------------------------------------------------

create table public.user_standalone_novena_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  novena_id uuid not null references public.standalone_novenas (id) on delete cascade,
  completed_days boolean[] not null
    default array[false,false,false,false,false,false,false,false,false]
    check (
      array_ndims(completed_days) = 1
      and cardinality(completed_days) = 9
      and array_position(completed_days, null) is null
    ),
  intention text check (intention is null or char_length(intention) <= 500),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, novena_id)
);

create trigger user_standalone_novena_set_updated_at
  before update on public.user_standalone_novena_progress
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Narrow Public OG Preview RPC for Standalone Novenas
-- ---------------------------------------------------------------------------

create or replace function public.get_standalone_novena_og_preview(p_slug text)
returns table (
  slug text,
  title text,
  subtitle text,
  when_prayed text
)
language sql
stable
security definer
set search_path = public
as $$
  select n.slug, n.title, n.subtitle, n.when_prayed
  from public.standalone_novenas n
  where n.slug = p_slug and n.status = 'published'
  limit 1;
$$;

revoke all on function public.get_standalone_novena_og_preview(text) from public;
grant execute on function public.get_standalone_novena_og_preview(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Row-Level Security (RLS) Policies (InitPlan-wrapped)
-- ---------------------------------------------------------------------------

alter table public.standalone_novenas enable row level security;
alter table public.user_standalone_novena_progress enable row level security;

create policy "standalone_novenas_select_published_or_admin"
  on public.standalone_novenas for select to authenticated
  using (status = 'published' or (select public.is_admin()));

create policy "standalone_novenas_admin_insert"
  on public.standalone_novenas for insert to authenticated
  with check ((select public.is_admin()));

create policy "standalone_novenas_admin_update"
  on public.standalone_novenas for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "standalone_novenas_admin_delete"
  on public.standalone_novenas for delete to authenticated
  using ((select public.is_admin()));

create policy "user_standalone_novena_own_all"
  on public.user_standalone_novena_progress for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.standalone_novenas n
      where n.id = novena_id and n.status = 'published'
    )
  );
