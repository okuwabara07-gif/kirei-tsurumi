-- 確定シフト。cells/closed は店側の下書き、live は全員に見せている版
create table if not exists kirei_staff.rosters (
  month date primary key check (extract(day from month) = 1),
  cells jsonb not null default '{}', closed jsonb not null default '[]',
  live jsonb, published_at timestamptz, updated_at timestamptz not null default now()
);
alter table kirei_staff.rosters enable row level security;
revoke all on kirei_staff.rosters from public, anon, authenticated, service_role;
