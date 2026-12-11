alter table public.orders drop constraint orders_status_check;

alter table public.orders
  add constraint orders_status_check check (
    status in ('awaiting_art', 'awaiting_payment', 'in_production', 'ready_to_ship', 'shipped', 'delivered', 'canceled')
  );

insert into public.orders (code, customer_id, status, notes, created_at)
select
  'TB-' || upper(substr(md5(art_requests.id::text), 1, 5)),
  art_requests.customer_id,
  'awaiting_art',
  art_requests.message,
  art_requests.created_at
from public.art_requests;

drop table public.art_requests;
