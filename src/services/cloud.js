import { supabase } from './supabase';
import { DELETE_ORDER, TABLES, UPSERT_ORDER, appDataFromRows } from '../utils/cloudMap';

const PAGE = 1000; // PostgREST devuelve como máximo 1000 filas por consulta
const CHUNK = 400;

const fail = (error, fallback) => {
  if (error) throw new Error(error.message || fallback);
};

async function selectAll(table, hid) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .eq('household_id', hid)
      .range(from, from + PAGE - 1);
    fail(error, 'No se pudieron leer los datos.');
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

/** Hogares a los que pertenece la persona con sesión, con su rol. */
export async function listMemberships() {
  const { data, error } = await supabase
    .from('hh_members')
    .select('household_id, role, display_name, hh_households(name, mode)')
    .order('created_at', { ascending: true });
  fail(error, 'No se pudieron leer tus hogares.');
  return data.map((m) => ({
    id: m.household_id,
    role: m.role,
    displayName: m.display_name,
    name: m.hh_households?.name || 'Hogar',
    mode: m.hh_households?.mode || 'family',
  }));
}

export async function createHousehold(name, mode, displayName) {
  const { data, error } = await supabase.rpc('hh_create_household', {
    p_name: name,
    p_mode: mode,
    p_display_name: displayName || null,
  });
  fail(error, 'No se pudo crear el hogar.');
  return data;
}

export async function previewInvite(token) {
  const { data, error } = await supabase.rpc('hh_invite_preview', { p_token: token });
  fail(error, 'No se pudo leer la invitación.');
  return data?.[0] || null;
}

export async function acceptInvite(token, displayName) {
  const { data, error } = await supabase.rpc('hh_accept_invite', {
    p_token: token,
    p_display_name: displayName || null,
  });
  fail(error, 'No se pudo aceptar la invitación.');
  return data;
}

/** Descarga todo el hogar y lo devuelve con la forma de datos de la app. */
export async function fetchHousehold(hid) {
  const names = Object.keys(TABLES);
  const results = await Promise.all(names.map((t) => selectAll(t, hid)));
  return appDataFromRows(Object.fromEntries(names.map((t, i) => [t, results[i]])));
}

/**
 * Envía los cambios (resultado de diffRows). Devuelve { refused }: cuántos borrados rechazó el
 * servidor por permisos (un miembro no puede borrar; la base ignora el borrado sin avisar).
 */
export async function pushOps({ upserts, deletes }) {
  for (const table of UPSERT_ORDER) {
    const rows = upserts[table];
    if (!rows) continue;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const { error } = await supabase
        .from(table)
        .upsert(rows.slice(i, i + CHUNK), { onConflict: TABLES[table].conflict });
      fail(error, 'No se pudo guardar en la nube.');
    }
  }

  let refused = 0;
  for (const table of DELETE_ORDER) {
    const rows = deletes[table];
    if (!rows) continue;
    if (table === 'hh_contributions') {
      for (const r of rows) {
        const { data, error } = await supabase
          .from(table).delete().eq('person_id', r.person_id).eq('period', r.period).select('person_id');
        fail(error, 'No se pudo borrar.');
        if (!data.length) refused += 1;
      }
    } else if (table === 'hh_budgets') {
      for (const r of rows) {
        const { data, error } = await supabase
          .from(table).delete().eq('household_id', r.household_id).eq('category', r.category).select('category');
        fail(error, 'No se pudo borrar.');
        if (!data.length) refused += 1;
      }
    } else {
      for (let i = 0; i < rows.length; i += CHUNK) {
        const ids = rows.slice(i, i + CHUNK).map((r) => r.id);
        const { data, error } = await supabase.from(table).delete().in('id', ids).select('id');
        fail(error, 'No se pudo borrar.');
        refused += ids.length - data.length;
      }
    }
  }
  return { refused };
}

/** Avisa cuando alguien más cambia datos del hogar. Devuelve la función para dejar de escuchar. */
export function subscribeHousehold(hid, onChange) {
  let channel = supabase.channel(`hh-${hid}`);
  Object.keys(TABLES).concat('hh_members').forEach((table) => {
    channel = channel
      .on('postgres_changes', { event: '*', schema: 'public', table, filter: `household_id=eq.${hid}` }, onChange)
      // Los borrados no admiten filtro: se escuchan todos (la actualización compara y descarta lo ajeno).
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table }, onChange);
  });
  channel.subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

// --- Miembros e invitaciones (solo administradores) ---
export async function listMembers(hid) {
  const { data, error } = await supabase
    .from('hh_members')
    .select('user_id, role, display_name, created_at')
    .eq('household_id', hid)
    .order('created_at', { ascending: true });
  fail(error, 'No se pudieron leer los miembros.');
  return data;
}

export async function setMemberRole(hid, userId, role) {
  const { data, error } = await supabase
    .from('hh_members').update({ role }).eq('household_id', hid).eq('user_id', userId).select('user_id');
  fail(error, 'No se pudo cambiar el rol.');
  if (!data.length) throw new Error('No tienes permiso para cambiar ese rol.');
}

export async function removeMember(hid, userId) {
  const { data, error } = await supabase
    .from('hh_members').delete().eq('household_id', hid).eq('user_id', userId).select('user_id');
  fail(error, 'No se pudo quitar al miembro.');
  if (!data.length) throw new Error('No tienes permiso para quitar a esa persona.');
}

export async function createInvite(hid, role) {
  const { data, error } = await supabase
    .from('hh_invites').insert({ household_id: hid, role }).select('token, expires_at').single();
  fail(error, 'No se pudo crear la invitación.');
  return data;
}

export async function renameHousehold(hid, name) {
  const { error } = await supabase.from('hh_households').update({ name }).eq('id', hid);
  fail(error, 'No se pudo renombrar el hogar.');
}

// --- Fotos de boleta (bucket privado hh-receipts, carpeta = id del hogar) ---
const BUCKET = 'hh-receipts';

/** Sube la foto ya reducida y devuelve su ruta «<hogar>/<archivo>.jpg». */
export async function uploadReceipt(hid, blob) {
  const path = `${hid}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  });
  fail(error, 'No se pudo subir la foto.');
  return path;
}

/** Enlace temporal (1 hora) para ver la foto: el bucket es privado. */
export async function receiptUrl(path) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  fail(error, 'No se pudo abrir la foto.');
  return data.signedUrl;
}

/** Fotos guardadas en la carpeta del hogar: [{ name, created_at }]. */
export async function listReceiptFiles(hid) {
  const files = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .list(hid, { limit: 1000, offset, sortBy: { column: 'created_at', order: 'asc' } });
    fail(error, 'No se pudo revisar las fotos.');
    files.push(...data.filter((f) => f.id));
    if (data.length < 1000) return files;
  }
}

/** Borra fotos por ruta (solo un administrador puede). */
export async function removeReceipts(paths) {
  if (!paths.length) return;
  const { error } = await supabase.storage.from(BUCKET).remove(paths);
  fail(error, 'No se pudieron borrar las fotos.');
}

export async function setHouseholdMode(hid, mode) {
  const { data, error } = await supabase.from('hh_households').update({ mode }).eq('id', hid).select('id');
  fail(error, 'No se pudo cambiar el tipo de hogar.');
  if (!data.length) throw new Error('Solo un administrador puede cambiar el tipo de hogar.');
}
