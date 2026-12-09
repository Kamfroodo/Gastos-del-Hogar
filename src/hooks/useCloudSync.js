import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchHousehold, pushOps, subscribeHousehold } from '../services/cloud';
import { diffRows, rowsFromAppData } from '../utils/cloudMap';

const PUSH_DELAY = 500;
const RETRY_DELAY = 5000;

/**
 * Mantiene appData sincronizado con el hogar en Supabase.
 * - Al abrir descarga todo el hogar.
 * - Cada cambio local se compara con lo último que sabe el servidor y solo se envían las filas
 *   que cambiaron (con una pequeña espera para agrupar teclas).
 * - Los cambios de otras personas llegan en tiempo real (y al volver a la pestaña) y reemplazan
 *   los datos solo si no hay cambios propios sin enviar.
 * status: 'local' | 'loading' | 'saving' | 'synced' | 'offline' | 'error'
 */
export default function useCloudSync({ cloud, appData, setAppData, showToast }) {
  const hid = cloud?.householdId || null;
  const [status, setStatus] = useState(hid ? 'loading' : 'local');

  const latest = useRef(appData);
  const server = useRef(null); // filas que el servidor tiene (según lo último descargado/enviado)
  const version = useRef(0); // sube con cada cambio local
  const inFlight = useRef(false);
  const timer = useRef(null);
  const lastLocalAt = useRef(0);
  const toastRef = useRef(showToast);
  const pushRef = useRef(() => {});
  const refreshRef = useRef(() => {});
  useEffect(() => {
    latest.current = appData;
    toastRef.current = showToast;
  });

  const applyServerData = useCallback(
    (data) => {
      server.current = rowsFromAppData(data, hid);
      setAppData(data);
    },
    [hid, setAppData]
  );

  // Carga inicial
  useEffect(() => {
    if (!hid) return undefined;
    let cancelled = false;
    server.current = null;
    fetchHousehold(hid)
      .then((data) => {
        if (cancelled) return;
        applyServerData(data);
        setStatus('synced');
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus('error');
        toastRef.current('error', `No se pudo abrir el hogar: ${err.message}`);
      });
    return () => {
      cancelled = true;
    };
  }, [hid, applyServerData]);

  const push = useCallback(async () => {
    if (!hid || !server.current || inFlight.current) return;
    const sentVersion = version.current;
    const nextRows = rowsFromAppData(latest.current, hid);
    const diff = diffRows(server.current, nextRows);
    if (diff.count === 0) {
      setStatus('synced');
      return;
    }
    inFlight.current = true;
    setStatus('saving');
    try {
      const { refused } = await pushOps(diff);
      if (refused > 0) {
        toastRef.current('error', 'Solo un administrador puede borrar. Se restauraron los datos.');
        const data = await fetchHousehold(hid);
        applyServerData(data);
      } else {
        server.current = nextRows;
      }
      inFlight.current = false;
      if (version.current !== sentVersion) {
        // Hubo más cambios mientras se enviaba: otra vuelta.
        timer.current = setTimeout(() => pushRef.current(), PUSH_DELAY);
      } else {
        setStatus('synced');
      }
    } catch (err) {
      inFlight.current = false;
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      setStatus(offline ? 'offline' : 'error');
      if (!offline) toastRef.current('error', `No se pudo guardar en la nube (${err.message}). Reintentando…`);
      timer.current = setTimeout(() => pushRef.current(), RETRY_DELAY);
    }
  }, [hid, applyServerData]);

  // Cambio local → programar envío
  const lastSeen = useRef(appData);
  useEffect(() => {
    if (!hid || !server.current || appData === lastSeen.current) {
      lastSeen.current = appData;
      return;
    }
    lastSeen.current = appData;
    const diff = diffRows(server.current, rowsFromAppData(appData, hid));
    if (diff.count === 0) return; // es el propio estado que acabamos de recibir
    version.current += 1;
    lastLocalAt.current = Date.now();
    setStatus('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => pushRef.current(), PUSH_DELAY);
  }, [appData, hid]);

  // Cambios de otras personas
  const refresh = useCallback(async () => {
    if (!hid || !server.current) return;
    const busy = () =>
      inFlight.current || timer.current !== null && version.current > 0 && Date.now() - lastLocalAt.current < 2000;
    if (busy()) {
      setTimeout(() => refreshRef.current(), 1200);
      return;
    }
    const seen = version.current;
    try {
      const data = await fetchHousehold(hid);
      if (version.current !== seen || inFlight.current) return; // mientras tanto hubo cambios propios
      const rows = rowsFromAppData(data, hid);
      if (diffRows(server.current, rows).count === 0 && diffRows(rows, server.current).count === 0) return;
      // Si hay cambios propios sin enviar, no se pisan.
      if (diffRows(server.current, rowsFromAppData(latest.current, hid)).count > 0) return;
      applyServerData(data);
    } catch {
      /* sin red: se reintenta al volver */
    }
  }, [hid, applyServerData]);

  useEffect(() => {
    pushRef.current = push;
    refreshRef.current = refresh;
  }, [push, refresh]);

  useEffect(() => {
    if (!hid) return undefined;
    let debounce;
    const onChange = () => {
      clearTimeout(debounce);
      debounce = setTimeout(refresh, 700);
    };
    const unsubscribe = subscribeHousehold(hid, onChange);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
      else if (timer.current) {
        clearTimeout(timer.current);
        push(); // al salir de la pestaña, enviar lo pendiente ya
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', refresh);
    return () => {
      clearTimeout(debounce);
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', refresh);
    };
  }, [hid, refresh, push]);

  useEffect(() => () => clearTimeout(timer.current), []);

  return { status, refresh };
}
