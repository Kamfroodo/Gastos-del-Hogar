import { AlertTriangle, CircleCheck, PartyPopper, PiggyBank, Target, TrendingDown } from 'lucide-react';
import { EXPENSE_CATEGORIES } from '../utils/format';
import { getBudgetRows } from '../utils/budgets';
import { getProgressMessages } from '../utils/progress';

const ICONS = {
  down: TrendingDown,
  alert: AlertTriangle,
  party: PartyPopper,
  check: CircleCheck,
  target: Target,
  piggy: PiggyBank,
};

/**
 * Mensajes breves sobre cómo va el mes. No es una región «en vivo»: cambia con cada tecla al
 * editar montos y anunciarlo cada vez sería ruido; el lector lo encuentra como una lista más.
 */
export default function ProgressMessages({ totals, expenses, budgets, goal = 0 }) {
  const rows = getBudgetRows(EXPENSE_CATEGORIES, expenses, budgets);
  const messages = getProgressMessages(totals, rows, goal);
  if (messages.length === 0) return null;

  return (
    <section className="progress-messages" aria-label="Cómo va el mes">
      <ul>
        {messages.map((m) => {
          const Icon = ICONS[m.icon] || CircleCheck;
          return (
            <li key={m.id} className={`progress-msg progress-msg--${m.tone}`}>
              <Icon size={16} aria-hidden="true" />
              <span>{m.text}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
