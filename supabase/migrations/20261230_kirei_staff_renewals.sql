-- 1年契約の更新書。追加のみ。
alter table kirei_staff.members add column if not exists hired_on date;
alter table kirei_staff.members add column if not exists contract_start date;
alter table kirei_staff.members add column if not exists contract_end date;

create table if not exists kirei_staff.renewals (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references kirei_staff.members(id),
  start_on date not null, end_on date not null,
  -- screen: 画面で読んで署名 / paper: 紙で渡す（電子での受け取りを希望していない人）
  way text not null check (way in ('screen','paper')),
  -- 送ったあとは body を書き換えない。body_hash で署名した版を特定する
  body jsonb not null, body_hash text not null,
  status text not null default 'draft' check (status in ('draft','waiting','talk','signed','done','cancelled')),
  due_on date,
  company_sign text, member_sign text, method text check (method in ('screen','paper')),
  signed_at timestamptz, signed_ua text,
  file_path text, photo_path text, pending_path text,
  created_by uuid references kirei_staff.members(id),
  created_at timestamptz not null default now(), sent_at timestamptz, done_at timestamptz,
  check (end_on > start_on)
);
create index if not exists renewals_member_idx on kirei_staff.renewals(member_id);
create unique index if not exists renewals_one_open on kirei_staff.renewals(member_id) where status in ('waiting','talk','signed');
alter table kirei_staff.renewals enable row level security;
revoke all on kirei_staff.renewals from anon, authenticated, service_role;
