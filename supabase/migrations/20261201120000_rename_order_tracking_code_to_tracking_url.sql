alter table public.orders rename column tracking_code to tracking_url;

alter table public.orders drop constraint orders_tracking_code_check;

alter table public.orders
  add constraint orders_tracking_url_check check (char_length(tracking_url) <= 500);
