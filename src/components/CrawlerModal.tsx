import React from 'react';
import { Activity, Pause, Play, RefreshCw, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatRelativeTime } from '../lib/time.ts';

export const CrawlerModal: React.FC = () => {
  const { crawlerOpen, setCrawlerOpen, crawlerStatus, triggerCrawl, showToast } = useApp();

  if (!crawlerOpen) return null;

  const toggleAutopilot = async () => {
    const nextEnabled = !crawlerStatus?.autopilotEnabled;
    await fetch('/api/crawler/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: nextEnabled }),
    });
    showToast(nextEnabled ? 'Autopilot auto-crawler resumed' : 'Autopilot paused');
  };

  const setIntervalSec = async (sec: number) => {
    await fetch('/api/crawler/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ intervalSeconds: sec }),
    });
    showToast(`Auto-crawl interval set to every ${Math.round(sec / 60)} min`);
  };

  const sources = crawlerStatus ? Object.values(crawlerStatus.sources) : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setCrawlerOpen(false);
      }}
    >
      <div className="relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl liquid-glass-strong">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--mp-border)] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--mp-accent-soft)] text-[var(--mp-accent)]">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--mp-text)]">
                Autopilot Multi-Site Crawler
              </h2>
              <p className="text-xs text-[var(--mp-text-muted)]">
                {(crawlerStatus?.englishReadyCount || 0).toLocaleString()} English-ready ·{' '}
                {(crawlerStatus?.totalSeries || 0).toLocaleString()} total · Cycle #
                {crawlerStatus?.cycleCount || 0}
                {crawlerStatus?.lastCycleAt
                  ? ` · Synced ${formatRelativeTime(crawlerStatus.lastCycleAt)}`
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCrawlerOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--mp-border)] bg-white/[0.03] p-3.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleAutopilot}
                className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  crawlerStatus?.autopilotEnabled
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                }`}
              >
                {crawlerStatus?.autopilotEnabled ? (
                  <>
                    <Pause className="h-3.5 w-3.5" /> Autopilot Active
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" /> Autopilot Paused
                  </>
                )}
              </button>

              <div className="flex items-center gap-1 rounded-full bg-white/5 p-1">
                {[
                  [60, '1m'],
                  [180, '3m'],
                  [300, '5m'],
                  [900, '15m'],
                ].map(([sec, label]) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setIntervalSec(Number(sec))}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                      crawlerStatus?.intervalSeconds === sec
                        ? 'bg-[var(--mp-accent)] text-white'
                        : 'text-[var(--mp-text-muted)] hover:text-[var(--mp-text)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={crawlerStatus?.isRunning}
              onClick={triggerCrawl}
              className="flex items-center gap-1.5 rounded-full bg-[var(--mp-accent)] px-4 py-1.5 text-xs font-bold text-white shadow disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${crawlerStatus?.isRunning ? 'animate-spin' : ''}`}
              />
              {crawlerStatus?.isRunning ? 'Crawling...' : 'Sync All Sites Now'}
            </button>
          </div>

          {/* 6 Live Sites Status Grid */}
          <div>
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--mp-text-muted)]">
              Connected Manga Sites ({sources.length})
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {sources.map((src) => (
                <div
                  key={src.id}
                  className="rounded-2xl border border-[var(--mp-border)] bg-white/[0.03] p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[var(--mp-text)]">{src.name}</span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        src.status === 'healthy'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : src.status === 'crawling'
                            ? 'bg-sky-500/15 text-sky-300'
                            : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          src.status === 'healthy'
                            ? 'bg-emerald-400'
                            : src.status === 'crawling'
                              ? 'animate-ping bg-sky-400'
                              : 'bg-rose-400'
                        }`}
                      />
                      {src.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--mp-text-muted)]">{src.description}</p>
                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-[var(--mp-text-muted)]">
                    <span>{src.itemCount} titles indexed</span>
                    <span>{src.latencyMs ? `${src.latencyMs} ms` : 'Ready'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Live Crawler Stream Log */}
          <div>
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--mp-text-muted)]">
              Live Activity Feed
            </div>
            <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-2xl border border-[var(--mp-border)] bg-black/25 p-3 font-mono text-[11px]">
              {(crawlerStatus?.recentLogs || []).map((log) => (
                <div key={log.id} className="flex items-start gap-2 text-[var(--mp-text-muted)]">
                  <span className="shrink-0 opacity-60">
                    {new Date(log.time).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                  <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.2 text-[10px] font-semibold uppercase text-[var(--mp-accent)]">
                    {log.source}
                  </span>
                  <span className="text-[var(--mp-text)]">{log.message}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
