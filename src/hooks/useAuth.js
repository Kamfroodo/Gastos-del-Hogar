import { useEffect, useState } from 'react';
import { supabase } from '../services/supabase';

/** Sesión de Supabase: { loading, session }. Se actualiza al iniciar o cerrar sesión. */
export default function useAuth() {
  const [state, setState] = useState({ loading: true, session: null });

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setState({ loading: false, session: data.session });
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setState({ loading: false, session });
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return state;
}
