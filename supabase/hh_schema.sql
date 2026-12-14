-- =============================================================================
-- Gastos del Hogar · esquema multiusuario para Supabase
--
-- QUÉ HACE: crea SOLO objetos con prefijo `hh_` (tablas, funciones, bucket).
--           No modifica ni borra nada que ya exista en tu proyecto.
-- CÓMO:     pégalo completo en Supabase → SQL Editor → Run. Se puede ejecutar de nuevo
--           sin romper nada (es idempotente).
-- DESHACER: supabase/hh_rollback.sql borra únicamente lo creado aquí.
--
-- ROLES:    admin   → ve todo, agrega, edita y BORRA, e invita/gestiona miembros.
--           member  → ve todo, agrega y edita gastos e ingresos. No borra.
--           viewer  → solo ve.
-- INVITADOS: el «modo invitado» usa el login anónimo de Supabase (Authentication →
--           Providers → Anonymous). Un invitado es un usuario autenticado más.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Hogares, miembros e invitaciones
-- ---------------------------------------------------------------------------
create table if not exists public.hh_households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  mode        text not null default 'family' check (mode in ('solo', 'family')),
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists public.hh_members (
  household_id  uuid not null references public.hh_households (id) on delete cascade,
  user_id       uuid not null references auth.users (id) on delete cascade,
  role          text not null check (role in ('admin', 'member', 'viewer')),
  display_name  text check (display_name is null or char_length(display_name) <= 60),
  created_at    timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index if not exists hh_members_user_idx on public.hh_members (user_id);

create table if not exists public.hh_invites (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households (id) on delete cascade,
  token         text not null unique
                default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  role          text not null default 'member' check (role in ('member', 'viewer')),
  expires_at    timestamptz not null default now() + interval '7 days',
  max_uses      int check (max_uses is null or max_uses > 0),
  uses          int not null default 0,
  revoked       boolean not null default false,
  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists hh_invites_household_idx on public.hh_invites (household_id);

-- ---------------------------------------------------------------------------
-- 2. Datos del hogar (lo que hoy vive en el navegador)
-- ---------------------------------------------------------------------------
-- Personas que aportan: no es lo mismo que un miembro con login (un niño puede aportar
-- sin tener cuenta). user_id las enlaza cuando coinciden.
create table if not exists public.hh_people (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households (id) on delete cascade,
  name          text not null check (char_length(btrim(name)) between 1 and 60),
  avatar        text check (avatar is null or (
                  char_length(avatar) <= 60000
                  and avatar ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$')),
  user_id       uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (id, household_id)
);
create index if not exists hh_people_household_idx on public.hh_people (household_id);

create table if not exists public.hh_expenses (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households (id) on delete cascade,
  period        text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),   -- 'AAAA-MM'
  name          text not null check (char_length(btrim(name)) between 1 and 120),
  amount        bigint not null default 0 check (amount >= 0),               -- pesos enteros
  category      text not null default 'Otros' check (char_length(category) <= 40),
  date          date,
  paid          boolean not null default false,
  is_fixed      boolean not null default false,
  is_default    boolean not null default false,
  due_day       smallint check (due_day between 1 and 31),
  paid_by       uuid,                                                        -- hh_people
  split         text not null default 'income' check (split in ('income', 'equal', 'custom')),
  shares        jsonb check (shares is null or jsonb_typeof(shares) = 'object'),
  receipt_path  text check (receipt_path is null or char_length(receipt_path) <= 200),
  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  -- «quién pagó» debe ser una persona del MISMO hogar
  foreign key (paid_by, household_id) references public.hh_people (id, household_id)
    on delete set null (paid_by)
);
create index if not exists hh_expenses_period_idx on public.hh_expenses (household_id, period);

create table if not exists public.hh_contributions (
  household_id  uuid not null,
  person_id     uuid not null,
  period        text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  salary        bigint not null default 0 check (salary >= 0),
  other         bigint not null default 0 check (other >= 0),
  updated_at    timestamptz not null default now(),
  primary key (person_id, period),
  foreign key (person_id, household_id) references public.hh_people (id, household_id) on delete cascade
);
create index if not exists hh_contributions_period_idx on public.hh_contributions (household_id, period);

create table if not exists public.hh_budgets (
  household_id  uuid not null references public.hh_households (id) on delete cascade,
  category      text not null check (char_length(category) between 1 and 40),
  amount        bigint not null check (amount > 0),
  updated_at    timestamptz not null default now(),
  primary key (household_id, category)
);

create table if not exists public.hh_debts (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.hh_households (id) on delete cascade,
  name          text not null check (char_length(btrim(name)) between 1 and 120),
  type          text not null default 'Otro'
                check (type in ('Tarjeta de crédito', 'Crédito', 'Préstamo familiar', 'Otro')),
  balance       bigint not null default 0 check (balance >= 0),
  installment   bigint not null default 0 check (installment >= 0),
  due_day       smallint check (due_day between 1 and 31),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, household_id)
);
create index if not exists hh_debts_household_idx on public.hh_debts (household_id);

create table if not exists public.hh_debt_payments (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null,
  debt_id       uuid not null,
  period        text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount        bigint not null check (amount >= 0),
  created_at    timestamptz not null default now(),
  unique (debt_id, period),                                                  -- 1 pago por mes
  foreign key (debt_id, household_id) references public.hh_debts (id, household_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- 3. Funciones de apoyo (SECURITY DEFINER: leen hh_members sin recursión de RLS)
-- ---------------------------------------------------------------------------
create or replace function public.hh_role(h uuid)
returns text language sql stable security definer set search_path = '' as $$
  select role from public.hh_members where household_id = h and user_id = auth.uid()
$$;

create or replace function public.hh_is_member(h uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.hh_role(h) is not null
$$;

-- Quién puede agregar y editar. Cambia aquí si un día los miembros deben poder borrar.
create or replace function public.hh_can_edit(h uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.hh_role(h) in ('admin', 'member'), false)
$$;

create or replace function public.hh_is_admin(h uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.hh_role(h) = 'admin', false)
$$;

create or replace function public.hh_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Un hogar nunca se queda sin administrador y nadie se asciende a sí mismo.
create or replace function public.hh_members_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Una fila de miembro no se muda de hogar ni de persona (evita copiarse a un hogar ajeno).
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

drop trigger if exists hh_members_guard on public.hh_members;
create trigger hh_members_guard before update or delete on public.hh_members
  for each row execute function public.hh_members_guard();

do $$
declare t text;
begin
  foreach t in array array['hh_expenses', 'hh_contributions', 'hh_budgets', 'hh_debts'] loop
    execute format('drop trigger if exists hh_touch on public.%I', t);
    execute format('create trigger hh_touch before update on public.%I for each row execute function public.hh_touch()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Funciones que llama la app (RPC)
-- ---------------------------------------------------------------------------
-- Crear un hogar: lo deja a quien lo crea como administrador.
create or replace function public.hh_create_household(
  p_name text, p_mode text default 'family', p_display_name text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión' using errcode = '28000';
  end if;
  if (select count(*) from public.hh_households where created_by = auth.uid()) >= 10 then
    raise exception 'Alcanzaste el máximo de hogares' using errcode = 'P0001';
  end if;
  insert into public.hh_households (name, mode, created_by)
    values (btrim(p_name), p_mode, auth.uid()) returning id into v_id;
  insert into public.hh_members (household_id, user_id, role, display_name)
    values (v_id, auth.uid(), 'admin', nullif(btrim(p_display_name), ''));
  return v_id;
end $$;

-- Ver a qué hogar te invitan ANTES de aceptar (solo nombre y rol; no revela nada más).
create or replace function public.hh_invite_preview(p_token text)
returns table (household_name text, role text) language sql stable security definer set search_path = '' as $$
  select h.name, i.role
  from public.hh_invites i join public.hh_households h on h.id = i.household_id
  where i.token = p_token and not i.revoked and i.expires_at > now()
    and (i.max_uses is null or i.uses < i.max_uses)
    and auth.uid() is not null
$$;

-- Aceptar una invitación (link de WhatsApp): te agrega al hogar con el rol de la invitación.
create or replace function public.hh_accept_invite(p_token text, p_display_name text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.hh_invites;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión' using errcode = '28000';
  end if;
  select * into v from public.hh_invites where token = p_token for update;
  if not found or v.revoked or v.expires_at <= now()
     or (v.max_uses is not null and v.uses >= v.max_uses) then
    raise exception 'La invitación no es válida o ya venció' using errcode = 'P0001';
  end if;
  insert into public.hh_members (household_id, user_id, role, display_name)
    values (v.household_id, auth.uid(), v.role, nullif(btrim(p_display_name), ''))
    on conflict (household_id, user_id) do nothing;
  if found then
    update public.hh_invites set uses = uses + 1 where id = v.id;
  end if;
  return v.household_id;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Seguridad por fila (RLS): nadie ve ni toca un hogar ajeno
-- ---------------------------------------------------------------------------
alter table public.hh_households    enable row level security;
alter table public.hh_members       enable row level security;
alter table public.hh_invites       enable row level security;
alter table public.hh_people        enable row level security;
alter table public.hh_expenses      enable row level security;
alter table public.hh_contributions enable row level security;
alter table public.hh_budgets       enable row level security;
alter table public.hh_debts         enable row level security;
alter table public.hh_debt_payments enable row level security;

-- Hogares: ven los miembros; edita y borra el admin. (Crear = hh_create_household.)
drop policy if exists hh_households_select on public.hh_households;
drop policy if exists hh_households_update on public.hh_households;
drop policy if exists hh_households_delete on public.hh_households;
create policy hh_households_select on public.hh_households for select to authenticated
  using (public.hh_is_member(id));
create policy hh_households_update on public.hh_households for update to authenticated
  using (public.hh_is_admin(id)) with check (public.hh_is_admin(id));
create policy hh_households_delete on public.hh_households for delete to authenticated
  using (public.hh_is_admin(id));

-- Miembros: ven a su hogar; el admin cambia roles y quita gente; cada uno puede salirse.
drop policy if exists hh_members_select on public.hh_members;
drop policy if exists hh_members_update on public.hh_members;
drop policy if exists hh_members_delete on public.hh_members;
create policy hh_members_select on public.hh_members for select to authenticated
  using (public.hh_is_member(household_id));
create policy hh_members_update on public.hh_members for update to authenticated
  using (public.hh_is_admin(household_id) or user_id = auth.uid())
  with check (public.hh_is_admin(household_id) or user_id = auth.uid());
create policy hh_members_delete on public.hh_members for delete to authenticated
  using (public.hh_is_admin(household_id) or user_id = auth.uid());

-- Invitaciones: solo el admin las ve y gestiona.
drop policy if exists hh_invites_all on public.hh_invites;
create policy hh_invites_all on public.hh_invites for all to authenticated
  using (public.hh_is_admin(household_id)) with check (public.hh_is_admin(household_id));

-- Datos del hogar: ver = miembro · agregar/editar = admin o member · borrar = admin.
do $$
declare t text;
begin
  foreach t in array array['hh_people', 'hh_expenses', 'hh_contributions', 'hh_budgets', 'hh_debts', 'hh_debt_payments'] loop
    execute format('drop policy if exists %1$s_select on public.%1$I', t);
    execute format('drop policy if exists %1$s_insert on public.%1$I', t);
    execute format('drop policy if exists %1$s_update on public.%1$I', t);
    execute format('drop policy if exists %1$s_delete on public.%1$I', t);
    execute format('create policy %1$s_select on public.%1$I for select to authenticated using (public.hh_is_member(household_id))', t);
    execute format('create policy %1$s_insert on public.%1$I for insert to authenticated with check (public.hh_can_edit(household_id))', t);
    execute format('create policy %1$s_update on public.%1$I for update to authenticated using (public.hh_can_edit(household_id)) with check (public.hh_can_edit(household_id))', t);
    execute format('create policy %1$s_delete on public.%1$I for delete to authenticated using (public.hh_is_admin(household_id))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Permisos: sin sesión no hay acceso a nada
-- ---------------------------------------------------------------------------
revoke all on public.hh_households, public.hh_members, public.hh_invites, public.hh_people,
  public.hh_expenses, public.hh_contributions, public.hh_budgets, public.hh_debts,
  public.hh_debt_payments from anon, public;
grant select, insert, update, delete on public.hh_households, public.hh_members, public.hh_invites,
  public.hh_people, public.hh_expenses, public.hh_contributions, public.hh_budgets, public.hh_debts,
  public.hh_debt_payments to authenticated;
-- La creación de hogares y de miembros pasa solo por las funciones de la sección 4.
revoke insert on public.hh_households, public.hh_members from authenticated;

revoke all on function public.hh_role(uuid), public.hh_is_member(uuid), public.hh_can_edit(uuid),
  public.hh_is_admin(uuid), public.hh_create_household(text, text, text),
  public.hh_invite_preview(text), public.hh_accept_invite(text, text) from public, anon;
grant execute on function public.hh_role(uuid), public.hh_is_member(uuid), public.hh_can_edit(uuid),
  public.hh_is_admin(uuid), public.hh_create_household(text, text, text),
  public.hh_invite_preview(text), public.hh_accept_invite(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Tiempo real: que lo que agrega uno lo vea el resto al instante
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['hh_people', 'hh_expenses', 'hh_contributions', 'hh_budgets',
                             'hh_debts', 'hh_debt_payments', 'hh_members'] loop
      if not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 8. Fotos de boleta (privadas): se guardan como  <id_del_hogar>/<archivo>
-- ---------------------------------------------------------------------------
create or replace function public.hh_storage_household(object_name text)
returns uuid language sql immutable set search_path = '' as $$
  select case
    when split_part(object_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(object_name, '/', 1)::uuid
  end
$$;
revoke all on function public.hh_storage_household(text) from public, anon;
grant execute on function public.hh_storage_household(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hh-receipts', 'hh-receipts', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists hh_receipts_select on storage.objects;
drop policy if exists hh_receipts_insert on storage.objects;
drop policy if exists hh_receipts_update on storage.objects;
drop policy if exists hh_receipts_delete on storage.objects;
create policy hh_receipts_select on storage.objects for select to authenticated
  using (bucket_id = 'hh-receipts' and public.hh_is_member(public.hh_storage_household(name)));
create policy hh_receipts_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'hh-receipts' and public.hh_can_edit(public.hh_storage_household(name)));
create policy hh_receipts_update on storage.objects for update to authenticated
  using (bucket_id = 'hh-receipts' and public.hh_can_edit(public.hh_storage_household(name)));
create policy hh_receipts_delete on storage.objects for delete to authenticated
  using (bucket_id = 'hh-receipts' and public.hh_is_admin(public.hh_storage_household(name)));
