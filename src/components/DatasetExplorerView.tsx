import { useState, useEffect, useCallback, useRef } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Database,
  Loader2,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { api, parseUploadedFile } from '../utils/api';
import type { DatasetProfile, DatasetSummary } from '../types/telemetry';

export function DatasetExplorerView() {
  const [summaries, setSummaries] = useState<DatasetSummary[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [columns, setColumns] = useState<string[]>([]);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [loadingRows, setLoadingRows] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadSummaries = useCallback(async (selectId?: string) => {
    const res = await api.getDatasets();
    setSummaries(res.items);
    if (selectId) {
      setActiveId(selectId);
    } else if (!activeId && res.items.length > 0) {
      setActiveId(res.items[0].id);
    }
  }, [activeId]);

  useEffect(() => {
    loadSummaries();
  }, [loadSummaries]);

  useEffect(() => {
    if (!activeId) return;
    api
      .getDatasetProfile(activeId)
      .then((p) => setProfile(p))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load dataset profile.'));
  }, [activeId]);

  const loadRows = useCallback(async () => {
    if (!activeId) return;
    setLoadingRows(true);
    try {
      const res = await api.getDatasetRows(activeId, { page, pageSize, search, sortBy, sortDir });
      setColumns(res.columns);
      setRows(res.rows);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dataset rows.');
    } finally {
      setLoadingRows(false);
    }
  }, [activeId, page, pageSize, search, sortBy, sortDir]);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const parsed = await parseUploadedFile(file);
      const uploaded = await api.uploadDataset(parsed);
      await loadSummaries(uploaded.id);
      setPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleGenerate150k = async () => {
    setGenerating(true);
    setError(null);
    try {
      const created = await api.generateStressDataset(150000);
      await loadSummaries(created.id);
      setPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate 150,000-row benchmark dataset.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteDataset(id);
      const res = await api.getDatasets();
      setSummaries(res.items);
      if (activeId === id) {
        setActiveId(res.items[0]?.id || '');
        setPage(1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete dataset.');
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Dataset Explorer
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Column profiling, missing/duplicate/invalid detection, and paginated exploration up to 150,000+ rows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.xlsx,.xls,.json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex h-9 items-center gap-1.5 rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-3.5 text-xs font-semibold text-white whitespace-nowrap"
          >
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            Upload CSV / Excel / JSON
          </button>

          <button
            type="button"
            onClick={handleGenerate150k}
            disabled={generating}
            className="flex h-9 items-center gap-1.5 rounded-md border border-slate-200 dark:border-[#24324D] bg-white dark:bg-[#0E1525] hover:bg-slate-100 dark:hover:bg-[#141D31] disabled:opacity-60 px-3.5 text-xs font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap"
          >
            {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Database className="h-3.5 w-3.5 text-cyan-500" />}
            {generating ? 'Processing 150k rows...' : 'Load 150,000 Row Benchmark'}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Dataset picker strip */}
      <div className="flex flex-wrap items-center gap-2">
        {summaries.map((s) => (
          <div
            key={s.id}
            className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs transition-colors ${
              s.id === activeId
                ? 'border-blue-500/60 bg-blue-600/10 text-blue-700 dark:text-cyan-300 font-semibold'
                : 'border-slate-200 dark:border-[#24324D] bg-white dark:bg-[#0E1525] text-slate-600 dark:text-slate-300'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setActiveId(s.id);
                setPage(1);
                setSearch('');
                setSortBy('');
              }}
              className="whitespace-nowrap"
            >
              {s.name}
            </button>
            <span className="font-mono text-[10px] opacity-75">
              {s.provenance === 'UPLOADED DATA' ? 'UPLOADED' : 'DEMO'}
            </span>
            {s.id !== 'ds-demo-baseline' && (
              <button
                type="button"
                onClick={() => handleDelete(s.id)}
                aria-label={`Delete ${s.name}`}
                className="text-slate-400 hover:text-red-500"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Data Quality Summary Row */}
      {profile && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Rows', value: profile.rowCount.toLocaleString() },
            { label: 'Columns', value: String(profile.columnCount) },
            { label: 'Missing Cells', value: profile.missingCells.toLocaleString(), warn: profile.missingCells > 0 },
            { label: 'Duplicate Rows', value: profile.duplicateRows.toLocaleString(), warn: profile.duplicateRows > 0 },
            { label: 'Invalid Records', value: profile.invalidRecords.toLocaleString(), warn: profile.invalidRecords > 0 },
            { label: 'Quality Score', value: `${profile.dataQualityScore.toFixed(1)}%`, highlight: true },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] p-3.5"
            >
              <span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                {stat.label}
              </span>
              <span
                className={`font-mono text-lg font-semibold tabular-nums ${
                  stat.highlight
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : stat.warn
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {stat.value}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Column Profiling Table */}
      {profile && (
        <div className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-[#1E2942]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Column Analysis
            </h3>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {profile.provenance} · Profiled in {profile.processingTimeMs} ms
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E2942] bg-slate-50/70 dark:bg-[#0A101E] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2 px-4">Column</th>
                  <th className="py-2 px-3">Type</th>
                  <th className="py-2 px-3 text-right">Nulls</th>
                  <th className="py-2 px-3 text-right">Unique</th>
                  <th className="py-2 px-3 text-right">Invalid</th>
                  <th className="py-2 px-3 text-right">Min / Max</th>
                  <th className="py-2 px-4 text-right">Mean ± StdDev</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E2942] font-mono tabular-nums">
                {profile.columns.map((c) => (
                  <tr key={c.name}>
                    <td className="py-2 px-4 font-semibold text-slate-900 dark:text-slate-100">{c.name}</td>
                    <td className="py-2 px-3 text-cyan-700 dark:text-cyan-400">{c.inferredType}</td>
                    <td className={`py-2 px-3 text-right ${c.nullCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500'}`}>
                      {c.nullCount.toLocaleString()} ({c.nullPercent}%)
                    </td>
                    <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-300">
                      {c.uniqueCount.toLocaleString()}
                    </td>
                    <td className={`py-2 px-3 text-right ${c.invalidCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-500'}`}>
                      {c.invalidCount.toLocaleString()}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-300">
                      {c.min !== undefined ? `${c.min} / ${c.max}` : '—'}
                    </td>
                    <td className="py-2 px-4 text-right text-slate-600 dark:text-slate-300">
                      {c.mean !== undefined ? `${c.mean} ± ${c.stdDev}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Paginated Record Preview */}
      <div className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-[#1E2942]">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Record Preview ({total.toLocaleString()} matching rows)
          </h3>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search records..."
                className="h-8 w-52 rounded-md border border-slate-200 dark:border-[#24324D] bg-slate-50 dark:bg-[#0A101E] pl-8 pr-2.5 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#1E2942] bg-slate-50/70 dark:bg-[#0A101E] text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {columns.map((col) => (
                  <th key={col} className="py-2 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                        else {
                          setSortBy(col);
                          setSortDir('asc');
                        }
                        setPage(1);
                      }}
                      className="hover:text-slate-900 dark:hover:text-white"
                    >
                      {col} {sortBy === col ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E2942] font-mono text-[11px] tabular-nums">
              {loadingRows ? (
                <tr>
                  <td colSpan={Math.max(columns.length, 1)} className="py-8 text-center text-slate-500">
                    Loading records...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(columns.length, 1)} className="py-8 text-center text-slate-500">
                    No matching records found.
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50/70 dark:hover:bg-[#141D31]/70">
                    {columns.map((col) => {
                      const val = r[col];
                      const empty = val === null || val === undefined || val === '';
                      return (
                        <td
                          key={col}
                          className={`py-2 px-3 whitespace-nowrap max-w-[220px] truncate ${
                            empty
                              ? 'text-amber-600 dark:text-amber-400 italic'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {empty ? 'NULL' : String(val)}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-200 dark:border-[#1E2942] text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
          <span>
            Page {page.toLocaleString()} of {totalPages.toLocaleString()}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 dark:border-[#24324D] disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 dark:border-[#24324D] disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
