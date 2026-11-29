-- Run in Supabase: SQL Editor > New query > paste > Run.
-- Safe to run again. It only adds what is missing.

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  mobile text not null unique check (mobile ~ '^[0-9]{10}$'),
  role text not null default 'user' check (role in ('user', 'admin')),
  salt text not null,
  hash text not null,
  fails int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
alter table public.users add column if not exists chart_count int not null default 0;
alter table public.users add column if not exists last_login timestamptz;
-- 'pending' = requested an account, waiting for the admins. 'active' = approved.
alter table public.users add column if not exists status text not null default 'active' check (status in ('pending', 'active'));
-- The owner is the first admin. Only the owner adds admins, changes roles and deletes.
alter table public.users add column if not exists is_owner boolean not null default false;
alter table public.users add column if not exists email text not null default '';
alter table public.users add column if not exists address text not null default '';
alter table public.users add column if not exists bio text not null default '';
alter table public.users add column if not exists active_minutes int not null default 0;
alter table public.users add column if not exists otp_hash text not null default '';
alter table public.users add column if not exists otp_expires timestamptz;
alter table public.users add column if not exists otp_tries int not null default 0;
alter table public.users add column if not exists reg_no bigserial;
-- Login ID: admin01 to admin05 for admins, user01 onwards for members.
alter table public.users add column if not exists login_id text unique;
update public.users set is_owner = true
 where id = (select id from public.users where role = 'admin' and status = 'active' order by created_at asc limit 1)
   and not exists (select 1 from public.users where is_owner);
update public.users set login_id = 'admin01' where is_owner and login_id is null;
with n as (
  select id, row_number() over (order by created_at) + (select count(*) from public.users where login_id like 'admin%') as rn
  from public.users where role = 'admin' and status = 'active' and login_id is null
)
update public.users u set login_id = 'admin' || lpad(n.rn::text, 2, '0') from n where u.id = n.id;
with n as (
  select id, row_number() over (order by created_at) + (select count(*) from public.users where login_id like 'user%') as rn
  from public.users where role = 'user' and status = 'active' and login_id is null
)
update public.users u set login_id = 'user' || lpad(n.rn::text, 2, '0') from n where u.id = n.id;
alter table public.users enable row level security;

create table if not exists public.app_stats (
  id int primary key default 1,
  total_charts bigint not null default 0
);
insert into public.app_stats (id) values (1) on conflict (id) do nothing;
alter table public.app_stats enable row level security;

-- Adds one chart view to the member and to the app total. Callable only by the server.
create or replace function public.bump_chart(uid uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.users set chart_count = chart_count + 1 where id = uid;
  update public.app_stats set total_charts = total_charts + 1 where id = 1;
$$;
revoke execute on function public.bump_chart(uuid) from public, anon, authenticated;
grant execute on function public.bump_chart(uuid) to service_role;

-- Adds one active minute to the member. Called once a minute while the app is open.
create or replace function public.add_active_minute(uid uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.users set active_minutes = active_minutes + 1 where id = uid;
$$;
revoke execute on function public.add_active_minute(uuid) from public, anon, authenticated;
grant execute on function public.add_active_minute(uuid) to service_role;

-- Chart history: one row per chart a member calculates.
create table if not exists public.charts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  subject_name text not null default '',
  gender text not null default '',
  birth_date text not null default '',
  birth_time text not null default '',
  birth_place text not null default '',
  lagna text not null default '',
  rasi text not null default '',
  nakshatra text not null default '',
  dasha text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists charts_user_idx on public.charts (user_id, created_at desc);
alter table public.charts enable row level security;

-- Payment history. valid_until is the last day of the plan. Rows are added by the owner for now.
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  amount_paise int not null check (amount_paise >= 0),
  plan text not null default '',
  status text not null default 'paid' check (status in ('paid', 'pending', 'failed')),
  provider text not null default 'manual',
  provider_ref text not null default '',
  valid_until date,
  created_at timestamptz not null default now()
);
alter table public.payments add column if not exists valid_until date;
create index if not exists payments_user_idx on public.payments (user_id, created_at desc);
alter table public.payments enable row level security;
