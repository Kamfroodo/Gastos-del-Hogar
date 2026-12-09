import { BarChart3, PieChart } from 'lucide-react';
import {
  CATEGORY_COLORS,
  MONTH_SHORT,
  formatCLP,
  getPeriodKey,
} from '../utils/format';
import { getPeriodTotals } from '../services/storage';
import EmptyIllustration from './EmptyIllustration';

export default function ChartsPanel({ year, expenses, periods, people }) {
  // 1. Datos por categoría del mes actual
  const categoryMap = {};
  expenses.forEach((e) => {
    const amt = Number(e.amount) || 0;
    if (amt <= 0) return;
    categoryMap[e.category] = (categoryMap[e.category] || 0) + amt;
  });

  const categoryEntries = Object.entries(categoryMap)
    .map(([name, value]) => ({
      name,
      value,
      color: CATEGORY_COLORS[name] || 'var(--cat-otros)',
    }))
    .sort((a, b) => b.value - a.value);

  const totalCat = categoryEntries.reduce((s, item) => s + item.value, 0);

  // Construir segmentos del gráfico de dona SVG
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const dashLengths = categoryEntries.map((item) =>
    totalCat > 0 ? (item.value / totalCat) * circumference : 0
  );

  const donutSegments = categoryEntries.map((item, idx) => {
    const dashLength = dashLengths[idx];
    const precedingLength = dashLengths.slice(0, idx).reduce((sum, len) => sum + len, 0);
    return {
      ...item,
      dashArray: `${dashLength} ${circumference - dashLength}`,
      dashOffset: -precedingLength,
      pct: totalCat > 0 ? Math.round((item.value / totalCat) * 100) : 0,
    };
  });

  // 2. Datos anuales (12 meses del año seleccionado)
  const monthlyData = MONTH_SHORT.map((label, idx) => {
    const m = idx + 1;
    const key = getPeriodKey(year, m);
    const pData = periods[key];
    if (!pData) {
      return { label, income: 0, expense: 0 };
    }
    const t = getPeriodTotals(pData, people);
    return { label, income: t.totalIncome, expense: t.totalExpenses };
  });

  const maxMonthlyVal = Math.max(
    1,
    ...monthlyData.map((d) => Math.max(d.income, d.expense))
  );

  const yearIncome = monthlyData.reduce((s, d) => s + d.income, 0);
  const yearExpense = monthlyData.reduce((s, d) => s + d.expense, 0);
  const donutDescription = donutSegments
    .map((s) => `${s.name}: ${formatCLP(s.value)} (${s.pct}%)`)
    .join('; ');

  return (
    <section className="charts-grid" aria-label="Gráficos financieros">
      {/* Gráfico de gastos por categoría */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <PieChart size={18} className="icon-accent" aria-hidden="true" />
              Gastos por categoría
            </h2>
            <p className="card-subtitle">Distribución del mes seleccionado</p>
          </div>
        </div>

        {totalCat === 0 ? (
          <div className="empty-state">
            <EmptyIllustration kind="chart" />
            <p>Ingresa montos en los gastos del mes para ver la distribución por categoría.</p>
          </div>
        ) : (
          <div className="donut-layout">
            <svg
              width="150"
              height="150"
              viewBox="0 0 150 150"
              role="img"
              aria-label={`Gastos por categoría. Total ${formatCLP(totalCat)}. ${donutDescription}`}
            >
              <circle
                cx="75"
                cy="75"
                r={radius}
                fill="none"
                className="chart-track"
                strokeWidth="22"
              />
              <g transform="rotate(-90 75 75)">
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.name}
                    cx="75"
                    cy="75"
                    r={radius}
                    fill="none"
                    style={{ stroke: seg.color }}
                    strokeWidth="22"
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                  >
                    <title>
                      {seg.name}: {formatCLP(seg.value)} ({seg.pct}%)
                    </title>
                  </circle>
                ))}
              </g>
              <text
                x="75"
                y="72"
                textAnchor="middle"
                fontSize="11"
                className="chart-text-muted"
                fontWeight="600"
              >
                Total
              </text>
              <text
                x="75"
                y="88"
                textAnchor="middle"
                fontSize="12.5"
                className="chart-text-main"
                fontWeight="700"
              >
                {formatCLP(totalCat)}
              </text>
            </svg>

            <div className="legend-list">
              {donutSegments.map((seg) => (
                <div key={seg.name} className="legend-item">
                  <div className="legend-label">
                    <span className="legend-dot" aria-hidden="true" style={{ background: seg.color }} />
                    <span>{seg.name}</span>
                  </div>
                  <div className="legend-value">
                    {formatCLP(seg.value)} <span className="legend-pct">({seg.pct}%)</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Gráfico anual Ingresos vs Gastos */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <BarChart3 size={18} className="icon-accent" aria-hidden="true" />
              Ingresos vs. Gastos ({year})
            </h2>
            <p className="card-subtitle">
              Comparativa mensual del año · escala hasta {formatCLP(maxMonthlyVal)}
            </p>
          </div>
          <div className="bar-legend">
            <span className="bar-legend-item">
              <span className="legend-dot dot-income" aria-hidden="true" />
              Ingresos (izquierda)
            </span>
            <span className="bar-legend-item">
              <span className="legend-dot dot-expense" aria-hidden="true" />
              Gastos (derecha)
            </span>
          </div>
        </div>

        <div className="bar-chart-scroll">
          <svg
            viewBox="0 0 600 185"
            className="bar-chart-svg"
            role="img"
            aria-label={`Ingresos versus gastos de ${year}. Total del año: ingresos ${formatCLP(yearIncome)}, gastos ${formatCLP(yearExpense)}. El detalle mensual está en la tabla de datos que sigue.`}
          >
            {/* Líneas guía horizontales */}
            {[0, 0.5, 1].map((ratio) => {
              const y = 148 - ratio * 124;
              return (
                <g key={ratio}>
                  <line
                    x1="10"
                    y1={y}
                    x2="590"
                    y2={y}
                    className="chart-grid"
                    strokeDasharray={ratio === 0 ? undefined : '4 4'}
                  />
                </g>
              );
            })}

            {monthlyData.map((d, idx) => {
              const groupX = 16 + idx * 48;
              const incomeH = (d.income / maxMonthlyVal) * 122;
              const expenseH = (d.expense / maxMonthlyVal) * 122;

              return (
                <g key={d.label}>
                  <rect
                    x={groupX}
                    y={148 - incomeH}
                    width="15"
                    height={Math.max(incomeH, d.income > 0 ? 3 : 0)}
                    rx="3"
                    className="bar-income"
                  >
                    <title>
                      {d.label} {year} - Ingresos: {formatCLP(d.income)}
                    </title>
                  </rect>
                  <rect
                    x={groupX + 18}
                    y={148 - expenseH}
                    width="15"
                    height={Math.max(expenseH, d.expense > 0 ? 3 : 0)}
                    rx="3"
                    className="bar-expense"
                  >
                    <title>
                      {d.label} {year} - Gastos: {formatCLP(d.expense)}
                    </title>
                  </rect>
                  <text
                    x={groupX + 16}
                    y="168"
                    textAnchor="middle"
                    fontSize="11"
                    className="chart-text-muted"
                    fontWeight="600"
                  >
                    {d.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <details className="data-table-details">
          <summary>Ver datos en tabla</summary>
          <div className="data-table-wrap">
            <table className="data-table">
              <caption className="sr-only">Ingresos y gastos por mes, {year}</caption>
              <thead>
                <tr>
                  <th scope="col">Mes</th>
                  <th scope="col">Ingresos</th>
                  <th scope="col">Gastos</th>
                  <th scope="col">Saldo</th>
                </tr>
              </thead>
              <tbody>
                {monthlyData.map((d) => (
                  <tr key={d.label}>
                    <th scope="row">{d.label}</th>
                    <td>{formatCLP(d.income)}</td>
                    <td>{formatCLP(d.expense)}</td>
                    <td>{formatCLP(d.income - d.expense)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Total</th>
                  <td>{formatCLP(yearIncome)}</td>
                  <td>{formatCLP(yearExpense)}</td>
                  <td>{formatCLP(yearIncome - yearExpense)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </details>
      </div>
    </section>
  );
}
