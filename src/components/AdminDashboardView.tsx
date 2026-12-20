import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Check,
  Clock,
  ExternalLink,
  Flag,
  FolderPlus,
  Globe,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {usePixora} from '../context/PixoraContext';
import type {
  DiscoveryStatsResponse,
  ExternalProviderId,
  LicenseVerificationStatus,
} from '../types/pixora';
import {fetchJsonChecked} from '../utils/apiClient';
import {formatCompactCount} from '../utils/wallpaperLogic';

type AdminTab = 'discovery' | 'moderation' | 'reports' | 'categories' | 'users';

export const AdminDashboardView: React.FC = () => {
  const {
    wallpapers,
    reports,
    categories,
    creators,
    moderateWallpaper,
    deleteWallpaper,
    resolveReport,
    addCategory,
    toggleCategoryEnabled,
    setSelectedWallpaper,
    refreshDiscoveredFeed,
    showToast,
  } = usePixora();
  const {isAdmin, isAuthenticated} = useAuth();

  const [tab, setTab] = useState<AdminTab>('discovery');
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // Global Discovery Engine admin state
  const [stats, setStats] = useState<DiscoveryStatsResponse | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importCategory, setImportCategory] = useState('Fantasy');
  const [importQuery, setImportQuery] = useState('');
  const [importPages, setImportPages] = useState(1);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduleInterval, setScheduleInterval] = useState(60);

  const loadStats = useCallback(async () => {
    setLoadingStats(true);
    setStatsError(null);
    try {
      const data = await fetchJsonChecked<DiscoveryStatsResponse>('/api/discovery/stats');
      setStats(data);
      setScheduleEnabled(data.schedule.enabled);
      setScheduleInterval(data.schedule.intervalMinutes);
    } catch (err) {
      setStatsError(
        err instanceof Error
          ? err.message
          : 'Unable to load discovery metrics from the server API.',
      );
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const handleRunImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setImporting(true);
    try {
      const activeProviders: ExternalProviderId[] = (stats?.byProvider ?? [])
        .filter((p) => p.configured)
        .map((p) => p.id);
      const data = await fetchJsonChecked<{
        stats?: DiscoveryStatsResponse;
        totalAdded: number;
        totalApproved: number;
        totalPending: number;
        totalDuplicates: number;
      }>('/api/discovery/import', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          category: importCategory,
          query: importQuery.trim() || undefined,
          providers: activeProviders.length > 0 ? activeProviders : undefined,
          pages: importPages,
          perPage: 6,
        }),
      });
      if (data.stats) setStats(data.stats);
      await refreshDiscoveredFeed();
      showToast(
        `Imported ${data.totalAdded} new (${data.totalApproved} approved, ${data.totalPending} pending, ${data.totalDuplicates} duplicates skipped)`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Import job failed.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleSaveSchedule = async () => {
    setSavingSchedule(true);
    try {
      await fetchJsonChecked('/api/discovery/schedule', {
        method: 'PUT',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          enabled: scheduleEnabled,
          intervalMinutes: scheduleInterval,
        }),
      });
      await loadStats();
      showToast(scheduleEnabled ? `Scheduled discovery active every ${scheduleInterval}m` : 'Scheduled discovery paused', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update discovery schedule', 'error');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleReviewRecord = async (id: string, status: LicenseVerificationStatus) => {
    try {
      const data = await fetchJsonChecked<{stats?: DiscoveryStatsResponse}>(
        `/api/discovery/records/${encodeURIComponent(id)}/status`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({status}),
        },
      );
      if (data.stats) setStats(data.stats);
      await refreshDiscoveredFeed();
      showToast(`License status updated to ${status.replace('_', ' ')}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update verification status.', 'error');
    }
  };

  const pendingWallpapers = useMemo(
    () => wallpapers.filter((w) => w.status === 'pending'),
    [wallpapers],
  );
  const openReports = useMemo(
    () => reports.filter((r) => r.status === 'open'),
    [reports],
  );
  const totalDownloads = useMemo(
    () => wallpapers.reduce((acc, w) => acc + w.downloadsCount, 0),
    [wallpapers],
  );

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    addCategory(newCatName, newCatDesc);
    setNewCatName('');
    setNewCatDesc('');
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 md:px-8 py-6 md:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#111318] dark:text-[#F4F5F8]">
            Admin Dashboard
          </h1>
          <p className="text-sm text-[#5A6072] dark:text-[#9CA3B8]">
            Global wallpaper discovery metrics, license compliance review, moderation queue, and categories.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadStats()}
          disabled={loadingStats}
          className="inline-flex items-center gap-1.5 rounded-lg border border-black/12 dark:border-white/15 bg-white dark:bg-[#14141D] hover:border-[#7C5CFF] px-3.5 py-2 text-xs font-medium shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingStats ? 'animate-spin' : ''}`} />
          Refresh metrics
        </button>
      </div>

      {!isAdmin && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-200">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {isAuthenticated
              ? 'Your signed-in account does not hold administrator privileges in Firestore security rules. Remote metadata writes require verified admin authorization.'
              : 'Previewing Admin Dashboard. Production Firestore writes to discovered_images, moderation, and job logs are strictly enforced via administrator security rules.'}
          </p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] w-fit">
        {(
          [
            {id: 'discovery', label: `Global Discovery (${stats?.totalDiscovered ?? 0})`},
            {id: 'moderation', label: `Uploads (${pendingWallpapers.length})`},
            {id: 'reports', label: `Reports (${openReports.length})`},
            {id: 'categories', label: `Categories (${categories.length})`},
            {id: 'users', label: `Users (${creators.length})`},
          ] as {id: AdminTab; label: string}[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium tabular-nums transition-colors ${
              tab === item.id
                ? 'bg-white dark:bg-[#1E1E2B] text-[#111318] dark:text-[#F4F5F8] shadow-sm'
                : 'text-[#5A6072] dark:text-[#9CA3B8]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* ── GLOBAL DISCOVERY ENGINE TAB ── */}
      {tab === 'discovery' && (
        <div className="space-y-6">
          {statsError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-200">
              <span className="font-semibold">Discovery API unavailable:</span> {statsError}
            </div>
          )}
          {/* 7 Discovery KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
            {[
              {label: 'Total discovered', value: stats?.totalDiscovered ?? 0},
              {label: 'Approved', value: stats?.approvedCount ?? 0, tone: 'text-emerald-600 dark:text-emerald-400'},
              {label: 'Pending license', value: stats?.pendingVerificationCount ?? 0, tone: 'text-amber-600 dark:text-amber-400'},
              {label: 'Excluded', value: stats?.excludedCount ?? 0, tone: 'text-rose-600 dark:text-rose-400'},
              {label: 'Duplicates skipped', value: stats?.duplicatesSkipped ?? 0},
              {label: 'API requests', value: stats?.totalApiRequests ?? 0},
              {label: 'Import failures', value: stats?.importFailures ?? 0, tone: (stats?.importFailures ?? 0) > 0 ? 'text-rose-500' : ''},
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-4"
              >
                <p className="text-[11px] text-[#6B7280] dark:text-[#8E95AA]">{kpi.label}</p>
                <p className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${kpi.tone || 'text-[#111318] dark:text-[#F4F5F8]'}`}>
                  {formatCompactCount(kpi.value)}
                </p>
              </div>
            ))}
          </div>

          {/* Manual Import Job Runner & Automated Schedule */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={(e) => void handleRunImport(e)}
              className="lg:col-span-7 rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#7C5CFF]" />
                <h2 className="font-display text-base font-semibold">Run Manual Discovery Job</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label htmlFor="import-cat" className="text-[11px] font-medium text-[#6B7280]">
                    Category
                  </label>
                  <select
                    id="import-cat"
                    value={importCategory}
                    onChange={(e) => setImportCategory(e.target.value)}
                    className="w-full rounded-lg border border-black/12 dark:border-white/15 bg-white dark:bg-[#1A1A26] px-3 py-2 text-xs"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label htmlFor="import-query" className="text-[11px] font-medium text-[#6B7280]">
                    Custom keywords (optional)
                  </label>
                  <input
                    id="import-query"
                    type="text"
                    value={importQuery}
                    onChange={(e) => setImportQuery(e.target.value)}
                    placeholder="Defaults to curated query for selected category…"
                    className="w-full rounded-lg border border-black/12 dark:border-white/15 bg-transparent px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <label htmlFor="import-pages" className="text-[#6B7280]">Pages per provider</label>
                  <select
                    id="import-pages"
                    value={importPages}
                    onChange={(e) => setImportPages(Number(e.target.value))}
                    className="rounded-lg border border-black/12 dark:border-white/15 bg-white dark:bg-[#1A1A26] px-2.5 py-1.5 text-xs"
                  >
                    <option value={1}>1 page</option>
                    <option value={2}>2 pages</option>
                    <option value={3}>3 pages</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={importing}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#7C5CFF] hover:bg-[#6D4DF2] disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white"
                >
                  {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                  {importing ? 'Importing…' : 'Start import job'}
                </button>
              </div>
            </form>

            <div className="lg:col-span-5 rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#3B82F6]" />
                <h2 className="font-display text-base font-semibold">Automated Schedule</h2>
              </div>

              <div className="flex items-center justify-between gap-3 text-xs">
                <label className="flex items-center gap-2 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scheduleEnabled}
                    onChange={(e) => setScheduleEnabled(e.target.checked)}
                    className="rounded accent-[#7C5CFF]"
                  />
                  Enable background discovery
                </label>

                <select
                  aria-label="Schedule interval"
                  value={scheduleInterval}
                  onChange={(e) => setScheduleInterval(Number(e.target.value))}
                  className="rounded-lg border border-black/12 dark:border-white/15 bg-white dark:bg-[#1A1A26] px-2.5 py-1.5 text-xs"
                >
                  <option value={15}>Every 15m</option>
                  <option value={30}>Every 30m</option>
                  <option value={60}>Every 1h</option>
                  <option value={360}>Every 6h</option>
                  <option value={1440}>Daily</option>
                </select>
              </div>

              <p className="text-[11px] text-[#6B7280] dark:text-[#8E95AA] leading-relaxed">
                Stores only verified metadata &amp; remote preview links — never bulk-copies external images into Firebase Storage.
              </p>

              <button
                type="button"
                disabled={savingSchedule}
                onClick={() => void handleSaveSchedule()}
                className="rounded-lg border border-black/12 dark:border-white/15 hover:border-[#7C5CFF] px-3.5 py-2 text-xs font-medium disabled:opacity-60"
              >
                {savingSchedule ? 'Saving…' : 'Save schedule'}
              </button>
            </div>
          </div>

          {/* Images by Provider & API Limits Table */}
          <div className="space-y-3">
            <h2 className="font-display text-base font-semibold">Images by Provider &amp; API Limits</h2>
            <div className="overflow-x-auto rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-black/[0.06] dark:border-white/[0.08] text-[#6B7280] dark:text-[#8E95AA]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Provider</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Discovered</th>
                    <th className="py-3 px-4 font-semibold">Approved / Pending</th>
                    <th className="py-3 px-4 font-semibold">API Calls / Fails</th>
                    <th className="py-3 px-4 font-semibold">Rate Remaining</th>
                    <th className="py-3 px-4 font-semibold">Storage Policy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                  {(stats?.byProvider ?? []).map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#111318] dark:text-[#F4F5F8]">{p.name}</p>
                        <p className="text-[11px] text-[#6B7280] truncate max-w-xs">{p.legalSummary}</p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {p.configured ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">Active</span>
                        ) : (
                          <span className="text-amber-600 dark:text-amber-400 font-medium">
                            Key required ({p.envVarName})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums">{p.itemsDiscovered}</td>
                      <td className="py-3 px-4 font-mono tabular-nums">
                        {p.itemsApproved} / {p.itemsPending}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums">
                        {p.requestsMade} / {p.requestsFailed}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums">
                        {p.rateLimitRemaining !== null
                          ? `${p.rateLimitRemaining}${p.rateLimitLimit ? ` / ${p.rateLimitLimit}` : ''}`
                          : '—'}
                      </td>
                      <td className="py-3 px-4 text-[#5A6072] dark:text-[#9CA3B8] whitespace-nowrap">
                        {p.allowsLocalStorageCache ? 'Metadata + optional' : 'Remote CDN only'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* License Verification Review Queue */}
          <div className="space-y-3">
            <h2 className="font-display text-base font-semibold">
              License Verification Queue ({stats?.pendingRecords.length ?? 0})
            </h2>
            {!stats?.pendingRecords.length ? (
              <div className="rounded-2xl border border-dashed border-black/15 dark:border-white/15 py-10 text-center text-xs text-[#6B7280] dark:text-[#8E95AA]">
                No pending NC/ND or ambiguous license records waiting for review.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {stats.pendingRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-4 flex gap-4"
                  >
                    <img
                      src={rec.previewUrl}
                      alt={rec.title}
                      referrerPolicy="no-referrer"
                      className="w-20 h-24 rounded-xl object-cover bg-[#1A1A26] shrink-0"
                    />
                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm truncate">{rec.title}</p>
                        <p className="text-[11px] text-[#6B7280] mt-0.5 capitalize">
                          {rec.sourceProvider} · {rec.licenseName} · {rec.creator}
                        </p>
                        {rec.exclusionReason && (
                          <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
                            {rec.exclusionReason}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleReviewRecord(rec.id, 'approved')}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#7C5CFF] hover:bg-[#6D4DF2] px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          <Check className="w-3 h-3" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReviewRecord(rec.id, 'excluded')}
                          className="inline-flex items-center gap-1 rounded-lg border border-black/12 dark:border-white/15 px-2.5 py-1 text-[11px] font-medium hover:border-rose-500 hover:text-rose-500"
                        >
                          <X className="w-3 h-3" />
                          Exclude
                        </button>
                        <a
                          href={rec.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[#3B82F6] hover:underline ml-auto"
                        >
                          Source
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Discovery Runs Log */}
          {stats && stats.recentJobs.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-base font-semibold">Recent Discovery Runs</h2>
              <div className="overflow-x-auto rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-black/[0.06] dark:border-white/[0.08] text-[#6B7280] dark:text-[#8E95AA]">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Trigger</th>
                      <th className="py-2.5 px-4 font-semibold">Query</th>
                      <th className="py-2.5 px-4 font-semibold">Category</th>
                      <th className="py-2.5 px-4 font-semibold">New</th>
                      <th className="py-2.5 px-4 font-semibold">Duplicates</th>
                      <th className="py-2.5 px-4 font-semibold">Failures</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                    {stats.recentJobs.slice(0, 10).map((job) => (
                      <tr key={job.id}>
                        <td className="py-2.5 px-4 capitalize font-medium">{job.trigger}</td>
                        <td className="py-2.5 px-4 text-[#5A6072] dark:text-[#9CA3B8] truncate max-w-[200px]">{job.query}</td>
                        <td className="py-2.5 px-4">{job.category}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums">{job.discovered}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums">{job.duplicatesSkipped}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums">{job.failures}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── UPLOAD MODERATION QUEUE ── */}
      {tab === 'moderation' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-5">
              <p className="text-xs text-[#6B7280] dark:text-[#8E95AA]">Pending review</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">{pendingWallpapers.length}</p>
            </div>
            <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-5">
              <p className="text-xs text-[#6B7280] dark:text-[#8E95AA]">Open reports</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">{openReports.length}</p>
            </div>
            <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-5">
              <p className="text-xs text-[#6B7280] dark:text-[#8E95AA]">Total library</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">{wallpapers.length}</p>
            </div>
            <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-5">
              <p className="text-xs text-[#6B7280] dark:text-[#8E95AA]">Total downloads</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">{formatCompactCount(totalDownloads)}</p>
            </div>
          </div>

          {pendingWallpapers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-black/15 dark:border-white/15 py-12 text-center text-sm text-[#6B7280] dark:text-[#8E95AA]">
              All submitted wallpapers have been reviewed.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pendingWallpapers.map((wp) => (
                <div
                  key={wp.id}
                  className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-4 flex gap-4"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedWallpaper(wp)}
                    className="w-24 h-28 rounded-xl overflow-hidden bg-[#1A1A26] shrink-0"
                  >
                    <img src={wp.thumbnailUrl} alt={wp.title} className="w-full h-full object-cover" />
                  </button>
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-semibold truncate">{wp.title}</h3>
                      <p className="text-xs text-[#6B7280] dark:text-[#8E95AA] mt-0.5 tabular-nums">
                        {wp.category} · {wp.width}×{wp.height} · by {wp.creatorName}
                      </p>
                      <p className="text-xs text-[#4B5263] dark:text-[#B4BAC9] mt-1 line-clamp-2">{wp.description}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => moderateWallpaper(wp.id, 'approved')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#7C5CFF] hover:bg-[#6D4DF2] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => moderateWallpaper(wp.id, 'rejected')}
                        className="inline-flex items-center gap-1 rounded-lg border border-black/12 dark:border-white/15 px-3 py-1.5 text-xs font-medium hover:border-rose-500 hover:text-rose-500"
                      >
                        <X className="w-3.5 h-3.5" />
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteWallpaper(wp.id)}
                        aria-label={`Delete ${wp.title}`}
                        className="p-1.5 rounded-lg text-[#6B7280] hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── REPORTS ── */}
      {tab === 'reports' && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-black/15 dark:border-white/15 py-12 text-center text-sm text-[#6B7280]">
              No reports on file.
            </div>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <Flag className="w-3.5 h-3.5 text-rose-500" />
                    <span className="font-semibold text-[#111318] dark:text-[#F4F5F8]">{rep.targetTitle}</span>
                    <span className="text-[#6B7280]">· {rep.reason}</span>
                    <span className="text-[#6B7280] capitalize">· {rep.status}</span>
                  </div>
                  <p className="text-xs text-[#4B5263] dark:text-[#B4BAC9]">
                    {rep.details || 'No extra details provided.'} — reported by {rep.reporterName}
                  </p>
                </div>
                {rep.status === 'open' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => resolveReport(rep.id, 'resolved', true)}
                      className="rounded-lg bg-rose-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-rose-700"
                    >
                      Remove content
                    </button>
                    <button
                      type="button"
                      onClick={() => resolveReport(rep.id, 'dismissed', false)}
                      className="rounded-lg border border-black/12 dark:border-white/15 px-3 py-1.5 text-xs font-medium"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* ── CATEGORIES ── */}
      {tab === 'categories' && (
        <div className="space-y-5">
          <form onSubmit={handleAddCategory} className="flex flex-col sm:flex-row gap-3 max-w-2xl">
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category name"
              className="flex-1 rounded-lg border border-black/12 dark:border-white/15 bg-white dark:bg-[#13131C] px-3.5 py-2 text-sm focus:outline-none focus:border-[#7C5CFF]"
            />
            <input
              type="text"
              value={newCatDesc}
              onChange={(e) => setNewCatDesc(e.target.value)}
              placeholder="Short description"
              className="flex-1 rounded-lg border border-black/12 dark:border-white/15 bg-white dark:bg-[#13131C] px-3.5 py-2 text-sm focus:outline-none focus:border-[#7C5CFF]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#7C5CFF] hover:bg-[#6D4DF2] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Add category
            </button>
          </form>

          <div className="overflow-x-auto rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/[0.06] dark:border-white/[0.08] text-[#6B7280] dark:text-[#8E95AA]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Slug</th>
                  <th className="py-3 px-4 font-semibold">Wallpapers</th>
                  <th className="py-3 px-4 font-semibold">Visibility</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {categories.map((cat) => {
                  const count = wallpapers.filter((w) => w.category === cat.name).length;
                  return (
                    <tr key={cat.id}>
                      <td className="py-3 px-4 font-medium text-[#111318] dark:text-[#F4F5F8]">{cat.name}</td>
                      <td className="py-3 px-4 font-mono text-[#6B7280]">{cat.slug}</td>
                      <td className="py-3 px-4 font-mono tabular-nums">{count}</td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => toggleCategoryEnabled(cat.id)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                            cat.enabled
                              ? 'bg-[#3B82F6]/15 text-[#3B82F6]'
                              : 'bg-black/10 dark:bg-white/10 text-[#6B7280]'
                          }`}
                        >
                          {cat.enabled ? 'Enabled' : 'Hidden'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── USERS ── */}
      {tab === 'users' && (
        <div className="overflow-x-auto rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-black/[0.06] dark:border-white/[0.08] text-[#6B7280] dark:text-[#8E95AA]">
              <tr>
                <th className="py-3 px-4 font-semibold">Creator</th>
                <th className="py-3 px-4 font-semibold">Handle</th>
                <th className="py-3 px-4 font-semibold">Followers</th>
                <th className="py-3 px-4 font-semibold">Uploads</th>
                <th className="py-3 px-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
              {creators.map((c) => (
                <tr key={c.uid}>
                  <td className="py-3 px-4 font-medium text-[#111318] dark:text-[#F4F5F8]">{c.displayName}</td>
                  <td className="py-3 px-4 font-mono text-[#6B7280]">@{c.username}</td>
                  <td className="py-3 px-4 font-mono tabular-nums">{formatCompactCount(c.followersCount)}</td>
                  <td className="py-3 px-4 font-mono tabular-nums">{c.uploadsCount}</td>
                  <td className="py-3 px-4 text-[#5A6072] dark:text-[#9CA3B8]">
                    {c.verified ? 'Verified' : 'Standard'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
