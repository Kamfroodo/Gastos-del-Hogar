import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';

/**
 * Sesión de Supabase: { loading, session, recovery, endRecovery }.
 * `recovery` es true cuando la persona llegó desde el enlace del correo de recuperación y
 * debe elegir una contraseña nueva antes de seguir.
 */
export default function useAuth() {
  const [state, setState] = useState({ loading: true, session: null, recovery: false });

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setState((s) => ({ ...s, loading: false, session: data.session, recovery: data.session ? s.recovery : false }));
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      setState((s) => ({
        loading: false,
        session,
        recovery: event === 'PASSWORD_RECOVERY' ? true : session ? s.recovery : false,
      }));
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const endRecovery = useCallback(() => setState((s) => ({ ...s, recovery: false })), []);

  return { ...state, endRecovery };
}
