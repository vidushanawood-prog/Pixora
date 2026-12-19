import React, {useMemo, useState} from 'react';
import {Check, Flag, FolderPlus, ShieldAlert, Trash2, X} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {usePixora} from '../context/PixoraContext';
import {formatCompactCount} from '../utils/wallpaperLogic';

type AdminTab = 'moderation' | 'reports' | 'categories' | 'users';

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
  } = usePixora();
  const {isAdmin, isAuthenticated} = useAuth();

  const [tab, setTab] = useState<AdminTab>('moderation');
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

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
      <div className="space-y-2">
        <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#111318] dark:text-[#F4F5F8]">
          Admin Dashboard
        </h1>
        <p className="text-sm text-[#5A6072] dark:text-[#9CA3B8]">
          Moderation queue, abuse reports, category management, and creator oversight.
        </p>
      </div>

      {!isAdmin && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-200">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {isAuthenticated
              ? 'Your signed-in account does not hold administrator privileges in Firestore security rules. Remote moderation writes require verified admin authorization in /admins/{uid}. Changes made here apply only to your local preview.'
              : 'Previewing Admin Dashboard locally. Production moderation writes are strictly enforced server-side via Firestore security rules and verified administrator accounts.'}
          </p>
        </div>
      )}

      {/* Platform KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-5">
          <p className="text-xs text-[#6B7280] dark:text-[#8E95AA]">Pending review</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#111318] dark:text-[#F4F5F8] tabular-nums">
            {pendingWallpapers.length}
          </p>
        </div>
        <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-5">
          <p className="text-xs text-[#6B7280] dark:text-[#8E95AA]">Open reports</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#111318] dark:text-[#F4F5F8] tabular-nums">
            {openReports.length}
          </p>
        </div>
        <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-5">
          <p className="text-xs text-[#6B7280] dark:text-[#8E95AA]">Total wallpapers</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#111318] dark:text-[#F4F5F8] tabular-nums">
            {wallpapers.length}
          </p>
        </div>
        <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-5">
          <p className="text-xs text-[#6B7280] dark:text-[#8E95AA]">Total downloads</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#111318] dark:text-[#F4F5F8] tabular-nums">
            {formatCompactCount(totalDownloads)}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] w-fit">
        {(
          [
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

      {/* Moderation Queue */}
      {tab === 'moderation' && (
        <div className="space-y-4">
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
                    <img
                      src={wp.thumbnailUrl}
                      alt={wp.title}
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-semibold truncate">{wp.title}</h3>
                      <p className="text-xs text-[#6B7280] dark:text-[#8E95AA] mt-0.5 tabular-nums">
                        {wp.category} · {wp.width}×{wp.height} · by {wp.creatorName}
                      </p>
                      <p className="text-xs text-[#4B5263] dark:text-[#B4BAC9] mt-1 line-clamp-2">
                        {wp.description}
                      </p>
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

      {/* Reports */}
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
                    <span className="font-semibold text-[#111318] dark:text-[#F4F5F8]">
                      {rep.targetTitle}
                    </span>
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

      {/* Categories */}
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

      {/* Users */}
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
