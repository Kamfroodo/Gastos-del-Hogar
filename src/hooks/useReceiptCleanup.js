import { useEffect, useRef } from 'react';
import { listReceiptFiles, removeReceipts } from '../services/cloud';
import { findOrphanReceipts, usedReceiptPaths } from '../utils/receipt';

const EVERY_MS = 24 * 60 * 60 * 1000;
const key = (hid) => `gastos_hogar_cleanup_${hid}`;

/**
 * Limpieza de fotos de boleta que ya no usa ningún gasto (gasto eliminado, foto reemplazada o
 * quitada). Solo la hace un administrador (es quien puede borrar en Storage), con los datos ya
 * sincronizados, y como mucho una vez al día por hogar. Falla en silencio: es solo orden.
 */
export default function useReceiptCleanup({ cloud, syncStatus, periods }) {
  const periodsRef = useRef(periods);
  useEffect(() => {
    periodsRef.current = periods;
  }, [periods]);

  const hid = cloud?.householdId;
  const isAdmin = cloud?.role === 'admin';

  useEffect(() => {
    if (!hid || !isAdmin || syncStatus !== 'synced') return undefined;
    let last = 0;
    try {
      last = Number(localStorage.getItem(key(hid))) || 0;
    } catch {
      /* sin almacenamiento: se intenta igual */
    }
    if (Date.now() - last < EVERY_MS) return undefined;

    let active = true;
    (async () => {
      try {
        const files = await listReceiptFiles(hid);
        if (!active) return;
        const orphans = findOrphanReceipts(hid, files, usedReceiptPaths(periodsRef.current));
        await removeReceipts(orphans);
        try {
          localStorage.setItem(key(hid), String(Date.now()));
        } catch {
          /* no es grave */
        }
      } catch {
        /* se reintenta en la próxima sesión */
      }
    })();
    return () => {
      active = false;
    };
  }, [hid, isAdmin, syncStatus]);
}
