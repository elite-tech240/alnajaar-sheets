-- Cash on delivery with a deposit: a share of the total is transferred up front to confirm the order.
alter table public.orders add column if not exists deposit_amount numeric(10,2) not null default 0;
alter table public.orders add column if not exists deposit_paid_at timestamptz;

create or replace function public.place_order_v2(p_customer jsonb, p_items jsonb, p_coupon text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  res jsonb; o public.orders; cnt int; calc jsonb; disc numeric; ship numeric; tot numeric; dep numeric := 0;
  pay text := coalesce(nullif(p_customer->>'payment', ''), 'cod');
  methods jsonb; m jsonb; chosen jsonb; ok boolean := false; v_phone text := regexp_replace(coalesce(p_customer->>'phone', ''), '\s', '', 'g');
begin
  select value->'payments' into methods from public.store_settings where key = 'store';
  if methods is null or jsonb_typeof(methods) <> 'array' then
    ok := pay = 'cod';
  else
    for m in select * from jsonb_array_elements(methods) loop
      if m->>'id' = pay and coalesce((m->>'on')::boolean, false) then ok := true; chosen := m; pay := m->>'kind'; exit; end if;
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
  tot := o.subtotal - disc + ship;
  if pay = 'cod' and chosen is not null and coalesce((chosen->'deposit'->>'on')::boolean, false)
     and tot >= coalesce((chosen->'deposit'->>'min')::numeric, 0) then
    dep := ceil(tot * least(greatest(coalesce((chosen->'deposit'->>'percent')::numeric, 0), 0), 100) / 100);
  end if;
  if calc->'coupon' is not null and (calc->'coupon'->>'ok')::boolean then
    update public.coupons set used = used + 1 where code = calc->'coupon'->>'code';
  end if;
  update public.orders set payment_method = pay, coupon_code = case when (calc->'coupon'->>'ok')::boolean then calc->'coupon'->>'code' end,
         discount = disc, shipping = ship, total = tot, deposit_amount = dep, source = public.order_source(p_customer) where id = o.id;
  return res || jsonb_build_object('discount', disc, 'shipping', ship, 'total', tot, 'payment', pay, 'deposit', dep);
end $function$;
