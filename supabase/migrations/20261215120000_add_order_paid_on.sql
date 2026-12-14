alter table public.orders
  add column paid_on date;

update public.orders
set paid_on = (created_at at time zone 'America/Sao_Paulo')::date
where status in ('in_production', 'ready_to_ship', 'shipped', 'delivered');
