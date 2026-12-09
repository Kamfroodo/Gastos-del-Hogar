import { useCallback, useEffect, useState } from 'react';

export const THEME_STORAGE_KEY = 'gastos_hogar_theme';
const THEME_COLORS = { light: '#f5f7fa', dark: '#0f172a' };

function readStoredTheme() {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : null;
  } catch {
    return null;
  }
}

function systemTheme() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Tema claro/oscuro. Parte de la preferencia guardada o, si no hay, la del sistema
 * (y sigue al sistema mientras el usuario no elija uno). El atributo data-theme
 * en <html> lo pone también un script en index.html antes del primer pintado,
 * para evitar el destello de tema equivocado.
 */
export default function useTheme() {
  const [theme, setTheme] = useState(() => readStoredTheme() ?? systemTheme());

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', THEME_COLORS[theme]);
  }, [theme]);

  // Sin preferencia guardada, acompañar los cambios del sistema.
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!query) return undefined;
    const onChange = () => {
      if (!readStoredTheme()) setTheme(query.matches ? 'dark' : 'light');
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const toggleTheme = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      /* sin almacenamiento: el cambio vale solo para esta sesión */
    }
    setTheme(next);
  }, [theme]);

  return { theme, toggleTheme };
}
