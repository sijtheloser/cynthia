-- SAINTLY v1 complete database schema, triggers, transactional CMS RPC,
-- narrow public OG preview RPCs, hardened RLS policies, and portrait Storage bucket.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Profiles & Auth Sync Triggers
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text check (display_name is null or char_length(display_name) <= 120),
  role text not null default 'user' check (role in ('user', 'admin')),
  reader_step smallint not null default 1 check (reader_step between 0 and 3),
  theme_pref text not null default 'system' check (theme_pref in ('system', 'light', 'dark')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 120)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set
    email = coalesce(new.email, ''),
    display_name = coalesce(
      left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 120),
      display_name
    ),
    updated_at = now()
  where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_updated
  after update of email, raw_user_meta_data on auth.users
  for each row execute function public.handle_user_email_sync();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- Hardened profile update guard: exempts trusted DB/service_role contexts;
-- raises exception rather than silently dropping unauthorized role/email edits.
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trusted boolean :=
    current_user in ('postgres', 'supabase_admin', 'supabase_auth_admin')
    or coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role';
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

create trigger profiles_guard_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ---------------------------------------------------------------------------
-- 2. Validation Helpers & Devotional Content Tables
-- ---------------------------------------------------------------------------

create or replace function public.is_valid_novena_days(p_days jsonb)
returns boolean
language sql
immutable
as $$
  select
    jsonb_typeof(p_days) = 'array'
    and jsonb_array_length(p_days) = 9
    and not exists (
      select 1
      from jsonb_array_elements(p_days) as elem
      where jsonb_typeof(elem) <> 'object'
        or jsonb_typeof(elem -> 'theme') <> 'string'
        or btrim(elem ->> 'theme') = ''
        or jsonb_typeof(elem -> 'text') <> 'string'
        or btrim(elem ->> 'text') = ''
    );
$$;

create table public.saints (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text not null check (btrim(name) <> '' and char_length(name) <= 120),
  subtitle text check (subtitle is null or char_length(subtitle) <= 180),
  feast_month smallint not null check (feast_month between 1 and 12),
  feast_day smallint not null check (
    feast_day between 1 and (array[31,29,31,30,31,30,31,31,30,31,30,31])[feast_month]
  ),
  rank text check (rank is null or char_length(rank) <= 60),
  lived text check (lived is null or char_length(lived) <= 80),
  patron_of text[] not null default '{}' check (
    cardinality(patron_of) = 0
    or (array_ndims(patron_of) = 1 and array_position(patron_of, null) is null)
  ),
  honours text check (honours is null or char_length(honours) <= 180),
  teaser text check (teaser is null or char_length(teaser) <= 240),
  background text not null default '',
  life text[] not null default '{}' check (
    cardinality(life) = 0
    or (array_ndims(life) = 1 and array_position(life, null) is null)
  ),
  message_quote text,
  message_source text,
  message_text text,
  portrait_path text check (
    portrait_path is null
    or portrait_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  ),
  portrait_alt text not null default '',
  portrait_credit text,
  portrait_pos_x smallint not null default 50 check (portrait_pos_x between 0 and 100),
  portrait_pos_y smallint not null default 20 check (portrait_pos_y between 0 and 100),
  tint_primary text not null default '#0a2a59' check (tint_primary ~ '^#[0-9a-fA-F]{6}$'),
  tint_secondary text not null default '#1c4478' check (tint_secondary ~ '^#[0-9a-fA-F]{6}$'),
  source_url text check (source_url is null or source_url ~ '^https://'),
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint saints_published_completeness check (
    status = 'draft'
    or (
      btrim(name) <> ''
      and portrait_path is not null
      and btrim(background) <> ''
      and cardinality(life) >= 1
    )
  )
);

create index saints_published_feast_idx on public.saints (status, feast_month, feast_day, slug);
create index saints_patron_gin_idx on public.saints using gin (patron_of);

create trigger saints_set_updated_at
  before update on public.saints
  for each row execute function public.set_updated_at();

create table public.saint_prayers (
  id uuid primary key default gen_random_uuid(),
  saint_id uuid not null references public.saints (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (btrim(title) <> '' and char_length(title) <= 160),
  kind text not null default 'Prayer',
  note text,
  text text[] not null check (
    array_ndims(text) = 1 and cardinality(text) >= 1 and array_position(text, null) is null
  ),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (saint_id, slug)
);

create index saint_prayers_saint_sort_idx on public.saint_prayers (saint_id, sort_order);

create trigger saint_prayers_set_updated_at
  before update on public.saint_prayers
  for each row execute function public.set_updated_at();

create table public.saint_novenas (
  id uuid primary key default gen_random_uuid(),
  saint_id uuid not null unique references public.saints (id) on delete cascade,
  title text not null check (btrim(title) <> '' and char_length(title) <= 160),
  when_prayed text,
  opening text[] not null check (
    array_ndims(opening) = 1 and cardinality(opening) >= 1 and array_position(opening, null) is null
  ),
  closing text[] not null default array['Pray one Our Father, one Hail Mary and one Glory Be.'] check (
    array_ndims(closing) = 1 and cardinality(closing) >= 1 and array_position(closing, null) is null
  ),
  invocation text not null check (btrim(invocation) <> ''),
  days jsonb not null check (public.is_valid_novena_days(days)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger saint_novenas_set_updated_at
  before update on public.saint_novenas
  for each row execute function public.set_updated_at();

create table public.daily_prayers (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (btrim(title) <> '' and char_length(title) <= 160),
  category text not null check (category in ('morning', 'evening', 'devotion', 'common')),
  kind text not null default 'Traditional',
  note text,
  text text[] not null check (
    array_ndims(text) = 1 and cardinality(text) >= 1 and array_position(text, null) is null
  ),
  sort_order integer not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index daily_prayers_cat_sort_idx on public.daily_prayers (status, category, sort_order, slug);

create trigger daily_prayers_set_updated_at
  before update on public.daily_prayers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. User Personal State Tables
-- ---------------------------------------------------------------------------

create table public.user_favourites (
  user_id uuid not null references public.profiles (id) on delete cascade,
  saint_id uuid not null references public.saints (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, saint_id)
);

create table public.user_novena_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  saint_id uuid not null references public.saint_novenas (saint_id) on delete cascade,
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
  primary key (user_id, saint_id)
);

create trigger user_novena_set_updated_at
  before update on public.user_novena_progress
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Transactional Admin Save RPC
-- ---------------------------------------------------------------------------

create or replace function public.admin_save_saint(
  p_saint jsonb,
  p_prayers jsonb default '[]'::jsonb,
  p_novena jsonb default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_id uuid := nullif(btrim(coalesce(p_saint ->> 'id', '')), '')::uuid;
  v_existing public.saints%rowtype;
  v_slug text := btrim(coalesce(p_saint ->> 'slug', ''));
  v_status text := coalesce(nullif(p_saint ->> 'status', ''), 'draft');
  v_published_at timestamptz;
  v_patron_of text[];
  v_life text[];
  v_saint_id uuid;
  v_prayer record;
  v_opening text[];
  v_closing text[];
begin
  if not public.is_admin() then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  if jsonb_typeof(p_saint) <> 'object' then
    raise exception 'invalid saint payload' using errcode = '22023';
  end if;

  if p_prayers is not null and jsonb_typeof(p_prayers) <> 'array' then
    raise exception 'invalid prayers payload' using errcode = '22023';
  end if;

  v_patron_of := coalesce(
    (select array_agg(x) from jsonb_array_elements_text(coalesce(p_saint -> 'patronOf', '[]'::jsonb)) as t(x)),
    '{}'::text[]
  );
  v_life := coalesce(
    (select array_agg(x) from jsonb_array_elements_text(coalesce(p_saint -> 'life', '[]'::jsonb)) as t(x)),
    '{}'::text[]
  );

  if v_id is not null then
    select * into v_existing from public.saints where id = v_id for update;
    if not found then
      raise exception 'saint not found' using errcode = 'P0002';
    end if;

    if v_existing.published_at is not null and v_slug is distinct from v_existing.slug then
      raise exception 'published slug is locked' using errcode = '22023';
    end if;

    v_published_at := case
      when v_status = 'published' then coalesce(v_existing.published_at, now())
      else v_existing.published_at
    end;

    update public.saints
    set
      slug = v_slug,
      name = btrim(coalesce(p_saint ->> 'name', '')),
      subtitle = nullif(btrim(coalesce(p_saint ->> 'subtitle', '')), ''),
      feast_month = (p_saint ->> 'feastMonth')::smallint,
      feast_day = (p_saint ->> 'feastDay')::smallint,
      rank = nullif(btrim(coalesce(p_saint ->> 'rank', '')), ''),
      lived = nullif(btrim(coalesce(p_saint ->> 'lived', '')), ''),
      patron_of = v_patron_of,
      honours = nullif(btrim(coalesce(p_saint ->> 'honours', '')), ''),
      teaser = nullif(btrim(coalesce(p_saint ->> 'teaser', '')), ''),
      background = btrim(coalesce(p_saint ->> 'background', '')),
      life = v_life,
      message_quote = nullif(btrim(coalesce(p_saint ->> 'messageQuote', '')), ''),
      message_source = nullif(btrim(coalesce(p_saint ->> 'messageSource', '')), ''),
      message_text = nullif(btrim(coalesce(p_saint ->> 'messageText', '')), ''),
      portrait_path = nullif(btrim(coalesce(p_saint ->> 'portraitPath', '')), ''),
      portrait_alt = coalesce(p_saint ->> 'portraitAlt', ''),
      portrait_credit = nullif(btrim(coalesce(p_saint ->> 'portraitCredit', '')), ''),
      portrait_pos_x = coalesce((p_saint ->> 'portraitPosX')::smallint, 50),
      portrait_pos_y = coalesce((p_saint ->> 'portraitPosY')::smallint, 20),
      tint_primary = coalesce(nullif(p_saint ->> 'tintPrimary', ''), '#0a2a59'),
      tint_secondary = coalesce(nullif(p_saint ->> 'tintSecondary', ''), '#1c4478'),
      source_url = nullif(btrim(coalesce(p_saint ->> 'sourceUrl', '')), ''),
      status = v_status,
      published_at = v_published_at,
      updated_by = v_user_id
    where id = v_id
    returning id into v_saint_id;
  else
    v_published_at := case when v_status = 'published' then now() else null end;

    insert into public.saints (
      slug, name, subtitle, feast_month, feast_day, rank, lived, patron_of,
      honours, teaser, background, life, message_quote, message_source, message_text,
      portrait_path, portrait_alt, portrait_credit, portrait_pos_x, portrait_pos_y,
      tint_primary, tint_secondary, source_url, status, published_at, created_by, updated_by
    )
    values (
      v_slug,
      btrim(coalesce(p_saint ->> 'name', '')),
      nullif(btrim(coalesce(p_saint ->> 'subtitle', '')), ''),
      (p_saint ->> 'feastMonth')::smallint,
      (p_saint ->> 'feastDay')::smallint,
      nullif(btrim(coalesce(p_saint ->> 'rank', '')), ''),
      nullif(btrim(coalesce(p_saint ->> 'lived', '')), ''),
      v_patron_of,
      nullif(btrim(coalesce(p_saint ->> 'honours', '')), ''),
      nullif(btrim(coalesce(p_saint ->> 'teaser', '')), ''),
      btrim(coalesce(p_saint ->> 'background', '')),
      v_life,
      nullif(btrim(coalesce(p_saint ->> 'messageQuote', '')), ''),
      nullif(btrim(coalesce(p_saint ->> 'messageSource', '')), ''),
      nullif(btrim(coalesce(p_saint ->> 'messageText', '')), ''),
      nullif(btrim(coalesce(p_saint ->> 'portraitPath', '')), ''),
      coalesce(p_saint ->> 'portraitAlt', ''),
      nullif(btrim(coalesce(p_saint ->> 'portraitCredit', '')), ''),
      coalesce((p_saint ->> 'portraitPosX')::smallint, 50),
      coalesce((p_saint ->> 'portraitPosY')::smallint, 20),
      coalesce(nullif(p_saint ->> 'tintPrimary', ''), '#0a2a59'),
      coalesce(nullif(p_saint ->> 'tintSecondary', ''), '#1c4478'),
      nullif(btrim(coalesce(p_saint ->> 'sourceUrl', '')), ''),
      v_status,
      v_published_at,
      v_user_id,
      v_user_id
    )
    returning id into v_saint_id;
  end if;

  -- Replace saint_prayers cleanly inside the same transaction
  delete from public.saint_prayers where saint_id = v_saint_id;
  if p_prayers is not null and jsonb_array_length(p_prayers) > 0 then
    for v_prayer in
      select value, (ordinality - 1)::integer as idx
      from jsonb_array_elements(p_prayers) with ordinality
    loop
      insert into public.saint_prayers (saint_id, slug, title, kind, note, text, sort_order)
      values (
        v_saint_id,
        btrim(v_prayer.value ->> 'slug'),
        btrim(v_prayer.value ->> 'title'),
        coalesce(nullif(btrim(coalesce(v_prayer.value ->> 'kind', '')), ''), 'Prayer'),
        nullif(btrim(coalesce(v_prayer.value ->> 'note', '')), ''),
        coalesce(
          (select array_agg(x) from jsonb_array_elements_text(v_prayer.value -> 'text') as t(x)),
          '{}'::text[]
        ),
        v_prayer.idx
      );
    end loop;
  end if;

  -- Upsert (preserving user_novena_progress) or remove optional 9-day novena
  if p_novena is null or jsonb_typeof(p_novena) <> 'object' then
    delete from public.saint_novenas where saint_id = v_saint_id;
  else
    v_opening := coalesce(
      (select array_agg(x) from jsonb_array_elements_text(coalesce(p_novena -> 'opening', '[]'::jsonb)) as t(x)),
      '{}'::text[]
    );
    v_closing := coalesce(
      (select array_agg(x) from jsonb_array_elements_text(coalesce(p_novena -> 'closing', '["Pray one Our Father, one Hail Mary and one Glory Be."]'::jsonb)) as t(x)),
      array['Pray one Our Father, one Hail Mary and one Glory Be.']::text[]
    );

    insert into public.saint_novenas (saint_id, title, when_prayed, opening, closing, invocation, days)
    values (
      v_saint_id,
      btrim(p_novena ->> 'title'),
      nullif(btrim(coalesce(p_novena ->> 'whenPrayed', '')), ''),
      v_opening,
      v_closing,
      btrim(p_novena ->> 'invocation'),
      p_novena -> 'days'
    )
    on conflict (saint_id) do update
    set
      title = excluded.title,
      when_prayed = excluded.when_prayed,
      opening = excluded.opening,
      closing = excluded.closing,
      invocation = excluded.invocation,
      days = excluded.days,
      updated_at = now();
  end if;

  return jsonb_build_object('id', v_saint_id, 'slug', v_slug);
end;
$$;

revoke all on function public.admin_save_saint(jsonb, jsonb, jsonb) from public;
grant execute on function public.admin_save_saint(jsonb, jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Narrow Public OG Preview RPCs
-- ---------------------------------------------------------------------------

create or replace function public.get_saint_og_preview(p_slug text)
returns table (
  slug text,
  name text,
  subtitle text,
  feast_month smallint,
  feast_day smallint,
  teaser text,
  fallback_excerpt text,
  message_quote text,
  message_source text,
  portrait_path text,
  tint_primary text,
  tint_secondary text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.slug, s.name, s.subtitle, s.feast_month, s.feast_day,
    s.teaser, left(s.background, 160) as fallback_excerpt,
    s.message_quote, s.message_source, s.portrait_path,
    s.tint_primary, s.tint_secondary
  from public.saints s
  where s.slug = p_slug and s.status = 'published'
  limit 1;
$$;

revoke all on function public.get_saint_og_preview(text) from public;
grant execute on function public.get_saint_og_preview(text) to anon, authenticated;

create or replace function public.get_prayer_og_preview(p_slug text, p_saint_slug text default null)
returns table (
  title text,
  subtitle text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    case
      when p_saint_slug is not null then (
        select sp.title from public.saint_prayers sp
        join public.saints s on s.id = sp.saint_id
        where s.slug = p_saint_slug and s.status = 'published' and sp.slug = p_slug
        limit 1
      )
      else (
        select dp.title from public.daily_prayers dp
        where dp.slug = p_slug and dp.status = 'published'
        limit 1
      )
    end as title,
    case
      when p_saint_slug is not null then (
        select s.name from public.saint_prayers sp
        join public.saints s on s.id = sp.saint_id
        where s.slug = p_saint_slug and s.status = 'published' and sp.slug = p_slug
        limit 1
      )
      else (
        select dp.kind from public.daily_prayers dp
        where dp.slug = p_slug and dp.status = 'published'
        limit 1
      )
    end as subtitle;
$$;

revoke all on function public.get_prayer_og_preview(text, text) from public;
grant execute on function public.get_prayer_og_preview(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Row-Level Security (RLS) & Portrait Storage Bucket
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.saints enable row level security;
alter table public.saint_prayers enable row level security;
alter table public.saint_novenas enable row level security;
alter table public.daily_prayers enable row level security;
alter table public.user_favourites enable row level security;
alter table public.user_novena_progress enable row level security;

-- Profiles: strictly own row
create policy "profiles_select_own"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles_update_own"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Saints
create policy "saints_select_published_or_admin"
  on public.saints for select to authenticated
  using (status = 'published' or (select public.is_admin()));

create policy "saints_admin_insert"
  on public.saints for insert to authenticated
  with check ((select public.is_admin()));

create policy "saints_admin_update"
  on public.saints for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "saints_admin_delete"
  on public.saints for delete to authenticated
  using ((select public.is_admin()));

-- Saint Prayers
create policy "saint_prayers_select_published_or_admin"
  on public.saint_prayers for select to authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.saints s where s.id = saint_id and s.status = 'published')
  );

create policy "saint_prayers_admin_insert"
  on public.saint_prayers for insert to authenticated
  with check ((select public.is_admin()));

create policy "saint_prayers_admin_update"
  on public.saint_prayers for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "saint_prayers_admin_delete"
  on public.saint_prayers for delete to authenticated
  using ((select public.is_admin()));

-- Saint Novenas
create policy "saint_novenas_select_published_or_admin"
  on public.saint_novenas for select to authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.saints s where s.id = saint_id and s.status = 'published')
  );

create policy "saint_novenas_admin_insert"
  on public.saint_novenas for insert to authenticated
  with check ((select public.is_admin()));

create policy "saint_novenas_admin_update"
  on public.saint_novenas for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "saint_novenas_admin_delete"
  on public.saint_novenas for delete to authenticated
  using ((select public.is_admin()));

-- Daily Prayers
create policy "daily_prayers_select_published_or_admin"
  on public.daily_prayers for select to authenticated
  using (status = 'published' or (select public.is_admin()));

create policy "daily_prayers_admin_insert"
  on public.daily_prayers for insert to authenticated
  with check ((select public.is_admin()));

create policy "daily_prayers_admin_update"
  on public.daily_prayers for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "daily_prayers_admin_delete"
  on public.daily_prayers for delete to authenticated
  using ((select public.is_admin()));

-- User Favourites & Novena Progress: strictly isolated per user + published saints only
create policy "user_favourites_own_all"
  on public.user_favourites for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.saints s where s.id = saint_id and s.status = 'published')
  );

create policy "user_novena_own_all"
  on public.user_novena_progress for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.saints s where s.id = saint_id and s.status = 'published')
  );

-- Storage bucket: immutable server-normalized JPEG portraits (5 MB max)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('saint-portraits', 'saint-portraits', true, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy "portraits_admin_select"
  on storage.objects for select to authenticated
  using (bucket_id = 'saint-portraits' and (select public.is_admin()));

create policy "portraits_admin_insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'saint-portraits' and (select public.is_admin()));

create policy "portraits_admin_delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'saint-portraits' and (select public.is_admin()));
