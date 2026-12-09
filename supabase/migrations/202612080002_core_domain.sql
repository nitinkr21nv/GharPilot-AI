-- GharPilot AI — Milestone 2 Core Domain Schema, RLS Policies & Atomic RPCs
-- Project: gharpilot-ai (isolated)

create sequence if not exists public.gp_order_seq start 1001;

-- 1. Household Essentials (Pantry Items & Burn-Rate Calibration)
create table if not exists public.household_essentials (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  preferred_product_id uuid references public.merchant_products(id) on delete set null,
  canonical_name text not null,
  category text not null,
  substitute_group text,
  default_qty int not null default 1 check (default_qty between 1 and 20),
  base_cycle_days int not null default 14 check (base_cycle_days between 1 and 180),
  ema_cycle_days numeric(6,2) not null default 14.00 check (ema_cycle_days >= 1.00 and ema_cycle_days <= 180.00),
  priority text not null default 'must_have' check (priority in ('must_have', 'flexible', 'optional')),
  last_confirmed_order_at timestamptz,
  next_due_at timestamptz not null default now(),
  user_stock_signal text not null default 'normal' check (user_stock_signal in ('normal', 'low', 'plenty')),
  is_paused boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_essentials_household on public.household_essentials(household_id);
create index if not exists idx_essentials_due on public.household_essentials(household_id, next_due_at);

create trigger trg_household_essentials_updated_at
  before update on public.household_essentials
  for each row execute function public.set_updated_at();

alter table public.household_essentials enable row level security;

create policy "essentials_crud_own_household"
  on public.household_essentials for all
  to authenticated
  using (
    exists (
      select 1 from public.households h
      where h.id = household_id and h.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.households h
      where h.id = household_id and h.owner_id = (select auth.uid())
    )
  );

-- 2. Replenishment Schedules (with explicit Autopilot authorization & spending limit)
create table if not exists public.replenishment_schedules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  cadence text not null default 'weekly' check (cadence in ('daily', 'twice_weekly', 'weekly', 'biweekly', 'monthly')),
  preferred_day_of_week int check (preferred_day_of_week between 0 and 6),
  preferred_slot text not null default '07:00-09:00',
  next_run_at timestamptz not null default (now() + interval '7 days'),
  is_active boolean not null default true,
  auto_place_enabled boolean not null default false,
  auto_place_max_paise bigint not null default 0 check (auto_place_max_paise >= 0),
  auto_authorized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint schedules_auto_limit_when_enabled check (not auto_place_enabled or (auto_place_max_paise > 0 and auto_authorized_at is not null))
);

create index if not exists idx_schedules_household on public.replenishment_schedules(household_id);
create index if not exists idx_schedules_next_run on public.replenishment_schedules(is_active, next_run_at);

create trigger trg_schedules_updated_at
  before update on public.replenishment_schedules
  for each row execute function public.set_updated_at();

alter table public.replenishment_schedules enable row level security;

create policy "schedules_crud_own_household"
  on public.replenishment_schedules for all
  to authenticated
  using (
    exists (
      select 1 from public.households h
      where h.id = household_id and h.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.households h
      where h.id = household_id and h.owner_id = (select auth.uid())
    )
  );

-- 3. Smart Baskets & Items
create table if not exists public.smart_baskets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  merchant_id uuid not null references public.merchants(id) on delete restrict,
  schedule_id uuid references public.replenishment_schedules(id) on delete set null,
  cycle_key text not null,
  status text not null default 'draft' check (status in ('draft', 'awaiting_approval', 'approved', 'converted_to_order', 'skipped', 'expired')),
  subtotal_paise bigint not null default 0 check (subtotal_paise >= 0),
  delivery_fee_paise bigint not null default 0 check (delivery_fee_paise >= 0),
  total_paise bigint not null default 0 check (total_paise >= 0),
  budget_cap_paise bigint not null check (budget_cap_paise >= 0),
  estimated_savings_paise bigint not null default 0 check (estimated_savings_paise >= 0),
  optimization_notes jsonb not null default '[]'::jsonb,
  budget_override_approved boolean not null default false,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, cycle_key)
);

create index if not exists idx_baskets_household_status on public.smart_baskets(household_id, status);

create trigger trg_baskets_updated_at
  before update on public.smart_baskets
  for each row execute function public.set_updated_at();

alter table public.smart_baskets enable row level security;

create policy "baskets_select_own"
  on public.smart_baskets for select
  to authenticated
  using (
    exists (
      select 1 from public.households h
      where h.id = household_id and h.owner_id = (select auth.uid())
    )
  );

create policy "baskets_insert_own"
  on public.smart_baskets for insert
  to authenticated
  with check (
    status in ('draft', 'awaiting_approval', 'approved')
    and exists (
      select 1 from public.households h
      where h.id = household_id and h.owner_id = (select auth.uid())
    )
  );

create policy "baskets_update_own"
  on public.smart_baskets for update
  to authenticated
  using (
    status in ('draft', 'awaiting_approval', 'approved')
    and exists (
      select 1 from public.households h
      where h.id = household_id and h.owner_id = (select auth.uid())
    )
  )
  with check (
    status in ('draft', 'awaiting_approval', 'approved', 'skipped')
    and exists (
      select 1 from public.households h
      where h.id = household_id and h.owner_id = (select auth.uid())
    )
  );

create policy "baskets_delete_own"
  on public.smart_baskets for delete
  to authenticated
  using (
    status in ('draft', 'awaiting_approval')
    and exists (
      select 1 from public.households h
      where h.id = household_id and h.owner_id = (select auth.uid())
    )
  );

create table if not exists public.smart_basket_items (
  id uuid primary key default gen_random_uuid(),
  basket_id uuid not null references public.smart_baskets(id) on delete cascade,
  essential_id uuid references public.household_essentials(id) on delete set null,
  product_id uuid not null references public.merchant_products(id) on delete restrict,
  qty int not null check (qty between 1 and 50),
  unit_price_paise int not null check (unit_price_paise >= 0),
  line_total_paise bigint not null check (line_total_paise >= 0),
  priority text not null default 'must_have' check (priority in ('must_have', 'flexible', 'optional')),
  reason text not null default 'Scheduled staple',
  was_substituted boolean not null default false,
  original_product_id uuid references public.merchant_products(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (basket_id, product_id)
);

create index if not exists idx_basket_items_basket on public.smart_basket_items(basket_id);

create trigger trg_basket_items_updated_at
  before update on public.smart_basket_items
  for each row execute function public.set_updated_at();

alter table public.smart_basket_items enable row level security;

create policy "basket_items_crud_own"
  on public.smart_basket_items for all
  to authenticated
  using (
    exists (
      select 1 from public.smart_baskets b
      join public.households h on h.id = b.household_id
      where b.id = basket_id and h.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.smart_baskets b
      join public.households h on h.id = b.household_id
      where b.id = basket_id and b.status in ('draft', 'awaiting_approval') and h.owner_id = (select auth.uid())
    )
  );

-- 4. Orders & Order Items (Mutated exclusively via SECURITY DEFINER RPCs)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  household_id uuid not null references public.households(id) on delete restrict,
  merchant_id uuid not null references public.merchants(id) on delete restrict,
  basket_id uuid not null unique references public.smart_baskets(id) on delete restrict,
  idempotency_key text not null unique,
  status text not null default 'pending_merchant' check (
    status in ('pending_merchant', 'confirmed', 'partially_adjusted', 'rejected', 'packed', 'out_for_delivery', 'delivered', 'cancelled')
  ),
  subtotal_paise bigint not null check (subtotal_paise >= 0),
  delivery_fee_paise bigint not null default 0 check (delivery_fee_paise >= 0),
  total_paise bigint not null check (total_paise >= 0),
  payment_mode text not null default 'pay_on_delivery_demo',
  authorization_mode text not null default 'manual_approval' check (authorization_mode in ('manual_approval', 'authorized_autopilot')),
  merchant_note text,
  confirmed_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_household_created on public.orders(household_id, created_at desc);
create index if not exists idx_orders_merchant_status on public.orders(merchant_id, status);

create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

alter table public.orders enable row level security;

create policy "orders_select_household_or_merchant"
  on public.orders for select
  to authenticated
  using (
    exists (
      select 1 from public.households h
      where h.id = household_id and h.owner_id = (select auth.uid())
    )
    or exists (
      select 1 from public.merchants m
      where m.id = merchant_id and m.owner_id = (select auth.uid())
    )
  );

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.merchant_products(id) on delete restrict,
  essential_id uuid references public.household_essentials(id) on delete set null,
  product_name_snapshot text not null,
  unit_snapshot text not null,
  qty int not null check (qty >= 1),
  unit_price_paise int not null check (unit_price_paise >= 0),
  line_total_paise bigint not null check (line_total_paise >= 0),
  fulfillment_status text not null default 'pending' check (fulfillment_status in ('pending', 'available', 'unavailable', 'substituted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_order_items_order on public.order_items(order_id);

create trigger trg_order_items_updated_at
  before update on public.order_items
  for each row execute function public.set_updated_at();

alter table public.order_items enable row level security;

create policy "order_items_select_household_or_merchant"
  on public.order_items for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      left join public.households h on h.id = o.household_id
      left join public.merchants m on m.id = o.merchant_id
      where o.id = order_id and (h.owner_id = (select auth.uid()) or m.owner_id = (select auth.uid()))
    )
  );

-- 5. Budget Ledger (Append-only financial audit log; SELECT-only to owners)
create table if not exists public.budget_ledger (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  month_key text not null,
  entry_type text not null check (entry_type in ('order_debit', 'order_refund', 'manual_adjustment')),
  amount_paise bigint not null check (amount_paise >= 0),
  description text not null,
  idempotency_ref text not null unique,
  created_at timestamptz not null default now()
);

create index if not exists idx_ledger_household_month on public.budget_ledger(household_id, month_key);

alter table public.budget_ledger enable row level security;

create policy "ledger_select_own_household"
  on public.budget_ledger for select
  to authenticated
  using (
    exists (
      select 1 from public.households h
      where h.id = household_id and h.owner_id = (select auth.uid())
    )
  );

-- 6. Notifications & MCP Audit Logs
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  household_id uuid references public.households(id) on delete cascade,
  type text not null check (type in ('basket_ready', 'budget_alert', 'order_update', 'vacation_info')),
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user on public.notifications(user_id, created_at desc);

alter table public.notifications enable row level security;

create policy "notifications_select_own"
  on public.notifications for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "notifications_update_read_own"
  on public.notifications for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table if not exists public.mcp_audit_logs (
  id uuid primary key default gen_random_uuid(),
  request_id text not null,
  actor_id uuid references public.profiles(id) on delete set null,
  tool_name text not null,
  status text not null check (status in ('success', 'error', 'denied')),
  duration_ms int not null check (duration_ms >= 0),
  error_code text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_actor on public.mcp_audit_logs(actor_id, created_at desc);

alter table public.mcp_audit_logs enable row level security;

create policy "audit_select_own"
  on public.mcp_audit_logs for select
  to authenticated
  using (actor_id = (select auth.uid()));

-- 7. Atomic RPC: place_approved_order
create or replace function public.place_approved_order(
  p_basket_id uuid,
  p_idempotency_key text,
  p_authorization_mode text default 'manual_approval'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_existing public.orders%rowtype;
  v_basket public.smart_baskets%rowtype;
  v_household public.households%rowtype;
  v_merchant public.merchants%rowtype;
  v_item record;
  v_prod public.merchant_products%rowtype;
  v_subtotal bigint := 0;
  v_delivery bigint := 0;
  v_total bigint := 0;
  v_month_key text;
  v_spent_paise bigint := 0;
  v_refunded_paise bigint := 0;
  v_remaining_paise bigint := 0;
  v_order_id uuid;
  v_order_number text;
begin
  if v_uid is null then
    raise exception 'ERR_UNAUTHORIZED: Authentication required';
  end if;

  if p_authorization_mode not in ('manual_approval', 'authorized_autopilot') then
    raise exception 'ERR_INVALID_AUTH_MODE: Unsupported authorization mode';
  end if;

  -- Step 1: Idempotency check BEFORE status checks
  select * into v_existing
  from public.orders
  where idempotency_key = p_idempotency_key;

  if found then
    select * into v_household from public.households where id = v_existing.household_id;
    if v_household.owner_id is distinct from v_uid then
      raise exception 'ERR_UNAUTHORIZED: Order belongs to a different household';
    end if;
    if v_existing.basket_id <> p_basket_id then
      raise exception 'ERR_IDEMPOTENCY_CONFLICT: Idempotency key already used for another basket';
    end if;
    return jsonb_build_object(
      'deduplicated', true,
      'order_id', v_existing.id,
      'order_number', v_existing.order_number,
      'status', v_existing.status,
      'total_paise', v_existing.total_paise
    );
  end if;

  -- Step 2: Lock basket & verify ownership
  select * into v_basket
  from public.smart_baskets
  where id = p_basket_id
  for update;

  if not found then
    raise exception 'ERR_NOT_FOUND: Smart basket not found';
  end if;

  select * into v_household
  from public.households
  where id = v_basket.household_id;

  if v_household.owner_id is distinct from v_uid then
    raise exception 'ERR_UNAUTHORIZED: Household access denied';
  end if;

  if v_basket.status = 'converted_to_order' then
    raise exception 'ERR_BASKET_ALREADY_ORDERED: Basket has already been converted to an order';
  end if;

  if v_basket.status <> 'approved' then
    raise exception 'ERR_BASKET_NOT_APPROVED: Basket must be approved before ordering (current: %)', v_basket.status;
  end if;

  select * into v_merchant
  from public.merchants
  where id = v_basket.merchant_id and is_active = true;

  if not found then
    raise exception 'ERR_MERCHANT_UNAVAILABLE: Merchant is inactive';
  end if;

  -- Step 3: Lock products in deterministic order, validate stock & live prices
  for v_item in
    select sbi.*
    from public.smart_basket_items sbi
    where sbi.basket_id = p_basket_id
    order by sbi.product_id
  loop
    select * into v_prod
    from public.merchant_products
    where id = v_item.product_id
    for update;

    if not found or not v_prod.is_available or v_prod.stock_qty < v_item.qty then
      raise exception 'ERR_STOCK_INSUFFICIENT: Insufficient stock for %', coalesce(v_prod.name, v_item.product_id::text);
    end if;

    if v_prod.selling_price_paise <> v_item.unit_price_paise then
      update public.smart_baskets
      set status = 'awaiting_approval', approved_at = null
      where id = p_basket_id;
      raise exception 'ERR_PRICE_CHANGED: Price changed for %; basket reset to awaiting_approval', v_prod.name;
    end if;

    v_subtotal := v_subtotal + (v_item.qty::bigint * v_prod.selling_price_paise::bigint);
  end loop;

  if v_subtotal <= 0 then
    raise exception 'ERR_EMPTY_BASKET: Basket contains no items';
  end if;

  if v_subtotal < v_merchant.min_order_paise then
    raise exception 'ERR_MIN_ORDER_NOT_MET: Subtotal % paise is below merchant minimum % paise', v_subtotal, v_merchant.min_order_paise;
  end if;

  v_delivery := case
    when v_subtotal >= v_merchant.free_delivery_above_paise then 0
    else v_merchant.delivery_fee_paise
  end;
  v_total := v_subtotal + v_delivery;

  -- Deterministic monthly budget enforcement unless user explicitly approved override
  v_month_key := to_char(now() at time zone v_household.timezone, 'YYYY-MM');

  select
    coalesce(sum(case when entry_type = 'order_debit' then amount_paise else 0 end), 0),
    coalesce(sum(case when entry_type = 'order_refund' then amount_paise else 0 end), 0)
  into v_spent_paise, v_refunded_paise
  from public.budget_ledger
  where household_id = v_household.id and month_key = v_month_key;

  v_remaining_paise := v_household.monthly_budget_paise - (v_spent_paise - v_refunded_paise);

  if not v_basket.budget_override_approved and (v_total > v_remaining_paise or v_total > v_basket.budget_cap_paise) then
    raise exception 'ERR_BUDGET_EXCEEDED: Order total % paise exceeds allowed budget cap', v_total;
  end if;

  -- Step 4: Atomic commit
  v_order_number := 'GP-' || nextval('public.gp_order_seq')::text;

  insert into public.orders (
    order_number, household_id, merchant_id, basket_id, idempotency_key,
    status, subtotal_paise, delivery_fee_paise, total_paise, payment_mode, authorization_mode
  )
  values (
    v_order_number, v_household.id, v_merchant.id, p_basket_id, p_idempotency_key,
    'pending_merchant', v_subtotal, v_delivery, v_total, 'pay_on_delivery_demo', p_authorization_mode
  )
  returning id into v_order_id;

  for v_item in
    select sbi.*, mp.name as product_name, mp.unit_label
    from public.smart_basket_items sbi
    join public.merchant_products mp on mp.id = sbi.product_id
    where sbi.basket_id = p_basket_id
    order by sbi.product_id
  loop
    insert into public.order_items (
      order_id, product_id, essential_id, product_name_snapshot, unit_snapshot,
      qty, unit_price_paise, line_total_paise, fulfillment_status
    )
    values (
      v_order_id, v_item.product_id, v_item.essential_id, v_item.product_name, v_item.unit_label,
      v_item.qty, v_item.unit_price_paise, v_item.qty::bigint * v_item.unit_price_paise::bigint, 'pending'
    );

    update public.merchant_products
    set stock_qty = stock_qty - v_item.qty
    where id = v_item.product_id;
  end loop;

  update public.smart_baskets
  set status = 'converted_to_order', subtotal_paise = v_subtotal, delivery_fee_paise = v_delivery, total_paise = v_total
  where id = p_basket_id;

  insert into public.budget_ledger (
    household_id, order_id, month_key, entry_type, amount_paise, description, idempotency_ref
  )
  values (
    v_household.id, v_order_id, v_month_key, 'order_debit', v_total,
    'Order ' || v_order_number || ' placed with ' || v_merchant.store_name,
    'debit:' || v_order_id::text
  );

  return jsonb_build_object(
    'deduplicated', false,
    'order_id', v_order_id,
    'order_number', v_order_number,
    'status', 'pending_merchant',
    'subtotal_paise', v_subtotal,
    'delivery_fee_paise', v_delivery,
    'total_paise', v_total
  );
end;
$$;

-- 8. Atomic RPC: merchant_update_order (Confirm / Partial Adjust / Reject / Delivery progression + EMA calibration)
create or replace function public.merchant_update_order(
  p_order_id uuid,
  p_action text,
  p_unavailable_product_ids uuid[] default '{}',
  p_merchant_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_merchant public.merchants%rowtype;
  v_household public.households%rowtype;
  v_oi record;
  v_ess public.household_essentials%rowtype;
  v_new_subtotal bigint := 0;
  v_new_total bigint := 0;
  v_refund bigint := 0;
  v_month_key text;
  v_delta_days numeric;
  v_new_ema numeric;
begin
  if v_uid is null then
    raise exception 'ERR_UNAUTHORIZED: Authentication required';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'ERR_NOT_FOUND: Order not found';
  end if;

  select * into v_merchant from public.merchants where id = v_order.merchant_id;
  if v_merchant.owner_id is distinct from v_uid then
    raise exception 'ERR_UNAUTHORIZED: Merchant access denied';
  end if;

  select * into v_household from public.households where id = v_order.household_id;
  v_month_key := to_char(v_order.created_at at time zone v_household.timezone, 'YYYY-MM');

  if p_action = 'confirm' then
    if v_order.status <> 'pending_merchant' then
      raise exception 'ERR_INVALID_STATE: Only pending_merchant orders can be confirmed';
    end if;

    update public.order_items set fulfillment_status = 'available' where order_id = p_order_id;
    update public.orders set status = 'confirmed', confirmed_at = now(), merchant_note = coalesce(p_merchant_note, merchant_note) where id = p_order_id;

    -- Calibrate EMA on fulfilled essentials
    for v_oi in select * from public.order_items where order_id = p_order_id and essential_id is not null loop
      select * into v_ess from public.household_essentials where id = v_oi.essential_id for update;
      if found then
        if v_ess.last_confirmed_order_at is not null then
          v_delta_days := greatest(1, least(180, extract(epoch from (now() - v_ess.last_confirmed_order_at)) / 86400.0));
          v_new_ema := round((0.7 * v_ess.ema_cycle_days) + (0.3 * v_delta_days), 2);
        else
          v_new_ema := v_ess.ema_cycle_days;
        end if;
        update public.household_essentials
        set ema_cycle_days = v_new_ema,
            last_confirmed_order_at = now(),
            next_due_at = now() + (v_new_ema || ' days')::interval,
            user_stock_signal = 'normal'
        where id = v_ess.id;
      end if;
    end loop;

  elsif p_action = 'partial_adjust' then
    if v_order.status <> 'pending_merchant' then
      raise exception 'ERR_INVALID_STATE: Only pending_merchant orders can be partially adjusted';
    end if;

    for v_oi in select * from public.order_items where order_id = p_order_id loop
      if v_oi.product_id = any(p_unavailable_product_ids) then
        update public.order_items set fulfillment_status = 'unavailable' where id = v_oi.id;
        update public.merchant_products set stock_qty = stock_qty + v_oi.qty where id = v_oi.product_id;
      else
        update public.order_items set fulfillment_status = 'available' where id = v_oi.id;
        v_new_subtotal := v_new_subtotal + v_oi.line_total_paise;
      end if;
    end loop;

    if v_new_subtotal = 0 then
      raise exception 'ERR_USE_REJECT: All items marked unavailable; use reject action instead';
    end if;

    -- Keep original delivery fee waiver if merchant shortfall caused drop below free threshold
    v_new_total := v_new_subtotal + v_order.delivery_fee_paise;
    v_refund := greatest(0, v_order.total_paise - v_new_total);

    update public.orders
    set status = 'partially_adjusted',
        subtotal_paise = v_new_subtotal,
        total_paise = v_new_total,
        confirmed_at = now(),
        merchant_note = coalesce(p_merchant_note, merchant_note)
    where id = p_order_id;

    if v_refund > 0 then
      insert into public.budget_ledger (household_id, order_id, month_key, entry_type, amount_paise, description, idempotency_ref)
      values (v_household.id, p_order_id, v_month_key, 'order_refund', v_refund,
              'Partial unavailability adjustment for ' || v_order.order_number,
              'refund:partial:' || p_order_id::text)
      on conflict (idempotency_ref) do nothing;
    end if;

  elsif p_action = 'reject' then
    if v_order.status not in ('pending_merchant', 'confirmed') then
      raise exception 'ERR_INVALID_STATE: Cannot reject order in status %', v_order.status;
    end if;

    for v_oi in select * from public.order_items where order_id = p_order_id and fulfillment_status <> 'unavailable' loop
      update public.merchant_products set stock_qty = stock_qty + v_oi.qty where id = v_oi.product_id;
    end loop;

    update public.orders set status = 'rejected', merchant_note = coalesce(p_merchant_note, merchant_note) where id = p_order_id;

    insert into public.budget_ledger (household_id, order_id, month_key, entry_type, amount_paise, description, idempotency_ref)
    values (v_household.id, p_order_id, v_month_key, 'order_refund', v_order.total_paise,
            'Merchant rejected order ' || v_order.order_number,
            'refund:full:' || p_order_id::text)
    on conflict (idempotency_ref) do nothing;

  elsif p_action in ('pack', 'out_for_delivery', 'deliver') then
    update public.orders
    set status = case p_action
          when 'pack' then 'packed'
          when 'out_for_delivery' then 'out_for_delivery'
          else 'delivered'
        end,
        delivered_at = case when p_action = 'deliver' then now() else delivered_at end,
        merchant_note = coalesce(p_merchant_note, merchant_note)
    where id = p_order_id;
  else
    raise exception 'ERR_INVALID_ACTION: Unsupported merchant order action %', p_action;
  end if;

  select * into v_order from public.orders where id = p_order_id;
  return jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'status', v_order.status,
    'total_paise', v_order.total_paise
  );
end;
$$;

-- 9. Atomic RPC: cancel_order (Household cancellation with full refund & stock restore)
create or replace function public.cancel_order(
  p_order_id uuid,
  p_reason text default 'Cancelled by household'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_household public.households%rowtype;
  v_oi record;
  v_month_key text;
begin
  if v_uid is null then
    raise exception 'ERR_UNAUTHORIZED: Authentication required';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'ERR_NOT_FOUND: Order not found';
  end if;

  select * into v_household from public.households where id = v_order.household_id;
  if v_household.owner_id is distinct from v_uid then
    raise exception 'ERR_UNAUTHORIZED: Household access denied';
  end if;

  if v_order.status not in ('pending_merchant', 'confirmed') then
    raise exception 'ERR_INVALID_STATE: Cannot cancel order once %', v_order.status;
  end if;

  for v_oi in select * from public.order_items where order_id = p_order_id and fulfillment_status <> 'unavailable' loop
    update public.merchant_products set stock_qty = stock_qty + v_oi.qty where id = v_oi.product_id;
  end loop;

  update public.orders set status = 'cancelled', merchant_note = coalesce(p_reason, merchant_note) where id = p_order_id;

  v_month_key := to_char(v_order.created_at at time zone v_household.timezone, 'YYYY-MM');
  insert into public.budget_ledger (household_id, order_id, month_key, entry_type, amount_paise, description, idempotency_ref)
  values (v_household.id, p_order_id, v_month_key, 'order_refund', v_order.total_paise,
          'Household cancelled order ' || v_order.order_number,
          'refund:full:' || p_order_id::text)
  on conflict (idempotency_ref) do nothing;

  return jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'status', 'cancelled',
    'refunded_paise', v_order.total_paise
  );
end;
$$;

-- 10. Expand Demo Kirana Catalogue for rich substitution & dietary coverage
insert into public.merchants (id, owner_id, store_name, locality, city, delivery_fee_paise, free_delivery_above_paise, min_order_paise, is_active, is_demo)
values (
  '22222222-2222-4222-8222-222222222222',
  null,
  'Annapurna Organic Kirana (Demo Kirana)',
  'HSR Sector 2',
  'Bengaluru',
  3000,
  59900,
  24900,
  true,
  true
)
on conflict (id) do nothing;

insert into public.merchant_products (merchant_id, sku, name, brand, category, unit_label, unit_grams_or_ml, mrp_paise, selling_price_paise, stock_qty, is_available, dietary_tags, substitute_group)
values
  ('11111111-1111-4111-8111-111111111111', 'KIR-ATTA-2KG', 'Whole Wheat Chakki Atta', 'Aashirvaad', 'Atta & Flours', '2 kg', 2000, 13800, 12900, 20, true, array['vegetarian','vegan'], 'whole_wheat_atta'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-RICE-5KG', 'Aged Sona Masoori Rice', 'India Gate', 'Rice & Grains', '5 kg', 5000, 44000, 39500, 16, true, array['vegetarian','vegan','gluten-free'], 'staple_rice'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-RICE-VAL-5KG', 'Daily Sona Masoori Rice', 'Gupta Gold', 'Rice & Grains', '5 kg', 5000, 36000, 32500, 22, true, array['vegetarian','vegan','gluten-free'], 'staple_rice'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-RICE-2KG', 'Daily Sona Masoori Rice', 'Gupta Gold', 'Rice & Grains', '2 kg', 2000, 15500, 14200, 25, true, array['vegetarian','vegan','gluten-free'], 'staple_rice'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-MOONG-1KG', 'Yellow Moong Dal', 'Tata Sampann', 'Pulses & Dals', '1 kg', 1000, 18500, 16900, 20, true, array['vegetarian','vegan','high-protein'], 'moong_dal'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-CURD-400G', 'Fresh Dahi Cup', 'Nandini', 'Dairy', '400 g', 400, 3500, 3200, 35, true, array['vegetarian'], 'fresh_curd'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-PANEER-200G', 'Fresh Malai Paneer', 'Amul', 'Dairy', '200 g', 200, 9500, 8900, 18, true, array['vegetarian','high-protein'], 'fresh_paneer'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-GHEE-200ML', 'Pure Cow Ghee', 'Amul', 'Dairy & Oils', '200 ml', 200, 15500, 14500, 20, true, array['vegetarian'], 'cow_ghee'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-OATS-1KG', 'Rolled Oats', 'Quaker', 'Breakfast', '1 kg', 1000, 21000, 18500, 24, true, array['vegetarian','vegan','high-protein','low-sugar'], 'breakfast_oats'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-OATS-VAL-1KG', 'Wholegrain Rolled Oats', 'Saffola', 'Breakfast', '1 kg', 1000, 19500, 15900, 20, true, array['vegetarian','vegan','high-protein','low-sugar'], 'breakfast_oats'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-COFFEE-200G', 'Filter Coffee Blend', 'Bru', 'Beverages', '200 g', 200, 26500, 23900, 14, true, array['vegetarian','vegan'], 'coffee_powder'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-DISH-750ML', 'Lemon Dishwash Gel', 'Vim', 'Home Care', '750 ml', 750, 16500, 14500, 28, true, array[]::text[], 'dishwash_gel'),
  ('11111111-1111-4111-8111-111111111111', 'KIR-DISH-VAL-750ML', 'Herbal Dishwash Liquid', 'Pril', 'Home Care', '750 ml', 750, 14500, 11900, 20, true, array[]::text[], 'dishwash_gel'),
  ('22222222-2222-4222-8222-222222222222', 'ANN-ATTA-5KG', 'Organic Khapli Wheat Atta', '24 Mantra', 'Atta & Flours', '5 kg', 5000, 42000, 38500, 14, true, array['vegetarian','vegan','organic'], 'whole_wheat_atta'),
  ('22222222-2222-4222-8222-222222222222', 'ANN-DAL-1KG', 'Organic Toor Dal', '24 Mantra', 'Pulses & Dals', '1 kg', 1000, 24500, 22500, 16, true, array['vegetarian','vegan','organic','high-protein'], 'toor_dal')
on conflict (merchant_id, sku) do nothing;

revoke execute on function public.place_approved_order(uuid, text, text) from public, anon;
grant execute on function public.place_approved_order(uuid, text, text) to authenticated;
revoke execute on function public.merchant_update_order(uuid, text, uuid[], text) from public, anon;
grant execute on function public.merchant_update_order(uuid, text, uuid[], text) to authenticated;
revoke execute on function public.cancel_order(uuid, text) from public, anon;
grant execute on function public.cancel_order(uuid, text) to authenticated;
