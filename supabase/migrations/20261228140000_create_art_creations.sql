create table public.art_creations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9-]{3,20}$'),
  customer_id uuid not null references public.customers (id) on delete restrict,
  status text not null default 'awaiting_payment' check (status in ('awaiting_payment', 'in_production', 'approved', 'rejected')),
  description text not null default '' check (char_length(description) <= 5000),
  price numeric(10, 2) not null default 30 check (price > 0),
  discount_type text check (discount_type in ('amount', 'percent')),
  discount_value numeric(10, 2) check (discount_value > 0),
  payment_method text check (payment_method in ('pix', 'pix_without_discount', 'card')),
  installment_count smallint check (installment_count between 1 and 12),
  paid_on date,
  created_at timestamptz not null default now(),
  constraint art_creations_discount_is_complete check ((discount_type is null) = (discount_value is null)),
  constraint art_creations_discount_percent_range check (discount_type is distinct from 'percent' or discount_value <= 100),
  constraint art_creations_installment_count_matches_payment_method check (
    (payment_method = 'card' and installment_count is not null)
    or (payment_method is distinct from 'card' and installment_count is null)
  )
);

create index art_creations_customer_id_idx on public.art_creations (customer_id);

alter table public.art_creations enable row level security;

revoke all on public.art_creations from anon, authenticated;
grant select, insert, update, delete on public.art_creations to authenticated;

create policy "Membros do painel gerenciam criações de arte"
  on public.art_creations
  for all
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'panel_member') = 'true')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'panel_member') = 'true');
