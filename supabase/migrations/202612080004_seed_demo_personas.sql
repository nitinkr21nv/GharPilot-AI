-- Seed confirmed Demo Personas (Priya Sharma - Consumer, Ramesh Gupta - Merchant)
-- Uses Postgres-generated random bcrypt hash (never a hardcoded password); no external confirmation emails sent.
-- Run scripts/provision-demo-auth.mjs locally with SUPABASE_SERVICE_ROLE_KEY to bind generated passwords into gitignored .env files.

do $$
declare
  v_priya_id uuid := '99999999-1111-4111-8111-111111111111';
  v_ramesh_id uuid := '99999999-2222-4222-8222-222222222222';
  v_household_id uuid := 'aaaaaaaa-1111-4111-8111-111111111111';
  v_merchant_id uuid := '11111111-1111-4111-8111-111111111111';
  v_p_atta uuid;
  v_p_dal uuid;
  v_p_milk uuid;
  v_p_ghee uuid;
  v_p_oil uuid;
  v_p_oats uuid;
  v_p_coffee uuid;
  v_p_dish uuid;
begin
  -- 1. Create Priya (consumer) and Ramesh (merchant) auth users without sending confirmation emails
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values
    (
      v_priya_id,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'priya.demo@gharpilot.app',
      extensions.crypt(encode(extensions.gen_random_bytes(24), 'hex'), extensions.gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Priya Sharma"}'::jsonb,
      now(),
      now()
    ),
    (
      v_ramesh_id,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'ramesh.kirana@gharpilot.app',
      extensions.crypt(encode(extensions.gen_random_bytes(24), 'hex'), extensions.gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Ramesh Gupta"}'::jsonb,
      now(),
      now()
    )
  on conflict (id) do nothing;

  insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
  values
    (
      v_priya_id,
      v_priya_id,
      jsonb_build_object('sub', v_priya_id::text, 'email', 'priya.demo@gharpilot.app'),
      'email',
      v_priya_id::text,
      now(),
      now(),
      now()
    ),
    (
      v_ramesh_id,
      v_ramesh_id,
      jsonb_build_object('sub', v_ramesh_id::text, 'email', 'ramesh.kirana@gharpilot.app'),
      'email',
      v_ramesh_id::text,
      now(),
      now(),
      now()
    )
  on conflict do nothing;

  -- Administratively elevate Ramesh's profile to 'merchant' (never possible via public signup)
  update public.profiles set role = 'merchant', full_name = 'Ramesh Gupta' where id = v_ramesh_id;
  update public.profiles set role = 'consumer', full_name = 'Priya Sharma' where id = v_priya_id;

  -- Link Gupta Fresh & Staples to Ramesh
  update public.merchants set owner_id = v_ramesh_id where id = v_merchant_id;

  -- 2. Create Priya's Sharma Family demo household
  insert into public.households (
    id, owner_id, name, member_count, dietary_preferences, brand_preferences,
    monthly_budget_paise, cycle_budget_paise, timezone, default_merchant_id,
    delivery_address, is_demo
  )
  values (
    v_household_id,
    v_priya_id,
    'Sharma Family (Demo Household)',
    4,
    array['vegetarian', 'low-sugar'],
    '{"tier":"balanced","notes":"Prefer unpolished dals and Aashirvaad/Nandini staples"}'::jsonb,
    1400000, -- ₹14,000.00/mo
    120000,  -- ₹1,200.00 weekly cycle cap (demonstrates budget optimizer swaps cleanly)
    'Asia/Kolkata',
    v_merchant_id,
    '{"flat":"B-402, Palm Grove Apartments","locality":"Indiranagar 12th Main","city":"Bengaluru"}'::jsonb,
    true
  )
  on conflict (id) do nothing;

  -- Lookup seeded SKUs
  select id into v_p_atta from public.merchant_products where merchant_id = v_merchant_id and sku = 'KIR-ATTA-5KG';
  select id into v_p_dal from public.merchant_products where merchant_id = v_merchant_id and sku = 'KIR-DAL-1KG';
  select id into v_p_milk from public.merchant_products where merchant_id = v_merchant_id and sku = 'KIR-MILK-1L';
  select id into v_p_ghee from public.merchant_products where merchant_id = v_merchant_id and sku = 'KIR-GHEE-500ML';
  select id into v_p_oil from public.merchant_products where merchant_id = v_merchant_id and sku = 'KIR-OIL-1L';
  select id into v_p_oats from public.merchant_products where merchant_id = v_merchant_id and sku = 'KIR-OATS-1KG';
  select id into v_p_coffee from public.merchant_products where merchant_id = v_merchant_id and sku = 'KIR-COFFEE-200G';
  select id into v_p_dish from public.merchant_products where merchant_id = v_merchant_id and sku = 'KIR-DISH-750ML';

  if not exists (select 1 from public.household_essentials where household_id = v_household_id) then
    insert into public.household_essentials (
      household_id, preferred_product_id, canonical_name, category, substitute_group,
      default_qty, base_cycle_days, ema_cycle_days, priority, next_due_at
    )
    values
      (v_household_id, v_p_atta, 'Whole Wheat Chakki Atta', 'Atta & Flours', 'whole_wheat_atta', 1, 14, 11.50, 'must_have', now() - interval '1 day'),
      (v_household_id, v_p_dal, 'Unpolished Toor Dal', 'Pulses & Dals', 'toor_dal', 1, 14, 12.00, 'must_have', now() + interval '1 day'),
      (v_household_id, v_p_milk, 'Fresh Toned Milk', 'Dairy', 'toned_milk', 2, 2, 2.00, 'must_have', now()),
      (v_household_id, v_p_ghee, 'Pure Cow Ghee', 'Dairy & Oils', 'cow_ghee', 1, 30, 26.00, 'flexible', now() + interval '2 days'),
      (v_household_id, v_p_oil, 'Cold-Pressed Mustard Oil', 'Oils & Ghee', 'cooking_oil', 1, 21, 19.00, 'must_have', now() + interval '1 day'),
      (v_household_id, v_p_oats, 'Rolled Oats', 'Breakfast', 'breakfast_oats', 1, 14, 14.00, 'flexible', now() + interval '2 days'),
      (v_household_id, v_p_coffee, 'Filter Coffee Blend', 'Beverages', 'coffee_powder', 1, 28, 28.00, 'optional', now() + interval '3 days'),
      (v_household_id, v_p_dish, 'Lemon Dishwash Gel', 'Home Care', 'dishwash_gel', 1, 30, 30.00, 'optional', now() + interval '12 days');
  end if;

  if not exists (select 1 from public.replenishment_schedules where household_id = v_household_id) then
    insert into public.replenishment_schedules (
      household_id, cadence, preferred_day_of_week, preferred_slot, next_run_at, is_active, auto_place_enabled, auto_place_max_paise
    )
    values (
      v_household_id, 'weekly', 0, '07:00-09:00', now() + interval '12 hours', true, false, 0
    );
  end if;
end $$;
