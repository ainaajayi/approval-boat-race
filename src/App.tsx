import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import Header from './components/Header';
import BoatCanvas from './components/BoatCanvas';
import type { BoatCanvasHandle } from './components/BoatCanvas';
import Leaderboard from './components/Leaderboard';
import { parseInvoiceCsv, parseExpenseCsv } from './utils/csvParser';
import { sampleInvoices, sampleExpenses } from './utils/sampleData';
import { setSoundEnabled, playSplash, playFoghorn, startAmbientWaves, stopAmbientWaves } from './utils/sounds';
import type {
  InvoiceItem,
  ExpenseItem,
  ApproverData,
  TabFilter,
} from './utils/types';
import { BOAT_COLORS, getInitials } from './utils/types';

const LS_INVOICES = 'boatrace_invoices';
const LS_EXPENSES = 'boatrace_expenses';
const LS_LAST_UPLOAD = 'boatrace_lastUpload';
const LS_BASELINE = 'boatrace_baseline';

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch { /* ignore */ }
  return fallback;
}

function saveToStorage(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* ignore */ }
}

// Baseline: the max items each approver has ever had (set on first upload)
// { "James Wright": { invoices: 3, expenses: 0 }, ... }
type Baseline = Record<string, { invoices: number; expenses: number }>;

function buildBaseline(invoices: InvoiceItem[], expenses: ExpenseItem[]): Baseline {
  const b: Baseline = {};
  for (const inv of invoices) {
    if (!b[inv.approver]) b[inv.approver] = { invoices: 0, expenses: 0 };
    b[inv.approver].invoices++;
  }
  for (const exp of expenses) {
    if (!b[exp.approver]) b[exp.approver] = { invoices: 0, expenses: 0 };
    b[exp.approver].expenses++;
  }
  return b;
}

function mergeBaseline(existing: Baseline, incoming: Baseline): Baseline {
  const merged: Baseline = { ...existing };
  for (const [name, counts] of Object.entries(incoming)) {
    if (!merged[name]) {
      merged[name] = { ...counts };
    } else {
      // Keep the higher of existing vs incoming — the baseline is the max we've seen
      merged[name] = {
        invoices: Math.max(merged[name].invoices, counts.invoices),
        expenses: Math.max(merged[name].expenses, counts.expenses),
      };
    }
  }
  return merged;
}

function buildApprovers(
  invoices: InvoiceItem[],
  expenses: ExpenseItem[],
  tab: TabFilter,
  baseline: Baseline,
): ApproverData[] {
  const map = new Map<string, { inv: InvoiceItem[]; exp: ExpenseItem[] }>();

  if (tab !== 'expenses') {
    for (const inv of invoices) {
      let entry = map.get(inv.approver);
      if (!entry) { entry = { inv: [], exp: [] }; map.set(inv.approver, entry); }
      entry.inv.push(inv);
    }
  }

  if (tab !== 'invoices') {
    for (const exp of expenses) {
      let entry = map.get(exp.approver);
      if (!entry) { entry = { inv: [], exp: [] }; map.set(exp.approver, entry); }
      entry.exp.push(exp);
    }
  }

  // Also include approvers from the baseline who may have cleared all their items
  for (const name of Object.keys(baseline)) {
    if (!map.has(name)) {
      const b = baseline[name];
      const relevant =
        tab === 'all' ? (b.invoices > 0 || b.expenses > 0) :
        tab === 'invoices' ? b.invoices > 0 :
        b.expenses > 0;
      if (relevant) {
        map.set(name, { inv: [], exp: [] });
      }
    }
  }

  let colorIdx = 0;
  const result: ApproverData[] = [];

  for (const [name, { inv, exp }] of map) {
    const b = baseline[name] || { invoices: 0, expenses: 0 };

    let baselineTotal: number;
    let currentPending: number;

    if (tab === 'invoices') {
      baselineTotal = b.invoices;
      currentPending = inv.length;
    } else if (tab === 'expenses') {
      baselineTotal = b.expenses;
      currentPending = exp.length;
    } else {
      baselineTotal = b.invoices + b.expenses;
      currentPending = inv.length + exp.length;
    }

    const totalApproved = Math.max(0, baselineTotal - currentPending);
    const progress = baselineTotal > 0 ? totalApproved / baselineTotal : 0;

    result.push({
      name,
      initials: getInitials(name),
      color: BOAT_COLORS[colorIdx % BOAT_COLORS.length],
      invoices: inv,
      expenses: exp,
      totalPending: currentPending,
      totalApproved,
      progress: Math.min(progress, 1),
    });

    colorIdx++;
  }

  // Sort by progress descending, then fewer pending
  result.sort((a, b) => {
    if (b.progress !== a.progress) return b.progress - a.progress;
    return a.totalPending - b.totalPending;
  });
  return result;
}

export default function App() {
  const [invoices, setInvoices] = useState<InvoiceItem[]>(
    () => loadFromStorage(LS_INVOICES, sampleInvoices),
  );
  const [expenses, setExpenses] = useState<ExpenseItem[]>(
    () => loadFromStorage(LS_EXPENSES, sampleExpenses),
  );
  const [baseline, setBaseline] = useState<Baseline>(
    () => loadFromStorage(LS_BASELINE, {}),
  );
  const [activeTab, setActiveTab] = useState<TabFilter>('all');
  const [lastUpload, setLastUpload] = useState<string | null>(
    () => loadFromStorage(LS_LAST_UPLOAD, null),
  );
  const [soundOn, setSoundOn] = useState(true);
  const [adminMode, setAdminMode] = useState(false);
  const boatCanvasRef = useRef<BoatCanvasHandle>(null);
  const prevApproversRef = useRef<ApproverData[]>([]);

  // Ctrl+Shift+U toggles admin mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'U') {
        e.preventDefault();
        setAdminMode((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Start ambient waves on first user interaction
  useEffect(() => {
    const kickstart = () => {
      startAmbientWaves();
      window.removeEventListener('click', kickstart);
      window.removeEventListener('keydown', kickstart);
    };
    window.addEventListener('click', kickstart, { once: true });
    window.addEventListener('keydown', kickstart, { once: true });
    return () => {
      window.removeEventListener('click', kickstart);
      window.removeEventListener('keydown', kickstart);
      stopAmbientWaves();
    };
  }, []);

  const approvers = useMemo(
    () => buildApprovers(invoices, expenses, activeTab, baseline),
    [invoices, expenses, activeTab, baseline],
  );

  // Play foghorn + confetti when someone reaches 100% progress
  useEffect(() => {
    const prev = prevApproversRef.current;
    for (const a of approvers) {
      if (a.progress >= 1) {
        const wasPrev = prev.find((p) => p.name === a.name);
        if (!wasPrev || wasPrev.progress < 1) {
          playFoghorn();
          boatCanvasRef.current?.triggerConfetti();
          break;
        }
      }
    }
    prevApproversRef.current = approvers;
  }, [approvers]);

  const updateBaseline = useCallback((inv: InvoiceItem[], exp: ExpenseItem[]) => {
    setBaseline((prev) => {
      const incoming = buildBaseline(inv, exp);
      const merged = mergeBaseline(prev, incoming);
      saveToStorage(LS_BASELINE, merged);
      return merged;
    });
  }, []);

  const handleInvoiceUpload = useCallback(async (file: File) => {
    const items = await parseInvoiceCsv(file);
    setInvoices((prevInv) => {
      // Update baseline with new invoices + current expenses
      setExpenses((prevExp) => {
        updateBaseline(items, prevExp);
        return prevExp;
      });
      return items;
    });
    // Also save directly
    setInvoices(items);
    saveToStorage(LS_INVOICES, items);
    const ts = new Date().toLocaleString();
    setLastUpload(ts);
    saveToStorage(LS_LAST_UPLOAD, ts);
    playSplash();
  }, [updateBaseline]);

  const handleExpenseUpload = useCallback(async (file: File) => {
    const items = await parseExpenseCsv(file);
    setExpenses((prevExp) => {
      setInvoices((prevInv) => {
        updateBaseline(prevInv, items);
        return prevInv;
      });
      return items;
    });
    setExpenses(items);
    saveToStorage(LS_EXPENSES, items);
    const ts = new Date().toLocaleString();
    setLastUpload(ts);
    saveToStorage(LS_LAST_UPLOAD, ts);
    playSplash();
  }, [updateBaseline]);

  const handleResetBaseline = useCallback(() => {
    const fresh = buildBaseline(invoices, expenses);
    setBaseline(fresh);
    saveToStorage(LS_BASELINE, fresh);
  }, [invoices, expenses]);

  const handleSoundToggle = useCallback(() => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  }, [soundOn]);

  const handleBoatClick = useCallback((_name: string) => {
    // Could scroll to leaderboard row
  }, []);

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col">
      <Header
        lastUpload={lastUpload}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onInvoiceUpload={handleInvoiceUpload}
        onExpenseUpload={handleExpenseUpload}
        soundOn={soundOn}
        onSoundToggle={handleSoundToggle}
        showUpload={adminMode}
        onResetBaseline={handleResetBaseline}
      />
      <BoatCanvas ref={boatCanvasRef} approvers={approvers} onBoatClick={handleBoatClick} />
      <Leaderboard approvers={approvers} activeTab={activeTab} showAdmin={adminMode} />
    </div>
  );
}
