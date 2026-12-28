import { useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Loader2, Play, Shield } from 'lucide-react';
import type {
  AnomalyRecord,
  EnvironmentId,
  InvestigationReport,
  TelemetryNode,
} from '../types/telemetry';

export function AnomalyDetectionView({
  anomalies,
  onInvestigateNode,
}: {
  anomalies: AnomalyRecord[];
  onInvestigateNode: (nodeId: string) => void;
}) {
  const [filterSeverity, setFilterSeverity] = useState<string>('ALL');

  const filtered =
    filterSeverity === 'ALL'
      ? anomalies
      : anomalies.filter((a) => a.severity === filterSeverity);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Anomaly Detection
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Rolling z-score & threshold detection across all monitored signals with statistical confidence.
          </p>
        </div>

        <div className="flex items-center rounded-md border border-slate-200 dark:border-[#24324D] bg-slate-100 dark:bg-[#0A101E] p-0.5">
          {['ALL', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setFilterSeverity(sev)}
              className={`px-2.5 py-1 rounded text-[11px] font-mono font-medium transition-colors whitespace-nowrap ${
                filterSeverity === sev
                  ? 'bg-white dark:bg-[#1E2942] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] p-10 text-center">
          <AlertTriangle className="mx-auto h-7 w-7 text-slate-400 mb-3" />
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No anomalies match {filterSeverity} severity
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Trigger Test Spike from Live Monitor to observe real-time z-score detection.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E2942] bg-slate-50/70 dark:bg-[#0A101E] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-3">Node</th>
                  <th className="py-2.5 px-3">Signal</th>
                  <th className="py-2.5 px-3 text-right">Observed</th>
                  <th className="py-2.5 px-3 text-right">Baseline</th>
                  <th className="py-2.5 px-3 text-right">Z-Score</th>
                  <th className="py-2.5 px-3 text-right">Confidence</th>
                  <th className="py-2.5 px-3">Severity</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E2942] font-mono tabular-nums">
                {filtered.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-[#141D31]/70">
                    <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(a.timestamp).toLocaleTimeString([], { hour12: false })}
                    </td>
                    <td className="py-2.5 px-3 text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {a.nodeName}
                    </td>
                    <td className="py-2.5 px-3 font-sans text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {a.signalLabel}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-red-600 dark:text-red-400 whitespace-nowrap">
                      {a.value} {a.unit}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {a.baselineMean} ± {a.baselineStd}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-200">
                      {a.zScore}
                    </td>
                    <td className="py-2.5 px-3 text-right text-cyan-600 dark:text-cyan-400">
                      {Math.round(a.confidence * 100)}%
                    </td>
                    <td
                      className={`py-2.5 px-3 font-semibold whitespace-nowrap ${
                        a.severity === 'CRITICAL'
                          ? 'text-red-600 dark:text-red-400'
                          : a.severity === 'HIGH'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-blue-600 dark:text-cyan-400'
                      }`}
                    >
                      {a.severity}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInvestigateNode(a.nodeId)}
                        className="inline-flex items-center gap-1 font-sans text-[11px] font-medium text-blue-600 dark:text-cyan-400 hover:underline"
                      >
                        Investigate <ArrowRight className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

const DEFAULT_STEPS = [
  'Detect abnormal signals',
  'Identify affected components',
  'Retrieve relevant monitoring evidence',
  'Compare normal and abnormal patterns',
  'Identify possible root causes',
  'Calculate and explain confidence',
  'Generate investigation report',
];

export function RootCauseView({
  nodes,
  selectedNodeId,
  onSelectNode,
  environment,
  latestReport,
  onRunInvestigation,
}: {
  nodes: TelemetryNode[];
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  environment: EnvironmentId;
  latestReport: InvestigationReport | null;
  onRunInvestigation: (nodeId: string, env: EnvironmentId) => Promise<InvestigationReport>;
}) {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async () => {
    setRunning(true);
    setError(null);
    try {
      await onRunInvestigation(selectedNodeId, environment);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Investigation failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Root Cause Analysis Workflow
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Structured 7-step evidence-based diagnosis under strict read-only guarantees.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedNodeId}
            onChange={(e) => onSelectNode(e.target.value)}
            aria-label="Node for root cause workflow"
            className="h-9 rounded-md border border-slate-200 dark:border-[#24324D] bg-white dark:bg-[#0E1525] px-3 font-mono text-xs text-slate-800 dark:text-slate-100"
          >
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name} ({n.provenance === 'LIVE DATA' ? 'LIVE' : 'DEMO'})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleRun}
            disabled={running}
            className="flex h-9 items-center gap-1.5 rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-4 text-xs font-semibold text-white whitespace-nowrap"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            {running ? 'Running 7 Steps...' : 'Execute 7-Step Analysis'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {DEFAULT_STEPS.map((title, idx) => {
          const stepNum = idx + 1;
          const step = latestReport?.steps.find((s) => s.stepNumber === stepNum);
          return (
            <div
              key={stepNum}
              className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] p-5 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold text-blue-600 dark:text-cyan-400">
                  STEP {stepNum}
                </span>
                {step ? (
                  <span
                    className={`inline-flex items-center gap-1 font-mono text-[10px] font-semibold ${
                      step.status === 'COMPLETED'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {step.status}
                  </span>
                ) : (
                  <span className="font-mono text-[10px] text-slate-400">READY</span>
                )}
              </div>

              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {title}
              </h3>

              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 flex-1">
                {step
                  ? step.summary
                  : 'Run the 7-step analysis to populate empirical evidence from the live telemetry ring buffer.'}
              </p>

              {step && step.evidence.length > 0 && (
                <ul className="pt-2 border-t border-slate-100 dark:border-[#1E2942] space-y-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {step.evidence.slice(0, 3).map((ev, i) => (
                    <li key={i} className="truncate" title={ev}>
                      {ev}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}

        <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-5 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
              <Shield className="h-3.5 w-3.5" /> READ-ONLY VERIFIED
            </span>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Zero Write Impact Guarantee
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Every diagnostic step queries in-memory rolling telemetry windows and read-only source descriptors. No mutations or restarts are executed on monitored infrastructure.
            </p>
          </div>
          {latestReport && (
            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              Last report: {latestReport.id} · {latestReport.sampleWindowSize} samples
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
