-- Alnajaar Sheets — design v2
-- Adds what the new store and admin need. Everything is additive: no table or column is dropped.
-- Applied to the alnajaar-sheets project on 2026-12-01 as migration design_v2.
-- Relies on the existing function public.is_admin() used by the current admin.

-- ---------- Categories: sub-categories ----------
alter table public.categories add column if not exists parent_id uuid references public.categories(id) on delete set null;

-- ---------- Products: search words and "new" flag ----------
alter table public.products add column if not exists keywords text[] not null default '{}';
alter table public.products add column if not exists is_new boolean not null default false;

-- ---------- Orders: coupon, discount, cancel reason ----------
alter table public.orders add column if not exists coupon_code text;
alter table public.orders add column if not exists discount numeric not null default 0;
alter table public.orders add column if not exists cancel_reason text;

-- ---------- Key/value settings (storefront, store info, policies, auto offers) ----------
create table if not exists public.store_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.store_settings enable row level security;
drop policy if exists "settings read" on public.store_settings;
create policy "settings read" on public.store_settings for select using (true);
drop policy if exists "settings admin write" on public.store_settings;
create policy "settings admin write" on public.store_settings for all using (public.is_admin()) with check (public.is_admin());

-- ---------- Coupons ----------
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{4,16}$'),
  kind text not null check (kind in ('percent', 'fixed', 'free_ship')),
  value numeric not null default 0 check (value >= 0),
  min_total numeric not null default 0,
  starts_at date,
  ends_at date,
  max_uses integer,
  used integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.coupons enable row level security;
drop policy if exists "coupons admin" on public.coupons;
create policy "coupons admin" on public.coupons for all using (public.is_admin()) with check (public.is_admin());

-- Customers check a code through this function only (they never read the table).
create or replace function public.check_coupon(p_code text, p_subtotal numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.coupons;
begin
  select * into c from public.coupons where code = upper(trim(p_code));
  if not found or not c.is_active then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  if c.starts_at is not null and current_date < c.starts_at then return jsonb_build_object('ok', false, 'reason', 'not_started'); end if;
  if c.ends_at is not null and current_date > c.ends_at then return jsonb_build_object('ok', false, 'reason', 'expired'); end if;
  if c.max_uses is not null and c.used >= c.max_uses then return jsonb_build_object('ok', false, 'reason', 'used_up'); end if;
  if p_subtotal < c.min_total then return jsonb_build_object('ok', false, 'reason', 'min_total', 'min_total', c.min_total); end if;
  return jsonb_build_object('ok', true, 'code', c.code, 'kind', c.kind, 'value', c.value,
    'discount', case c.kind when 'percent' then round(p_subtotal * least(c.value, 100) / 100) when 'fixed' then least(c.value, p_subtotal) else 0 end);
end $$;
grant execute on function public.check_coupon(text, numeric) to anon, authenticated;

-- Places the order with the existing place_order(), then applies on the server:
-- the coupon or the automatic bundle discount (the bigger one), and free delivery over the set amount.
create or replace function public.place_order_v2(p_customer jsonb, p_items jsonb, p_coupon text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  res jsonb; o public.orders; chk jsonb := null; offers jsonb; cnt int;
  bundle numeric := 0; coup numeric := 0; disc numeric; ship numeric; v_code text := null;
begin
  if exists (select 1 from public.customers c where c.phone = regexp_replace(p_customer->>'phone', '\s', '', 'g') and c.block_cod) then
    raise exception 'cod_blocked';
  end if;
  res := public.place_order(p_customer, p_items);
  select * into o from public.orders where order_number = (res->>'order_number')::bigint;
  select value into offers from public.store_settings where key = 'offers';
  select coalesce(sum(qty), 0) into cnt from public.order_items where order_id = o.id;
  if coalesce((offers->'bundle'->>'on')::boolean, false) and cnt >= coalesce((offers->'bundle'->>'min')::int, 999) then
    bundle := round(o.subtotal * coalesce((offers->'bundle'->>'percent')::numeric, 0) / 100);
  end if;
  ship := o.shipping;
  if p_coupon is not null and trim(p_coupon) <> '' then
    chk := public.check_coupon(p_coupon, o.subtotal);
    if (chk->>'ok')::boolean then
      coup := (chk->>'discount')::numeric;
      v_code := chk->>'code';
      if chk->>'kind' = 'free_ship' then ship := 0; end if;
      update public.coupons set used = used + 1 where public.coupons.code = v_code;
    end if;
  end if;
  if coalesce((offers->'freeShipOver'->>'on')::boolean, false) and o.subtotal >= coalesce((offers->'freeShipOver'->>'value')::numeric, 1e12) then
    ship := 0;
  end if;
  disc := greatest(bundle, coup);
  update public.orders set coupon_code = v_code, discount = disc, shipping = ship, total = o.subtotal - disc + ship where id = o.id;
  return res || jsonb_build_object('coupon', chk, 'discount', disc, 'shipping', ship, 'total', o.subtotal - disc + ship);
end $$;
grant execute on function public.place_order_v2(jsonb, jsonb, text) to anon, authenticated;

-- ---------- Reviews ----------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  city text,
  rating smallint not null check (rating between 1 and 5),
  body text not null check (char_length(body) between 5 and 1000),
  status text not null default 'pending' check (status in ('pending', 'published', 'hidden')),
  pinned boolean not null default false,
  reply text,
  created_at timestamptz not null default now()
);
alter table public.reviews enable row level security;
drop policy if exists "reviews read published" on public.reviews;
create policy "reviews read published" on public.reviews for select using (status = 'published' or public.is_admin());
drop policy if exists "reviews submit" on public.reviews;
create policy "reviews submit" on public.reviews for insert with check (status = 'pending' and pinned = false and reply is null);
drop policy if exists "reviews admin" on public.reviews;
create policy "reviews admin" on public.reviews for update using (public.is_admin()) with check (public.is_admin());
drop policy if exists "reviews admin delete" on public.reviews;
create policy "reviews admin delete" on public.reviews for delete using (public.is_admin());

-- ---------- Customers (notes and cash-on-delivery block, keyed by phone) ----------
create table if not exists public.customers (
  phone text primary key check (phone ~ '^01[0125][0-9]{8}$'),
  name text,
  email text,
  notes text,
  block_cod boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.customers enable row level security;
drop policy if exists "customers admin" on public.customers;
create policy "customers admin" on public.customers for all using (public.is_admin()) with check (public.is_admin());

-- ---------- Team invites ----------
create table if not exists public.team_invites (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  role text not null check (role in ('admin', 'orders', 'content')),
  created_at timestamptz not null default now()
);
alter table public.team_invites enable row level security;
drop policy if exists "invites admin" on public.team_invites;
create policy "invites admin" on public.team_invites for all using (public.is_admin()) with check (public.is_admin());

-- ---------- Order tracking for customers (order number + phone) ----------
create or replace function public.track_order(p_number bigint, p_phone text)
returns jsonb language sql security definer set search_path = public as $$
  select to_jsonb(o) - 'email' || jsonb_build_object('items', coalesce((select jsonb_agg(to_jsonb(i)) from public.order_items i where i.order_id = o.id), '[]'::jsonb))
  from public.orders o where o.order_number = p_number and o.phone = regexp_replace(p_phone, '\s', '', 'g');
$$;
grant execute on function public.track_order(bigint, text) to anon, authenticated;

-- ---------- Newsletter / first-order discount sign-ups ----------
create table if not exists public.subscribers (
  phone text primary key check (phone ~ '^01[0125][0-9]{8}$'),
  created_at timestamptz not null default now()
);
alter table public.subscribers enable row level security;
drop policy if exists "subscribe" on public.subscribers;
create policy "subscribe" on public.subscribers for insert with check (true);
drop policy if exists "subscribers admin" on public.subscribers;
create policy "subscribers admin" on public.subscribers for select using (public.is_admin());
