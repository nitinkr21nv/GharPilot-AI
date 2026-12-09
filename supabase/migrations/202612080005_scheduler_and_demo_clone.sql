-- Milestone 3 helper: clone seeded demo household into an authenticated user's own isolated household
create or replace function public.clone_demo_household_for_user()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_existing_id uuid;
  v_new_hh_id uuid;
  v_template_hh_id uuid := 'aaaaaaaa-1111-4111-8111-111111111111';
begin
  if v_uid is null then
    raise exception 'ERR_UNAUTHORIZED: Authentication required';
  end if;

  select id into v_existing_id from public.households where owner_id = v_uid limit 1;
  if found then
    return v_existing_id;
  end if;

  insert into public.households (
    owner_id, name, member_count, dietary_preferences, brand_preferences,
    monthly_budget_paise, cycle_budget_paise, timezone, default_merchant_id,
    delivery_address, is_demo
  )
  select
    v_uid, name, member_count, dietary_preferences, brand_preferences,
    monthly_budget_paise, cycle_budget_paise, timezone, default_merchant_id,
    delivery_address, true
  from public.households
  where id = v_template_hh_id
  returning id into v_new_hh_id;

  insert into public.household_essentials (
    household_id, preferred_product_id, canonical_name, category, substitute_group,
    default_qty, base_cycle_days, ema_cycle_days, priority, next_due_at
  )
  select
    v_new_hh_id, preferred_product_id, canonical_name, category, substitute_group,
    default_qty, base_cycle_days, ema_cycle_days, priority, next_due_at
  from public.household_essentials
  where household_id = v_template_hh_id;

  insert into public.replenishment_schedules (
    household_id, cadence, preferred_day_of_week, preferred_slot, next_run_at,
    is_active, auto_place_enabled, auto_place_max_paise
  )
  select
    v_new_hh_id, cadence, preferred_day_of_week, preferred_slot, next_run_at,
    is_active, false, 0
  from public.replenishment_schedules
  where household_id = v_template_hh_id;

  return v_new_hh_id;
end;
$$;

revoke execute on function public.clone_demo_household_for_user() from public, anon;
grant execute on function public.clone_demo_household_for_user() to authenticated;
