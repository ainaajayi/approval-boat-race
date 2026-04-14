import { useState } from 'react';
import type { ApproverData, PendingItem, InvoiceItem, ExpenseItem, TabFilter } from '../utils/types';
import { playDing } from '../utils/sounds';

function buildSlackMessage(approver: ApproverData, items: PendingItem[]): string {
  const invoices = items.filter((i): i is InvoiceItem => i.type === 'invoice');
  const expenses = items.filter((i): i is ExpenseItem => i.type === 'expense');

  let msg = `Hi ${approver.name.split(' ')[0]}! You have *${items.length} pending approval${items.length !== 1 ? 's' : ''}* in Airbase:\n`;

  if (invoices.length > 0) {
    msg += `\n*Invoices (${invoices.length}):*\n`;
    for (const inv of invoices) {
      msg += `  • ${inv.vendor} — ${inv.amount}`;
      if (inv.description) msg += ` — ${inv.description}`;
      if (inv.link && inv.link !== '#') msg += `\n    ${inv.link}`;
      msg += '\n';
    }
  }

  if (expenses.length > 0) {
    msg += `\n*Expense Reports (${expenses.length}):*\n`;
    for (const exp of expenses) {
      msg += `  • ${exp.reportName}`;
      if (exp.link && exp.link !== '#') msg += `\n    ${exp.link}`;
      msg += '\n';
    }
  }

  msg += `\nCould you take a look when you get a chance? Thank you!`;
  return msg;
}

interface LeaderboardProps {
  approvers: ApproverData[];
  activeTab: TabFilter;
  showAdmin: boolean;
}

export default function Leaderboard({ approvers, activeTab, showAdmin }: LeaderboardProps) {
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [copiedName, setCopiedName] = useState<string | null>(null);

  const toggleRow = (name: string) => {
    if (expandedRow === name) {
      setExpandedRow(null);
    } else {
      playDing();
      setExpandedRow(name);
    }
  };

  const getItems = (a: ApproverData): PendingItem[] => {
    if (activeTab === 'invoices') return a.invoices;
    if (activeTab === 'expenses') return a.expenses;
    return [...a.invoices, ...a.expenses];
  };

  const getPendingCount = (a: ApproverData): number => {
    if (activeTab === 'invoices') return a.invoices.length;
    if (activeTab === 'expenses') return a.expenses.length;
    return a.totalPending;
  };

  // Sort by progress descending, then by fewer pending
  const sorted = [...approvers].sort((a, b) => {
    if (b.progress !== a.progress) return b.progress - a.progress;
    return a.totalPending - b.totalPending;
  });

  return (
    <div className="px-4 py-4 max-w-5xl mx-auto w-full">
      <h2 className="text-lg font-semibold text-slate-200 mb-3 flex items-center gap-2">
        <svg className="w-5 h-5 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
        Leaderboard
      </h2>

      {/* Table header */}
      <div className="grid grid-cols-[40px_1fr_90px_90px_1fr] gap-2 px-3 py-2 text-xs font-medium text-slate-400 uppercase tracking-wider border-b border-slate-700">
        <div>Rank</div>
        <div>Approver</div>
        <div className="text-center">Pending</div>
        <div className="text-center">Approved</div>
        <div>Progress</div>
      </div>

      {sorted.map((approver, i) => {
        const pending = getPendingCount(approver);
        const items = getItems(approver);
        const isExpanded = expandedRow === approver.name;

        return (
          <div key={approver.name}>
            <button
              onClick={() => toggleRow(approver.name)}
              className={`w-full grid grid-cols-[40px_1fr_90px_90px_1fr] gap-2 px-3 py-3 items-center text-sm transition-colors hover:bg-slate-800/60 border-b border-slate-800 ${
                isExpanded ? 'bg-slate-800/40' : ''
              }`}
            >
              <div className="text-slate-400 font-mono font-bold">
                {i === 0 ? (
                  <span className="text-yellow-400">#{i + 1}</span>
                ) : (
                  `#${i + 1}`
                )}
              </div>
              <div className="flex items-center gap-2 text-left">
                <div
                  className="w-3 h-3 rounded-full flex-shrink-0"
                  style={{ backgroundColor: approver.color }}
                />
                <span style={{ color: approver.color }} className="font-medium">
                  {approver.name}
                </span>
              </div>
              <div className="text-center">
                <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 bg-red-500/20 text-red-400 rounded-full text-xs font-bold">
                  {pending}
                </span>
              </div>
              <div className="text-center">
                <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 bg-green-500/20 text-green-400 rounded-full text-xs font-bold">
                  {approver.totalApproved}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1 h-2 bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{
                      width: `${approver.progress * 100}%`,
                      background: `linear-gradient(90deg, ${approver.color}, ${approver.color}dd)`,
                    }}
                  />
                </div>
                <span className="text-xs text-slate-400 w-10 text-right">
                  {Math.round(approver.progress * 100)}%
                </span>
                <svg
                  className={`w-4 h-4 text-slate-500 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
            </button>

            {/* Expanded panel */}
            {isExpanded && (
              <div className="bg-slate-800/30 border-b border-slate-700 px-4 py-3">
                {items.length === 0 ? (
                  <p className="text-sm text-slate-500 italic">No pending items in this view.</p>
                ) : (
                  <div>
                    {showAdmin && <div className="flex justify-end mb-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          const msg = buildSlackMessage(approver, items);
                          navigator.clipboard.writeText(msg).then(() => {
                            setCopiedName(approver.name);
                            setTimeout(() => setCopiedName(null), 2000);
                          });
                        }}
                        className={`text-xs px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
                          copiedName === approver.name
                            ? 'bg-green-600/30 text-green-300'
                            : 'bg-amber-600/30 hover:bg-amber-600/50 text-amber-300'
                        }`}
                      >
                        {copiedName === approver.name ? (
                          <>
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                            Copied!
                          </>
                        ) : (
                          <>
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                            </svg>
                            Copy Slack Message
                          </>
                        )}
                      </button>
                    </div>}
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {(() => {
                      // Build stable Crewmate aliases for expense employee names
                      const crewmateMap = new Map<string, string>();
                      let crewNum = 0;
                      for (const it of items) {
                        if (it.type === 'expense') {
                          const name = (it as ExpenseItem).employeeName;
                          if (name && !crewmateMap.has(name)) {
                            crewNum++;
                            crewmateMap.set(name, `Crewmate ${crewNum}`);
                          }
                        }
                      }
                      return items.map((item, j) => (
                      <div
                        key={j}
                        className="flex items-center justify-between bg-slate-900/50 rounded-lg px-3 py-2"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded ${
                              item.type === 'invoice'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'bg-violet-500/20 text-violet-400'
                            }`}
                          >
                            {item.type === 'invoice' ? 'INV' : 'EXP'}
                          </span>
                          <div>
                            <div className="text-sm text-slate-200">
                              {item.type === 'invoice'
                                ? (item as InvoiceItem).vendor
                                : crewmateMap.get((item as ExpenseItem).employeeName) || 'Crewmate'}
                            </div>
                            <div className="text-xs text-slate-400">
                              {item.type === 'invoice'
                                ? (item as InvoiceItem).amount
                                : (item as ExpenseItem).reportName}
                            </div>
                            {item.type === 'invoice' && (item as InvoiceItem).description && (
                              <div className="text-xs text-slate-500 italic">
                                {(item as InvoiceItem).description}
                              </div>
                            )}
                          </div>
                        </div>
                        {item.link && item.link !== '#' && (
                          <a
                            href={item.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs px-3 py-1.5 bg-blue-600/30 hover:bg-blue-600/50 text-blue-300 rounded-lg transition-colors flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            Open in Airbase
                            <span className="text-base leading-none">{'\u2197'}</span>
                          </a>
                        )}
                      </div>
                    ));
                    })()}
                  </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {sorted.length === 0 && (
        <div className="text-center py-12 text-slate-500">
          <p className="text-lg mb-2">No approvers to display</p>
          <p className="text-sm">Upload invoice or expense CSVs to get started</p>
        </div>
      )}
    </div>
  );
}
