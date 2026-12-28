import { useState, useRef, useEffect } from 'react';
import { Bell, Lock, Menu, Moon, Sun, Check } from 'lucide-react';
import type { EnvironmentId, NotificationItem } from '../types/telemetry';

interface TopBarProps {
  environment: EnvironmentId;
  onChangeEnvironment: (env: EnvironmentId) => void;
  wsConnected: boolean;
  streamPaused: boolean;
  lastSync: string;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenMobileMenu: () => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  activeTitle: string;
}

const AVATAR_URL = '/src/assets/images/operator_avatar_1797748977960.jpg';

export function TopBar({
  environment,
  onChangeEnvironment,
  wsConnected,
  streamPaused,
  lastSync,
  theme,
  onToggleTheme,
  onOpenMobileMenu,
  notifications,
  onMarkAllRead,
  activeTitle,
}: TopBarProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const syncFormatted = lastSync
    ? new Date(lastSync).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '--:--:--';

  const statusLabel = !wsConnected ? 'OFFLINE' : streamPaused ? 'PAUSED' : 'LIVE';
  const statusColor = !wsConnected
    ? 'text-red-600 dark:text-red-400'
    : streamPaused
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-emerald-600 dark:text-emerald-400';

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-slate-200 dark:border-[#1E2942] bg-white/95 dark:bg-[#0A101E]/95 px-4 sm:px-6 flex items-center justify-between gap-4">
      {/* Left: mobile menu + current view title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open menu"
          className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white rounded-md"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="font-display text-[15px] sm:text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
          {activeTitle}
        </h1>
      </div>

      {/* Right: status controls, environment, theme, notifications, profile */}
      <div className="flex items-center gap-3 sm:gap-5 shrink-0">
        {/* Environment Selector */}
        <label className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="sr-only">Environment</span>
          <select
            value={environment}
            onChange={(e) => onChangeEnvironment(e.target.value as EnvironmentId)}
            aria-label="Environment selector"
            className="h-8 rounded-md border border-slate-200 dark:border-[#24324D] bg-slate-50 dark:bg-[#0E1525] px-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          >
            <option value="production">Production</option>
            <option value="staging">Staging</option>
            <option value="development">Development</option>
          </select>
        </label>

        {/* Honest connection & security metadata (unboxed typography, zero pills) */}
        <div className="hidden md:flex items-center gap-3 text-xs font-mono tabular-nums whitespace-nowrap">
          <span className={`flex items-center gap-1.5 font-semibold ${statusColor}`} title="WebSocket telemetry stream status (host collector is LIVE; regional cluster nodes are labeled DEMO DATA)">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
            {statusLabel}
          </span>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
          <span className="flex items-center gap-1 text-slate-600 dark:text-slate-300" title="All database and telemetry connections operate in strict read-only mode">
            <Lock className="h-3 w-3 text-cyan-600 dark:text-cyan-400" />
            READ-ONLY
          </span>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
          <span className="text-slate-500 dark:text-slate-400" title="Last synchronization timestamp">
            Sync {syncFormatted}
          </span>
        </div>

        {/* Theme toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 dark:border-[#24324D] text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#141D31] dark:hover:text-white transition-colors"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {/* Notification center */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            aria-label="Notifications"
            className="relative flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 dark:border-[#24324D] text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#141D31] dark:hover:text-white transition-colors"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-mono font-semibold text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-lg border border-slate-200 dark:border-[#24324D] bg-white dark:bg-[#0E1525] shadow-xl overflow-hidden z-50">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-[#1E2942]">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Notifications ({unreadCount} unread)
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-cyan-400 hover:underline"
                  >
                    <Check className="h-3 w-3" />
                    Mark read
                  </button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1E2942]">
                {notifications.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    No active alerts.
                  </p>
                ) : (
                  notifications.slice(0, 10).map((n) => (
                    <div
                      key={n.id}
                      className={`px-4 py-3 text-xs ${n.read ? 'opacity-65' : 'bg-blue-50/50 dark:bg-blue-500/5'}`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span
                          className={`font-semibold ${
                            n.severity === 'CRITICAL'
                              ? 'text-red-600 dark:text-red-400'
                              : n.severity === 'HIGH'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-cyan-600 dark:text-cyan-400'
                          }`}
                        >
                          {n.title}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                          {new Date(n.timestamp).toLocaleTimeString([], { hour12: false })}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{n.detail}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User profile */}
        <div className="flex items-center gap-2.5 pl-1 border-l border-slate-200 dark:border-[#1E2942]">
          {!avatarError ? (
            <img
              src={AVATAR_URL}
              alt="Site Reliability Lead profile avatar"
              referrerPolicy="no-referrer"
              onError={() => setAvatarError(true)}
              className="h-8 w-8 rounded-md object-cover border border-slate-200 dark:border-[#24324D]"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-600/15 text-blue-600 dark:text-cyan-300 text-xs font-semibold">
              SR
            </div>
          )}
          <div className="hidden xl:flex flex-col leading-tight">
            <span className="text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
              SRE Console
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Read-Only Lead
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
