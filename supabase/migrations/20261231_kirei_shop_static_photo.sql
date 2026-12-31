-- サイト内の写真（public/shop-photos/<id>.jpg）がある商品の印。掲載チェック画面で登録した写真があれば、そちらを優先する
alter table kirei_staff.shop_items add column if not exists photo boolean not null default false;
update kirei_staff.shop_items set photo = true where id in ('fp-shampoo','fp-treatment','fp-milk','fp-oil','elj-serum','elj-milky','ultime-night','loa-oil','note-oil','kinujo-kp601','kinujo-pro','mhp-dryer0');
update kirei_staff.shop_items set volume = 'KP101', price = 46200, price_kind = 'msrp', price_source = 'ビューティガレージの希望小売価格42,000円（税別）を税込に換算', price_url = 'https://www.beautygarage.jp/p/174310' where id = 'kinujo-pro' and price is null;
create or replace function public.kirei_shop_items() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'section',s.section,'maker',s.maker,'name',s.name,'volume',s.volume,'price',s.price,
    'priceKind',s.price_kind,'target',s.target,'point',s.point,'worries',s.worries,'quasiDrug',s.quasi_drug,'inUse',s.in_use,'stock',s.stock,'discount',s.discount,
    'kind',s.kind,'finish',s.finish,'weight',s.weight,'soft',s.soft,'image',extract(epoch from i.updated_at)::bigint,'photo',s.photo) order by s.sort, s.id), '[]'::jsonb)
  from kirei_staff.shop_items s left join kirei_staff.shop_images i on i.item_id = s.id where s.published
$$;
create or replace function kirei_staff.shop_admin_save(p_id text, p_published boolean, p_price int, p_discount boolean, p_stock text) returns jsonb
language plpgsql set search_path = '' as $$
declare r jsonb;
begin
  if p_published and not exists (select 1 from kirei_staff.shop_images where item_id = p_id)
     and exists (select 1 from kirei_staff.shop_items where id = p_id and not published and not photo) then
    raise exception 'photo_required';
  end if;
  update kirei_staff.shop_items s set published = p_published, price = p_price, discount = p_discount, stock = p_stock, updated_at = now()
  where s.id = p_id returning to_jsonb(s) - 'created_at' into r;
  return r;
end $$;
