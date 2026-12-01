-- Admin v4: order source (platform) + activity log

alter table public.orders add column if not exists source text not null default 'website';
do $$ begin
  alter table public.orders add constraint orders_source_check check (source in ('website', 'facebook', 'instagram', 'tiktok', 'whatsapp', 'phone'));
exception when duplicate_object then null; end $$;
create index if not exists orders_source_idx on public.orders (source);

-- only staff can set a platform; store orders are always 'website'
create or replace function public.order_source(p jsonb) returns text language sql stable security definer set search_path to 'public' as $$
  select case when public.is_admin() and p->>'source' in ('website', 'facebook', 'instagram', 'tiktok', 'whatsapp', 'phone') then p->>'source' else 'website' end
$$;

CREATE OR REPLACE FUNCTION public.place_order_v2(p_customer jsonb, p_items jsonb, p_coupon text DEFAULT NULL::text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare
  res jsonb; o public.orders; cnt int; calc jsonb; disc numeric; ship numeric; pay text := coalesce(nullif(p_customer->>'payment', ''), 'cod');
  methods jsonb; m jsonb; ok boolean := false; v_phone text := regexp_replace(coalesce(p_customer->>'phone', ''), '\s', '', 'g');
begin
  select value->'payments' into methods from public.store_settings where key = 'store';
  if methods is null or jsonb_typeof(methods) <> 'array' then
    ok := pay = 'cod';
  else
    for m in select * from jsonb_array_elements(methods) loop
      if m->>'id' = pay and coalesce((m->>'on')::boolean, false) then ok := true; pay := m->>'kind'; exit; end if;
    end loop;
  end if;
  if not ok then raise exception 'payment_unavailable'; end if;
  if pay = 'cod' and exists (select 1 from public.customers c where c.phone = v_phone and c.block_cod) then raise exception 'cod_blocked'; end if;

  res := public.place_order(p_customer, p_items);
  select * into o from public.orders where order_number = (res->>'order_number')::bigint;
  select coalesce(sum(qty), 0) into cnt from public.order_items where order_id = o.id;
  calc := public.calc_offers(o.subtotal, cnt, p_coupon);
  disc := (calc->>'discount')::numeric;
  ship := case when (calc->>'free_ship')::boolean then 0 else o.shipping end;
  if calc->'coupon' is not null and (calc->'coupon'->>'ok')::boolean then
    update public.coupons set used = used + 1 where code = calc->'coupon'->>'code';
  end if;
  update public.orders set payment_method = pay, coupon_code = case when (calc->'coupon'->>'ok')::boolean then calc->'coupon'->>'code' end,
         discount = disc, shipping = ship, total = o.subtotal - disc + ship, source = public.order_source(p_customer) where id = o.id;
  return res || jsonb_build_object('discount', disc, 'shipping', ship, 'total', o.subtotal - disc + ship, 'payment', pay);
end $function$;

CREATE OR REPLACE FUNCTION public.admin_update_order(p_order uuid, p_customer jsonb, p_items jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare
  o public.orders; z public.shipping_zones; it record; v_item jsonb; v_var record; v_qty int; v_price numeric; sub numeric := 0; cnt int := 0; calc jsonb; ship numeric; disc numeric;
  v_phone text := regexp_replace(coalesce(p_customer->>'phone', ''), '\s', '', 'g');
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'not_found'; end if;
  if o.status in ('delivered', 'cancelled') then raise exception 'locked'; end if;
  if length(btrim(coalesce(p_customer->>'name', ''))) < 2 then raise exception 'invalid_name'; end if;
  if v_phone !~ '^01[0125][0-9]{8}$' then raise exception 'invalid_phone'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'empty_cart'; end if;
  select * into z from public.shipping_zones where id = coalesce((p_customer->>'zone_id')::uuid, o.zone_id);
  if not found then raise exception 'invalid_zone'; end if;

  for it in select variant_id, qty from public.order_items where order_id = o.id and variant_id is not null loop
    update public.variants set stock = stock + it.qty where id = it.variant_id;
  end loop;
  delete from public.order_items where order_id = o.id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 50 then raise exception 'invalid_qty'; end if;
    select v.*, p.name_ar as p_name_ar, p.name_en as p_name_en, p.price as p_price into v_var
      from public.variants v join public.products p on p.id = v.product_id where v.id = (v_item->>'variant_id')::uuid for update of v;
    if not found then raise exception 'product_unavailable'; end if;
    if v_var.stock < v_qty then raise exception 'out_of_stock:%', v_var.id; end if;
    v_price := coalesce(v_var.price, v_var.p_price);
    update public.variants set stock = stock - v_qty where id = v_var.id;
    insert into public.order_items (order_id, product_id, variant_id, name_ar, name_en, variant_label, unit_price, qty, line_total)
    values (o.id, v_var.product_id, v_var.id, v_var.p_name_ar, v_var.p_name_en, v_var.size_en || ' · ' || v_var.color_en, v_price, v_qty, v_price * v_qty);
    sub := sub + v_price * v_qty;
    cnt := cnt + v_qty;
  end loop;

  calc := public.calc_offers(sub, cnt, o.coupon_code);
  disc := (calc->>'discount')::numeric;
  ship := case when (calc->>'free_ship')::boolean or (z.free_over is not null and sub >= z.free_over) then 0 else z.fee end;
  update public.orders set customer_name = btrim(p_customer->>'name'), phone = v_phone, zone_id = z.id, governorate = z.name_ar,
         area = btrim(coalesce(p_customer->>'area', o.area)), address = btrim(coalesce(p_customer->>'address', o.address)),
         notes = nullif(btrim(coalesce(p_customer->>'notes', '')), ''), subtotal = sub, discount = disc, shipping = ship, total = sub - disc + ship,
         source = case when p_customer ? 'source' then public.order_source(p_customer) else o.source end,
         edited_at = now(), confirmed_at = null, updated_at = now()
   where id = o.id;
  return jsonb_build_object('order_number', o.order_number, 'total', sub - disc + ship);
end $function$;

-- ---------- activity log ----------
create table if not exists public.admin_logs (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  actor uuid,
  actor_label text,
  action text not null,          -- insert | update | delete
  entity text not null,          -- table name
  entity_id text,
  label text,
  changes jsonb
);
create index if not exists admin_logs_created_idx on public.admin_logs (created_at desc);
create index if not exists admin_logs_entity_idx on public.admin_logs (entity, created_at desc);
alter table public.admin_logs enable row level security;
drop policy if exists admin_logs_read on public.admin_logs;
create policy admin_logs_read on public.admin_logs for select using (public.is_admin());

create or replace function public.log_change() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  n jsonb; o jsonb; r jsonb; k text; ch jsonb := '{}'::jsonb; who uuid := auth.uid(); who_label text; lbl text;
  skip text[] := array['updated_at', 'images', 'desc_ar', 'desc_en', 'keywords', 'used'];
begin
  if tg_op <> 'INSERT' then o := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
  r := coalesce(n, o);
  -- the store itself (customers placing orders) only logs new orders
  if who is null and not (tg_op = 'INSERT' and tg_table_name = 'orders') then return null; end if;

  if tg_op = 'UPDATE' then
    if tg_table_name = 'store_settings' then
      for k in select jsonb_object_keys(coalesce(n->'value', '{}'::jsonb) || coalesce(o->'value', '{}'::jsonb)) loop
        if n->'value'->k is distinct from o->'value'->k then ch := ch || jsonb_build_object(k, true); end if;
      end loop;
    else
      for k in select jsonb_object_keys(n) loop
        if k <> all(skip) and n->k is distinct from o->k then
          ch := ch || jsonb_build_object(k, jsonb_build_array(
            case when jsonb_typeof(o->k) = 'string' and length(o->>k) > 140 then to_jsonb(left(o->>k, 140) || '…') else o->k end,
            case when jsonb_typeof(n->k) = 'string' and length(n->>k) > 140 then to_jsonb(left(n->>k, 140) || '…') else n->k end));
        end if;
      end loop;
    end if;
    if ch = '{}'::jsonb then return null; end if;
  end if;

  lbl := case tg_table_name
    when 'orders' then '#' || (r->>'order_number')
    when 'coupons' then r->>'code'
    when 'reviews' then r->>'name'
    when 'store_settings' then r->>'key'
    when 'admins' then coalesce(r->>'name', r->>'username')
    else coalesce(r->>'name_ar', r->>'name') end;
  if who is not null then
    select coalesce(a.name, a.username) into who_label from public.admins a where a.user_id = who;
    if who_label is null then select split_part(u.email, '@', 1) into who_label from auth.users u where u.id = who; end if;
  end if;

  insert into public.admin_logs (actor, actor_label, action, entity, entity_id, label, changes)
  values (who, who_label, lower(tg_op), tg_table_name, coalesce(r->>'id', r->>'key', r->>'user_id', r->>'phone'), lbl, nullif(ch, '{}'::jsonb));
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['orders', 'products', 'categories', 'reviews', 'coupons', 'shipping_zones', 'store_settings', 'admins', 'customers'] loop
    execute format('drop trigger if exists log_change on public.%I', t);
    execute format('create trigger log_change after insert or update or delete on public.%I for each row execute function public.log_change()', t);
  end loop;
end $$;
