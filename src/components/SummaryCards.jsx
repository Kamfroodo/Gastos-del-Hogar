import { CheckCircle2, Receipt, TrendingUp, Wallet } from 'lucide-react';
import { formatCLP } from '../utils/format';
import { getPaidPct } from '../utils/progress';
import AnimatedNumber from './AnimatedNumber';

export default function SummaryCards({ totals }) {
  const {
    totalIncome,
    totalExpenses,
    balance,
    paidExpenses,
    pendingExpenses,
    paidCount,
    pendingCount,
  } = totals;

  // Sin ingresos registrados el saldo negativo solo significa «falta cargarlos»: tono neutro.
  const noIncome = totalIncome <= 0 && totalExpenses > 0;
  const isPositive = balance >= 0;
  const tone = noIncome ? 'neutral' : isPositive ? 'positive' : 'negative';
  const totalCount = paidCount + pendingCount;
  const paidPct = getPaidPct(totals);

  return (
    <section className="summary-grid" aria-label="Indicadores del mes">
      <div className="kpi-card">
        <div className="kpi-header">
          <span>Ingresos del mes</span>
          <div className="kpi-icon kpi-icon--income" aria-hidden="true">
            <TrendingUp size={18} />
          </div>
        </div>
        <div className="kpi-value">
          <AnimatedNumber value={totalIncome} />
        </div>
        <div className="kpi-sub">Total aportado por las personas</div>
      </div>

      <div className="kpi-card">
        <div className="kpi-header">
          <span>Gastos del mes</span>
          <div className="kpi-icon kpi-icon--expense" aria-hidden="true">
            <Receipt size={18} />
          </div>
        </div>
        <div className="kpi-value">
          <AnimatedNumber value={totalExpenses} />
        </div>
        <div className="kpi-sub">
          {totalCount} {totalCount === 1 ? 'gasto registrado' : 'gastos registrados'}
        </div>
      </div>

      <div className={`kpi-card ${tone === 'neutral' ? '' : tone}`}>
        <div className="kpi-header">
          <span>Saldo disponible</span>
          <div
            className={`kpi-icon ${
              tone === 'neutral'
                ? 'kpi-icon--income'
                : isPositive
                  ? 'kpi-icon--positive'
                  : 'kpi-icon--negative'
            }`}
            aria-hidden="true"
          >
            <Wallet size={18} />
          </div>
        </div>
        <div
          className={`kpi-value ${tone === 'neutral' ? '' : isPositive ? 'text-green' : 'text-red'}`}
        >
          <AnimatedNumber value={balance} />
        </div>
        <div className="kpi-sub">
          {noIncome
            ? 'Agrega ingresos para ver tu saldo real'
            : isPositive
              ? 'Superávit del período'
              : 'Déficit del período'}
        </div>
      </div>

      <div className="kpi-card">
        <div className="kpi-header">
          <span>Pagados vs. Pendientes</span>
          <div className="kpi-icon kpi-icon--positive" aria-hidden="true">
            <CheckCircle2 size={18} />
          </div>
        </div>
        <div className="kpi-value kpi-value--compact">
          {formatCLP(paidExpenses)}{' '}
          <span className="kpi-pending">/ {formatCLP(pendingExpenses)} pend.</span>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-label="Porcentaje de gastos pagados"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={paidPct}
          aria-valuetext={`${paidPct}% pagado`}
        >
          <div className="progress-fill progress-fill--green" style={{ width: `${paidPct}%` }} />
        </div>
        <div className="kpi-sub">
          {paidCount} pagados · {pendingCount} pendientes ({paidPct}%)
        </div>
      </div>
    </section>
  );
}
