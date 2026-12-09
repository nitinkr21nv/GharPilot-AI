-- GharPilot AI — Milestone 1 Essential Database Foundation
-- Isolated project: gharpilot-ai
-- Money stored in integer paise (bigint / int) to avoid floating-point drift.

create extension if not exists pgcrypto;

-- 1. Updated-at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. Profiles table & auth.users signup trigger
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'consumer' check (role in ('consumer', 'merchant', 'admin')),
  full_name text not null default 'Household User',
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, role, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'role', 'consumer'),
    coalesce(new.raw_user_meta_data->>'full_name', 'Household User')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 3. Merchants (Participating Local Kiranas)
create table if not exists public.merchants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete cascade,
  store_name text not null,
  locality text not null,
  city text not null default 'Bengaluru',
  delivery_fee_paise int not null default 0 check (delivery_fee_paise >= 0),
  free_delivery_above_paise int not null default 49900 check (free_delivery_above_paise >= 0),
  min_order_paise int not null default 19900 check (min_order_paise >= 0),
  is_active boolean not null default true,
  is_demo boolean not null default false,
  ondc_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint merchants_owner_or_demo check (owner_id is not null or is_demo = true)
);

create index if not exists idx_merchants_owner on public.merchants(owner_id);
create index if not exists idx_merchants_active on public.merchants(is_active);

create trigger trg_merchants_updated_at
  before update on public.merchants
  for each row execute function public.set_updated_at();

alter table public.merchants enable row level security;

create policy "merchants_select_active"
  on public.merchants for select
  to anon, authenticated
  using (is_active = true or owner_id = (select auth.uid()));

create policy "merchants_insert_own"
  on public.merchants for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

create policy "merchants_update_own"
  on public.merchants for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "merchants_delete_own"
  on public.merchants for delete
  to authenticated
  using (owner_id = (select auth.uid()));

-- 4. Merchant Products
create table if not exists public.merchant_products (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  sku text not null,
  name text not null,
  brand text not null,
  category text not null,
  unit_label text not null,
  unit_grams_or_ml int not null check (unit_grams_or_ml > 0),
  mrp_paise int not null check (mrp_paise >= 0),
  selling_price_paise int not null check (selling_price_paise >= 0),
  stock_qty int not null default 0 check (stock_qty >= 0),
  is_available boolean not null default true,
  dietary_tags text[] not null default '{}',
  substitute_group text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (merchant_id, sku)
);

create index if not exists idx_products_merchant_cat on public.merchant_products(merchant_id, category);
create index if not exists idx_products_sub_group on public.merchant_products(substitute_group);

create trigger trg_merchant_products_updated_at
  before update on public.merchant_products
  for each row execute function public.set_updated_at();

alter table public.merchant_products enable row level security;

create policy "products_select_available"
  on public.merchant_products for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.merchants m
      where m.id = merchant_id
        and (m.is_active = true or m.owner_id = (select auth.uid()))
    )
  );

create policy "products_insert_own_merchant"
  on public.merchant_products for insert
  to authenticated
  with check (
    exists (
      select 1 from public.merchants m
      where m.id = merchant_id and m.owner_id = (select auth.uid())
    )
  );

create policy "products_update_own_merchant"
  on public.merchant_products for update
  to authenticated
  using (
    exists (
      select 1 from public.merchants m
      where m.id = merchant_id and m.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.merchants m
      where m.id = merchant_id and m.owner_id = (select auth.uid())
    )
  );

create policy "products_delete_own_merchant"
  on public.merchant_products for delete
  to authenticated
  using (
    exists (
      select 1 from public.merchants m
      where m.id = merchant_id and m.owner_id = (select auth.uid())
    )
  );

-- 5. Households
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete cascade,
  name text not null,
  member_count int not null default 2 check (member_count between 1 and 20),
  dietary_preferences text[] not null default '{}',
  brand_preferences jsonb not null default '{}'::jsonb,
  monthly_budget_paise bigint not null default 1000000 check (monthly_budget_paise >= 0),
  cycle_budget_paise bigint not null default 250000 check (cycle_budget_paise >= 0),
  timezone text not null default 'Asia/Kolkata',
  default_merchant_id uuid references public.merchants(id) on delete set null,
  delivery_address jsonb not null default '{}'::jsonb,
  vacation_start date,
  vacation_end date,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint households_owner_or_demo check (owner_id is not null or is_demo = true)
);

create index if not exists idx_households_owner on public.households(owner_id);

create trigger trg_households_updated_at
  before update on public.households
  for each row execute function public.set_updated_at();

alter table public.households enable row level security;

create policy "households_select_own"
  on public.households for select
  to authenticated
  using (owner_id = (select auth.uid()));

create policy "households_insert_own"
  on public.households for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

create policy "households_update_own"
  on public.households for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "households_delete_own"
  on public.households for delete
  to authenticated
  using (owner_id = (select auth.uid()));

-- 6. Seed participating demo Kirana + foundational staple SKUs (idempotent)
insert into public.merchants (id, owner_id, store_name, locality, city, delivery_fee_paise, free_delivery_above_paise, min_order_paise, is_active, is_demo)
values (
  '11111111-1111-4111-8111-111111111111',
  null,
  'Gupta Fresh & Staples (Demo Kirana)',
  'Indiranagar 12th Main',
  'Bengaluru',
  2500,
  49900,
  19900,
  true,
  true
)
on conflict (id) do nothing;

insert into public.merchant_products (merchant_id, sku, name, brand, category, unit_label, unit_grams_or_ml, mrp_paise, selling_price_paise, stock_qty, is_available, dietary_tags, substitute_group)
values
  ('11111111-1111-4111-8111-111111111111', 'KIR-ATTA-5KG', 'Whole Wheat Chakki Atta', 'Aashirvaad', 'Atta & Flours', '5 kg', 5000, 31500, 28900, 24, true, array['vegetarian','vegan'], 'whole_wheat_atta'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-ATTA-VAL-5KG', 'Farmhouse Chakki Atta', 'Fortune', 'Atta & Flours', '5 kg', 5000, 27500, 24900, 30, true, array['vegetarian','vegan'], 'whole_wheat_atta'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-DAL-1KG', 'Unpolished Toor Dal', 'Tata Sampann', 'Pulses & Dals', '1 kg', 1000, 21500, 19500, 18, true, array['vegetarian','vegan','high-protein'], 'toor_dal'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-DAL-VAL-1KG', 'Kirana Select Toor Dal', 'Gupta Gold', 'Pulses & Dals', '1 kg', 1000, 18500, 16800, 25, true, array['vegetarian','vegan','high-protein'], 'toor_dal'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-MILK-1L', 'Fresh Toned Milk', 'Nandini', 'Dairy', '1 L', 1000, 5600, 5400, 40, true, array['vegetarian'], 'toned_milk'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-GHEE-500ML', 'Pure Cow Ghee', 'Amul', 'Dairy & Oils', '500 ml', 500, 34500, 32500, 15, true, array['vegetarian'], 'cow_ghee'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-OIL-1L', 'Cold-Pressed Mustard Oil', 'Dhara', 'Oils & Ghee', '1 L', 1000, 19500, 17900, 20, true, array['vegetarian','vegan'], 'cooking_oil'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-TEA-500G', 'Assam CTC Leaf Tea', 'Tata Tea Gold', 'Beverages', '500 g', 500, 31000, 28500, 22, true, array['vegetarian','vegan'], 'tea_leaf')
on conflict (merchant_id, sku) do nothing;
