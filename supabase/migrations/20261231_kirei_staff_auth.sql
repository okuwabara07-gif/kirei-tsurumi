-- 名前とパスワードで開く。LINEとの紐付けは、つながったあとの任意にする
alter table kirei_staff.members alter column line_user_id drop not null;
alter table kirei_staff.members add column if not exists pw_hash text;
alter table kirei_staff.members add column if not exists pw_fails int not null default 0;
alter table kirei_staff.members add column if not exists pw_lock_until timestamptz;
-- entry_key: 店が配るリンクの鍵。これが無いと名前の一覧も出ない
alter table kirei_staff.settings add column if not exists entry_key text;
alter table kirei_staff.settings add column if not exists setup_hash text;
alter table kirei_staff.settings add column if not exists setup_expires_at timestamptz;
update kirei_staff.settings set entry_key = replace(gen_random_uuid()::text, '-', '') where entry_key is null;

-- 自動ログインの端末
create table if not exists kirei_staff.devices (
  token_hash text primary key, member_id uuid not null references kirei_staff.members(id) on delete cascade,
  created_at timestamptz not null default now(), last_at timestamptz not null default now(), expires_at timestamptz not null
);
create index if not exists devices_member_idx on kirei_staff.devices(member_id);
-- はじめて・忘れた・新しい人。どれも店が承認してから有効になる
create table if not exists kirei_staff.pw_requests (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('first','forgot','join')),
  member_id uuid references kirei_staff.members(id) on delete cascade,
  name text not null, kind text check (kind in ('new','current')),
  pw_hash text not null, claim_hash text not null unique, code text not null, keep boolean not null default true,
  status text not null default 'pending' check (status in ('pending','approved','denied','used')),
  created_at timestamptz not null default now(), decided_at timestamptz
);
do $$ declare t text; begin
  foreach t in array array['devices','pw_requests'] loop
    execute format('alter table kirei_staff.%I enable row level security', t);
    execute format('revoke all on kirei_staff.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;
