# Supabase · esquema multiusuario

Archivos:
- `hh_schema.sql` — crea las tablas, funciones, seguridad y bucket (todo con prefijo `hh_`).
- `hh_rollback.sql` — lo deshace. **Borra los datos de los hogares**; solo toca objetos `hh_`.

## Cómo aplicarlo
1. Supabase → **SQL Editor** → New query.
2. Pega el contenido de `hh_schema.sql` y pulsa **Run**. Se puede repetir sin problema.
3. Authentication → Providers: activa **Google** y **Anonymous** (este último es el «modo invitado»).
4. Authentication → URL Configuration: agrega la dirección donde publiques la app.

## Qué crea
| Tabla | Para qué |
|---|---|
| `hh_households` | Cada hogar («Casa Camilo»), modo `solo` o `family` |
| `hh_members` | Quién pertenece a cada hogar y con qué rol (`admin`, `member`, `viewer`) |
| `hh_invites` | Links de invitación (rol, vencimiento, usos máximos, revocables) |
| `hh_people` | Personas que aportan (pueden no tener cuenta) |
| `hh_expenses` / `hh_contributions` / `hh_budgets` | Gastos, ingresos por mes y presupuestos |
| `hh_debts` / `hh_debt_payments` | Cuentas por pagar y sus pagos (1 por mes) |

Funciones que llamará la app: `hh_create_household`, `hh_invite_preview`, `hh_accept_invite`.
Fotos de boleta: bucket privado `hh-receipts`, ruta `<id_hogar>/<archivo>`.

## Reglas de seguridad (RLS)
- Sin sesión no se accede a nada. Un hogar solo lo ve su gente.
- `admin`: ve, agrega, edita y **borra**; invita y cambia roles.
- `member`: ve, agrega y edita gastos e ingresos; **no borra**. Para permitirlo, usa
  `hh_can_edit` en lugar de `hh_is_admin` en las políticas `_delete` de datos (`hh_schema.sql`, sección 5).
- `viewer`: solo ve.
- Un hogar nunca se queda sin administrador; nadie se asciende a sí mismo.
- «Quién pagó» solo puede ser alguien del mismo hogar.

## Verificado
El esquema se ejecutó dos veces en una base PostgreSQL de prueba y se comprobaron 45 casos de
permisos (extraños, lectores, miembros, invitaciones vencidas, escalada de roles, último admin,
borrado en cascada y boletas). No se ha ejecutado aún en tu proyecto de Supabase.
