alter table public.orders
  add column finished_item_ids text[] not null default '{}';
