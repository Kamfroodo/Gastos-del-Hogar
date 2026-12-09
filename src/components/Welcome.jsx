import { useState } from 'react';
import { ArrowRight, Receipt, Users, PieChart } from 'lucide-react';

const WELCOME_KEY = 'gastos_hogar_welcome_seen';

function wasSeen() {
  try {
    return localStorage.getItem(WELCOME_KEY) === '1';
  } catch {
    return false;
  }
}

/** Se muestra solo en la primera visita sin datos; «?bienvenida» en la dirección la fuerza. */
export function shouldShowWelcome(hasData) {
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('bienvenida')) {
    return true;
  }
  return !hasData && !wasSeen();
}

function Hero() {
  return (
    <svg
      className="welcome-art"
      viewBox="0 0 200 160"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <ellipse cx="100" cy="146" rx="70" ry="7" className="wa-ground" />
      {/* casa */}
      <path d="M52 76 100 36l48 40v62a4 4 0 0 1-4 4H56a4 4 0 0 1-4-4V76Z" className="wa-house" />
      <path d="M44 80 100 32l56 48" className="wa-roof" />
      <rect x="86" y="100" width="28" height="42" rx="4" className="wa-door" />
      <rect x="62" y="88" width="16" height="16" rx="3" className="wa-window" />
      <rect x="122" y="88" width="16" height="16" rx="3" className="wa-window" />
      {/* monedas que flotan suavemente */}
      <g className="wa-coin wa-coin--a">
        <circle cx="160" cy="46" r="13" className="wa-coin-fill" />
        <path d="M160 40v12M156 44.5c0-1.7 1.8-2.7 4-2.7s4 1 4 2.7-1.8 2.2-4 2.7-4 1-4 2.7 1.8 2.7 4 2.7 4-1 4-2.7" className="wa-coin-mark" />
      </g>
      <g className="wa-coin wa-coin--b">
        <circle cx="38" cy="58" r="10" className="wa-coin-fill" />
        <path d="M38 53v10M35 56.5c0-1.3 1.4-2 3-2s3 .7 3 2-1.4 1.8-3 2-3 .7-3 2 1.4 2 3 2 3-.7 3-2" className="wa-coin-mark" />
      </g>
      {/* barras */}
      <g className="wa-bars">
        <rect x="166" y="108" width="8" height="30" rx="2" className="wa-bar wa-bar--1" />
        <rect x="178" y="94" width="8" height="44" rx="2" className="wa-bar wa-bar--2" />
        <rect x="190" y="116" width="8" height="22" rx="2" className="wa-bar wa-bar--3" />
      </g>
    </svg>
  );
}

const STEPS = [
  { icon: Users, title: 'Agrega a las personas', text: 'Escribe quién aporta y cuánto gana cada uno.' },
  { icon: Receipt, title: 'Revisa los gastos', text: 'Luz, agua, gas, internet y arriendo ya vienen cargados; ajusta los montos.' },
  { icon: PieChart, title: 'Mira el resultado', text: 'El reparto justo, los presupuestos y los gráficos se arman solos.' },
];

export default function Welcome({ onStart }) {
  const [open, setOpen] = useState(true);
  const [solo, setSolo] = useState(false);
  if (!open) return null;

  const start = () => {
    try {
      localStorage.setItem(WELCOME_KEY, '1');
    } catch {
      /* sin espacio: se mostrará de nuevo, no es grave */
    }
    setOpen(false);
    onStart?.({ solo });
  };

  return (
    <section className="card welcome" aria-labelledby="welcome-title">
      <div className="welcome-text">
        <h2 id="welcome-title">Bienvenido a Gastos del Hogar</h2>
        <p>
          Lleva el control de los gastos de tu casa y reparte cada cuenta según lo que aporta cada
          persona. Todo queda guardado en este equipo, sin cuentas ni servidores.
        </p>
        <ol className="welcome-steps">
          {STEPS.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <span className="welcome-step-icon" aria-hidden="true">
                <Icon size={18} />
              </span>
              <span>
                <strong>{title}.</strong> {text}
              </span>
            </li>
          ))}
        </ol>
        <label className="checkbox-row welcome-solo">
          <input type="checkbox" checked={solo} onChange={(e) => setSolo(e.target.checked)} />
          La usaré yo solo/a (vista simple)
        </label>
        <button type="button" id="welcome-start" className="btn btn-primary" onClick={start}>
          Empezar
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
      <Hero />
    </section>
  );
}
