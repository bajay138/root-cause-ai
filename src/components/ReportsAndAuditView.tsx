import { useState, useEffect } from 'react';
import { Download, FileText, Lock, ShieldCheck, Trash2 } from 'lucide-react';
import { api, downloadTextFile, reportToMarkdown } from '../utils/api';
import type { AuditLogEntry, InvestigationReport } from '../types/telemetry';

export function ReportsView({
  reports,
  onDeleteReport,
}: {
  reports: InvestigationReport[];
  onDeleteReport: (id: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(reports[0]?.id ?? '');
  const active = reports.find((r) => r.id === selectedId) ?? reports[0] ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Investigation Reports
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Exportable read-only root cause reports generated from empirical telemetry windows.
        </p>
      </div>

      {reports.length === 0 ? (
        <div className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] p-10 text-center">
          <FileText className="mx-auto h-7 w-7 text-slate-400 mb-3" />
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mb-1">
            No investigation reports saved yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click Run Investigation from Overview or AI Investigation to generate an evidence-backed report.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="space-y-2">
            {reports.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedId(r.id)}
                className={`w-full text-left rounded-lg border p-3.5 transition-colors ${
                  active?.id === r.id
                    ? 'border-blue-500/60 bg-blue-600/10 dark:bg-blue-500/15'
                    : 'border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] hover:border-slate-300 dark:hover:border-[#2C3E5F]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {r.nodeName}
                  </span>
                  <span
                    className={`font-mono text-[10px] font-semibold ${
                      r.severity === 'CRITICAL'
                        ? 'text-red-500'
                        : r.severity === 'HIGH'
                          ? 'text-amber-500'
                          : 'text-cyan-500'
                    }`}
                  >
                    {r.severity}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">{r.detectedSignal}</p>
                <p className="font-mono text-[10px] text-slate-400 mt-1 tabular-nums">
                  {new Date(r.createdAt).toLocaleString()} · {Math.round(r.confidence * 100)}% conf.
                </p>
              </button>
            ))}
          </div>

          {active && (
            <div className="lg:col-span-2 rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-[#1E2942]">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    {active.detectedSignal} — {active.nodeName}
                  </h3>
                  <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    ID {active.id} · {active.provenance} · {Math.round(active.confidence * 100)}% confidence
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadTextFile(`${active.id}.md`, reportToMarkdown(active), 'text/markdown')}
                    className="flex h-8 items-center gap-1.5 rounded-md border border-slate-200 dark:border-[#24324D] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#141D31]"
                  >
                    <Download className="h-3.5 w-3.5" /> Markdown
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(`${active.id}.json`, JSON.stringify(active, null, 2), 'application/json')
                    }
                    className="flex h-8 items-center gap-1.5 rounded-md border border-slate-200 dark:border-[#24324D] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#141D31]"
                  >
                    <Download className="h-3.5 w-3.5" /> JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteReport(active.id)}
                    aria-label="Delete report"
                    className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 dark:border-[#24324D] text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Possible Root Cause</h4>
                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">{active.possibleRootCause}</p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Supporting Evidence</h4>
                <ul className="space-y-1 font-mono text-xs text-slate-600 dark:text-slate-300">
                  {active.supportingEvidence.map((ev, i) => (
                    <li key={i}>{ev}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">7-Step Audit Summary</h4>
                <div className="divide-y divide-slate-100 dark:divide-[#1E2942] border border-slate-200 dark:border-[#1E2942] rounded-md">
                  {active.steps.map((s) => (
                    <div key={s.stepNumber} className="px-3 py-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {s.stepNumber}. {s.title}:
                      </span>{' '}
                      <span className="text-slate-600 dark:text-slate-300">{s.summary}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function SettingsView({
  theme,
  onToggleTheme,
}: {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}) {
  const [health, setHealth] = useState<{
    readOnly: boolean;
    wsClients: number;
    geminiConfigured: boolean;
    uptimeSec: number;
  } | null>(null);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);

  useEffect(() => {
    api.getHealth().then(setHealth).catch(() => {});
    api.getAuditLogs().then((r) => setLogs(r.items)).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Settings & Security Audit
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Runtime configuration, read-only enforcement posture, and investigation audit trail.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Access Posture</span>
            <Lock className="h-4 w-4 text-cyan-500" />
          </div>
          <p className="font-mono text-base font-semibold text-emerald-600 dark:text-emerald-400">
            {health?.readOnly !== false ? 'STRICT READ-ONLY' : 'UNKNOWN'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Write SQL statements and mutating probes are blocked server-side.
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Gemini Root Cause Engine</span>
            <ShieldCheck className="h-4 w-4 text-violet-500" />
          </div>
          <p
            className={`font-mono text-base font-semibold ${
              health?.geminiConfigured
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {health ? (health.geminiConfigured ? 'CONFIGURED (SERVER)' : 'KEY NOT SET') : 'CHECKING...'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Server-side key managed via Settings &gt; Secrets (never exposed to browser).
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] p-5 space-y-3">
          <span className="block text-xs text-slate-500 dark:text-slate-400">Appearance</span>
          <button
            type="button"
            onClick={onToggleTheme}
            className="h-9 rounded-md border border-slate-200 dark:border-[#24324D] bg-slate-50 dark:bg-[#0A101E] px-4 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#141D31]"
          >
            Active Theme: {theme === 'dark' ? 'Deep Navy (Dark)' : 'Clinical Slate (Light)'}
          </button>
          <p className="font-mono text-[11px] text-slate-400 tabular-nums">
            Active WebSocket clients: {health?.wsClients ?? '—'} · Server uptime: {health?.uptimeSec ?? '—'}s
          </p>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-[#1E2942] flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Investigation & Security Audit Log
          </h3>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums">{logs.length} entries</span>
        </div>
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#1E2942] bg-slate-50/70 dark:bg-[#0A101E] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2 px-4">Timestamp</th>
                <th className="py-2 px-3">Action</th>
                <th className="py-2 px-3">Target</th>
                <th className="py-2 px-3">Outcome</th>
                <th className="py-2 px-4">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E2942] font-mono text-[11px] tabular-nums">
              {logs.map((entry) => (
                <tr key={entry.id}>
                  <td className="py-2 px-4 whitespace-nowrap text-slate-500 dark:text-slate-400">
                    {new Date(entry.timestamp).toLocaleTimeString([], { hour12: false })}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap text-slate-900 dark:text-slate-100 font-medium">
                    {entry.action}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap text-cyan-700 dark:text-cyan-400">
                    {entry.target}
                  </td>
                  <td
                    className={`py-2 px-3 whitespace-nowrap font-semibold ${
                      entry.outcome === 'SUCCESS'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : entry.outcome === 'BLOCKED'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {entry.outcome}
                  </td>
                  <td className="py-2 px-4 font-sans text-xs text-slate-600 dark:text-slate-300">
                    {entry.detail}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
