import { useState } from 'react';
import {
  Area,
  Brush,
  CartesianGrid,
  ComposedChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Pause, Play, Zap } from 'lucide-react';
import type { SignalKey, TelemetryNode, TelemetryPoint, TimeRange } from '../types/telemetry';

interface TelemetryChartsProps {
  nodes: TelemetryNode[];
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  seriesByNode: Record<string, TelemetryPoint[]>;
  aggregateSeries: TelemetryPoint[];
  timeRange: TimeRange;
  onChangeTimeRange: (range: TimeRange) => void;
  paused: boolean;
  onTogglePause: () => void;
  onInjectSpike: (nodeId: string, signal: SignalKey) => void;
  compact?: boolean;
  theme: 'dark' | 'light';
}

const SIGNAL_CONFIG: Record<
  SignalKey,
  { label: string; unit: string; color: string; warn: number; domainMax?: number }
> = {
  cpu: { label: 'CPU Utilization', unit: '%', color: '#3B82F6', warn: 80, domainMax: 100 },
  ram: { label: 'RAM / Memory', unit: '%', color: '#06B6D4', warn: 84, domainMax: 100 },
  latencyP95: { label: 'API Latency p95', unit: 'ms', color: '#8B5CF6', warn: 180 },
  temperature: { label: 'Node Temperature', unit: '°C', color: '#F59E0B', warn: 72, domainMax: 100 },
  networkLoss: { label: 'Network Loss', unit: '%', color: '#EF4444', warn: 1.5 },
  throughput: { label: 'Throughput', unit: 'req/s', color: '#10B981', warn: 8500 },
};

const ALL_SIGNAL_KEYS: SignalKey[] = ['cpu', 'ram', 'latencyP95', 'temperature', 'networkLoss', 'throughput'];

function SingleChart({
  data,
  signal,
  height,
  showBrush,
  isDark,
}: {
  data: TelemetryPoint[];
  signal: SignalKey;
  height: number;
  showBrush: boolean;
  isDark: boolean;
}) {
  const cfg = SIGNAL_CONFIG[signal];
  const latest = data[data.length - 1];
  const currentVal = latest ? latest[signal] : 0;
  const anomalyCount = data.filter((p) => p.isAnomaly && (p.anomalySignal === signal || p[signal] >= cfg.warn)).length;

  const gridColor = isDark ? '#1E2942' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#64748B';
  const yMax = cfg.domainMax ?? Math.ceil(Math.max(cfg.warn * 1.35, ...data.map((d) => d[signal] * 1.15), 10));

  return (
    <div className="rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] p-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="min-w-0">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
            {cfg.label}
          </h3>
          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            Warn ≥ {cfg.warn} {cfg.unit} · {anomalyCount} abnormal
          </p>
        </div>
        <div className="text-right font-mono tabular-nums shrink-0">
          <span
            className="text-lg font-semibold"
            style={{ color: currentVal >= cfg.warn ? '#EF4444' : cfg.color }}
          >
            {signal === 'throughput' ? currentVal.toFixed(0) : currentVal.toFixed(signal === 'networkLoss' ? 2 : 1)}
          </span>
          <span className="ml-1 text-[11px] text-slate-400">{cfg.unit}</span>
        </div>
      </div>

      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <defs>
              <linearGradient id={`grad-${signal}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={cfg.color} stopOpacity={0.28} />
                <stop offset="95%" stopColor={cfg.color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
            <XAxis
              dataKey="timeLabel"
              tick={{ fill: tickColor, fontSize: 10, fontFamily: 'JetBrains Mono' }}
              tickLine={false}
              axisLine={{ stroke: gridColor }}
              minTickGap={28}
            />
            <YAxis
              domain={[0, yMax]}
              tick={{ fill: tickColor, fontSize: 10, fontFamily: 'JetBrains Mono' }}
              tickLine={false}
              axisLine={false}
            />
            {/* Shaded anomaly threshold band */}
            <ReferenceArea y1={cfg.warn} y2={yMax} fill="#EF4444" fillOpacity={isDark ? 0.08 : 0.06} />
            <ReferenceLine y={cfg.warn} stroke="#EF4444" strokeDasharray="4 4" strokeOpacity={0.65} />
            <Tooltip
              contentStyle={{
                backgroundColor: isDark ? '#0B1222' : '#FFFFFF',
                borderColor: isDark ? '#24324D' : '#CBD5E1',
                borderRadius: 6,
                fontSize: 11,
                fontFamily: 'JetBrains Mono',
                color: isDark ? '#F1F5F9' : '#0F172A',
              }}
              formatter={(value: unknown) => [`${Number(value).toFixed(signal === 'throughput' ? 0 : signal === 'networkLoss' ? 2 : 1)} ${cfg.unit}`, cfg.label]}
            />
            <Area
              type="monotone"
              dataKey={signal}
              stroke={cfg.color}
              strokeWidth={2}
              fill={`url(#grad-${signal})`}
              isAnimationActive={false}
              dot={(dotProps) => {
                const { cx, cy, payload, index } = dotProps;
                if (typeof cx !== 'number' || typeof cy !== 'number') return <g key={`empty-${index}`} />;
                const isAbn = payload && (payload[signal] >= cfg.warn || (payload.isAnomaly && payload.anomalySignal === signal));
                if (!isAbn) return <g key={`norm-${index}`} />;
                return (
                  <circle
                    key={`abn-${index}`}
                    cx={cx}
                    cy={cy}
                    r={4}
                    fill="#EF4444"
                    stroke={isDark ? '#0E1525' : '#FFFFFF'}
                    strokeWidth={1.5}
                  />
                );
              }}
              activeDot={{ r: 5, fill: cfg.color }}
            />
            {showBrush && data.length > 16 && (
              <Brush
                dataKey="timeLabel"
                height={18}
                stroke={cfg.color}
                fill={isDark ? '#0A101E' : '#F1F5F9'}
                travellerWidth={8}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function TelemetryCharts({
  nodes,
  selectedNodeId,
  onSelectNode,
  seriesByNode,
  aggregateSeries,
  timeRange,
  onChangeTimeRange,
  paused,
  onTogglePause,
  onInjectSpike,
  compact = false,
  theme,
}: TelemetryChartsProps) {
  const [filterNode, setFilterNode] = useState<string>(compact ? 'aggregate' : selectedNodeId);
  const [spikeBusy, setSpikeBusy] = useState(false);

  const activeKey = compact ? filterNode : selectedNodeId || 'aggregate';
  const activeSeries =
    activeKey === 'aggregate' ? aggregateSeries : seriesByNode[activeKey] ?? aggregateSeries;
  const activeNodeObj = nodes.find((n) => n.id === activeKey);
  const provenanceLabel = activeNodeObj ? activeNodeObj.provenance : 'DEMO DATA (AGGREGATE)';

  const signalsToRender: SignalKey[] = compact
    ? ['cpu', 'latencyP95', 'ram', 'networkLoss']
    : ALL_SIGNAL_KEYS;

  const handleSpike = async () => {
    setSpikeBusy(true);
    const targetId =
      activeNodeObj && activeNodeObj.provenance !== 'LIVE DATA'
        ? activeNodeObj.id
        : 'ap-southeast-1';
    try {
      await onInjectSpike(targetId, 'cpu');
    } finally {
      setTimeout(() => setSpikeBusy(false), 600);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={activeKey}
            onChange={(e) => {
              const v = e.target.value;
              setFilterNode(v);
              if (v !== 'aggregate') onSelectNode(v);
            }}
            aria-label="Filter telemetry node"
            className="h-8 rounded-md border border-slate-200 dark:border-[#24324D] bg-white dark:bg-[#0E1525] px-2.5 text-xs font-mono text-slate-800 dark:text-slate-100"
          >
            <option value="aggregate">All Nodes (Aggregate)</option>
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name} ({n.provenance === 'LIVE DATA' ? 'LIVE' : 'DEMO'})
              </option>
            ))}
          </select>

          <span
            className={`font-mono text-[11px] font-semibold ${
              provenanceLabel === 'LIVE DATA'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {provenanceLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Segmented time range control */}
          <div className="flex items-center rounded-md border border-slate-200 dark:border-[#24324D] bg-slate-100 dark:bg-[#0A101E] p-0.5">
            {(['15m', '1h', '6h', '24h'] as TimeRange[]).map((rng) => (
              <button
                key={rng}
                type="button"
                onClick={() => onChangeTimeRange(rng)}
                className={`px-2.5 py-1 rounded text-[11px] font-mono font-medium transition-colors whitespace-nowrap ${
                  timeRange === rng
                    ? 'bg-white dark:bg-[#1E2942] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {rng}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onTogglePause}
            className="flex h-8 items-center gap-1.5 rounded-md border border-slate-200 dark:border-[#24324D] bg-white dark:bg-[#0E1525] px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#141D31] transition-colors whitespace-nowrap"
          >
            {paused ? <Play className="h-3.5 w-3.5 text-emerald-500" /> : <Pause className="h-3.5 w-3.5 text-amber-500" />}
            {paused ? 'Resume' : 'Pause'}
          </button>

          <button
            type="button"
            onClick={handleSpike}
            disabled={spikeBusy}
            title="Inject a temporary test spike on a demo node to verify live anomaly detection"
            className="flex h-8 items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-3 text-xs font-medium text-amber-700 dark:text-amber-300 transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <Zap className="h-3.5 w-3.5" />
            Test Spike
          </button>
        </div>
      </div>

      <div className={`grid grid-cols-1 ${compact ? 'md:grid-cols-2' : 'lg:grid-cols-2 xl:grid-cols-3'} gap-4`}>
        {signalsToRender.map((sig) => (
          <SingleChart
            key={sig}
            data={activeSeries}
            signal={sig}
            height={compact ? 175 : 225}
            showBrush={!compact}
            isDark={theme === 'dark'}
          />
        ))}
      </div>
    </div>
  );
}
