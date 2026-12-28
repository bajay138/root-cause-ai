import { useState, useEffect, useCallback } from 'react';
import { ArrowUpDown, CheckCircle, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { api } from '../utils/api';
import type { Severity, TelemetryEvent } from '../types/telemetry';

interface EventsTableProps {
  refreshSignal: number;
  compact?: boolean;
  onInvestigateNode?: (nodeId: string) => void;
}

const SEVERITY_STYLE: Record<Severity, string> = {
  CRITICAL: 'text-red-600 dark:text-red-400',
  HIGH: 'text-amber-600 dark:text-amber-400',
  MEDIUM: 'text-blue-600 dark:text-cyan-400',
  LOW: 'text-slate-500 dark:text-slate-400',
};

const SEVERITY_GLYPH: Record<Severity, string> = {
  CRITICAL: '■',
  HIGH: '▲',
  MEDIUM: '●',
  LOW: '○',
};

export function EventsTable({ refreshSignal, compact = false, onInvestigateNode }: EventsTableProps) {
  const [items, setItems] = useState<TelemetryEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = compact ? 6 : 12;
  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [sortBy, setSortBy] = useState('timestamp');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getEvents({ search, severity, status, sortBy, sortDir, page, pageSize });
      setItems(res.items);
      setTotal(res.total);
    } catch {
      // Keep previous view gracefully on transient network hiccup
    } finally {
      setLoading(false);
    }
  }, [search, severity, status, sortBy, sortDir, page, pageSize]);

  useEffect(() => {
    load();
  }, [load, refreshSignal]);

  const toggleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
    setPage(1);
  };

  const handleResolve = async (id: string) => {
    try {
      await api.resolveEvent(id);
      load();
    } catch {
      // no-op
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-[#1E2942]">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            Recent Events
          </h2>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            {total} total
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search node or signal..."
              className="h-8 w-44 sm:w-52 rounded-md border border-slate-200 dark:border-[#24324D] bg-slate-50 dark:bg-[#0A101E] pl-8 pr-2.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>

          <select
            value={severity}
            onChange={(e) => {
              setSeverity(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by severity"
            className="h-8 rounded-md border border-slate-200 dark:border-[#24324D] bg-slate-50 dark:bg-[#0A101E] px-2 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">All Severity</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by status"
            className="h-8 rounded-md border border-slate-200 dark:border-[#24324D] bg-slate-50 dark:bg-[#0A101E] px-2 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INVESTIGATING">Investigating</option>
            <option value="RESOLVED">Resolved</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-[#1E2942] bg-slate-50/70 dark:bg-[#0A101E] text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <th className="py-2.5 px-4 whitespace-nowrap">
                <button type="button" onClick={() => toggleSort('timestamp')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white">
                  Time <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="py-2.5 px-3 whitespace-nowrap">Signal</th>
              <th className="py-2.5 px-3 whitespace-nowrap">
                <button type="button" onClick={() => toggleSort('severity')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white">
                  Severity <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
              <th className="py-2.5 px-3 whitespace-nowrap">
                <button type="button" onClick={() => toggleSort('nodeName')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white">
                  Affected Node <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="py-2.5 px-3">Supporting Details</th>
              <th className="py-2.5 px-4 text-right whitespace-nowrap">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-[#1E2942]">
            {items.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-slate-400">
                  {loading ? 'Loading telemetry events...' : 'No events match your current filters.'}
                </td>
              </tr>
            ) : (
              items.map((evt) => (
                <tr key={evt.id} className="hover:bg-slate-50/80 dark:hover:bg-[#141D31]/70 transition-colors">
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {new Date(evt.timestamp).toLocaleTimeString([], { hour12: false })}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {evt.signalLabel}
                  </td>
                  <td className={`py-2.5 px-3 font-mono font-semibold whitespace-nowrap ${SEVERITY_STYLE[evt.severity]}`}>
                    {SEVERITY_GLYPH[evt.severity]} {evt.severity}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {evt.status}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onInvestigateNode?.(evt.nodeId)}
                      className="font-mono text-blue-600 dark:text-cyan-400 hover:underline"
                    >
                      {evt.nodeName}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 max-w-md truncate" title={evt.details}>
                    {evt.details}
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    {evt.status !== 'RESOLVED' ? (
                      <button
                        type="button"
                        onClick={() => handleResolve(evt.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                      >
                        <CheckCircle className="h-3.5 w-3.5" />
                        Resolve
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">Closed</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-200 dark:border-[#1E2942] text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
        <span>
          Page {page} of {totalPages}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 dark:border-[#24324D] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-[#141D31]"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 dark:border-[#24324D] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-[#141D31]"
            aria-label="Next page"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
