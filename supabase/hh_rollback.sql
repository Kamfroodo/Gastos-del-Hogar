-- =============================================================================
-- DESHACER hh_schema.sql  ·  ⚠ IRREVERSIBLE: borra los datos de los hogares (tablas hh_*).
-- Solo toca objetos con prefijo hh_. Tu proyecto anterior no se ve afectado.
-- Exporta antes lo que quieras conservar.
-- =============================================================================
drop policy if exists hh_receipts_select on storage.objects;
drop policy if exists hh_receipts_insert on storage.objects;
drop policy if exists hh_receipts_update on storage.objects;
drop policy if exists hh_receipts_delete on storage.objects;
-- Las fotos del bucket se borran desde Storage → hh-receipts (Supabase no permite borrar
-- un bucket con archivos por SQL). Luego puedes quitar el bucket desde el panel.

drop table if exists public.hh_debt_payments cascade;
drop table if exists public.hh_debts cascade;
drop table if exists public.hh_budgets cascade;
drop table if exists public.hh_contributions cascade;
drop table if exists public.hh_expenses cascade;
drop table if exists public.hh_people cascade;
drop table if exists public.hh_invites cascade;
drop table if exists public.hh_members cascade;
drop table if exists public.hh_households cascade;

drop function if exists public.hh_accept_invite(text, text);
drop function if exists public.hh_invite_preview(text);
drop function if exists public.hh_create_household(text, text, text);
drop function if exists public.hh_storage_household(text);
drop function if exists public.hh_members_guard();
drop function if exists public.hh_touch();
drop function if exists public.hh_is_admin(uuid);
drop function if exists public.hh_can_edit(uuid);
drop function if exists public.hh_is_member(uuid);
drop function if exists public.hh_role(uuid);
