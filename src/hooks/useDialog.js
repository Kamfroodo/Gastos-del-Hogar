import { useEffect, useRef } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Comportamiento estándar de un diálogo modal:
 * - foco inicial dentro del diálogo (initialFocusRef, o el primer elemento enfocable)
 * - Tab / Shift+Tab quedan atrapados dentro
 * - Esc cierra
 * - se bloquea el scroll del fondo
 * - al cerrar, el foco vuelve al elemento que lo abrió
 *
 * Devuelve la ref que debe ir en el contenedor del diálogo.
 */
export default function useDialog({ onClose, initialFocusRef } = {}) {
  const containerRef = useRef(null);
  const onCloseRef = useRef(onClose);

  // Mantiene la referencia al último onClose sin tocar el ref durante el render.
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    if (!container.contains(document.activeElement)) {
      const target = initialFocusRef?.current || container.querySelector(FOCUSABLE);
      target?.focus();
    }

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (e.key !== 'Tab') return;

      const items = [...container.querySelectorAll(FOCUSABLE)].filter(
        (el) => el.offsetParent !== null
      );
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const outside = !container.contains(active);

      if (e.shiftKey && (active === first || outside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || outside)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused instanceof HTMLElement && document.contains(previouslyFocused)) {
        previouslyFocused.focus();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return containerRef;
}
