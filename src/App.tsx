import { useCallback, useEffect, useRef, useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { KpiCards } from './components/KpiCards';
import { TelemetryGlobe } from './components/TelemetryGlobe';
import { TelemetryCharts } from './components/TelemetryCharts';
import { DiagnosisPanel } from './components/DiagnosisPanel';
import { EventsTable } from './components/EventsTable';
import { DatabaseSourcesView } from './components/DatabaseSourcesView';
import { DatasetExplorerView } from './components/DatasetExplorerView';
import { AnomalyDetectionView, RootCauseView } from './components/AnomalyAndRootCauseViews';
import { ReportsView, SettingsView } from './components/ReportsAndAuditView';
import { api } from './utils/api';
import type {
  EnvironmentId,
  InvestigationReport,
  NavSection,
  NotificationItem,
  SignalKey,
  TelemetrySnapshot,
  TimeRange,
} from './types/telemetry';

const SECTION_TITLES: Record<NavSection, string> = {
  overview: 'Overview',
  'live-monitor': 'Live Monitor',
  'database-sources': 'Database Sources',
  'dataset-explorer': 'Dataset Explorer',
  'anomaly-detection': 'Anomaly Detection',
  'ai-investigation': 'AI Investigation',
  'root-cause': 'Root Cause Analysis',
  reports: 'Reports',
  settings: 'Settings',
};

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('car_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [environment, setEnvironment] = useState<EnvironmentId>('production');
  const [timeRange, setTimeRange] = useState<TimeRange>('15m');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('local-host-01');

  const [snapshot, setSnapshot] = useState<TelemetrySnapshot | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [streamPaused, setStreamPaused] = useState(false);
  const [eventsRefresh, setEventsRefresh] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const [reports, setReports] = useState<InvestigationReport[]>([]);
  const [latestReport, setLatestReport] = useState<InvestigationReport | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const seenEventIdsRef = useRef<Set<string>>(new Set());
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);

  // Sync Tailwind v4 class-based dark mode on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('car_theme', theme);
  }, [theme]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3600);
  }, []);

  const ingestNotificationsFromSnapshot = useCallback((snap: TelemetrySnapshot) => {
    const newlySeen: NotificationItem[] = [];
    for (const evt of snap.recentEvents.slice(0, 6)) {
      if (!seenEventIdsRef.current.has(evt.id) && (evt.severity === 'CRITICAL' || evt.severity === 'HIGH')) {
        seenEventIdsRef.current.add(evt.id);
        newlySeen.push({
          id: evt.id,
          timestamp: evt.timestamp,
          title: `${evt.severity}: ${evt.signalLabel}`,
          detail: `${evt.nodeName} — ${evt.details}`,
          severity: evt.severity,
          read: false,
        });
      }
    }
    if (newlySeen.length > 0) {
      setNotifications((prev) => [...newlySeen, ...prev].slice(0, 20));
    }
  }, []);

  // Load initial snapshot + reports
  const fetchSnapshot = useCallback(async (env: EnvironmentId, rng: TimeRange) => {
    try {
      const snap = await api.getSnapshot(env, rng);
      setSnapshot(snap);
      setStreamPaused(snap.paused);
      ingestNotificationsFromSnapshot(snap);
      setEventsRefresh((c) => c + 1);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to fetch telemetry snapshot.');
    }
  }, [ingestNotificationsFromSnapshot, showToast]);

  useEffect(() => {
    fetchSnapshot(environment, timeRange);
  }, [environment, timeRange, fetchSnapshot]);

  useEffect(() => {
    api.getReports()
      .then((res) => {
        setReports(res.items);
        if (res.items.length > 0) setLatestReport(res.items[0]);
      })
      .catch(() => {});
  }, []);

  // Real WebSocket streaming connection to /ws/telemetry with automatic reconnection
  const envRef = useRef(environment);
  const rangeRef = useRef(timeRange);
  envRef.current = environment;
  rangeRef.current = timeRange;

  useEffect(() => {
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/telemetry`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) return;
        setWsConnected(true);
      };

      ws.onmessage = (event) => {
        if (unmounted) return;
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'telemetry:state') {
            setStreamPaused(Boolean(msg.paused));
            return;
          }
          if (msg.type === 'telemetry:init' || msg.type === 'telemetry:tick') {
            if (envRef.current === 'production' && rangeRef.current === '15m') {
              const snap = msg.data as TelemetrySnapshot;
              setSnapshot(snap);
              setStreamPaused(snap.paused);
              ingestNotificationsFromSnapshot(snap);
              setEventsRefresh((c) => c + 1);
            } else {
              // Fetch scaled view for non-default env/range on tick
              api
                .getSnapshot(envRef.current, rangeRef.current)
                .then((scaled) => {
                  if (!unmounted) {
                    setSnapshot(scaled);
                    setStreamPaused(scaled.paused);
                    setEventsRefresh((c) => c + 1);
                  }
                })
                .catch(() => {});
            }
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setWsConnected(false);
        reconnectTimerRef.current = window.setTimeout(connect, 2500);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current !== null) clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
  }, [ingestNotificationsFromSnapshot]);

  const handleTogglePause = async () => {
    try {
      if (streamPaused) {
        await api.resumeStream();
        setStreamPaused(false);
        showToast('Telemetry stream resumed.');
      } else {
        await api.pauseStream();
        setStreamPaused(true);
        showToast('Telemetry stream paused.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update stream state.');
    }
  };

  const handleInjectSpike = async (nodeId: string, signal: SignalKey) => {
    try {
      const res = await api.injectSpike(nodeId, signal, 6, 1.0);
      setSelectedNodeId(nodeId);
      showToast(res.message);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to trigger spike test.');
    }
  };

  const handleRunInvestigation = async (nodeId: string, env: EnvironmentId): Promise<InvestigationReport> => {
    const report = await api.runInvestigation({ nodeId, environment: env });
    setLatestReport(report);
    setReports((prev) => [report, ...prev]);
    setEventsRefresh((c) => c + 1);
    showToast(
      report.aiStatus === 'SUCCESS'
        ? `Investigation ${report.id} completed via Gemini (${Math.round(report.confidence * 100)}% conf.).`
        : `Empirical analysis saved (${report.id}). Gemini synthesis unavailable.`
    );
    return report;
  };

  const handleInvestigateNode = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    setActiveSection('ai-investigation');
  };

  const handleDeleteReport = async (id: string) => {
    try {
      await api.deleteReport(id);
      setReports((prev) => {
        const next = prev.filter((r) => r.id !== id);
        if (latestReport?.id === id) setLatestReport(next[0] ?? null);
        return next;
      });
    } catch {
      showToast('Failed to delete report.');
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F4F7FB] dark:bg-[#070B14] text-slate-900 dark:text-slate-100 transition-colors">
      <Sidebar
        active={activeSection}
        onSelect={setActiveSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        anomalyCount={snapshot?.kpis.anomaliesDelta ?? 0}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          environment={environment}
          onChangeEnvironment={(env) => setEnvironment(env)}
          wsConnected={wsConnected}
          streamPaused={streamPaused}
          lastSync={snapshot?.lastSync ?? ''}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          notifications={notifications}
          onMarkAllRead={() => setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))}
          activeTitle={SECTION_TITLES[activeSection]}
        />

        <main className="flex-1 p-4 sm:p-6 space-y-6 max-w-[1600px] w-full mx-auto">
          {!snapshot ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-28 rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] animate-pulse"
                />
              ))}
            </div>
          ) : (
            <>
              {/* Subtle transparent provenance note on Overview */}
              {activeSection === 'overview' && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      Host collector <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">local-host-01</span> is streaming <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">LIVE DATA</span> · Regional topology nodes are labeled <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">DEMO DATA</span> until Prometheus is attached.
                    </span>
                    <span className="font-mono text-[11px] tabular-nums">
                      Env: {environment} · Read-only enforced
                    </span>
                  </div>

                  <KpiCards
                    kpis={snapshot.kpis}
                    onSelectSection={(sec) => setActiveSection(sec)}
                  />

                  {/* Primary asymmetric split: 3D Globe + AI Diagnosis Panel */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                    <div className="xl:col-span-7 flex flex-col">
                      <TelemetryGlobe
                        nodes={snapshot.nodes}
                        selectedNodeId={selectedNodeId}
                        onSelectNode={setSelectedNodeId}
                        onInvestigateNode={handleInvestigateNode}
                        theme={theme}
                      />
                    </div>
                    <div className="xl:col-span-5 flex flex-col">
                      <DiagnosisPanel
                        nodes={snapshot.nodes}
                        selectedNodeId={selectedNodeId}
                        onSelectNode={setSelectedNodeId}
                        activeDiagnosis={snapshot.activeDiagnosis}
                        latestReport={latestReport}
                        onRunInvestigation={handleRunInvestigation}
                        environment={environment}
                        compact
                      />
                    </div>
                  </div>

                  {/* Live Telemetry Charts */}
                  <TelemetryCharts
                    nodes={snapshot.nodes}
                    selectedNodeId={selectedNodeId}
                    onSelectNode={setSelectedNodeId}
                    seriesByNode={snapshot.seriesByNode}
                    aggregateSeries={snapshot.aggregateSeries}
                    timeRange={timeRange}
                    onChangeTimeRange={setTimeRange}
                    paused={streamPaused}
                    onTogglePause={handleTogglePause}
                    onInjectSpike={handleInjectSpike}
                    compact
                    theme={theme}
                  />

                  {/* Recent Events Table */}
                  <EventsTable
                    refreshSignal={eventsRefresh}
                    compact
                    onInvestigateNode={handleInvestigateNode}
                  />
                </>
              )}

              {activeSection === 'live-monitor' && (
                <div className="space-y-6">
                  <TelemetryCharts
                    nodes={snapshot.nodes}
                    selectedNodeId={selectedNodeId}
                    onSelectNode={setSelectedNodeId}
                    seriesByNode={snapshot.seriesByNode}
                    aggregateSeries={snapshot.aggregateSeries}
                    timeRange={timeRange}
                    onChangeTimeRange={setTimeRange}
                    paused={streamPaused}
                    onTogglePause={handleTogglePause}
                    onInjectSpike={handleInjectSpike}
                    theme={theme}
                  />
                  <EventsTable
                    refreshSignal={eventsRefresh}
                    onInvestigateNode={handleInvestigateNode}
                  />
                </div>
              )}

              {activeSection === 'database-sources' && <DatabaseSourcesView />}

              {activeSection === 'dataset-explorer' && <DatasetExplorerView />}

              {activeSection === 'anomaly-detection' && (
                <AnomalyDetectionView
                  anomalies={snapshot.anomalies}
                  onInvestigateNode={handleInvestigateNode}
                />
              )}

              {activeSection === 'ai-investigation' && (
                <DiagnosisPanel
                  nodes={snapshot.nodes}
                  selectedNodeId={selectedNodeId}
                  onSelectNode={setSelectedNodeId}
                  activeDiagnosis={snapshot.activeDiagnosis}
                  latestReport={latestReport}
                  onRunInvestigation={handleRunInvestigation}
                  environment={environment}
                />
              )}

              {activeSection === 'root-cause' && (
                <RootCauseView
                  nodes={snapshot.nodes}
                  selectedNodeId={selectedNodeId}
                  onSelectNode={setSelectedNodeId}
                  environment={environment}
                  latestReport={latestReport}
                  onRunInvestigation={handleRunInvestigation}
                />
              )}

              {activeSection === 'reports' && (
                <ReportsView reports={reports} onDeleteReport={handleDeleteReport} />
              )}

              {activeSection === 'settings' && (
                <SettingsView
                  theme={theme}
                  onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Transient feedback toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-sm rounded-md border border-slate-200 dark:border-[#24324D] bg-white dark:bg-[#0E1525] px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-slate-100 shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
