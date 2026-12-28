import { useState, useEffect, useCallback } from 'react';
import { Database, Loader2, Lock, Plus, RefreshCw, ShieldAlert, Trash2, CheckCircle2 } from 'lucide-react';
import { api } from '../utils/api';
import type { DatabaseSource, DbSourceType } from '../types/telemetry';

const SUPPORTED_ENGINES: Array<{ type: DbSourceType; label: string; defaultPort: string }> = [
  { type: 'postgresql', label: 'PostgreSQL', defaultPort: '5432' },
  { type: 'mysql', label: 'MySQL', defaultPort: '3306' },
  { type: 'mongodb', label: 'MongoDB', defaultPort: '27017' },
  { type: 'sqlite', label: 'SQLite', defaultPort: '' },
  { type: 'supabase', label: 'Supabase', defaultPort: '443' },
  { type: 'firebase', label: 'Firebase', defaultPort: '443' },
  { type: 'csv', label: 'CSV', defaultPort: '' },
  { type: 'excel', label: 'Excel', defaultPort: '' },
  { type: 'json', label: 'JSON', defaultPort: '' },
];

export function DatabaseSourcesView() {
  const [sources, setSources] = useState<DatabaseSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [type, setType] = useState<DbSourceType>('postgresql');
  const [host, setHost] = useState('');
  const [port, setPort] = useState('5432');
  const [database, setDatabase] = useState('');
  const [tlsEnabled, setTlsEnabled] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  // Read-only SQL guardrail validator
  const [sqlText, setSqlText] = useState('SELECT node_id, cpu_pct, latency_p95_ms FROM telemetry_metrics WHERE cpu_pct > 80 LIMIT 25');
  const [sqlResult, setSqlResult] = useState<{ allowed: boolean; message: string } | null>(null);

  // Prometheus live scrape tester
  const [promUrl, setPromUrl] = useState('');
  const [promLoading, setPromLoading] = useState(false);
  const [promResult, setPromResult] = useState<{ ok: boolean; text: string; preview?: string[] } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getSources();
      setSources(res.items);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !host.trim() || !database.trim()) {
      setFormError('Name, host/endpoint, and database name are required.');
      return;
    }
    try {
      const parsedPort = port.trim() ? Number(port.trim()) : null;
      await api.addSource({
        name: name.trim(),
        type,
        host: host.trim(),
        port: parsedPort && Number.isFinite(parsedPort) ? parsedPort : null,
        database: database.trim(),
        tlsEnabled,
      });
      setName('');
      setHost('');
      setDatabase('');
      setShowAdd(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to register database source.');
    }
  };

  const handleTest = async (id: string) => {
    setTestingId(id);
    try {
      const updated = await api.testSource(id);
      setSources((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    } finally {
      setTestingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteSource(id);
      setSources((prev) => prev.filter((s) => s.id !== id));
    } catch {
      // Built-in sources remain protected
    }
  };

  const handleValidateSql = async () => {
    setSqlResult(null);
    try {
      const res = await api.validateReadOnlyQuery(sqlText);
      setSqlResult({ allowed: true, message: res.message || 'Passed read-only validation.' });
    } catch (err) {
      setSqlResult({ allowed: false, message: err instanceof Error ? err.message : 'Query blocked.' });
    }
  };

  const handleScrapeProm = async () => {
    if (!promUrl.trim()) return;
    setPromLoading(true);
    setPromResult(null);
    try {
      const res = await api.scrapePrometheus(promUrl.trim());
      setPromResult({
        ok: true,
        text: `Scraped ${res.sampleCount} metric samples in ${res.latencyMs} ms.`,
        preview: res.preview,
      });
    } catch (err) {
      setPromResult({ ok: false, text: err instanceof Error ? err.message : 'Scrape failed.' });
    } finally {
      setPromLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Add source trigger */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Database Sources
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Read-only connectivity probes across PostgreSQL, MySQL, MongoDB, SQLite, Supabase, Firebase, CSV, Excel, and JSON.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="flex h-9 items-center gap-1.5 rounded-md bg-blue-600 hover:bg-blue-700 px-3.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Add Read-Only Source
        </button>
      </div>

      {/* Add Source Form */}
      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Register Database Connection Descriptor
            </h3>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-cyan-600 dark:text-cyan-400">
              <Lock className="h-3 w-3" /> Strict Read-Only · No secrets stored in browser
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="space-y-1 text-xs">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Connection Name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Analytics Replica"
                className="w-full h-9 rounded-md border border-slate-200 dark:border-[#24324D] bg-slate-50 dark:bg-[#0A101E] px-3 text-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Engine Type</span>
              <select
                value={type}
                onChange={(e) => {
                  const next = e.target.value as DbSourceType;
                  setType(next);
                  const found = SUPPORTED_ENGINES.find((en) => en.type === next);
                  if (found) setPort(found.defaultPort);
                }}
                className="w-full h-9 rounded-md border border-slate-200 dark:border-[#24324D] bg-slate-50 dark:bg-[#0A101E] px-3 text-slate-900 dark:text-slate-100"
              >
                {SUPPORTED_ENGINES.map((en) => (
                  <option key={en.type} value={en.type}>
                    {en.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Host / HTTPS Endpoint</span>
              <input
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="db.example.com"
                className="w-full h-9 rounded-md border border-slate-200 dark:border-[#24324D] bg-slate-50 dark:bg-[#0A101E] px-3 font-mono text-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Port</span>
              <input
                value={port}
                onChange={(e) => setPort(e.target.value)}
                placeholder="5432"
                className="w-full h-9 rounded-md border border-slate-200 dark:border-[#24324D] bg-slate-50 dark:bg-[#0A101E] px-3 font-mono text-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Database / Schema</span>
              <input
                value={database}
                onChange={(e) => setDatabase(e.target.value)}
                placeholder="telemetry_ro"
                className="w-full h-9 rounded-md border border-slate-200 dark:border-[#24324D] bg-slate-50 dark:bg-[#0A101E] px-3 font-mono text-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-5">
              <input
                type="checkbox"
                checked={tlsEnabled}
                onChange={(e) => setTlsEnabled(e.target.checked)}
                className="rounded border-slate-300"
              />
              Require TLS encrypted probe
            </label>
          </div>

          {formError && <p className="text-xs text-red-600 dark:text-red-400">{formError}</p>}

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="h-8 rounded-md bg-blue-600 hover:bg-blue-700 px-4 text-xs font-semibold text-white"
            >
              Save Descriptor
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="h-8 rounded-md border border-slate-200 dark:border-[#24324D] px-4 text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Registered Sources Table */}
      <div className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#1E2942] bg-slate-50/70 dark:bg-[#0A101E] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4">Source</th>
                <th className="py-2.5 px-3">Engine</th>
                <th className="py-2.5 px-3">Endpoint</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Latency</th>
                <th className="py-2.5 px-3">Probe Details</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E2942]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Loading database sources...
                  </td>
                </tr>
              ) : (
                sources.map((src) => (
                  <tr key={src.id} className="hover:bg-slate-50/70 dark:hover:bg-[#141D31]/70">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <Database className="h-3.5 w-3.5 text-blue-500" />
                        {src.name}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono uppercase text-[11px] text-slate-600 dark:text-slate-300">
                      {src.type}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {src.host}
                      {src.port ? `:${src.port}` : ''} / {src.database}
                    </td>
                    <td
                      className={`py-3 px-3 font-mono font-semibold whitespace-nowrap ${
                        src.status === 'CONNECTED'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : src.status === 'UNTESTED'
                            ? 'text-slate-500 dark:text-slate-400'
                            : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {src.status}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {src.latencyMs !== null ? `${src.latencyMs} ms` : '—'}
                    </td>
                    <td className="py-3 px-3 text-slate-500 dark:text-slate-400 max-w-xs truncate" title={src.message}>
                      {src.message}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleTest(src.id)}
                          disabled={testingId === src.id}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-[#24324D] px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#141D31]"
                        >
                          {testingId === src.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3 w-3" />
                          )}
                          Test Connection
                        </button>
                        {src.id !== 'src-local-telemetry' && src.id !== 'src-uploaded-store' && (
                          <button
                            type="button"
                            onClick={() => handleDelete(src.id)}
                            aria-label={`Remove ${src.name}`}
                            className="p-1 text-slate-400 hover:text-red-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Two-column utilities: Read-Only SQL Guardrail & Prometheus Endpoint Probe */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Read-Only SQL Guardrail Validator
            </h3>
            <span className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400">SQL INJECTION SHIELD</span>
          </div>
          <textarea
            rows={3}
            value={sqlText}
            onChange={(e) => setSqlText(e.target.value)}
            className="w-full rounded-md border border-slate-200 dark:border-[#24324D] bg-slate-50 dark:bg-[#0A101E] p-3 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleValidateSql}
              className="h-8 rounded-md bg-blue-600 hover:bg-blue-700 px-3 text-xs font-medium text-white"
            >
              Validate Query
            </button>
            {sqlResult && (
              <span
                className={`inline-flex items-center gap-1.5 text-xs ${
                  sqlResult.allowed
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {sqlResult.allowed ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
                {sqlResult.message}
              </span>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Prometheus Scrape Endpoint Probe
            </h3>
            <span className="font-mono text-[10px] text-slate-400">HTTPS ONLY · SSRF GUARDED</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              value={promUrl}
              onChange={(e) => setPromUrl(e.target.value)}
              placeholder="https://metrics.example.com/metrics"
              className="flex-1 h-9 rounded-md border border-slate-200 dark:border-[#24324D] bg-slate-50 dark:bg-[#0A101E] px-3 font-mono text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={handleScrapeProm}
              disabled={promLoading || !promUrl.trim()}
              className="h-9 rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-3.5 text-xs font-medium text-white whitespace-nowrap"
            >
              {promLoading ? 'Scraping...' : 'Scrape'}
            </button>
          </div>
          {promResult && (
            <div className="space-y-2">
              <p
                className={`text-xs ${
                  promResult.ok
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {promResult.text}
              </p>
              {promResult.preview && promResult.preview.length > 0 && (
                <pre className="max-h-28 overflow-auto rounded border border-slate-200 dark:border-[#1E2942] bg-slate-50 dark:bg-[#0A101E] p-2.5 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                  {promResult.preview.join('\n')}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
