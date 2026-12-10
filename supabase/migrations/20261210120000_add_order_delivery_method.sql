alter table public.orders
  add column delivery_method text not null default 'shipping' check (delivery_method in ('shipping', 'pickup'));
