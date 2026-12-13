import { useCallback, useEffect, useState } from 'react';
import App from './App.jsx';
import useAuth from './hooks/useAuth';
import { supabase } from './services/supabase';
import { createHousehold, listMemberships, pushOps } from './services/cloud';
import { loadAppData } from './services/storage';
import { diffRows, emptyRows, rowsFromAppData } from './utils/cloudMap';
import LoginScreen from './components/auth/LoginScreen';
import HouseholdSetup from './components/auth/HouseholdSetup';
import InviteScreen from './components/auth/InviteScreen';
import ResetPasswordScreen from './components/auth/ResetPasswordScreen';

const GUEST_KEY = 'gastos_hogar_mode'; // 'local' = entró sin cuenta
const INVITE_KEY = 'gastos_hogar_invite';
const HID_KEY = 'gastos_hogar_hid';

const store = {
  get: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* sin espacio: no es grave */
    }
  },
  remove: (k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* nada */
    }
  },
};

/** Guarda la invitación del link (?invite=…) y la quita de la dirección. */
function takeInviteFromUrl() {
  const url = new URL(window.location.href);
  const token = url.searchParams.get('invite');
  if (token) {
    store.set(INVITE_KEY, token);
    url.searchParams.delete('invite');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  }
  return store.get(INVITE_KEY);
}

function hasLocalData() {
  const d = loadAppData();
  return d.people.length > 0 || Object.keys(d.periods).length > 0 || (d.debts || []).length > 0;
}

function Loading({ text }) {
  return (
    <div className="app-container auth-screen">
      <p role="status" className="auth-loading">
        {text}
      </p>
    </div>
  );
}

export default function Root() {
  const { loading, session, recovery, endRecovery } = useAuth();
  const user = session?.user || null;
  const userId = user?.id || null;

  const [guest, setGuest] = useState(() => store.get(GUEST_KEY) === 'local');
  const [wantLogin, setWantLogin] = useState(false);
  const [invite, setInvite] = useState(takeInviteFromUrl);
  const [localData] = useState(() => hasLocalData());

  const [mem, setMem] = useState({ userId: null, status: 'loading', list: [] });
  const [reloadTick, setReloadTick] = useState(0);
  const [hid, setHid] = useState(() => store.get(HID_KEY));

  const reload = useCallback(() => setReloadTick((n) => n + 1), []);

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    listMemberships()
      .then((list) => !cancelled && setMem({ userId, status: 'ready', list }))
      .catch((e) => !cancelled && setMem({ userId, status: 'error', list: [], error: e.message }));
    return () => {
      cancelled = true;
    };
  }, [userId, reloadTick]);

  const selectHousehold = useCallback((id) => {
    store.set(HID_KEY, id);
    setHid(id);
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    store.remove(HID_KEY);
    setHid(null);
    setWantLogin(false);
  }, []);

  const enterGuest = () => {
    store.set(GUEST_KEY, 'local');
    setGuest(true);
  };

  if (loading) return <Loading text="Cargando…" />;

  // Llegó desde el enlace del correo de recuperación: primero elige la contraseña nueva.
  if (session && recovery) return <ResetPasswordScreen onDone={endRecovery} />;

  // --- Sin sesión ---
  if (!session) {
    if (wantLogin || invite || (!guest && !localData)) {
      return (
        <LoginScreen
          invited={Boolean(invite)}
          onGuest={invite || localData || guest ? undefined : enterGuest}
          onBack={
            invite
              ? undefined
              : localData || guest
                ? () => setWantLogin(false)
                : undefined
          }
        />
      );
    }
    return <App cloud={null} onRequestLogin={() => setWantLogin(true)} />;
  }

  // --- Con sesión ---
  if (mem.userId !== userId || mem.status === 'loading') return <Loading text="Abriendo tu hogar…" />;
  if (mem.status === 'error') {
    return (
      <div className="app-container auth-screen">
        <p role="alert" className="field-error">
          No se pudieron leer tus hogares: {mem.error}
        </p>
        <button type="button" className="btn btn-primary" onClick={reload}>
          Reintentar
        </button>
        <button type="button" className="btn-link" onClick={signOut}>
          Cerrar sesión
        </button>
      </div>
    );
  }

  const defaultName =
    user.user_metadata?.full_name || user.user_metadata?.name || (user.email ? user.email.split('@')[0] : '');

  if (invite) {
    return (
      <InviteScreen
        token={invite}
        defaultName={defaultName}
        onAccepted={(id) => {
          store.remove(INVITE_KEY);
          setInvite(null);
          selectHousehold(id);
          reload();
        }}
        onCancel={() => {
          store.remove(INVITE_KEY);
          setInvite(null);
        }}
      />
    );
  }

  if (mem.list.length === 0) {
    return (
      <HouseholdSetup
        defaultName={defaultName}
        hasLocalData={localData}
        onSignOut={signOut}
        onCreate={async ({ name, mode, displayName, upload }) => {
          const id = await createHousehold(name, mode, displayName);
          if (upload) {
            const diff = diffRows(emptyRows(), rowsFromAppData(loadAppData(), id));
            if (diff.count > 0) await pushOps(diff);
          }
          selectHousehold(id);
          reload();
        }}
      />
    );
  }

  const current = mem.list.find((h) => h.id === hid) || mem.list[0];
  return (
    <App
      key={current.id}
      cloud={{
        householdId: current.id,
        name: current.name,
        role: current.role,
        mode: current.mode,
        userId,
        households: mem.list,
        onSwitch: selectHousehold,
        onSignOut: signOut,
        onLeft: () => {
          store.remove(HID_KEY);
          setHid(null);
          reload();
        },
        onRenamed: reload,
      }}
    />
  );
}
