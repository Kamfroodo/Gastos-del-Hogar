import { Scale } from 'lucide-react';
import { formatCLP } from '../utils/format';

/** «¿Quién pagó qué?»: balance del mes entre las personas, con los gastos que indican quién pagó. */
export default function BalanceCard({ balance }) {
  const { rows, transfers, trackedCount } = balance;

  return (
    <div className="balance-card" role="group" aria-label="Balance entre personas">
      <h3 className="balance-title">
        <Scale size={16} aria-hidden="true" />
        Balance entre personas
      </h3>
      {trackedCount === 0 ? (
        <p className="split-hint">
          Indica <strong>quién pagó</strong> en cada gasto y aquí verás quién le debe a quién.
        </p>
      ) : (
        <>
          <ul className="balance-rows">
            {rows.map((r) => (
              <li key={r.id}>
                <span>{r.name}</span>
                <span>
                  puso {formatCLP(r.paid)} · le correspondía {formatCLP(r.owed)}
                </span>
              </li>
            ))}
          </ul>
          {transfers.length === 0 ? (
            <p className="balance-result balance-result--even">Están a mano: nadie le debe a nadie.</p>
          ) : (
            transfers.map((t) => (
              <p key={`${t.from}-${t.to}`} className="balance-result">
                <strong>{t.from}</strong> le debe <strong>{formatCLP(t.amount)}</strong> a{' '}
                <strong>{t.to}</strong>
              </p>
            ))
          )}
        </>
      )}
    </div>
  );
}
