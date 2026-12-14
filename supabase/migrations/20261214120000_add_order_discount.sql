alter table public.orders
  add column discount_type text check (discount_type in ('amount', 'percent')),
  add column discount_value numeric(10, 2) check (discount_value > 0),
  add constraint orders_discount_matches_type check (
    (discount_type is null and discount_value is null)
    or (discount_type is not null and discount_value is not null)
  ),
  add constraint orders_discount_percent_range check (discount_type is distinct from 'percent' or discount_value <= 100);
