-- 営業後の報告（写真）。追加のみ。
create table if not exists kirei_staff.reports (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references kirei_staff.members(id),
  report_on date not null, note text not null default '',
  status text not null default 'uploading' check (status in ('uploading','sent')),
  paths text[] not null,
  created_at timestamptz not null default now(), sent_at timestamptz, seen_at timestamptz
);
create index if not exists reports_on_idx on kirei_staff.reports(report_on desc);
create index if not exists reports_member_idx on kirei_staff.reports(member_id);
alter table kirei_staff.reports enable row level security;
revoke all on kirei_staff.reports from anon, authenticated, service_role;
