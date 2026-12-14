-- Parche: impide que un miembro cambie household_id o user_id de su propia fila
-- (antes podía mudarse a un hogar ajeno conservando su rol).
-- Ejecutar una vez en Supabase > SQL Editor. Es seguro repetirlo.

create or replace function public.hh_members_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.household_id is distinct from old.household_id
                           or new.user_id is distinct from old.user_id) then
    raise exception 'No se puede cambiar el hogar ni el usuario de un miembro' using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' and new.role is distinct from old.role and not public.hh_is_admin(old.household_id) then
    raise exception 'Solo un administrador puede cambiar roles' using errcode = '42501';
  end if;

  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin') then
    -- Al borrar el hogar entero (cascada) el hogar ya no existe: se permite.
    if exists (select 1 from public.hh_households where id = old.household_id)
       and not exists (select 1 from public.hh_members
                       where household_id = old.household_id and role = 'admin' and user_id <> old.user_id) then
      raise exception 'El hogar debe conservar al menos un administrador' using errcode = 'P0001';
    end if;
  end if;

  return case tg_op when 'DELETE' then old else new end;
end $$;
