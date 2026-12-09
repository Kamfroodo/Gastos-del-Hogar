import { BarChart3, CalendarClock, Home, Receipt, Users, Wallet } from 'lucide-react';

const ICONS = { inicio: Home, gastos: Receipt, personas: Users, ingresos: Wallet, cuentas: CalendarClock, analisis: BarChart3 };

/** Secciones de la app. «Cuentas» (deudas y calendario) no existe en la vista simple. */
export function getTabs(simple) {
  return [
    { id: 'inicio', label: 'Inicio' },
    { id: 'gastos', label: 'Gastos' },
    simple ? { id: 'ingresos', label: 'Ingresos' } : { id: 'personas', label: 'Personas' },
    ...(simple ? [] : [{ id: 'cuentas', label: 'Cuentas' }]),
    { id: 'analisis', label: 'Análisis' },
  ];
}

/** Barra de navegación: abajo en el celular, bajo el encabezado en pantallas grandes. */
export default function TabBar({ tabs, active, onChange }) {
  const index = Math.max(0, tabs.findIndex((t) => t.id === active));
  return (
    <nav className="tabbar" aria-label="Secciones">
      {/* El resaltado de la pestaña activa (ul::before) se desliza según --i; todas miden lo mismo. */}
      <ul style={{ '--n': tabs.length, '--i': index }}>
        {tabs.map(({ id, label }) => {
          const Icon = ICONS[id];
          return (
            <li key={id}>
              <button
                type="button"
                className="tabbar-btn"
                aria-current={active === id ? 'page' : undefined}
                onClick={() => onChange(id)}
              >
                <Icon size={20} aria-hidden="true" />
                <span>{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
