import {
  Activity,
  AlertTriangle,
  Brain,
  ChevronLeft,
  ChevronRight,
  Database,
  FileBarChart2,
  GitBranch,
  LayoutDashboard,
  Settings,
  Table2,
  X,
} from 'lucide-react';
import type { NavSection } from '../types/telemetry';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  anomalyCount: number;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'live-monitor', label: 'Live Monitor', icon: Activity },
  { id: 'database-sources', label: 'Database Sources', icon: Database },
  { id: 'dataset-explorer', label: 'Dataset Explorer', icon: Table2 },
  { id: 'anomaly-detection', label: 'Anomaly Detection', icon: AlertTriangle },
  { id: 'ai-investigation', label: 'AI Investigation', icon: Brain },
  { id: 'root-cause', label: 'Root Cause Analysis', icon: GitBranch },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  active,
  onSelect,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  anomalyCount,
}: SidebarProps) {
  const handlePick = (id: NavSection) => {
    onSelect(id);
    onCloseMobile();
  };

  const renderContent = (isMobile: boolean) => {
    const isNarrow = collapsed && !isMobile;
    return (
      <div className="flex h-full flex-col bg-white dark:bg-[#0A101E] border-r border-slate-200 dark:border-[#1E2942] transition-colors">
        <div className={`flex h-16 items-center border-b border-slate-200 dark:border-[#1E2942] px-4 ${isNarrow ? 'justify-center' : 'justify-between'}`}>
          {!isNarrow ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white">
                <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
                  <circle cx="12" cy="12" r="2.5" fill="currentColor" />
                </svg>
              </div>
              <span className="font-display text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
                CheckAllRounder
              </span>
            </div>
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-600 text-white">
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2.2">
                <circle cx="12" cy="12" r="9" />
                <circle cx="12" cy="12" r="2.5" fill="currentColor" />
              </svg>
            </div>
          )}

          {isMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-md"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handlePick(item.id)}
                title={isNarrow ? item.label : undefined}
                className={`group flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-[13px] font-medium transition-colors duration-150 whitespace-nowrap ${
                  isNarrow ? 'justify-center px-2' : ''
                } ${
                  isActive
                    ? 'bg-blue-600/10 text-blue-700 dark:bg-blue-500/15 dark:text-cyan-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#141D31] dark:hover:text-slate-100'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive
                      ? 'text-blue-600 dark:text-cyan-400'
                      : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
                  }`}
                />
                {!isNarrow && (
                  <span className="flex-1 text-left truncate">{item.label}</span>
                )}
                {!isNarrow && item.id === 'anomaly-detection' && anomalyCount > 0 && (
                  <span className="font-mono text-[11px] tabular-nums text-amber-600 dark:text-amber-400">
                    {anomalyCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {!isMobile && (
          <div className="border-t border-slate-200 dark:border-[#1E2942] p-3">
            <button
              type="button"
              onClick={onToggleCollapse}
              className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#141D31] dark:hover:text-slate-100 transition-colors whitespace-nowrap ${
                isNarrow ? 'justify-center px-2' : ''
              }`}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4 shrink-0" />
              ) : (
                <>
                  <ChevronLeft className="h-4 w-4 shrink-0" />
                  <span>Collapse Sidebar</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[68px]' : 'w-[244px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderContent(false)}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Close overlay"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-950/60"
          />
          <aside className="relative z-10 w-[264px] max-w-[82vw] h-full shadow-2xl">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
