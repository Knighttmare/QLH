create extension if not exists pgcrypto;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  customer jsonb not null,
  items jsonb not null,
  total integer not null check (total > 0),
  payment_method text not null,
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid')),
  status text not null default 'Awaiting Payment Verification'
    check (status in ('Awaiting Payment Verification', 'Payment Confirmed', 'Dispatched', 'Delivered')),
  receipt_path text,
  waybill_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders enable row level security;
revoke all on public.orders from anon, authenticated;
grant select, insert, update, delete on public.orders to service_role;

create table if not exists public.product_pricing (
  product_id text primary key,
  is_hair boolean not null default false,
  base_price_10_inch integer check (base_price_10_inch is null or base_price_10_inch >= 1),
  unit_price integer check (unit_price is null or unit_price >= 1),
  colors jsonb not null default '[]'::jsonb check (jsonb_typeof(colors) = 'array'),
  updated_at timestamptz not null default now(),
  check (
    (is_hair and (base_price_10_inch is not null or unit_price is not null))
    or (not is_hair and unit_price is not null)
  )
);

alter table public.product_pricing enable row level security;
revoke all on public.product_pricing from anon, authenticated;
grant select, insert, update, delete on public.product_pricing to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-receipts', 'payment-receipts', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
