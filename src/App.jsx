import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LogIn, Users, WifiOff, X } from 'lucide-react';
import Header from './components/Header';
import ConfirmDialog from './components/ConfirmDialog';
import SummaryCards from './components/SummaryCards';
import BudgetsSection from './components/BudgetsSection';
import ExpensesSection from './components/ExpensesSection';
import ProgressMessages from './components/ProgressMessages';
import DueAlerts from './components/DueAlerts';
import ShareSummary from './components/ShareSummary';
import DebtsSection from './components/DebtsSection';
import DebtModal from './components/DebtModal';
import CalendarSection from './components/CalendarSection';
import { getBalance, getPersonShares } from './utils/split';
import { debtsToDueItems, payInstallment, undoPayment } from './utils/debts';
import Welcome, { shouldShowWelcome } from './components/Welcome';
import { mergeLocalData } from './utils/mergeData';
import HouseholdModal from './components/HouseholdModal';
import HomeOverview from './components/HomeOverview';
import TabBar, { getTabs } from './components/TabBar';
import ReceiptModal from './components/ReceiptModal';
import IncomeCard from './components/IncomeCard';
import { SAVINGS_GOAL_KEY } from './utils/budgets';
import { receiptUrl, uploadReceipt } from './services/cloud';
import SyncStatus from './components/SyncStatus';
import useCloudSync from './hooks/useCloudSync';
import useReceiptCleanup from './hooks/useReceiptCleanup';
import ExpenseModal from './components/ExpenseModal';
import PeopleSection from './components/PeopleSection';
import useOnlineStatus from './hooks/useOnlineStatus';
import useTheme from './hooks/useTheme';
import {
  copyContributionsFromPrevMonth,
  copyFixedExpensesFromPrevMonth,
  createExpensesForPeriod,
  createEmptyState,
  createId,
  exportDataAsJson,
  getPeriodTotals,
  importDataFromJson,
  loadAppData,
  saveAppData,
} from './services/storage';
import { MONTH_NAMES, getPeriodKey } from './utils/format';
import { fileToAvatar } from './utils/avatar';

const ChartsPanel = lazy(() => import('./components/ChartsPanel'));

export default function App({ cloud = null, onRequestLogin }) {
  const now = new Date();
  const { theme, toggleTheme } = useTheme();
  const online = useOnlineStatus();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const [appData, setAppData] = useState(() => (cloud ? createEmptyState() : loadAppData()));
  const [householdOpen, setHouseholdOpen] = useState(false);
  const [tab, setTab] = useState('inicio');
  const [viewingReceipt, setViewingReceipt] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [toast, setToast] = useState(null);
  const [pendingPersonDelete, setPendingPersonDelete] = useState(null);
  const [pendingImport, setPendingImport] = useState(null);
  const [pendingReset, setPendingReset] = useState(false);
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState(null);
  const [showWelcome, setShowWelcome] = useState(() => {
    if (cloud) return false;
    const d = loadAppData();
    return shouldShowWelcome(d.people.length > 0 || Object.keys(d.periods).length > 0);
  });
  const saveFailedRef = useRef(false);

  // Cuando una acción hace desaparecer el elemento enfocado (eliminar, deshacer), el navegador
  // deja el foco en <body> y un usuario de teclado o lector de pantalla pierde su lugar.
  // Antes de la acción se anota el id que debe recibir el foco; este efecto lo aplica
  // en cuanto el cambio ya está pintado.
  const focusIdRef = useRef(null);
  useEffect(() => {
    const id = focusIdRef.current;
    if (!id) return;
    focusIdRef.current = null;
    document.getElementById(id)?.focus();
  });

  const showToast = useCallback((type, text, action = null) => {
    setToast({ type, text, action });
  }, [setToast]);

  // Guardar en localStorage cada vez que cambie el estado.
  // Si falla, se avisa una vez (y de nuevo solo tras recuperarse y volver a fallar).
  useEffect(() => {
    if (cloud) return; // en la nube guarda useCloudSync
    const ok = saveAppData(appData);
    if (!ok && !saveFailedRef.current) {
      showToast(
        'error',
        'No se pudo guardar en este navegador (almacenamiento lleno o bloqueado). Exporta un respaldo ahora para no perder tus datos.'
      );
    }
    saveFailedRef.current = !ok;
  }, [appData, showToast, cloud]);

  const { status: syncStatus } = useCloudSync({ cloud, appData, setAppData, showToast });
  useReceiptCleanup({ cloud, syncStatus, periods: appData.periods });
  const role = cloud?.role || 'admin';
  const readOnly = role === 'viewer';

  // Vista simple (una sola persona): en la nube la decide el tipo de hogar; sin cuenta, una preferencia.
  const [localSimple, setLocalSimple] = useState(() => {
    try {
      return localStorage.getItem('gastos_hogar_view') === 'simple';
    } catch {
      return false;
    }
  });
  const simple = cloud ? cloud.mode === 'solo' : localSimple;
  const showSimple = simple && appData.people.length <= 1;

  const chooseSimple = (value) => {
    setLocalSimple(value);
    try {
      localStorage.setItem('gastos_hogar_view', value ? 'simple' : 'full');
    } catch {
      /* sin espacio: vale solo en esta sesión */
    }
    if (value) {
      setAppData((prev) =>
        prev.people.length ? prev : { ...prev, people: [{ id: createId('per'), name: 'Yo' }] }
      );
    }
  };

  // En la vista simple siempre hay una persona (la del usuario), aunque no la haya creado a mano.
  const needsPerson =
    simple && !readOnly && appData.people.length === 0 && (!cloud || syncStatus === 'synced');
  useEffect(() => {
    if (!needsPerson) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAppData((prev) =>
      prev.people.length ? prev : { ...prev, people: [{ id: createId('per'), name: 'Yo' }] }
    );
  }, [needsPerson]);

  // Los errores se quedan hasta cerrarlos; "Deshacer" dura más que un aviso normal.
  // El temporizador se pausa mientras el usuario tiene el cursor o el foco sobre el aviso.
  // Se guarda QUÉ aviso está en pausa (no un booleano): al cambiar de aviso la pausa
  // deja de aplicar sola, sin necesidad de un efecto que la reinicie.
  const [pausedToast, setPausedToast] = useState(null);
  const toastPaused = toast !== null && pausedToast === toast;
  useEffect(() => {
    if (!toast || toast.type === 'error' || toastPaused) return undefined;
    const timer = setTimeout(() => setToast(null), toast.action ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [toast, toastPaused]);

  const periodKey = getPeriodKey(year, month);

  // Un mes que nunca se ha tocado se muestra con los gastos predeterminados, pero NO se
  // guarda hasta que el usuario lo modifica. Así navegar entre meses no llena el
  // almacenamiento de períodos vacíos. Los ids son estables mientras no cambie el mes.
  const virtualPeriod = useMemo(
    () => ({ expenses: createExpensesForPeriod(appData.periods, year, month), contributions: {} }),
    [appData.periods, year, month]
  );
  const currentPeriod = appData.periods[periodKey] || virtualPeriod;

  const totals = useMemo(
    () => getPeriodTotals(currentPeriod, appData.people),
    [currentPeriod, appData.people]
  );

  const shares = useMemo(
    () => getPersonShares(currentPeriod.expenses, appData.people, currentPeriod.contributions),
    [currentPeriod, appData.people]
  );
  const balance = useMemo(
    () => getBalance(currentPeriod.expenses, appData.people, currentPeriod.contributions),
    [currentPeriod, appData.people]
  );

  // --- Navegación entre meses ---
  const shiftMonth = (delta) => {
    const index = year * 12 + (month - 1) + delta;
    setYear(Math.floor(index / 12));
    setMonth((index % 12) + 1);
  };

  const goToCurrentMonth = () => {
    setYear(now.getFullYear());
    setMonth(now.getMonth() + 1);
  };

  const isCurrentPeriod = year === now.getFullYear() && month === now.getMonth() + 1;

  // --- Acciones de gastos ---
  const updateCurrentPeriod = (updater) => {
    setAppData((prev) => {
      const period = prev.periods[periodKey] || virtualPeriod;
      return {
        ...prev,
        periods: {
          ...prev.periods,
          [periodKey]: updater(period),
        },
      };
    });
  };

  const handleSaveExpense = (expensePayload) => {
    updateCurrentPeriod((period) => {
      if (expensePayload.id) {
        return {
          ...period,
          expenses: period.expenses.map((e) =>
            e.id === expensePayload.id ? expensePayload : e
          ),
        };
      }
      return {
        ...period,
        expenses: [...period.expenses, { ...expensePayload, id: createId('exp') }],
      };
    });
    setModalOpen(false);
    setEditingExpense(null);
  };

  const handleDeleteExpense = (expenseId) => {
    const index = currentPeriod.expenses.findIndex((e) => e.id === expenseId);
    if (index === -1) return;
    const removed = currentPeriod.expenses[index];
    const targetKey = periodKey;

    updateCurrentPeriod((period) => ({
      ...period,
      expenses: period.expenses.filter((e) => e.id !== expenseId),
    }));

    showToast('info', `Se eliminó "${removed.name}".`, {
      label: 'Deshacer',
      onClick: () => {
        // El botón "Deshacer" desaparece con el aviso: el foco vuelve al gasto restaurado.
        focusIdRef.current = `paid-${removed.id}`;
        setAppData((prev) => {
          const period = prev.periods[targetKey];
          if (!period || period.expenses.some((e) => e.id === removed.id)) return prev;
          const expenses = [...period.expenses];
          expenses.splice(Math.min(index, expenses.length), 0, removed);
          return { ...prev, periods: { ...prev.periods, [targetKey]: { ...period, expenses } } };
        });
        setToast(null);
      },
    });
  };

  // --- Cuentas por pagar ---
  const debts = appData.debts || [];

  const handleSaveDebt = (payload) => {
    setAppData((prev) => {
      const list = prev.debts || [];
      const next = payload.id
        ? list.map((d) => (d.id === payload.id ? payload : d))
        : [...list, { ...payload, id: createId('debt') }];
      return { ...prev, debts: next };
    });
    setDebtModalOpen(false);
    setEditingDebt(null);
  };

  const updateDebt = (debtId, fn) =>
    setAppData((prev) => ({
      ...prev,
      debts: (prev.debts || []).map((d) => (d.id === debtId ? fn(d) : d)),
    }));

  const handleDeleteDebt = (debtId) => {
    const index = debts.findIndex((d) => d.id === debtId);
    const removed = debts[index];
    if (!removed) return;
    focusIdRef.current = 'add-debt-btn';
    setAppData((prev) => ({ ...prev, debts: (prev.debts || []).filter((d) => d.id !== debtId) }));
    showToast('info', `Se eliminó "${removed.name}".`, {
      label: 'Deshacer',
      onClick: () => {
        setAppData((prev) => {
          const list = prev.debts || [];
          if (list.some((d) => d.id === removed.id)) return prev;
          const next = [...list];
          next.splice(Math.min(index, next.length), 0, removed);
          return { ...prev, debts: next };
        });
        setToast(null);
      },
    });
  };

  const handleTogglePaid = (expenseId) => {
    updateCurrentPeriod((period) => ({
      ...period,
      expenses: period.expenses.map((e) =>
        e.id === expenseId ? { ...e, paid: !e.paid } : e
      ),
    }));
  };

  const handleInlineAmountChange = (expenseId, newAmount) => {
    updateCurrentPeriod((period) => ({
      ...period,
      expenses: period.expenses.map((e) =>
        e.id === expenseId ? { ...e, amount: newAmount } : e
      ),
    }));
  };

  const handleChangeBudget = (category, amount) => {
    setAppData((prev) => {
      const budgets = { ...(prev.budgets || {}) };
      if (amount > 0) budgets[category] = amount;
      else delete budgets[category];
      return { ...prev, budgets };
    });
  };

  // --- Acciones de personas y aportes ---
  const handleAddPerson = (name) => {
    const newPerson = { id: createId('per'), name };
    setAppData((prev) => ({
      ...prev,
      people: [...prev.people, newPerson],
    }));
  };

  const handleRenamePerson = (personId, name) => {
    setAppData((prev) => ({
      ...prev,
      people: prev.people.map((p) => (p.id === personId ? { ...p, name } : p)),
    }));
  };

  const handleSetAvatar = async (personId, file) => {
    try {
      const avatar = file ? await fileToAvatar(file) : null;
      setAppData((prev) => ({
        ...prev,
        people: prev.people.map((p) => {
          if (p.id !== personId) return p;
          const { avatar: _old, ...rest } = p;
          return avatar ? { ...rest, avatar } : rest;
        }),
      }));
      showToast('success', avatar ? 'Foto actualizada.' : 'Foto quitada.');
    } catch (err) {
      showToast('error', err.message || 'No se pudo usar esa foto.');
    }
  };

  const handleRequestDeletePerson = (personId) => {
    const person = appData.people.find((p) => p.id === personId);
    if (!person) return;
    const monthsWithData = Object.values(appData.periods).filter(
      (p) => p?.contributions?.[personId]
    ).length;
    setPendingPersonDelete({ person, monthsWithData });
  };

  const confirmDeletePerson = () => {
    if (!pendingPersonDelete) return;
    const { person } = pendingPersonDelete;
    const index = appData.people.findIndex((p) => p.id === person.id);
    const removedContribs = {};

    // Foco tras eliminar: la persona siguiente; si era la última, la anterior;
    // si no queda nadie, el campo para agregar una nueva.
    const neighbor = appData.people[index + 1] ?? appData.people[index - 1];
    focusIdRef.current = neighbor ? `del-person-${neighbor.id}` : 'new-person-input';

    Object.entries(appData.periods).forEach(([k, period]) => {
      if (period?.contributions?.[person.id]) {
        removedContribs[k] = period.contributions[person.id];
      }
    });

    setAppData((prev) => {
      const nextPeriods = { ...prev.periods };
      Object.keys(removedContribs).forEach((k) => {
        const rest = { ...nextPeriods[k].contributions };
        delete rest[person.id];
        nextPeriods[k] = { ...nextPeriods[k], contributions: rest };
      });
      return {
        ...prev,
        people: prev.people.filter((p) => p.id !== person.id),
        periods: nextPeriods,
      };
    });
    setPendingPersonDelete(null);

    showToast('info', `Se eliminó a ${person.name}.`, {
      label: 'Deshacer',
      onClick: () => {
        focusIdRef.current = `edit-person-${person.id}`;
        setAppData((prev) => {
          if (prev.people.some((p) => p.id === person.id)) return prev;
          const people = [...prev.people];
          people.splice(Math.min(index, people.length), 0, person);
          const periods = { ...prev.periods };
          Object.entries(removedContribs).forEach(([k, contrib]) => {
            if (periods[k]) {
              periods[k] = {
                ...periods[k],
                contributions: { ...periods[k].contributions, [person.id]: contrib },
              };
            }
          });
          return { ...prev, people, periods };
        });
        setToast(null);
      },
    });
  };

  const handleUpdateContribution = (personId, field, value) => {
    updateCurrentPeriod((period) => {
      const prevContrib = period.contributions[personId] || { salary: 0, other: 0 };
      return {
        ...period,
        contributions: {
          ...period.contributions,
          [personId]: {
            ...prevContrib,
            [field]: value,
          },
        },
      };
    });
  };

  // --- Copiar gastos fijos del mes anterior ---
  const handleCopyPrevFixed = () => {
    const result = copyFixedExpensesFromPrevMonth(appData, year, month);
    if (result.copiedCount > 0) {
      setAppData(result.nextState);
      showToast(
        'success',
        `Se copiaron ${result.copiedCount} gastos fijos del mes anterior a ${MONTH_NAMES[month - 1]} ${year}.`
      );
    } else if (result.reason === 'no_prev_data') {
      showToast('info', 'No hay registros en el mes anterior para copiar.');
    } else if (result.reason === 'no_fixed_expenses') {
      showToast('info', 'El mes anterior no tiene gastos fijos con monto mayor a $0.');
    } else {
      showToast('info', 'Los gastos fijos de este mes ya tienen montos asignados.');
    }
  };

  // --- Copiar aportes (sueldos) del mes anterior ---
  const handleCopyPrevContributions = () => {
    const result = copyContributionsFromPrevMonth(appData, year, month);
    if (result.copiedCount > 0) {
      setAppData(result.nextState);
      showToast(
        'success',
        `Se copiaron los aportes de ${result.copiedCount} ${
          result.copiedCount === 1 ? 'persona' : 'personas'
        } desde el mes anterior. Revisa que los montos sigan vigentes.`
      );
    } else if (result.reason === 'no_prev_data') {
      showToast('info', 'No hay registros en el mes anterior para copiar.');
    } else if (result.reason === 'no_prev_income') {
      showToast('info', 'El mes anterior no tiene sueldos ni ingresos registrados.');
    } else {
      showToast('info', 'Todos ya tienen ingresos registrados este mes; no se cambió nada.');
    }
  };

  // --- Exportar / Importar JSON ---
  const handleExportJson = () => {
    exportDataAsJson(appData);
    showToast('success', 'Respaldo JSON exportado correctamente.');
  };

  // 1) Se valida el archivo; 2) el usuario confirma; 3) recién ahí se reemplazan los datos.
  const handleImportJson = async (file) => {
    try {
      const imported = await importDataFromJson(file);
      setPendingImport({ data: imported, fileName: file.name });
    } catch (err) {
      showToast('error', err.message || 'No se pudo importar el archivo JSON.');
    }
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    setAppData(pendingImport.data);
    setPendingImport(null);
    showToast('success', 'Datos importados correctamente.');
  };

  // «Empezar de cero»: antes de borrar se descarga un respaldo, y queda un «Deshacer» unos segundos.
  const confirmReset = () => {
    const previous = appData;
    exportDataAsJson(previous);
    setAppData(createEmptyState());
    setPendingReset(false);
    setTab('inicio');
    showToast('info', 'Se borraron todos los datos. Se descargó una copia de respaldo.', {
      label: 'Deshacer',
      onClick: () => {
        setAppData(previous);
        showToast('success', 'Datos restaurados.');
      },
    });
  };

  const resetSummary = pendingReset
    ? {
        people: appData.people.length,
        expenses: Object.values(appData.periods).reduce((n, p) => n + p.expenses.length, 0),
        debts: appData.debts.length,
      }
    : null;

  const importSummary = pendingImport
    ? {
        people: pendingImport.data.people.length,
        months: Object.keys(pendingImport.data.periods).length,
      }
    : null;

  const tabs = getTabs(simple);
  // Al cambiar de vista (simple/completa) la pestaña activa puede dejar de existir.
  const activeTab = tabs.some((t) => t.id === tab)
    ? tab
    : tab === 'personas' || tab === 'ingresos'
      ? tabs[2].id
      : 'inicio';

  if (cloud && syncStatus === 'loading') {
    return (
      <div className="app-container auth-screen">
        <p role="status" className="auth-loading">
          Cargando tu hogar…
        </p>
      </div>
    );
  }

  return (
    <div className="app-container">
      <a href="#contenido" className="skip-link">
        Saltar al contenido
      </a>
      <Header
        year={year}
        month={month}
        onChangeYear={setYear}
        onChangeMonth={setMonth}
        onShiftMonth={shiftMonth}
        onGoToday={goToCurrentMonth}
        isCurrentPeriod={isCurrentPeriod}
        onCopyPrevFixed={handleCopyPrevFixed}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onReset={role === 'viewer' || (cloud && role !== 'admin') ? undefined : () => setPendingReset(true)}
        theme={theme}
        onToggleTheme={toggleTheme}
        accountSlot={
          cloud ? (
            <>
              <SyncStatus status={syncStatus} />
              <button type="button" className="btn btn-secondary" onClick={() => setHouseholdOpen(true)}>
                <Users size={15} aria-hidden="true" />
                {cloud.name}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                aria-pressed={localSimple}
                onClick={() => chooseSimple(!localSimple)}
              >
                Vista simple
              </button>
              <button type="button" className="btn btn-secondary" onClick={onRequestLogin}>
              <LogIn size={15} aria-hidden="true" />
              Iniciar sesión
              </button>
            </>
          )
        }
      />

      {!online && (
        <p className="offline-banner" role="status">
          <WifiOff size={16} aria-hidden="true" />
          <span>Sin conexión: todo sigue funcionando y tus datos se guardan en este dispositivo.</span>
        </p>
      )}

      {toast && (
        <div
          className={`toast-banner ${toast.type}`}
          role={toast.type === 'error' ? 'alert' : 'status'}
          onMouseEnter={() => setPausedToast(toast)}
          onMouseLeave={() => setPausedToast(null)}
          onFocus={() => setPausedToast(toast)}
          onBlur={() => setPausedToast(null)}
        >
          <span>{toast.text}</span>
          <div className="toast-actions">
            {toast.action && (
              <button type="button" className="toast-action" onClick={toast.action.onClick}>
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              className="btn-icon"
              onClick={() => setToast(null)}
              aria-label="Cerrar notificación"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      <TabBar tabs={tabs} active={activeTab} onChange={setTab} />

      <main id="contenido" tabIndex={-1} style={{ outline: 'none' }} data-role={cloud ? role : undefined}>
      {readOnly && (
        <p className="offline-banner" role="status">
          Estás en modo solo lectura: puedes ver todo, pero no cambiar nada.
        </p>
      )}
      <fieldset disabled={readOnly} className="readonly-fieldset">
      {showWelcome && (
        <Welcome
          onStart={({ solo } = {}) => {
            setShowWelcome(false);
            if (solo) chooseSimple(true);
            focusIdRef.current = solo ? 'simple-salary' : 'new-person-input';
            setTab(solo ? 'ingresos' : 'personas');
          }}
        />
      )}
      <div hidden={activeTab !== 'inicio'} className="tab-panel">
      <SummaryCards totals={totals} />

      <DueAlerts
        expenses={[...currentPeriod.expenses, ...debtsToDueItems(debts, periodKey)]}
        active={isCurrentPeriod}
      />

      <ProgressMessages
        goal={appData.budgets?.[SAVINGS_GOAL_KEY] || 0}
        totals={totals}
        expenses={currentPeriod.expenses}
        budgets={appData.budgets}
      />

      <ShareSummary
        year={year}
        month={month}
        totals={totals}
        expenses={currentPeriod.expenses}
        periods={appData.periods}
        budgets={appData.budgets}
      />

      <HomeOverview
        expenses={currentPeriod.expenses}
        onAdd={() => {
          setEditingExpense(null);
          setModalOpen(true);
        }}
        onGoToExpenses={() => setTab('gastos')}
      />
      </div>

      <div hidden={activeTab !== 'gastos'} className="tab-panel">
        <ExpensesSection
          expenses={currentPeriod.expenses}
          people={showSimple ? [] : appData.people}
          onViewReceipt={cloud ? setViewingReceipt : undefined}
          onAddClick={() => {
            setEditingExpense(null);
            setModalOpen(true);
          }}
          onEditClick={(exp) => {
            setEditingExpense(exp);
            setModalOpen(true);
          }}
          onDeleteExpense={handleDeleteExpense}
          onTogglePaid={handleTogglePaid}
          onInlineAmountChange={handleInlineAmountChange}
        />
      </div>

      <div hidden={activeTab !== (simple ? 'ingresos' : 'personas')} className="tab-panel">
        {showSimple ? (
          <IncomeCard
            person={appData.people[0]}
            contribution={appData.people[0] ? currentPeriod.contributions[appData.people[0].id] : null}
            balance={totals.balance}
            goal={appData.budgets?.[SAVINGS_GOAL_KEY] || 0}
            onUpdateContribution={handleUpdateContribution}
            onChangeGoal={(amount) => handleChangeBudget(SAVINGS_GOAL_KEY, amount)}
            onCopyPrev={handleCopyPrevContributions}
          />
        ) : (
          <PeopleSection
            people={appData.people}
            contributions={currentPeriod.contributions}
            totalIncome={totals.totalIncome}
            expenseTotals={{ total: totals.totalExpenses, pending: totals.pendingExpenses }}
            shares={shares}
            balance={balance}
            onCopyPrevContributions={handleCopyPrevContributions}
            onAddPerson={handleAddPerson}
            onRenamePerson={handleRenamePerson}
            onSetAvatar={handleSetAvatar}
            onDeletePerson={handleRequestDeletePerson}
            onUpdateContribution={handleUpdateContribution}
          />
        )}
      </div>

      {!simple && (
        <div hidden={activeTab !== 'cuentas'} className="tab-panel">
          <div className="main-grid">
          <DebtsSection
            debts={debts}
            periodKey={periodKey}
            onAddClick={() => {
              setEditingDebt(null);
              setDebtModalOpen(true);
            }}
            onEditClick={(d) => {
              setEditingDebt(d);
              setDebtModalOpen(true);
            }}
            onDeleteDebt={handleDeleteDebt}
            onPay={(id) => updateDebt(id, (d) => payInstallment(d, periodKey))}
            onUndoPay={(id) => updateDebt(id, (d) => undoPayment(d, periodKey))}
          />
          <CalendarSection
            items={[...currentPeriod.expenses, ...debtsToDueItems(debts, periodKey)]}
            year={year}
            month={month}
            todayDay={isCurrentPeriod ? now.getDate() : null}
          />
        </div>
        </div>
      )}

      <div hidden={activeTab !== 'analisis'} className="tab-panel">
      <BudgetsSection
        expenses={currentPeriod.expenses}
        budgets={appData.budgets}
        onChangeBudget={handleChangeBudget}
      />
      <Suspense fallback={<p className="split-hint" role="status">Cargando gráficos…</p>}>
        <ChartsPanel
          year={year}
          expenses={currentPeriod.expenses}
          periods={appData.periods}
          people={appData.people}
        />
      </Suspense>
      </div>

      </fieldset>
      </main>

      {viewingReceipt && (
        <ReceiptModal expense={viewingReceipt} getUrl={receiptUrl} onClose={() => setViewingReceipt(null)} />
      )}

      {cloud && householdOpen && (
        <HouseholdModal
          cloud={cloud}
          onClose={() => setHouseholdOpen(false)}
          onImportLocal={() => {
            const { data, added } = mergeLocalData(appData, loadAppData(), cloud.householdId);
            setAppData(data);
            return added;
          }}
        />
      )}

      <DebtModal
        isOpen={debtModalOpen}
        initialDebt={editingDebt}
        onClose={() => {
          setDebtModalOpen(false);
          setEditingDebt(null);
        }}
        onSave={handleSaveDebt}
      />

      <ExpenseModal
        isOpen={modalOpen}
        initialExpense={editingExpense}
        people={showSimple ? [] : appData.people}
        receipts={cloud && !readOnly ? { upload: (blob) => uploadReceipt(cloud.householdId, blob) } : null}
        localMode={!cloud}
        year={year}
        month={month}
        onClose={() => {
          setModalOpen(false);
          setEditingExpense(null);
        }}
        onSave={handleSaveExpense}
      />

      {pendingPersonDelete && (
        <ConfirmDialog
          title={`¿Eliminar a ${pendingPersonDelete.person.name}?`}
          confirmLabel="Eliminar"
          danger
          onConfirm={confirmDeletePerson}
          onCancel={() => setPendingPersonDelete(null)}
        >
          <p>
            Se quitarán sus sueldos e ingresos de{' '}
            <strong>
              {pendingPersonDelete.monthsWithData}{' '}
              {pendingPersonDelete.monthsWithData === 1 ? 'mes' : 'meses'}
            </strong>
            , y cambiarán los totales y gráficos históricos.
          </p>
          <p>Podrás deshacerlo durante unos segundos.</p>
        </ConfirmDialog>
      )}

      {pendingReset && (
        <ConfirmDialog
          title="¿Empezar de cero?"
          confirmLabel="Sí, borrar todo"
          danger
          onConfirm={confirmReset}
          onCancel={() => setPendingReset(false)}
        >
          <p>
            Se borrarán {resetSummary.people} {resetSummary.people === 1 ? 'persona' : 'personas'},{' '}
            {resetSummary.expenses} {resetSummary.expenses === 1 ? 'gasto' : 'gastos'} y{' '}
            {resetSummary.debts} {resetSummary.debts === 1 ? 'cuenta' : 'cuentas'}, además de los aportes,
            presupuestos y la meta de ahorro de todos los meses.
          </p>
          {cloud && (
            <p>
              <strong>Esto borra los datos del hogar «{cloud.name}» para todos sus miembros.</strong>
            </p>
          )}
          <p>
            Se descargará una copia de respaldo automáticamente y tendrás unos segundos para deshacerlo.
          </p>
        </ConfirmDialog>
      )}

      {pendingImport && (
        <ConfirmDialog
          title="¿Reemplazar todos tus datos?"
          confirmLabel="Reemplazar con el respaldo"
          danger
          onConfirm={confirmImport}
          onCancel={() => setPendingImport(null)}
        >
          <p>
            El archivo <strong>{pendingImport.fileName}</strong> contiene{' '}
            {importSummary.people} {importSummary.people === 1 ? 'persona' : 'personas'} y{' '}
            {importSummary.months} {importSummary.months === 1 ? 'mes' : 'meses'} de datos.
          </p>
          <p>
            Esto <strong>reemplaza todo lo que tienes ahora</strong> y no se puede deshacer. Si
            no tienes un respaldo reciente, cancela y usa «Exportar datos» primero.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
