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

-- Persisted, per-client admin PIN throttling works across serverless instances.
-- The application stores only an HMAC of the client IP, never the raw address.
create table if not exists public.admin_pin_rate_limits (
  client_hash text primary key check (client_hash ~ '^[0-9a-f]{64}$'),
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  window_started_at timestamptz,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.admin_pin_rate_limits enable row level security;
revoke all on public.admin_pin_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.admin_pin_rate_limits to service_role;

create or replace function public.record_admin_pin_attempt(p_client_hash text, p_pin_valid boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_row public.admin_pin_rate_limits%rowtype;
  next_failures integer;
  current_time timestamptz := now();
begin
  if p_client_hash !~ '^[0-9a-f]{64}$' or p_pin_valid is null then
    raise exception 'Invalid admin PIN throttle request';
  end if;

  insert into public.admin_pin_rate_limits (client_hash)
  values (p_client_hash)
  on conflict (client_hash) do nothing;

  select * into current_row
  from public.admin_pin_rate_limits
  where client_hash = p_client_hash
  for update;

  if current_row.locked_until is not null and current_row.locked_until > current_time then
    return jsonb_build_object('locked', true, 'retry_after_seconds', greatest(1, ceil(extract(epoch from current_row.locked_until - current_time))::integer));
  end if;

  if p_pin_valid then
    update public.admin_pin_rate_limits
    set failed_attempts = 0, window_started_at = null, locked_until = null, updated_at = current_time
    where client_hash = p_client_hash;
    return jsonb_build_object('locked', false, 'retry_after_seconds', 0);
  end if;

  next_failures := case
    when current_row.window_started_at is null or current_time >= current_row.window_started_at + interval '15 minutes' then 1
    else current_row.failed_attempts + 1
  end;

  update public.admin_pin_rate_limits
  set failed_attempts = next_failures,
      window_started_at = case when next_failures = 1 then current_time else current_row.window_started_at end,
      locked_until = case when next_failures >= 5 then current_time + interval '15 minutes' else null end,
      updated_at = current_time
  where client_hash = p_client_hash;

  return jsonb_build_object('locked', next_failures >= 5,
    'retry_after_seconds', case when next_failures >= 5 then 900 else 0 end);
end;
$$;

revoke all on function public.record_admin_pin_attempt(text, boolean) from public, anon, authenticated;
grant execute on function public.record_admin_pin_attempt(text, boolean) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-receipts', 'payment-receipts', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
