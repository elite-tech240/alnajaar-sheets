-- Alnajaar Sheets — admin requests (v3). Additive; applied on 2026-12-01 as migration admin_v3.

-- ---------- Orders: WhatsApp confirmation and edits ----------
alter table public.orders add column if not exists confirmed_at timestamptz;
alter table public.orders add column if not exists edited_at timestamptz;

-- ---------- Reviews: where the review came from ----------
alter table public.reviews add column if not exists source text not null default 'site';
alter table public.reviews drop constraint if exists reviews_source_check;
alter table public.reviews add constraint reviews_source_check check (source in ('site', 'facebook', 'instagram', 'tiktok', 'whatsapp'));
alter table public.reviews add column if not exists handle text;
alter table public.reviews add column if not exists source_url text;
drop policy if exists "reviews admin insert" on public.reviews;
create policy "reviews admin insert" on public.reviews for insert with check (public.is_admin());

-- ---------- Team: roles and username sign-in ----------
alter table public.admins add column if not exists role text not null default 'admin';
alter table public.admins drop constraint if exists admins_role_check;
alter table public.admins add constraint admins_role_check check (role in ('owner', 'admin', 'orders', 'content'));
alter table public.admins add column if not exists username text unique;
alter table public.admins add column if not exists name text;
-- the first admin owns the store
update public.admins set role = 'owner' where user_id = (select user_id from public.admins order by created_at limit 1) and not exists (select 1 from public.admins where role = 'owner');

create or replace function public.my_role() returns text language sql stable security definer set search_path = public as $$
  select role from public.admins where user_id = auth.uid();
$$;
grant execute on function public.my_role() to authenticated;

drop policy if exists "admins read team" on public.admins;
create policy "admins read team" on public.admins for select using (public.is_admin());

-- list of members with their sign-in name (emails live in auth.users)
create or replace function public.team_members() returns table (user_id uuid, role text, username text, name text, email text, created_at timestamptz, last_sign_in_at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.user_id, a.role, a.username, a.name, u.email::text, a.created_at, u.last_sign_in_at
  from public.admins a join auth.users u on u.id = a.user_id
  where public.is_admin()
  order by (a.role = 'owner') desc, a.created_at;
$$;
grant execute on function public.team_members() to authenticated;

create or replace function public.admin_create_member(p_username text, p_password text, p_name text, p_role text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare me text := public.my_role(); uname text := lower(btrim(p_username)); uid uuid := gen_random_uuid(); mail text;
begin
  if me is null or me not in ('owner', 'admin') then raise exception 'not_allowed'; end if;
  if p_role not in ('admin', 'orders', 'content') then raise exception 'invalid_role'; end if;
  if me = 'admin' and p_role = 'admin' then raise exception 'not_allowed'; end if;
  if uname !~ '^[a-z0-9._-]{3,30}$' then raise exception 'invalid_username'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'weak_password'; end if;
  mail := uname || '@team.alnajaar.app';
  if exists (select 1 from public.admins where username = uname) or exists (select 1 from auth.users where email = mail) then raise exception 'username_taken'; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail, crypt(p_password, gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('name', btrim(coalesce(p_name, ''))), now(), now(), '', '', '', '');
  insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
  values (uid::text, uid, jsonb_build_object('sub', uid::text, 'email', mail, 'email_verified', true), 'email', now(), now(), now());
  insert into public.admins (user_id, role, username, name) values (uid, p_role, uname, nullif(btrim(coalesce(p_name, '')), ''));
  return uid;
end $$;
grant execute on function public.admin_create_member(text, text, text, text) to authenticated;

create or replace function public.admin_update_member(p_user uuid, p_role text, p_name text, p_password text default null)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare me text := public.my_role(); target text;
begin
  select role into target from public.admins where user_id = p_user;
  if target is null then raise exception 'not_found'; end if;
  if me is null or me not in ('owner', 'admin') then raise exception 'not_allowed'; end if;
  if target = 'owner' and p_user <> auth.uid() then raise exception 'owner_protected'; end if;
  if me = 'admin' and (target = 'admin' or p_role = 'admin') and p_user <> auth.uid() then raise exception 'not_allowed'; end if;
  if target <> 'owner' then
    if p_role not in ('admin', 'orders', 'content') then raise exception 'invalid_role'; end if;
    update public.admins set role = p_role where user_id = p_user;
  end if;
  update public.admins set name = nullif(btrim(coalesce(p_name, '')), '') where user_id = p_user;
  if p_password is not null and p_password <> '' then
    if length(p_password) < 8 then raise exception 'weak_password'; end if;
    update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now() where id = p_user;
  end if;
end $$;
grant execute on function public.admin_update_member(uuid, text, text, text) to authenticated;

create or replace function public.admin_delete_member(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me text := public.my_role(); target text;
begin
  select role into target from public.admins where user_id = p_user;
  if target is null then raise exception 'not_found'; end if;
  if me is null or me not in ('owner', 'admin') then raise exception 'not_allowed'; end if;
  if target = 'owner' or p_user = auth.uid() then raise exception 'owner_protected'; end if;
  if me = 'admin' and target = 'admin' then raise exception 'not_allowed'; end if;
  delete from public.admins where user_id = p_user;
  delete from auth.users where id = p_user and email like '%@team.alnajaar.app';
end $$;
grant execute on function public.admin_delete_member(uuid) to authenticated;

-- ---------- Offers: discount rules and coupon, worked out on the server ----------
-- offers.rules: [{ id, on, kind: free_ship|qty|amount|sitewide, percent, min, starts, ends }]
create or replace function public.calc_offers(p_subtotal numeric, p_count int, p_coupon text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare offers jsonb; r jsonb; best numeric := 0; best_rule text := null; free boolean := false; chk jsonb := null; coup numeric := 0;
begin
  select value into offers from public.store_settings where key = 'offers';
  for r in select * from jsonb_array_elements(coalesce(offers->'rules', '[]'::jsonb)) loop
    continue when not coalesce((r->>'on')::boolean, false);
    continue when nullif(r->>'starts', '') is not null and current_date < (r->>'starts')::date;
    continue when nullif(r->>'ends', '') is not null and current_date > (r->>'ends')::date;
    if r->>'kind' = 'free_ship' and p_subtotal >= coalesce((r->>'min')::numeric, 0) then free := true;
    elsif (r->>'kind' = 'qty' and p_count >= coalesce((r->>'min')::numeric, 999))
       or (r->>'kind' = 'amount' and p_subtotal >= coalesce((r->>'min')::numeric, 1e12))
       or r->>'kind' = 'sitewide' then
      if round(p_subtotal * least(coalesce((r->>'percent')::numeric, 0), 90) / 100) > best then
        best := round(p_subtotal * least(coalesce((r->>'percent')::numeric, 0), 90) / 100);
        best_rule := r->>'id';
      end if;
    end if;
  end loop;
  if p_coupon is not null and btrim(p_coupon) <> '' then
    chk := public.check_coupon(p_coupon, p_subtotal);
    if (chk->>'ok')::boolean then
      coup := (chk->>'discount')::numeric;
      if chk->>'kind' = 'free_ship' then free := true; end if;
    end if;
  end if;
  return jsonb_build_object('discount', greatest(best, coup), 'rule', case when coup >= best and coup > 0 then null else best_rule end,
                            'coupon', chk, 'free_ship', free);
end $$;

-- ---------- Place an order: payment method, offers, coupon ----------
create or replace function public.place_order_v2(p_customer jsonb, p_items jsonb, p_coupon text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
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
         discount = disc, shipping = ship, total = o.subtotal - disc + ship where id = o.id;
  return res || jsonb_build_object('discount', disc, 'shipping', ship, 'total', o.subtotal - disc + ship, 'payment', pay);
end $$;
grant execute on function public.place_order_v2(jsonb, jsonb, text) to anon, authenticated;

-- ---------- Edit an order from the admin (stock is returned and taken again) ----------
create or replace function public.admin_update_order(p_order uuid, p_customer jsonb, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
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
         edited_at = now(), confirmed_at = null, updated_at = now()
   where id = o.id;
  return jsonb_build_object('order_number', o.order_number, 'total', sub - disc + ship);
end $$;
grant execute on function public.admin_update_order(uuid, jsonb, jsonb) to authenticated;
