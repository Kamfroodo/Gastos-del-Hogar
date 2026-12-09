import { useEffect, useRef, useState } from 'react';
import { Check, Paperclip, Pencil, Plus, Receipt, Search, Trash2, X } from 'lucide-react';
import { formatCLP, formatShortDate } from '../utils/format';
import { SORT_OPTIONS, matchesQuery, sortExpenses } from '../utils/expenses';
import MoneyInput from './MoneyInput';
import CategoryIcon from './CategoryIcon';
import EmptyIllustration from './EmptyIllustration';

export default function ExpensesSection({
  expenses,
  people = [],
  onViewReceipt,
  onAddClick,
  onEditClick,
  onDeleteExpense,
  onTogglePaid,
  onInlineAmountChange,
}) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState('default');

  // 1) búsqueda → 2) filtro por estado (los contadores de los chips reflejan la búsqueda)
  // → 3) orden.
  const searched = expenses.filter((e) => matchesQuery(e, query));
  const filtered = searched.filter((e) => {
    if (filter === 'pending') return !e.paid;
    if (filter === 'paid') return e.paid;
    if (filter === 'fixed') return e.isFixed;
    return true;
  });
  const sorted = sortExpenses(filtered, sortMode);

  // Mientras se edita el monto o el check de pagado de una fila, el orden y el filtro se
  // "congelan": si la fila cambiara de lugar (o desapareciera) con cada tecla, el navegador
  // le quitaría el foco y no se podría terminar de escribir. Se reordena al salir de la fila.
  const [frozenIds, setFrozenIds] = useState(null);
  const pointerDown = useRef(false);
  const unfreezeOnRelease = useRef(false);

  useEffect(() => {
    // Con el puntero, el orden se libera cuando termina el clic (no al perder el foco), para
    // que la fila no se mueva bajo el puntero antes de soltar. El «click» llega antes que el
    // manejador del botón pulsado, así que la lista nueva ya usa el filtro/orden elegido.
    const release = () => {
      pointerDown.current = false;
      if (unfreezeOnRelease.current) {
        unfreezeOnRelease.current = false;
        setFrozenIds(null);
      }
    };
    const onDown = () => {
      pointerDown.current = true;
    };
    const onCancel = () => {
      // arrastre fuera de la página, etc.: no llegará «click»
      setTimeout(release, 300);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('click', release, true);
    window.addEventListener('pointercancel', onCancel, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('click', release, true);
      window.removeEventListener('pointercancel', onCancel, true);
    };
  }, []);

  // Cambiar búsqueda, filtro u orden siempre descongela la lista.
  const changeQuery = (value) => {
    setFrozenIds(null);
    setQuery(value);
  };
  const changeFilter = (value) => {
    setFrozenIds(null);
    setFilter(value);
  };
  const changeSort = (value) => {
    setFrozenIds(null);
    setSortMode(value);
  };

  const handleListFocus = (e) => {
    if (e.target.dataset.freezeOrder !== undefined && frozenIds === null) {
      setFrozenIds(sorted.map((x) => x.id));
    }
  };

  const handleListBlur = (e) => {
    if (e.target.dataset.freezeOrder === undefined) return;
    // Si el foco pasa a otro control "congelante" (p. ej. del monto al check), se mantiene.
    if (e.relatedTarget?.dataset?.freezeOrder !== undefined) return;
    if (pointerDown.current) unfreezeOnRelease.current = true;
    else setFrozenIds(null);
  };

  const byId = new Map(expenses.map((x) => [x.id, x]));
  const visible = frozenIds ? frozenIds.map((id) => byId.get(id)).filter(Boolean) : sorted;

  const hasActiveView = query.trim() !== '' || filter !== 'all';
  const clearView = () => {
    changeQuery('');
    changeFilter('all');
  };

  // Al eliminar, el botón enfocado desaparece. El foco pasa al "Eliminar" del gasto siguiente
  // tal como se ve en pantalla; si era el último, al anterior; si la lista queda vacía,
  // al botón "Agregar gasto".
  const focusAfterDelete = useRef(null);
  useEffect(() => {
    const id = focusAfterDelete.current;
    if (!id) return;
    focusAfterDelete.current = null;
    document.getElementById(id)?.focus();
  });

  const handleDelete = (expenseId) => {
    const index = visible.findIndex((e) => e.id === expenseId);
    const neighbor = visible[index + 1] ?? visible[index - 1];
    focusAfterDelete.current = neighbor ? `del-exp-${neighbor.id}` : 'add-expense-btn';
    onDeleteExpense(expenseId);
  };

  const countLabel =
    visible.length === expenses.length
      ? `Mostrando ${visible.length} ${visible.length === 1 ? 'gasto' : 'gastos'}`
      : `Mostrando ${visible.length} de ${expenses.length} gastos`;

  return (
    <section className="card" aria-label="Gastos del mes">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <Receipt size={18} className="icon-accent" aria-hidden="true" />
            Gastos del mes
          </h2>
          <p className="card-subtitle">
            Los gastos predeterminados se cargan solos cada mes; puedes editar su monto directo aquí
          </p>
        </div>

        <button id="add-expense-btn" type="button" className="btn btn-primary" onClick={onAddClick}>
          <Plus size={16} aria-hidden="true" />
          Agregar gasto
        </button>
      </div>

      <div className="expense-toolbar">
        <div className="search-field">
          <Search size={16} className="search-icon" aria-hidden="true" />
          <label htmlFor="expense-search" className="sr-only">
            Buscar gastos por nombre, categoría o monto
          </label>
          <input
            id="expense-search"
            type="search"
            className="input-field search-input"
            placeholder="Buscar por nombre, categoría o monto…"
            autoComplete="off"
            value={query}
            onChange={(e) => changeQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && query) {
                e.preventDefault();
                changeQuery('');
              }
            }}
          />
          {query && (
            <button
              type="button"
              className="btn-icon search-clear"
              onClick={() => {
                changeQuery('');
                document.getElementById('expense-search')?.focus();
              }}
              aria-label="Borrar búsqueda"
              title="Borrar búsqueda"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="sort-field">
          <label htmlFor="expense-sort" className="field-label">
            Ordenar por
          </label>
          <select
            id="expense-sort"
            className="input-field"
            value={sortMode}
            onChange={(e) => changeSort(e.target.value)}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="filter-bar" role="group" aria-label="Filtrar gastos">
        {[
          { key: 'all', label: `Todos (${searched.length})` },
          {
            key: 'pending',
            label: `Pendientes (${searched.filter((e) => !e.paid).length})`,
          },
          {
            key: 'paid',
            label: `Pagados (${searched.filter((e) => e.paid).length})`,
          },
          {
            key: 'fixed',
            label: `Fijos (${searched.filter((e) => e.isFixed).length})`,
          },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            className={`filter-chip ${filter === item.key ? 'active' : ''}`}
            aria-pressed={filter === item.key}
            onClick={() => changeFilter(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {countLabel}
      </p>

      {visible.length === 0 ? (
        expenses.length > 0 && hasActiveView ? (
          <div className="empty-state">
            <EmptyIllustration kind="search" />
            <p>
              Ningún gasto coincide
              {query.trim() ? (
                <>
                  {' '}
                  con <strong>«{query.trim()}»</strong>
                </>
              ) : null}
              {filter !== 'all' ? ' en este filtro' : ''}.
            </p>
            <button type="button" className="btn btn-secondary" onClick={clearView}>
              Limpiar búsqueda y filtros
            </button>
          </div>
        ) : (
          <div className="empty-state">
            <EmptyIllustration kind="expenses" />
            <p>
              No hay gastos en esta vista. Usa <strong>Agregar gasto</strong> para registrar uno
              nuevo.
            </p>
          </div>
        )
      ) : (
        // El foco/blur que burbujea desde los controles congela el orden (ver arriba).
        <div className="expense-list" onFocus={handleListFocus} onBlur={handleListBlur}>
          {visible.map((expense) => (
            <div
              key={expense.id}
              className={`expense-item ${expense.paid ? 'is-paid' : ''}`}
            >
              <div className="expense-left">
                <button
                  id={`paid-${expense.id}`}
                  type="button"
                  role="checkbox"
                  aria-checked={expense.paid}
                  data-freeze-order=""
                  className={`paid-toggle ${expense.paid ? 'checked' : ''}`}
                  onClick={() => onTogglePaid(expense.id)}
                  title={expense.paid ? 'Marcar como pendiente' : 'Marcar como pagado'}
                  aria-label={`Pagado: ${expense.name}`}
                >
                  {expense.paid && <Check size={14} strokeWidth={3} aria-hidden="true" />}
                </button>

                <div className="expense-info">
                  <div className="expense-name">
                    <span>{expense.name}</span>
                    {expense.isFixed && <span className="badge badge-fixed">Fijo</span>}
                    <span className={`badge ${expense.paid ? 'badge-paid' : 'badge-pending'}`}>
                      {expense.paid ? 'Pagado' : 'Pendiente'}
                    </span>
                  </div>
                  <div className="expense-meta">
                    <span className="badge badge-category">
                      <CategoryIcon category={expense.category} size={13} />
                      {expense.category}
                    </span>
                    {expense.date && <span>· {formatShortDate(expense.date)}</span>}
                    {expense.dueDay && <span>· Vence el {expense.dueDay}</span>}
                    {people.find((p) => p.id === expense.paidBy) && (
                      <span>· Pagó {people.find((p) => p.id === expense.paidBy).name}</span>
                    )}
                    {people.length >= 2 && expense.split === 'equal' && <span>· Mitad y mitad</span>}
                    {people.length >= 2 && expense.split === 'custom' && <span>· Reparto personalizado</span>}
                  </div>
                </div>
              </div>

              <div className="expense-right">
                <MoneyInput
                  className="inline-amount-input"
                  data-freeze-order=""
                  aria-label={`Monto de ${expense.name} en pesos`}
                  value={expense.amount}
                  placeholder="$0"
                  onChange={(amount) => onInlineAmountChange(expense.id, amount)}
                  title={`Monto actual: ${formatCLP(expense.amount)}`}
                />

                {onViewReceipt && expense.receiptPath && (
                  // Un <a role="button">: un <button> quedaría desactivado en modo «solo ver»
                  // (el <fieldset disabled>), y quien solo mira también debe poder abrir la boleta.
                  <a
                    href="#boleta"
                    role="button"
                    className="btn-icon"
                    title="Ver boleta"
                    aria-label={`Ver boleta de ${expense.name}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onViewReceipt(expense);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === ' ') {
                        e.preventDefault();
                        onViewReceipt(expense);
                      }
                    }}
                  >
                    <Paperclip size={15} aria-hidden="true" />
                  </a>
                )}

                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => onEditClick(expense)}
                  title="Editar gasto"
                  aria-label={`Editar ${expense.name}`}
                >
                  <Pencil size={15} aria-hidden="true" />
                </button>

                <button
                  id={`del-exp-${expense.id}`}
                  type="button"
                  className="btn-icon danger"
                  onClick={() => handleDelete(expense.id)}
                  title="Eliminar gasto"
                  aria-label={`Eliminar ${expense.name}`}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
