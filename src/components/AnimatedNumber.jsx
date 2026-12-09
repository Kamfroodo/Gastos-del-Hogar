import { useEffect, useRef } from 'react';
import { formatCLP } from '../utils/format';

/**
 * Cuenta desde 0 hasta el valor la primera vez que aparece (entrada de la página, ocasión rara).
 * Luego los cambios son instantáneos: el usuario edita montos todo el rato y no debe esperar.
 * El texto final está siempre en el DOM; la animación solo lo reescribe mientras corre.
 */
export default function AnimatedNumber({ value }) {
  const ref = useRef(null);
  const first = useRef(true);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const final = formatCLP(value);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!first.current || reduce || !value) {
      first.current = false;
      el.textContent = final;
      return undefined;
    }
    first.current = false;
    const duration = 700;
    const start = performance.now();
    let raf;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4); // ease-out fuerte
      el.textContent = t === 1 ? final : formatCLP(Math.round(value * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      el.textContent = final;
    };
  }, [value]);

  return <span ref={ref}>{formatCLP(value)}</span>;
}
