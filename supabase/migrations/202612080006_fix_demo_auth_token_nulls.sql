-- Fix GoTrue NULL scan error on SQL-seeded demo auth.users rows
update auth.users
set
  confirmation_token = coalesce(confirmation_token, ''),
  recovery_token = coalesce(recovery_token, ''),
  email_change_token_new = coalesce(email_change_token_new, ''),
  email_change = coalesce(email_change, '')
where id in (
  '99999999-1111-4111-8111-111111111111',
  '99999999-2222-4222-8222-222222222222'
);
