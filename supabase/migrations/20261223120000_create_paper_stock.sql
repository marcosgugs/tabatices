create table public.paper_stock (
  paper text primary key,
  quantity integer not null default 0
);

insert into public.paper_stock (paper) values ('Pautado'), ('Pontado'), ('Liso');

alter table public.paper_stock enable row level security;

revoke all on public.paper_stock from anon, authenticated;
grant select, update on public.paper_stock to authenticated;

create policy "Membros do painel gerenciam estoque"
  on public.paper_stock
  for all
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'panel_member') = 'true')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'panel_member') = 'true');

alter table public.orders add column is_stock_tracked boolean not null default false;
alter table public.orders alter column is_stock_tracked set default true;

create function public.sync_paper_stock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.paper_stock
  set quantity = paper_stock.quantity + changes.quantity_change
  from (
    select movements.item ->> 'paper' as paper, sum((movements.item ->> 'quantity')::integer * movements.direction) as quantity_change
    from (
      select jsonb_array_elements(old.items) as item, 1 as direction
      where old.is_stock_tracked and old.status <> 'canceled'
      union all
      select jsonb_array_elements(new.items) as item, -1 as direction
      where new.is_stock_tracked and new.status <> 'canceled'
    ) as movements
    group by movements.item ->> 'paper'
  ) as changes
  where paper_stock.paper = changes.paper and changes.quantity_change <> 0;

  return null;
end;
$$;

create trigger orders_sync_paper_stock
  after insert or update of items, status or delete on public.orders
  for each row execute function public.sync_paper_stock();
