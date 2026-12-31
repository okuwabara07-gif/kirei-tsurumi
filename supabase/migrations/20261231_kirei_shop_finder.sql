-- /shop：商品写真、仕上がり・価格からの検索、髪の状態のマップ（縦 weight：0=軽い〜100=しっとり重め、横 soft：0=ハリ・コシ〜100=やわらかい。当店の目安）
alter table kirei_staff.shop_items
  add column if not exists kind text not null default 'serum' check (kind in ('oil','milk','serum','shampoo','treatment','mask','spray','foam','tonic','dryer')),
  add column if not exists finish text[] not null default '{}',
  add column if not exists weight smallint check (weight between 0 and 100),
  add column if not exists soft smallint check (soft between 0 and 100);

create table if not exists kirei_staff.shop_images (
  item_id text primary key references kirei_staff.shop_items(id) on delete cascade,
  jpeg bytea not null check (octet_length(jpeg) between 500 and 400000 and substring(jpeg from 1 for 3) = '\xffd8ff'::bytea),
  updated_at timestamptz not null default now()
);
alter table kirei_staff.shop_images enable row level security;

update kirei_staff.shop_items s set kind = v.kind, finish = string_to_array(v.f, ','), weight = v.w, soft = v.s
from (values
('sub-brilliance','oil','gloss,sara',35,55),('sub-sheer','oil','sara,soft',25,65),('sub-velvet','oil','moist,gloss',75,75),('sub-fluid','milk','soft,sara',40,80),
('sub-wonder','milk','sara',30,50),('n-polish','oil','bundle,gloss',85,50),('elj-serum','serum','moist,gloss',60,65),('elj-milky','milk','moist,soft',70,85),
('fc-tribond','shampoo','sara',35,40),('fc-tame','treatment','moist,soft',65,80),('fc-hydrate','treatment','moist',60,70),('fc-fortify','treatment','airy',25,10),
('fc-vibrancy','mask','gloss,moist',70,60),('fp-shampoo','shampoo','sara',35,45),('fp-treatment','treatment','moist',65,60),('fp-milk','milk','moist,soft',55,75),
('fp-oil','oil','gloss,moist',65,55),('adeno','tonic','',null,null),('sw-primer','milk','moist',45,65),('sw-luster','spray','gloss',15,45),
('mirajelly-sh','shampoo','sara',30,60),('mirajelly-tr','treatment','sara,moist',55,75),('immetry-sh','shampoo','gloss',45,65),('bykarte-sh','shampoo','moist',50,50),
('bykarte-tr','treatment','moist',60,60),('tokio-home','treatment','airy,sara',35,20),('rekera-em','milk','moist,soft',50,70),('olaplex-6','milk','moist',60,45),
('olaplex-4','shampoo','moist',55,40),('ultime-night','milk','moist',65,65),('oggi-milky','milk','moist,gloss',70,80),('hita-milk','milk','sara,soft',40,70),
('loa-oil','oil','gloss,moist',60,55),('note-oil','oil','gloss,bundle',75,45),('kera-huile','oil','gloss',55,60),('n-foam','foam','airy,bundle',30,30),
('nigelle-airy','spray','airy',10,25),('dance-fig','mask','bundle',50,35),('presedia','tonic','',null,null),('adeno-shot','tonic','',null,null),
('moistcalm','tonic','',null,null),('elj-em','milk','airy,soft',30,70),('elj-emp','milk','soft,moist',55,85),('quench-sh','shampoo','moist',55,70),
('immurise-sh','shampoo','moist,gloss',60,60),('kinujo-kp601','dryer','',null,null),('kinujo-pro','dryer','',null,null),('mhp-dryer0','dryer','',null,null),('repronizer-4d','dryer','',null,null)
) v(id,kind,f,w,s) where s.id = v.id;

create or replace function public.kirei_shop_items() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'section',s.section,'maker',s.maker,'name',s.name,'volume',s.volume,'price',s.price,
    'priceKind',s.price_kind,'target',s.target,'point',s.point,'worries',s.worries,'quasiDrug',s.quasi_drug,'inUse',s.in_use,'stock',s.stock,'discount',s.discount,
    'kind',s.kind,'finish',s.finish,'weight',s.weight,'soft',s.soft,'image',extract(epoch from i.updated_at)::bigint) order by s.sort, s.id), '[]'::jsonb)
  from kirei_staff.shop_items s left join kirei_staff.shop_images i on i.item_id = s.id where s.published
$$;
create or replace function public.kirei_shop_image(p_id text) returns text
language sql stable security definer set search_path = '' as $$
  select translate(encode(i.jpeg,'base64'), chr(10), '') from kirei_staff.shop_images i join kirei_staff.shop_items s on s.id = i.item_id where s.id = p_id and s.published
$$;
revoke all on function public.kirei_shop_image(text) from public;
grant execute on function public.kirei_shop_image(text) to anon, authenticated;

create or replace function kirei_staff.shop_admin_list() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(s) - 'created_at' || jsonb_build_object('image', extract(epoch from i.updated_at)::bigint) order by s.sort, s.id), '[]'::jsonb)
  from kirei_staff.shop_items s left join kirei_staff.shop_images i on i.item_id = s.id
$$;
create or replace function kirei_staff.shop_admin_image(p_id text, p_base64 text) returns bigint language sql set search_path = '' as $$
  insert into kirei_staff.shop_images (item_id, jpeg) values (p_id, decode(p_base64,'base64'))
  on conflict (item_id) do update set jpeg = excluded.jpeg, updated_at = now() returning extract(epoch from updated_at)::bigint
$$;
create or replace function kirei_staff.shop_admin_image_get(p_id text) returns text language sql stable set search_path = '' as $$
  select translate(encode(jpeg,'base64'), chr(10), '') from kirei_staff.shop_images where item_id = p_id
$$;
revoke all on function kirei_staff.shop_admin_image(text,text) from public;
revoke all on function kirei_staff.shop_admin_image_get(text) from public;

-- 新しく「載せる」には写真が必須（すでに掲載中の商品は、写真がそろうまで図で表示する）
create or replace function kirei_staff.shop_admin_save(p_id text, p_published boolean, p_price int, p_discount boolean, p_stock text) returns jsonb
language plpgsql set search_path = '' as $$
declare r jsonb;
begin
  if p_published and not exists (select 1 from kirei_staff.shop_images where item_id = p_id)
     and exists (select 1 from kirei_staff.shop_items where id = p_id and not published) then
    raise exception 'photo_required';
  end if;
  update kirei_staff.shop_items s set published = p_published, price = p_price, discount = p_discount, stock = p_stock, updated_at = now()
  where s.id = p_id returning to_jsonb(s) - 'created_at' into r;
  return r;
end $$;
