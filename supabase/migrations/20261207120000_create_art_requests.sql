create table public.art_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete restrict,
  message text not null check (char_length(btrim(message)) between 1 and 5000),
  created_at timestamptz not null default now()
);

create index art_requests_customer_id_idx on public.art_requests (customer_id);

alter table public.art_requests enable row level security;

revoke all on public.art_requests from anon;
grant select, insert, update, delete on public.art_requests to authenticated;

create policy "Membros do painel gerenciam artes"
  on public.art_requests
  for all
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'panel_member') = 'true')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'panel_member') = 'true');
