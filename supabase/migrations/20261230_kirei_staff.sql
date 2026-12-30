-- キレイ鶴見店 スタッフ専用LINE。APIに公開しない専用スキーマ。
-- 読み書きは Edge Function (kirei-staff) からの直接接続だけ。anon / authenticated / service_role には権限を渡さない。
create schema if not exists kirei_staff;
revoke all on schema kirei_staff from public;

create table if not exists kirei_staff.settings (
  id boolean primary key default true check (id),
  liff_id text, login_channel_id text,
  messaging_channel_id text, messaging_channel_secret text,
  bot_user_id text, bot_name text, basic_id text, richmenu_id text,
  connected_at timestamptz, updated_at timestamptz not null default now()
);
insert into kirei_staff.settings (id) values (true) on conflict do nothing;

create table if not exists kirei_staff.members (
  id uuid primary key default gen_random_uuid(),
  line_user_id text not null unique,
  name text not null check (length(name) between 1 and 40),
  role text not null default 'staff' check (role in ('staff','admin')),
  status text not null default 'pending' check (status in ('pending','active','stopped')),
  e_delivery text check (e_delivery in ('yes','no')),
  e_delivery_at timestamptz,
  person_id uuid references payroll.people(id),
  approved_at timestamptz, created_at timestamptz not null default now()
);

create table if not exists kirei_staff.sessions (
  token_hash text primary key,
  member_id uuid not null references kirei_staff.members(id) on delete cascade,
  expires_at timestamptz not null
);
create index if not exists sessions_member_idx on kirei_staff.sessions(member_id);

create table if not exists kirei_staff.shift_periods (
  month date primary key check (extract(day from month) = 1),
  deadline date not null, note text,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now()
);

create table if not exists kirei_staff.shift_wishes (
  member_id uuid not null references kirei_staff.members(id),
  month date not null references kirei_staff.shift_periods(month),
  days jsonb not null, want_days int check (want_days between 0 and 31), note text,
  submitted_at timestamptz not null default now(),
  primary key (member_id, month)
);

create table if not exists kirei_staff.notices (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'notice' check (kind in ('notice','shift')),
  title text not null, body text not null default '',
  file_path text, file_name text,
  created_by uuid references kirei_staff.members(id),
  created_at timestamptz not null default now()
);
create table if not exists kirei_staff.notice_targets (
  notice_id uuid not null references kirei_staff.notices(id) on delete cascade,
  member_id uuid not null references kirei_staff.members(id),
  read_at timestamptz, pushed_at timestamptz,
  primary key (notice_id, member_id)
);
create index if not exists notice_targets_member_idx on kirei_staff.notice_targets(member_id);

create table if not exists kirei_staff.documents (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references kirei_staff.members(id),
  title text not null,
  -- give: 店から渡す / upload: 画像で出してもらう / post: 原本を郵送（画像は受け取らない）
  way text not null check (way in ('give','upload','post')),
  is_contract boolean not null default false,
  status text not null default 'waiting' check (status in ('waiting','submitted','done')),
  note text, due_on date,
  file_path text, file_name text, pending_path text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists documents_member_idx on kirei_staff.documents(member_id);

create table if not exists kirei_staff.audit_log (
  id bigint generated always as identity primary key,
  member_id uuid, action text not null, detail jsonb, at timestamptz not null default now()
);

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'kirei_staff' loop
    execute format('alter table kirei_staff.%I enable row level security', t);
    execute format('revoke all on kirei_staff.%I from anon, authenticated, service_role', t);
  end loop;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kirei-staff-docs', 'kirei-staff-docs', false, 10485760, array['image/jpeg','image/png','application/pdf'])
on conflict (id) do nothing;
