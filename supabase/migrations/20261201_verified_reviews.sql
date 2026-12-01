-- Only customers who ordered a product can review it: checked by order number + mobile
drop policy if exists "reviews submit" on public.reviews;
alter table public.reviews add column if not exists order_id uuid references public.orders(id) on delete set null;
create unique index if not exists reviews_order_product_uniq on public.reviews (order_id, product_id) where order_id is not null;

create or replace function public.submit_review(p_order bigint, p_phone text, p_product uuid, p_name text, p_city text, p_rating int, p_body text)
returns text language plpgsql security definer set search_path to 'public' as $$
declare o public.orders; v_phone text := regexp_replace(coalesce(p_phone, ''), '\s', '', 'g');
begin
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'invalid_rating'; end if;
  if length(btrim(coalesce(p_name, ''))) < 2 or length(btrim(coalesce(p_body, ''))) < 5 then raise exception 'invalid_input'; end if;
  select * into o from public.orders where order_number = p_order and phone = v_phone;
  if not found then raise exception 'order_not_found'; end if;
  if o.status = 'cancelled' then raise exception 'order_cancelled'; end if;
  if not exists (select 1 from public.order_items where order_id = o.id and product_id = p_product) then raise exception 'not_in_order'; end if;
  if exists (select 1 from public.reviews where order_id = o.id and product_id = p_product) then raise exception 'already_reviewed'; end if;
  insert into public.reviews (product_id, order_id, name, city, rating, body, status, source)
  values (p_product, o.id, left(btrim(p_name), 60), nullif(left(btrim(coalesce(p_city, '')), 60), ''), p_rating, left(btrim(p_body), 1000), 'pending', 'site');
  return 'ok';
end $$;
grant execute on function public.submit_review(bigint, text, uuid, text, text, int, text) to anon, authenticated;
