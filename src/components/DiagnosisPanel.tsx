import { useState } from 'react';
import { AlertCircle, Brain, CheckCircle2, Clock, Loader2, Play, Shield } from 'lucide-react';
import type {
  AnomalyRecord,
  EnvironmentId,
  InvestigationReport,
  TelemetryNode,
} from '../types/telemetry';

interface DiagnosisPanelProps {
  nodes: TelemetryNode[];
  selectedNodeId: string;
  onSelectNode: (id: string) => void;
  activeDiagnosis: AnomalyRecord | null;
  latestReport: InvestigationReport | null;
  onRunInvestigation: (nodeId: string, env: EnvironmentId) => Promise<InvestigationReport>;
  environment: EnvironmentId;
  compact?: boolean;
}

export function DiagnosisPanel({
  nodes,
  selectedNodeId,
  onSelectNode,
  activeDiagnosis,
  latestReport,
  onRunInvestigation,
  environment,
  compact = false,
}: DiagnosisPanelProps) {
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

  const severity = latestReport?.severity ?? activeDiagnosis?.severity ?? 'LOW';
  const severityClass =
    severity === 'CRITICAL'
      ? 'text-red-600 dark:text-red-400'
      : severity === 'HIGH'
        ? 'text-amber-600 dark:text-amber-400'
        : severity === 'MEDIUM'
          ? 'text-blue-600 dark:text-cyan-400'
          : 'text-emerald-600 dark:text-emerald-400';

  const confidencePct = latestReport
    ? Math.round(latestReport.confidence * 100)
    : activeDiagnosis
      ? Math.round(activeDiagnosis.confidence * 100)
      : null;

  const detectedSignal = latestReport?.detectedSignal ?? activeDiagnosis?.signalLabel ?? 'No abnormal signal';
  const affectedNode = latestReport?.nodeName ?? activeDiagnosis?.nodeName ?? selectedNodeId;
  const timestamp = latestReport?.createdAt ?? activeDiagnosis?.timestamp ?? null;
  const provenance = latestReport?.provenance ?? activeDiagnosis?.provenance ?? 'LIVE DATA';

  return (
    <div className="flex flex-col h-full rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-[#1E2942]">
        <div className="flex items-center gap-2 min-w-0">
          <Brain className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" />
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
            AI Diagnosis Panel
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!compact && (
            <select
              value={selectedNodeId}
              onChange={(e) => onSelectNode(e.target.value)}
              aria-label="Target node for investigation"
              className="h-8 rounded-md border border-slate-200 dark:border-[#24324D] bg-slate-50 dark:bg-[#0A101E] px-2 text-xs font-mono text-slate-800 dark:text-slate-100"
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handleRun}
            disabled={running}
            className="flex h-8 items-center gap-1.5 rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-3 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            {running ? 'Investigating...' : 'Run Investigation'}
          </button>
        </div>
      </div>

      <div className="flex-1 p-4 space-y-4 overflow-y-auto">
        {error && (
          <div className="flex items-start gap-2 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Primary diagnosis summary metadata (clean unboxed text) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-3 border-b border-slate-200 dark:border-[#1E2942]">
          <div>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">Detected Signal</span>
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{detectedSignal}</span>
          </div>
          <div>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">Severity</span>
            <span className={`font-mono text-xs font-semibold ${severityClass}`}>{severity}</span>
          </div>
          <div>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">Confidence</span>
            <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {confidencePct !== null ? `${confidencePct}%` : '—'}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">Affected Node</span>
            <span className="font-mono text-xs text-blue-600 dark:text-cyan-400 truncate block">{affectedNode}</span>
          </div>
        </div>

        {/* Possible root cause */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Possible Root Cause
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              {latestReport
                ? latestReport.aiStatus === 'SUCCESS'
                  ? `Model: ${latestReport.aiModel}`
                  : 'Statistical Fallback (AI Unavailable)'
                : 'Latest Statistical Detection'}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
            {latestReport
              ? latestReport.possibleRootCause
              : activeDiagnosis
                ? activeDiagnosis.explanation
                : 'Click Run Investigation to analyze rolling telemetry evidence across all 6 signals using z-score correlation and Gemini root cause synthesis.'}
          </p>
        </div>

        {/* Supporting evidence */}
        <div className="space-y-1.5">
          <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Supporting Evidence
          </span>
          <ul className="space-y-1 text-xs font-mono text-slate-600 dark:text-slate-300">
            {(latestReport
              ? latestReport.supportingEvidence
              : activeDiagnosis
                ? [
                    `Observed: ${activeDiagnosis.value} ${activeDiagnosis.unit}`,
                    `Baseline: ${activeDiagnosis.baselineMean} ± ${activeDiagnosis.baselineStd} ${activeDiagnosis.unit}`,
                    `Z-Score: ${activeDiagnosis.zScore}`,
                  ]
                : ['Awaiting investigation run.']
            ).map((ev, idx) => (
              <li key={idx} className="leading-relaxed">
                {ev}
              </li>
            ))}
          </ul>
        </div>

        {/* Recommended steps */}
        {latestReport && latestReport.recommendedSteps.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-[#1E2942]">
            <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Recommended Read-Only Steps
            </span>
            <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-decimal list-inside">
              {latestReport.recommendedSteps.slice(0, compact ? 3 : 5).map((step, i) => (
                <li key={i} className="leading-relaxed">
                  {step}
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* Provenance & timestamp footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-[#1E2942] text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Shield className="h-3 w-3 text-cyan-600 dark:text-cyan-400" />
            Read-Only · {provenance}
          </span>
          {timestamp && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {new Date(timestamp).toLocaleTimeString([], { hour12: false })}
            </span>
          )}
        </div>

        {!compact && latestReport && (
          <div className="pt-3 border-t border-slate-200 dark:border-[#1E2942] space-y-2.5">
            <h3 className="font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
              7-Step Investigation Trace
            </h3>
            <div className="space-y-2">
              {latestReport.steps.map((st) => (
                <div
                  key={st.stepNumber}
                  className="rounded-md border border-slate-200 dark:border-[#1E2942] bg-slate-50/70 dark:bg-[#0A101E] p-3"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Step {st.stepNumber}: {st.title}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-[10px] font-semibold ${
                        st.status === 'COMPLETED'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : st.status === 'WARNING'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {st.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {st.summary}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
