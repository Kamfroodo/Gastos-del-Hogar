import { MessageCircle } from 'lucide-react';
import { EXPENSE_CATEGORIES } from '../utils/format';
import { buildMonthSummary, whatsappUrl } from '../utils/report';

/** Abre WhatsApp con el resumen del mes listo para enviar (sin servidor ni cuentas). */
export default function ShareSummary({ year, month, totals, expenses, periods, budgets }) {
  if (!(totals.totalExpenses > 0)) return null;
  const text = buildMonthSummary({
    year,
    month,
    totals,
    expenses,
    periods,
    budgets,
    categories: EXPENSE_CATEGORIES,
  });
  return (
    <div className="share-row">
      <a className="btn btn-secondary" href={whatsappUrl(text)} target="_blank" rel="noopener noreferrer">
        <MessageCircle size={16} aria-hidden="true" />
        Compartir resumen por WhatsApp
        <span className="sr-only"> (se abre en una pestaña nueva)</span>
      </a>
    </div>
  );
}
