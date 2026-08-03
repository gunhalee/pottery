create table if not exists public.instagram_credentials (
  id text primary key default 'primary' check (id = 'primary'),
  instagram_user_id text not null check (length(trim(instagram_user_id)) > 0),
  access_token text not null check (length(trim(access_token)) > 0),
  token_type text not null default 'bearer',
  token_issued_at timestamptz not null default now(),
  expires_at timestamptz,
  refreshed_at timestamptz,
  next_refresh_at timestamptz not null default (now() + interval '30 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists instagram_credentials_set_updated_at
on public.instagram_credentials;
create trigger instagram_credentials_set_updated_at
before update on public.instagram_credentials
for each row
execute function public.set_updated_at();

alter table public.instagram_credentials enable row level security;

revoke all on table public.instagram_credentials from public, anon, authenticated;

create table if not exists public.instagram_media_posts (
  id uuid primary key default gen_random_uuid(),
  instagram_user_id text not null check (length(trim(instagram_user_id)) > 0),
  media_id text not null check (length(trim(media_id)) > 0),
  caption text,
  media_type text not null check (length(trim(media_type)) > 0),
  media_url text,
  thumbnail_url text,
  permalink text,
  username text,
  published_at timestamptz,
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (instagram_user_id, media_id)
);

drop trigger if exists instagram_media_posts_set_updated_at
on public.instagram_media_posts;
create trigger instagram_media_posts_set_updated_at
before update on public.instagram_media_posts
for each row
execute function public.set_updated_at();

create index if not exists instagram_media_posts_published_at_idx
on public.instagram_media_posts (published_at desc nulls last);

create index if not exists instagram_media_posts_user_published_at_idx
on public.instagram_media_posts (
  instagram_user_id,
  published_at desc nulls last
);

alter table public.instagram_media_posts enable row level security;

revoke all on table public.instagram_media_posts from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'grant select on public.instagram_media_posts to anon';
  end if;

  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant select on public.instagram_media_posts to authenticated';
  end if;
end;
$$;

drop policy if exists "Public can read instagram media posts"
on public.instagram_media_posts;
create policy "Public can read instagram media posts"
on public.instagram_media_posts
for select
to anon, authenticated
using (true);

alter table public.cron_run_logs
  drop constraint if exists cron_run_logs_job_name_check;

alter table public.cron_run_logs
  add constraint cron_run_logs_job_name_check check (
    job_name in (
      'daily_maintenance',
      'instagram_sync',
      'naver_blog_sync',
      'order_notifications',
      'portone_payment_reconcile',
      'upload_cleanup',
      'virtual_account_expiry'
    )
  );
