-- 営業報告の写真の自動読み取り結果。お客様の名前は保存しない。追加のみ。
alter table kirei_staff.reports add column if not exists reading jsonb;
alter table kirei_staff.reports add column if not exists read_status text check (read_status in ('running','ok','failed'));
alter table kirei_staff.reports add column if not exists read_count int not null default 0;
alter table kirei_staff.reports add column if not exists read_at timestamptz;
