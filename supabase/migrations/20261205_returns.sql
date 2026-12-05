-- Returns: full or partial, per-item restock choice, refund amount and reason.
alter type public.order_status add value if not exists 'returned';
alter table public.order_items add column if not exists returned_qty int not null default 0;
alter table public.orders add column if not exists refund_amount numeric(10,2) not null default 0;
alter table public.orders add column if not exists return_reason text;
alter table public.orders add column if not exists returned_at timestamptz;

-- Cancelling restocked twice (trigger + the page's own "return to stock" choice). The page decides now.
create or replace function public.restock_on_cancel() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end; $$;

create or replace function public.admin_record_return(p_order uuid, p_items jsonb, p_refund numeric, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_o public.orders;
  v_it jsonb;
  v_row public.order_items;
  v_qty int;
  v_any boolean := false;
  v_full boolean;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into v_o from public.orders where id = p_order for update;
  if not found then raise exception 'not_found'; end if;
  if v_o.status not in ('shipped','delivered','returned') then raise exception 'not_returnable'; end if;
  if coalesce(length(btrim(p_reason)),0) < 2 then raise exception 'reason_required'; end if;
  if p_refund is null or p_refund < 0 or p_refund + v_o.refund_amount > v_o.total then raise exception 'invalid_refund'; end if;

  for v_it in select * from jsonb_array_elements(coalesce(p_items,'[]'::jsonb)) loop
    v_qty := coalesce((v_it->>'qty')::int, 0);
    if v_qty <= 0 then continue; end if;
    select * into v_row from public.order_items where id = (v_it->>'id')::uuid and order_id = p_order for update;
    if not found or v_row.returned_qty + v_qty > v_row.qty then raise exception 'invalid_qty'; end if;
    update public.order_items set returned_qty = returned_qty + v_qty where id = v_row.id;
    if coalesce((v_it->>'restock')::boolean, true) and v_row.variant_id is not null then
      update public.variants set stock = stock + v_qty where id = v_row.variant_id;
    end if;
    v_any := true;
  end loop;
  if not v_any then raise exception 'no_items'; end if;

  select bool_and(returned_qty >= qty) into v_full from public.order_items where order_id = p_order;
  update public.orders set
    refund_amount = refund_amount + p_refund,
    return_reason = btrim(p_reason),
    returned_at = now(),
    status = case when v_full then 'returned'::order_status else status end,
    payment_status = case when v_full and refund_amount + p_refund > 0 then 'refunded'::payment_status else payment_status end
  where id = p_order;
  return jsonb_build_object('full', v_full);
end; $$;
revoke all on function public.admin_record_return(uuid, jsonb, numeric, text) from public, anon;
grant execute on function public.admin_record_return(uuid, jsonb, numeric, text) to authenticated;
