import { useRef } from 'react';
import type { TabFilter } from '../utils/types';
import { playDing, playWhoosh } from '../utils/sounds';

interface HeaderProps {
  lastUpload: string | null;
  activeTab: TabFilter;
  onTabChange: (tab: TabFilter) => void;
  onInvoiceUpload: (file: File) => void;
  onExpenseUpload: (file: File) => void;
  soundOn: boolean;
  onSoundToggle: () => void;
  showUpload: boolean;
  onResetBaseline: () => void;
}

const tabs: { key: TabFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'invoices', label: 'Invoices' },
  { key: 'expenses', label: 'Expenses' },
];

export default function Header({
  lastUpload,
  activeTab,
  onTabChange,
  onInvoiceUpload,
  onExpenseUpload,
  soundOn,
  onSoundToggle,
  showUpload,
  onResetBaseline,
}: HeaderProps) {
  const invRef = useRef<HTMLInputElement>(null);
  const expRef = useRef<HTMLInputElement>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>, type: 'invoice' | 'expense') => {
    const file = e.target.files?.[0];
    if (!file) return;
    playDing();
    if (type === 'invoice') onInvoiceUpload(file);
    else onExpenseUpload(file);
    e.target.value = '';
  };

  return (
    <header className="bg-slate-800/80 backdrop-blur-sm border-b border-slate-700 px-6 py-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
            Approval Boat Race
          </h1>
          {showUpload && lastUpload && (
            <span className="text-xs text-slate-400">
              Last upload: {lastUpload}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {/* Tabs */}
          <div className="flex bg-slate-700/60 rounded-lg p-0.5">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => {
                  playWhoosh();
                  onTabChange(tab.key);
                }}
                className={`px-3 py-1.5 text-sm rounded-md transition-all ${
                  activeTab === tab.key
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-slate-300 hover:text-white hover:bg-slate-600/50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Upload buttons — only visible in admin mode (Ctrl+Shift+U) */}
          {showUpload && (
            <>
              <input
                ref={invRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onChange={(e) => handleFile(e, 'invoice')}
              />
              <button
                onClick={() => invRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600/80 hover:bg-emerald-600 text-sm rounded-lg transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
                Invoices
              </button>

              <input
                ref={expRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onChange={(e) => handleFile(e, 'expense')}
              />
              <button
                onClick={() => expRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-600/80 hover:bg-violet-600 text-sm rounded-lg transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
                Expenses
              </button>

              <button
                onClick={onResetBaseline}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-600/80 hover:bg-amber-600 text-sm rounded-lg transition-colors"
                title="Reset the race — sets current pending counts as the new starting line"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                New Race
              </button>
            </>
          )}

          {/* Sound toggle */}
          <button
            onClick={onSoundToggle}
            className="p-2 rounded-lg hover:bg-slate-700/60 transition-colors"
            title={soundOn ? 'Mute sounds' : 'Enable sounds'}
          >
            {soundOn ? (
              <svg className="w-5 h-5 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072M17.95 6.05a8 8 0 010 11.9M6.5 8.788l4.048-3.37A.5.5 0 0111.3 5.8v12.4a.5.5 0 01-.752.432L6.5 15.212H4a1 1 0 01-1-1v-4.424a1 1 0 011-1h2.5z" />
              </svg>
            ) : (
              <svg className="w-5 h-5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
