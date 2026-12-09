// Aplica el tema antes del primer pintado para evitar el destello claro en modo oscuro.
// La misma lógica vive en src/hooks/useTheme.js.
(function () {
  try {
    var theme = localStorage.getItem('gastos_hogar_theme');
    if (theme !== 'light' && theme !== 'dark') {
      theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      .setAttribute('content', theme === 'dark' ? '#0f172a' : '#f5f7fa');
  } catch {
    /* sin almacenamiento: se usa el tema claro por defecto */
  }
})();
