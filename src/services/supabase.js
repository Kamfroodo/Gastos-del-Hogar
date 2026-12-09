import { createClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from '../config';

/**
 * Si el login con Google falla, Supabase vuelve a la app con el motivo en la URL.
 * Se lee antes de crear el cliente (que limpia la URL) para poder mostrarlo.
 */
function readUrlAuthError() {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return params.get('error_description') || hash.get('error_description') || '';
}
export const urlAuthError = readUrlAuthError();

/** Un único cliente para toda la app; la sesión queda guardada en el navegador. */
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
});
