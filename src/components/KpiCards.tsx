import { Activity, AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';
import type { KpiSummary } from '../types/telemetry';

interface KpiCardsProps {
  kpis: KpiSummary;
  onSelectSection?: (section: 'live-monitor' | 'anomaly-detection' | 'dataset-explorer') => void;
}

export function KpiCards({ kpis, onSelectSection }: KpiCardsProps) {
  const cards = [
    {
      label: 'Active Signals',
      value: String(kpis.activeSignals),
      unit: 'metrics',
      trend: `${kpis.liveHostCount} live host · ${kpis.demoNodeCount} demo nodes`,
      state: 'Nominal',
      stateColor: 'text-cyan-600 dark:text-cyan-400',
      icon: Activity,
      target: 'live-monitor' as const,
    },
    {
      label: 'Anomalies Detected',
      value: String(kpis.anomaliesDetected),
      unit: 'events',
      trend: `${kpis.anomaliesDelta} active requiring review`,
      state: kpis.anomaliesDelta > 0 ? 'Attention' : 'Clear',
      stateColor: kpis.anomaliesDelta > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400',
      icon: AlertTriangle,
      target: 'anomaly-detection' as const,
    },
    {
      label: 'Peak F-Score',
      value: kpis.peakFScore.toFixed(3),
      unit: 'F1',
      trend: `Precision ${kpis.precision.toFixed(2)} · Recall ${kpis.recall.toFixed(2)}`,
      state: kpis.peakFScore >= 0.85 ? 'Calibrated' : 'Tuning',
      stateColor: 'text-blue-600 dark:text-blue-400',
      icon: CheckCircle2,
      target: 'anomaly-detection' as const,
    },
    {
      label: 'Data Quality Score',
      value: kpis.dataQualityScore.toFixed(1),
      unit: '%',
      trend: 'Completeness verified read-only',
      state: kpis.dataQualityScore >= 98 ? 'Healthy' : 'Degraded',
      stateColor: kpis.dataQualityScore >= 98 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400',
      icon: ShieldCheck,
      target: 'dataset-explorer' as const,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <button
            key={card.label}
            type="button"
            onClick={() => onSelectSection?.(card.target)}
            className="group text-left rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] p-5 hover:border-blue-400/60 dark:hover:border-cyan-500/40 transition-colors"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {card.label}
              </span>
              <Icon className="h-4 w-4 text-slate-400 dark:text-slate-500 group-hover:text-blue-600 dark:group-hover:text-cyan-400 transition-colors" />
            </div>
            <div className="flex items-baseline gap-1.5 mb-2">
              <span className="font-mono text-[26px] leading-none font-semibold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums">
                {card.value}
              </span>
              <span className="font-mono text-xs text-slate-400 dark:text-slate-500">
                {card.unit}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
              <span className="text-slate-500 dark:text-slate-400 truncate">{card.trend}</span>
              <span className={`font-semibold shrink-0 ${card.stateColor}`}>{card.state}</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
