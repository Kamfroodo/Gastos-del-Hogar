import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Database,
  Download,
  Moon,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { MONTH_NAMES } from '../utils/format';
import Logo from './Logo.jsx';

export default function Header({
  year,
  month,
  onChangeYear,
  onChangeMonth,
  onShiftMonth,
  onGoToday,
  isCurrentPeriod,
  onCopyPrevFixed,
  onExportJson,
  onImportJson,
  onReset,
  theme,
  onToggleTheme,
  accountSlot,
}) {
  const fileInputRef = useRef(null);
  const dataMenuRef = useRef(null);
  const dataButtonRef = useRef(null);
  const [dataMenuOpen, setDataMenuOpen] = useState(false);

  const currentYear = new Date().getFullYear();
  const years = [];
  for (let y = currentYear - 3; y <= currentYear + 2; y += 1) {
    years.push(y);
  }
  if (!years.includes(year)) {
    years.push(year);
    years.sort((a, b) => a - b);
  }

  // Menú "Datos": se cierra con Esc (devolviendo el foco al botón), al hacer clic fuera
  // o cuando el foco sale de él con el teclado.
  useEffect(() => {
    if (!dataMenuOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setDataMenuOpen(false);
        dataButtonRef.current?.focus();
      }
    };
    const onPointerDown = (e) => {
      if (!dataMenuRef.current?.contains(e.target)) setDataMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [dataMenuOpen]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportJson(file);
      e.target.value = '';
    }
  };

  const isDark = theme === 'dark';

  return (
    <header className="header-card">
      <div className="brand">
        <div className="brand-icon" aria-hidden="true">
          <Logo size={44} />
        </div>
        <div>
          <h1>Gastos del Hogar</h1>
          <p>Control mensual de presupuesto familiar</p>
        </div>
      </div>

      <div className="header-controls">
        {/* Orden del DOM = orden visual: mes, año, ‹, Hoy, › */}
        <div className="period-selector" role="group" aria-label="Selector de período">
          <Calendar size={16} className="icon-muted period-calendar" aria-hidden="true" />
          <select
            aria-label="Mes"
            className="period-month"
            value={month}
            onChange={(e) => onChangeMonth(Number(e.target.value))}
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>
          <select
            aria-label="Año"
            className="period-year"
            value={year}
            onChange={(e) => onChangeYear(Number(e.target.value))}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn-icon period-prev"
            onClick={() => onShiftMonth(-1)}
            aria-label="Mes anterior"
            title="Mes anterior"
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-compact period-today"
            onClick={onGoToday}
            disabled={isCurrentPeriod}
            title="Volver al mes actual"
          >
            Hoy
          </button>
          <button
            type="button"
            className="btn-icon period-next"
            onClick={() => onShiftMonth(1)}
            aria-label="Mes siguiente"
            title="Mes siguiente"
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <span className="sr-only" role="status" aria-live="polite">
            Mostrando {MONTH_NAMES[month - 1]} {year}
          </span>
        </div>

        <button
          type="button"
          className="btn btn-soft"
          onClick={onCopyPrevFixed}
          title="Copia los gastos fijos del mes anterior al mes actual"
        >
          <Copy size={15} aria-hidden="true" />
          Copiar fijos<span className="btn-extra"> mes anterior</span>
        </button>

        <div className="menu-wrap" ref={dataMenuRef}>
          <button
            ref={dataButtonRef}
            type="button"
            className="btn btn-secondary"
            aria-expanded={dataMenuOpen}
            aria-controls="data-menu"
            onClick={() => setDataMenuOpen((open) => !open)}
          >
            <Database size={15} aria-hidden="true" />
            Datos
            <ChevronDown size={14} aria-hidden="true" />
          </button>

          {dataMenuOpen && (
            <div
              id="data-menu"
              className="menu-panel"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget) && e.relatedTarget !== dataButtonRef.current) {
                  setDataMenuOpen(false);
                }
              }}
            >
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  setDataMenuOpen(false);
                  dataButtonRef.current?.focus(); // el ítem desaparece al cerrar el menú
                  onExportJson();
                }}
              >
                <Download size={15} aria-hidden="true" />
                <span>
                  Exportar datos
                  <small>Descargar un respaldo en JSON</small>
                </span>
              </button>
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  setDataMenuOpen(false);
                  // Así el diálogo de confirmación posterior devuelve el foco a un elemento real.
                  dataButtonRef.current?.focus();
                  fileInputRef.current?.click();
                }}
              >
                <Upload size={15} aria-hidden="true" />
                <span>
                  Importar datos
                  <small>Restaurar desde un archivo JSON</small>
                </span>
              </button>
              {onReset && (
                <button
                  type="button"
                  className="menu-item menu-item--danger"
                  onClick={() => {
                    setDataMenuOpen(false);
                    dataButtonRef.current?.focus(); // el diálogo devuelve el foco aquí al cerrarse
                    onReset();
                  }}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  <span>
                    Empezar de cero
                    <small>Borrar todos los datos</small>
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {accountSlot}

        <button
          type="button"
          className="btn btn-secondary btn-theme"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
          title={isDark ? 'Tema claro' : 'Tema oscuro'}
        >
          {isDark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={handleFileChange}
        />
      </div>
    </header>
  );
}
