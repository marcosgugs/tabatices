create table public.stock_products (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 2 and 80),
  kind text not null check (kind in ('notebook', 'bag', 'box', 'tissue_paper', 'shipping_label', 'supplies', 'other')),
  paper text unique,
  minimum_quantity integer not null default 0 check (minimum_quantity >= 0),
  quantity integer not null default 0,
  average_cost numeric(12, 4),
  created_at timestamptz not null default now(),
  constraint stock_products_paper_matches_kind check ((kind = 'notebook') = (paper is not null))
);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.stock_products (id) on delete restrict,
  type text not null check (type in ('purchase', 'adjustment', 'order')),
  quantity integer not null check (quantity <> 0),
  total_cost numeric(12, 2) check (total_cost >= 0),
  order_id uuid references public.orders (id) on delete cascade,
  notes text not null default '' check (char_length(notes) <= 200),
  occurred_on date not null default (now() at time zone 'America/Sao_Paulo')::date,
  created_at timestamptz not null default now(),
  constraint stock_movements_purchase_has_cost check ((type = 'purchase') = (total_cost is not null)),
  constraint stock_movements_purchase_adds_quantity check (type <> 'purchase' or quantity > 0),
  constraint stock_movements_order_matches_type check ((type = 'order') = (order_id is not null))
);

create index stock_movements_product_id_idx on public.stock_movements (product_id);
create index stock_movements_order_id_idx on public.stock_movements (order_id);

alter table public.stock_products enable row level security;
alter table public.stock_movements enable row level security;

revoke all on public.stock_products, public.stock_movements from anon, authenticated;
grant select, insert, update, delete on public.stock_products to authenticated;
grant select, insert, delete on public.stock_movements to authenticated;

create policy "Membros do painel gerenciam produtos do estoque"
  on public.stock_products
  for all
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'panel_member') = 'true')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'panel_member') = 'true');

create policy "Membros do painel gerenciam movimentações do estoque"
  on public.stock_movements
  for all
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'panel_member') = 'true')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'panel_member') = 'true');

create function public.recalculate_stock_product()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  changed_product_id uuid := coalesce(new.product_id, old.product_id);
  movement record;
  current_quantity integer := 0;
  current_average_cost numeric;
begin
  perform 1 from public.stock_products where id = changed_product_id for update;

  for movement in
    select type, quantity, total_cost from public.stock_movements where product_id = changed_product_id order by created_at, id
  loop
    if movement.type = 'purchase' then
      if current_average_cost is null or current_quantity <= 0 then
        current_average_cost := movement.total_cost / movement.quantity;
      else
        current_average_cost := (current_quantity * current_average_cost + movement.total_cost) / (current_quantity + movement.quantity);
      end if;
    end if;
    current_quantity := current_quantity + movement.quantity;
  end loop;

  update public.stock_products
  set quantity = current_quantity, average_cost = current_average_cost
  where id = changed_product_id;

  return null;
end;
$$;

create trigger stock_movements_recalculate_product
  after insert or delete on public.stock_movements
  for each row execute function public.recalculate_stock_product();

alter table public.orders
  add column used_products jsonb not null default '[]'::jsonb check (jsonb_typeof(used_products) = 'array');

create function public.sync_order_stock_movements()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.stock_movements where order_id = new.id;

  if new.is_stock_tracked and new.status <> 'canceled' then
    insert into public.stock_movements (product_id, type, quantity, order_id, occurred_on, created_at)
    select
      (used_product ->> 'productId')::uuid,
      'order',
      -sum((used_product ->> 'quantity')::integer),
      new.id,
      (new.created_at at time zone 'America/Sao_Paulo')::date,
      new.created_at
    from jsonb_array_elements(new.used_products) as used_product
    group by used_product ->> 'productId';
  end if;

  return null;
end;
$$;

drop trigger orders_sync_paper_stock on public.orders;
drop function public.sync_paper_stock();

create trigger orders_sync_stock_movements
  after insert or update of used_products, status on public.orders
  for each row execute function public.sync_order_stock_movements();

insert into public.stock_products (name, kind, paper)
select 'Caderno ' || lower(paper), 'notebook', paper from public.paper_stock;

update public.orders
set used_products = notebooks.used_products
from (
  select
    papers.order_id,
    jsonb_agg(
      jsonb_build_object('productId', stock_products.id, 'name', stock_products.name, 'kind', 'notebook', 'quantity', papers.quantity, 'unitCost', null)
    ) as used_products
  from (
    select orders.id as order_id, item ->> 'paper' as paper, sum((item ->> 'quantity')::integer) as quantity
    from public.orders
    cross join jsonb_array_elements(orders.items) as item
    where orders.is_stock_tracked
    group by orders.id, item ->> 'paper'
  ) as papers
  join public.stock_products on stock_products.paper = papers.paper
  group by papers.order_id
) as notebooks
where orders.id = notebooks.order_id;

insert into public.stock_movements (product_id, type, quantity, notes)
select stock_products.id, 'adjustment', paper_stock.quantity - stock_products.quantity, 'Saldo inicial'
from public.paper_stock
join public.stock_products on stock_products.paper = paper_stock.paper
where paper_stock.quantity <> stock_products.quantity;

drop table public.paper_stock;
