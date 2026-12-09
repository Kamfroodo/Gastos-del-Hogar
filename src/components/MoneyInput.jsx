import { useLayoutEffect, useRef, useState } from 'react';
import { formatThousands, parseMoney } from '../utils/format';

/** Posición del cursor justo después del n-ésimo dígito de `text`. */
function indexAfterDigits(text, n) {
  if (n <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (/\d/.test(text[i])) {
      seen += 1;
      if (seen === n) return i + 1;
    }
  }
  return text.length;
}

/**
 * Campo de monto en pesos: muestra "1.250.000" mientras se escribe, pero el valor
 * que entrega (onChange) es un entero. 0 se muestra vacío para que se vea el placeholder.
 * Usa teclado numérico en móvil y mantiene el cursor en su sitio al reformatear.
 */
export default function MoneyInput({ value, onChange, ...rest }) {
  const inputRef = useRef(null);
  const pendingDigits = useRef(null);
  const [, forceRender] = useState(0);

  const display = value > 0 ? formatThousands(value) : '';

  const handleChange = (e) => {
    const raw = e.target.value;
    const caret = e.target.selectionStart ?? raw.length;
    pendingDigits.current = raw.slice(0, caret).replace(/\D/g, '').length;

    const next = parseMoney(raw);
    if (next === value) forceRender((n) => n + 1); // p. ej. se tecleó una letra: restaurar el texto
    onChange(next);
  };

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (pendingDigits.current === null || !input) return;
    const pos = indexAfterDigits(input.value, pendingDigits.current);
    input.setSelectionRange(pos, pos);
    pendingDigits.current = null;
  });

  return (
    <input
      {...rest}
      ref={inputRef}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={display}
      onChange={handleChange}
    />
  );
}
