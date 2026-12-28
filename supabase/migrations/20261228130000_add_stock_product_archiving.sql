alter table public.stock_products
  add column is_archived boolean not null default false,
  add constraint stock_products_notebook_stays_active check (kind <> 'notebook' or not is_archived);
