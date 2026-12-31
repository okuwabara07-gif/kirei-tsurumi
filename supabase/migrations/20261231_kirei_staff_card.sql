-- スタッフの区分（新しい人／今いる人）、月末のタイムカード、Mac mini への保存。追加のみ。
alter table kirei_staff.members add column if not exists kind text not null default 'current' check (kind in ('new','current'));
alter table kirei_staff.settings add column if not exists richmenu_new_id text;

create table if not exists kirei_staff.timecards (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references kirei_staff.members(id),
  month date not null check (extract(day from month) = 1),
  front_path text not null, back_path text not null,
  status text not null default 'uploading' check (status in ('uploading','sent')),
  created_at timestamptz not null default now(), sent_at timestamptz, seen_at timestamptz
);
create index if not exists timecards_month_idx on kirei_staff.timecards(month, member_id);

-- 保存先の端末。合言葉はハッシュだけを持つ
create table if not exists kirei_staff.saver_devices (
  id uuid primary key default gen_random_uuid(), name text not null,
  pair_hash text, pair_expires_at timestamptz, token_hash text unique, revoked boolean not null default false,
  paired_at timestamptz, last_seen_at timestamptz, last_note text
);
-- 保存の記録。端末側で計算したハッシュが一致したものだけ saved_at が入る
create table if not exists kirei_staff.archive_items (
  key text primary key, rel text not null, sha256 text not null, saved_at timestamptz
);

create or replace function kirei_staff.safe(t text) returns text language sql immutable set search_path = '' as
$$ select left(regexp_replace(regexp_replace(coalesce(nullif(btrim(t), ''), '名前なし'), '[/\\:*?"<>|[:cntrl:]]', '_', 'g'), '^\.+', '_'), 60) $$;

-- 届いたもの全部の一覧（key・ファイルの場所か本文・Mac側の保存先）
create or replace view kirei_staff.archive_all as
with m as (select id, kirei_staff.safe(name) as n from kirei_staff.members)
select 'report:' || r.id || ':' || p.i as key, p.path as file_path, null::text as body,
  '営業報告/' || to_char(r.report_on, 'YYYY-MM') || '/' || r.report_on || '_' || m.n || '_' || p.i || '_' || left(r.id::text, 6) || substring(p.path from '\.[a-z]+$') as rel, r.sent_at as at
  from kirei_staff.reports r join m on m.id = r.member_id cross join lateral unnest(r.paths) with ordinality p(path, i) where r.status = 'sent'
union all
select 'reportnote:' || r.id, null, r.note, '営業報告/' || to_char(r.report_on, 'YYYY-MM') || '/' || r.report_on || '_' || m.n || '_連絡_' || left(r.id::text, 6) || '.txt', r.sent_at
  from kirei_staff.reports r join m on m.id = r.member_id where r.status = 'sent' and btrim(coalesce(r.note, '')) <> ''
union all
select 'card:' || t.id || ':' || s.k, s.path, null, 'タイムカード/' || to_char(t.month, 'YYYY-MM') || '/' || m.n || '_' || s.l || '_' || to_char(t.sent_at at time zone 'Asia/Tokyo', 'MMDD-HH24MI') || '_' || left(t.id::text, 6) || substring(s.path from '\.[a-z]+$'), t.sent_at
  from kirei_staff.timecards t join m on m.id = t.member_id cross join lateral (values ('front', '表', t.front_path), ('back', '裏', t.back_path)) s(k, l, path) where t.status = 'sent'
union all
select 'doc:' || substring(d.file_path from '([0-9a-f-]{36})\.[a-z]+$'), d.file_path, null, '書類/' || m.n || '/' || kirei_staff.safe(d.title) || '_' || substring(d.file_path from '([0-9a-f]{6})[0-9a-f-]{30}\.[a-z]+$') || substring(d.file_path from '\.[a-z]+$'), d.updated_at
  from kirei_staff.documents d join m on m.id = d.member_id where d.way = 'upload' and d.file_path is not null
union all
select 'contract:' || r.id || ':photo', r.photo_path, null, '契約更新書/' || m.n || '/' || r.start_on || '_署名の写真_' || left(r.id::text, 6) || substring(r.photo_path from '\.[a-z]+$'), r.signed_at
  from kirei_staff.renewals r join m on m.id = r.member_id where r.photo_path is not null and r.status in ('signed','done')
union all
select 'contract:' || r.id || ':done', r.file_path, null, '契約更新書/' || m.n || '/' || r.start_on || '_契約更新書_' || left(r.id::text, 6) || substring(r.file_path from '\.[a-z]+$'), r.done_at
  from kirei_staff.renewals r join m on m.id = r.member_id where r.status = 'done' and r.file_path is not null and r.file_path is distinct from r.photo_path
union all
select 'shift:' || w.member_id || ':' || to_char(w.month, 'YYYYMM') || ':' || floor(extract(epoch from w.submitted_at))::bigint, null,
  chr(65279) || '日,希望,開始,終了' || chr(13) || chr(10) || (select string_agg(e.key || ',' || case e.value->>'k' when 'ok' then '出られる' when 'off' then '休み' else '時間指定' end || ',' || coalesce(e.value->>'from', '') || ',' || coalesce(e.value->>'to', ''), chr(13) || chr(10) order by e.key::int) from jsonb_each(w.days) e)
  || chr(13) || chr(10) || '希望日数,' || coalesce(w.want_days::text, '指定なし') || chr(13) || chr(10) || '連絡,"' || replace(coalesce(w.note, ''), '"', '""') || '"' || chr(13) || chr(10),
  'シフト希望/' || to_char(w.month, 'YYYY-MM') || '/' || m.n || '_' || to_char(w.submitted_at at time zone 'Asia/Tokyo', 'MMDD-HH24MISS') || '_' || left(w.member_id::text, 6) || '.csv', w.submitted_at
  from kirei_staff.shift_wishes w join m on m.id = w.member_id;

do $$ declare t text; begin
  foreach t in array array['timecards','saver_devices','archive_items'] loop
    execute format('alter table kirei_staff.%I enable row level security', t);
    execute format('revoke all on kirei_staff.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;
revoke all on kirei_staff.archive_all from public, anon, authenticated, service_role;
revoke all on function kirei_staff.safe(text) from public, anon, authenticated, service_role;
