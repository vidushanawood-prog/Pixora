import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  ExternalLink,
  Flag,
  FolderPlus,
  Heart,
  Maximize2,
  Minimize2,
  RotateCw,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {usePixora} from '../context/PixoraContext';
import {downloadWallpaperAsset} from '../utils/artworkGenerator';
import {
  findSimilarWallpapers,
  formatCompactCount,
  formatFileSize,
} from '../utils/wallpaperLogic';
import {WallpaperCard} from './WallpaperCard';

export const WallpaperDetailModal: React.FC = () => {
  const {
    selectedWallpaper,
    setSelectedWallpaper,
    wallpapers,
    collections,
    comments,
    likedIds,
    savedIds,
    followedCreatorIds,
    toggleLike,
    toggleSave,
    toggleFollow,
    incrementDownload,
    addWallpaperToCollection,
    removeWallpaperFromCollection,
    createCollection,
    addComment,
    deleteComment,
    submitReport,
    openCreatorProfile,
    setActiveView,
    showToast,
  } = usePixora();
  const {currentProfile, isAdmin} = useAuth();

  const [zoomed, setZoomed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [showCollectionPicker, setShowCollectionPicker] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [showAndroidSheet, setShowAndroidSheet] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('Copyright concern');
  const [reportDetails, setReportDetails] = useState('');
  const [commentText, setCommentText] = useState('');
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [previewTriedFallback, setPreviewTriedFallback] = useState(false);
  const [previewRetryKey, setPreviewRetryKey] = useState(0);
  const previewImgRef = useRef<HTMLImageElement | null>(null);
  const prevWallpaperIdRef = useRef<string | undefined>(selectedWallpaper?.id);

  useEffect(() => {
    if (prevWallpaperIdRef.current !== selectedWallpaper?.id) {
      prevWallpaperIdRef.current = selectedWallpaper?.id;
      setZoomed(false);
      setShowCollectionPicker(false);
      setShowAndroidSheet(false);
      setShowReportModal(false);
      setPreviewLoaded(false);
      setPreviewFailed(false);
      setPreviewTriedFallback(false);
    }
    const img = previewImgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setPreviewLoaded(true);
    }
  }, [selectedWallpaper?.id, previewTriedFallback, previewRetryKey]);

  useEffect(() => {
    if (!selectedWallpaper) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedWallpaper(null);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedWallpaper, setSelectedWallpaper]);

  const liveWallpaper = useMemo(() => {
    if (!selectedWallpaper) return null;
    return wallpapers.find((w) => w.id === selectedWallpaper.id) ?? selectedWallpaper;
  }, [selectedWallpaper, wallpapers]);

  const wpComments = useMemo(
    () => (liveWallpaper ? comments.filter((c) => c.wallpaperId === liveWallpaper.id) : []),
    [comments, liveWallpaper],
  );

  const similar = useMemo(
    () => (liveWallpaper ? findSimilarWallpapers(liveWallpaper, wallpapers, 4) : []),
    [liveWallpaper, wallpapers],
  );

  if (!liveWallpaper) return null;

  const isLiked = likedIds.includes(liveWallpaper.id);
  const isSaved = savedIds.includes(liveWallpaper.id);
  const isFollowing = followedCreatorIds.includes(liveWallpaper.creatorId);
  const isOwnWallpaper = liveWallpaper.creatorId === currentProfile.uid;

  const isExternal = Boolean(liveWallpaper.sourceProvider && liveWallpaper.sourceProvider !== 'pixora');
  const canDirectDownload = !isExternal || liveWallpaper.allowsRedistribution !== false;

  const handleDownload = async () => {
    if (isExternal && !canDirectDownload && liveWallpaper.sourceUrl) {
      const a = document.createElement('a');
      a.href = liveWallpaper.sourceUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
      showToast('Opened original source page (license restricts direct redistribution)');
      return;
    }

    setDownloading(true);
    try {
      if (isExternal && liveWallpaper.originalUrl.startsWith('https://')) {
        const safeName = liveWallpaper.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60) || 'pixora-wallpaper';
        const targetUrl =
          previewTriedFallback && liveWallpaper.thumbnailUrl.startsWith('https://')
            ? liveWallpaper.thumbnailUrl
            : liveWallpaper.originalUrl;
        const proxyUrl = `/api/discovery/download-proxy?url=${encodeURIComponent(targetUrl)}&filename=${encodeURIComponent(safeName)}`;
        const response = await fetch(proxyUrl);
        const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
        if (!response.ok || !contentType.startsWith('image/')) {
          throw new Error(`Proxy returned HTTP ${response.status}`);
        }
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg';
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `${safeName}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
        incrementDownload(liveWallpaper.id);
        showToast('Download started via verified provider proxy', 'success');
      } else {
        await downloadWallpaperAsset(
          liveWallpaper.originalUrl,
          liveWallpaper.title,
          liveWallpaper.width,
          liveWallpaper.height,
          liveWallpaper.isProcedural,
        );
        incrementDownload(liveWallpaper.id);
        showToast('Download started at full resolution', 'success');
      }
    } catch {
      if (isExternal && liveWallpaper.sourceUrl) {
        const a = document.createElement('a');
        a.href = liveWallpaper.sourceUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.click();
        showToast('Download proxy unavailable — opened original source page instead.', 'default');
      } else {
        showToast('Unable to download image. Try opening the original source.', 'error');
      }
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyAttribution = async () => {
    const text = liveWallpaper.attributionText || `${liveWallpaper.title} by ${liveWallpaper.creatorName}`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('Attribution text copied', 'success');
    } catch {
      showToast('Unable to copy attribution text', 'error');
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?wallpaper=${liveWallpaper.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${liveWallpaper.title} — PIXORA`,
          text: liveWallpaper.description,
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Share link copied to clipboard', 'success');
      }
    } catch {
      // User canceled share dialog
    }
  };

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    addComment(liveWallpaper.id, commentText);
    setCommentText('');
  };

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitReport('wallpaper', liveWallpaper.id, liveWallpaper.title, reportReason, reportDetails);
    setShowReportModal(false);
    setReportDetails('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={liveWallpaper.title}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm overflow-y-auto"
      onClick={() => setSelectedWallpaper(null)}
    >
      <div
        className="mx-auto max-w-6xl min-h-full md:min-h-0 md:my-8 bg-[#F8F9FC] dark:bg-[#0D0D14] md:rounded-3xl border border-black/10 dark:border-white/10 overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Controls */}
        <div className="flex items-center justify-between px-4 md:px-6 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08]">
          <button
            type="button"
            onClick={() => openCreatorProfile(liveWallpaper.creatorId)}
            className="text-sm font-semibold text-[#111318] dark:text-[#F4F5F8] hover:text-[#7C5CFF] transition-colors truncate"
          >
            {liveWallpaper.creatorName}
            <span className="ml-2 text-xs font-normal text-[#6B7280] dark:text-[#8E95AA]">
              @{liveWallpaper.creatorHandle}
            </span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              aria-label={zoomed ? 'Fit preview' : 'Zoom preview'}
              className="p-2 rounded-lg text-[#5A6072] dark:text-[#9CA3B8] hover:bg-black/5 dark:hover:bg-white/10"
            >
              {zoomed ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setSelectedWallpaper(null)}
              aria-label="Close wallpaper detail"
              className="p-2 rounded-lg text-[#5A6072] dark:text-[#9CA3B8] hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Split Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Preview Stage */}
          <div className="relative lg:col-span-7 bg-[#101018] flex items-center justify-center p-4 md:p-8 min-h-[340px] max-h-[76vh] overflow-auto">
            {!previewLoaded && !previewFailed && (
              <div
                aria-hidden="true"
                className="w-full h-[360px] rounded-xl skeleton-shimmer bg-gradient-to-r from-white/[0.04] via-white/[0.1] to-white/[0.04]"
              />
            )}
            {previewFailed ? (
              <div className="flex flex-col items-center justify-center text-center gap-3 p-6">
                <p className="text-sm font-medium text-white/90">
                  Preview image could not be loaded from the remote provider.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewFailed(false);
                      setPreviewLoaded(false);
                      setPreviewTriedFallback(false);
                      setPreviewRetryKey((k) => k + 1);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-medium text-white transition-colors"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    Retry preview
                  </button>
                  {liveWallpaper.sourceUrl && (
                    <a
                      href={liveWallpaper.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C5CFF] hover:bg-[#6D4DF2] px-3.5 py-2 text-xs font-medium text-white transition-colors"
                    >
                      Open source
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <img
                ref={previewImgRef}
                key={`${liveWallpaper.id}-${previewRetryKey}-${previewTriedFallback ? 'thumb' : 'orig'}`}
                src={
                  previewTriedFallback && liveWallpaper.thumbnailUrl
                    ? liveWallpaper.thumbnailUrl
                    : liveWallpaper.originalUrl
                }
                alt={liveWallpaper.title}
                referrerPolicy="no-referrer"
                onLoad={() => setPreviewLoaded(true)}
                onError={() => {
                  if (
                    !previewTriedFallback &&
                    liveWallpaper.thumbnailUrl &&
                    liveWallpaper.thumbnailUrl !== liveWallpaper.originalUrl
                  ) {
                    setPreviewTriedFallback(true);
                    setPreviewLoaded(false);
                  } else {
                    setPreviewFailed(true);
                  }
                }}
                onClick={() => setZoomed((z) => !z)}
                className={`rounded-xl shadow-2xl cursor-zoom-in transition-all duration-300 ${
                  previewLoaded ? 'opacity-100' : 'opacity-0 absolute pointer-events-none'
                } ${zoomed ? 'max-w-none w-[140%] cursor-zoom-out' : 'max-h-[68vh] w-auto object-contain'}`}
              />
            )}
          </div>

          {/* Info & Actions Column */}
          <div className="lg:col-span-5 p-5 md:p-7 flex flex-col gap-6 border-t lg:border-t-0 lg:border-l border-black/[0.06] dark:border-white/[0.08]">
            <div>
              <p className="text-xs font-medium text-[#7C5CFF] dark:text-[#A78BFA]">
                {liveWallpaper.category} · {liveWallpaper.resolutionLabel}
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#111318] dark:text-[#F4F5F8]">
                {liveWallpaper.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5A6072] dark:text-[#A1A8BD]">
                {liveWallpaper.description}
              </p>
            </div>

            {/* Primary Actions */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleDownload()}
                  disabled={downloading}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4DF2] disabled:opacity-60 px-4 py-3 text-sm font-semibold text-white transition-colors"
                >
                  <Download className="w-4 h-4" />
                  {downloading
                    ? 'Preparing...'
                    : canDirectDownload
                      ? 'Download original'
                      : 'Open original source'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAndroidSheet((s) => !s)}
                  aria-label="Set wallpaper on Android"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-black/12 dark:border-white/15 px-3.5 py-3 text-xs font-semibold text-[#111318] dark:text-[#F4F5F8] hover:border-[#7C5CFF] whitespace-nowrap"
                >
                  <Smartphone className="w-4 h-4" />
                  Set
                </button>
              </div>

              {showAndroidSheet && (
                <div className="rounded-xl border border-[#3B82F6]/30 bg-[#3B82F6]/10 p-3.5 text-xs space-y-2.5">
                  <p className="font-semibold text-[#111318] dark:text-[#F4F5F8]">
                    Native Android Wallpaper Targets
                  </p>
                  <p className="text-[#3C4252] dark:text-[#C5CAD8] leading-relaxed">
                    On the native Android app, choose Home Screen, Lock Screen, or Both via Android&apos;s <code className="font-mono">WallpaperManager</code>. Browsers cannot set OS wallpapers directly.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWallpaper(null);
                      setActiveView('android');
                    }}
                    className="font-semibold text-[#3B82F6] hover:underline"
                  >
                    Open Android Kotlin source →
                  </button>
                </div>
              )}

              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => toggleLike(liveWallpaper.id)}
                  className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-medium transition-colors tabular-nums ${
                    isLiked
                      ? 'border-[#7C5CFF] bg-[#7C5CFF]/10 text-[#7C5CFF] dark:text-[#A78BFA]'
                      : 'border-black/10 dark:border-white/12 text-[#3C4252] dark:text-[#C5CAD8] hover:border-[#7C5CFF]'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                  {formatCompactCount(liveWallpaper.likesCount)}
                </button>

                <button
                  type="button"
                  onClick={() => setShowCollectionPicker((s) => !s)}
                  className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-medium transition-colors ${
                    isSaved
                      ? 'border-[#3B82F6] bg-[#3B82F6]/10 text-[#3B82F6]'
                      : 'border-black/10 dark:border-white/12 text-[#3C4252] dark:text-[#C5CAD8] hover:border-[#3B82F6]'
                  }`}
                >
                  <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                  Save
                </button>

                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="flex flex-col items-center gap-1 rounded-xl border border-black/10 dark:border-white/12 py-2.5 text-xs font-medium text-[#3C4252] dark:text-[#C5CAD8] hover:border-[#7C5CFF] transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                  Share
                </button>

                <button
                  type="button"
                  onClick={() => setShowReportModal((s) => !s)}
                  className="flex flex-col items-center gap-1 rounded-xl border border-black/10 dark:border-white/12 py-2.5 text-xs font-medium text-[#3C4252] dark:text-[#C5CAD8] hover:border-rose-500 hover:text-rose-500 transition-colors"
                >
                  <Flag className="w-4 h-4" />
                  Report
                </button>
              </div>
            </div>

            {/* Save to Collection Popover */}
            {showCollectionPicker && (
              <div className="rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#14141D] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Save to collection</span>
                  <button
                    type="button"
                    onClick={() => toggleSave(liveWallpaper.id)}
                    className="text-xs font-medium text-[#3B82F6] hover:underline"
                  >
                    {isSaved ? 'Unsave' : 'Quick save'}
                  </button>
                </div>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {collections.map((col) => {
                    const inside = col.wallpaperIds.includes(liveWallpaper.id);
                    return (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() =>
                          inside
                            ? removeWallpaperFromCollection(col.id, liveWallpaper.id)
                            : addWallpaperToCollection(col.id, liveWallpaper.id)
                        }
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs hover:bg-black/5 dark:hover:bg-white/8"
                      >
                        <span className="truncate font-medium">{col.name}</span>
                        {inside ? (
                          <Check className="w-3.5 h-3.5 text-[#3B82F6]" />
                        ) : (
                          <span className="text-[#6B7280]">Add</span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 pt-1.5 border-t border-black/[0.06] dark:border-white/[0.08]">
                  <input
                    type="text"
                    value={newColName}
                    onChange={(e) => setNewColName(e.target.value)}
                    placeholder="New collection name..."
                    className="flex-1 rounded-lg border border-black/10 dark:border-white/12 bg-transparent px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#7C5CFF]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newColName.trim()) return;
                      const created = createCollection(newColName, '', true);
                      addWallpaperToCollection(created.id, liveWallpaper.id);
                      setNewColName('');
                    }}
                    aria-label="Create and save to collection"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#7C5CFF] text-white px-2.5 py-1.5 text-xs font-medium"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              </div>
            )}

            {/* Report Form */}
            {showReportModal && (
              <form
                onSubmit={handleReportSubmit}
                className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3.5 space-y-2.5"
              >
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  Report this wallpaper
                </p>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full rounded-lg border border-black/10 dark:border-white/12 bg-white dark:bg-[#14141D] px-2.5 py-1.5 text-xs"
                >
                  <option>Copyright concern</option>
                  <option>Inappropriate content</option>
                  <option>Low quality or spam</option>
                  <option>Duplicate upload</option>
                </select>
                <textarea
                  rows={2}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Optional details for moderators..."
                  className="w-full rounded-lg border border-black/10 dark:border-white/12 bg-white dark:bg-[#14141D] px-2.5 py-1.5 text-xs resize-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="rounded-lg bg-rose-600 text-white px-3 py-1.5 text-xs font-semibold"
                  >
                    Submit report
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowReportModal(false)}
                    className="text-xs text-[#6B7280] px-2"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {/* Follow Creator Row */}
            {!isOwnWallpaper && (
              <div className="flex items-center justify-between py-3 border-y border-black/[0.06] dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => openCreatorProfile(liveWallpaper.creatorId)}
                  className="text-left"
                >
                  <p className="text-sm font-semibold text-[#111318] dark:text-[#F4F5F8]">
                    {liveWallpaper.creatorName}
                  </p>
                  <p className="text-xs text-[#6B7280] dark:text-[#8E95AA]">View creator profile</p>
                </button>
                <button
                  type="button"
                  onClick={() => toggleFollow(liveWallpaper.creatorId)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                    isFollowing
                      ? 'border border-black/12 dark:border-white/15 text-[#111318] dark:text-[#F4F5F8]'
                      : 'bg-[#111318] text-white dark:bg-[#F4F5F8] dark:text-[#0A0A0F]'
                  }`}
                >
                  {isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                  {isFollowing ? 'Following' : 'Follow'}
                </button>
              </div>
            )}

            {/* Metadata Specifications */}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
              <div>
                <dt className="text-[#6B7280] dark:text-[#8E95AA]">Dimensions</dt>
                <dd className="font-mono tabular-nums font-medium mt-0.5">
                  {liveWallpaper.width} × {liveWallpaper.height}
                </dd>
              </div>
              <div>
                <dt className="text-[#6B7280] dark:text-[#8E95AA]">File size</dt>
                <dd className="font-mono tabular-nums font-medium mt-0.5">
                  {formatFileSize(liveWallpaper.fileSizeBytes)}
                </dd>
              </div>
              <div>
                <dt className="text-[#6B7280] dark:text-[#8E95AA]">Downloads</dt>
                <dd className="font-mono tabular-nums font-medium mt-0.5">
                  {formatCompactCount(liveWallpaper.downloadsCount)}
                </dd>
              </div>
              <div>
                <dt className="text-[#6B7280] dark:text-[#8E95AA]">Uploaded</dt>
                <dd className="tabular-nums font-medium mt-0.5">
                  {new Date(liveWallpaper.createdAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </dd>
              </div>
            </dl>

            {/* License & Provenance (External Global Discovery Items) */}
            {isExternal && (
              <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-black/[0.02] dark:bg-white/[0.03] p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#111318] dark:text-[#F4F5F8]">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#3B82F6]" />
                    License &amp; Provenance
                  </span>
                  <span className="capitalize text-[#6B7280] dark:text-[#8E95AA]">
                    {liveWallpaper.sourceProvider}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#3C4252] dark:text-[#C5CAD8]">
                  <span className="font-medium">{liveWallpaper.licenseName || 'Verified Open License'}</span>
                  <span>· {liveWallpaper.allowsCommercialUse ? 'Commercial OK' : 'Non-commercial / check terms'}</span>
                  {liveWallpaper.shareAlike && <span>· Share-Alike</span>}
                  <span>· {liveWallpaper.storeInFirebaseStorage ? 'Metadata indexed' : 'Remote linked'}</span>
                </div>

                {liveWallpaper.attributionText && (
                  <div className="flex items-start justify-between gap-2 rounded-lg bg-white/70 dark:bg-black/25 px-2.5 py-2 border border-black/[0.05] dark:border-white/[0.06]">
                    <p className="text-[11px] leading-relaxed text-[#4B5263] dark:text-[#B4BAC9]">
                      {liveWallpaper.attributionText}
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleCopyAttribution()}
                      aria-label="Copy attribution text"
                      className="p-1 text-[#6B7280] hover:text-[#7C5CFF] shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-4 pt-0.5">
                  {liveWallpaper.sourceUrl && (
                    <a
                      href={liveWallpaper.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#3B82F6] hover:underline"
                    >
                      Original source
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {liveWallpaper.licenseUrl && (
                    <a
                      href={liveWallpaper.licenseUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#7C5CFF] dark:text-[#A78BFA] hover:underline"
                    >
                      License terms
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* Unboxed Tags */}
            {liveWallpaper.tags.length > 0 && (
              <p className="text-xs text-[#6B7280] dark:text-[#8E95AA]">
                {liveWallpaper.tags.join(' · ')}
              </p>
            )}

            {/* Comments Section */}
            <div className="space-y-3 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
              <h3 className="text-sm font-semibold tabular-nums">
                Comments ({wpComments.length})
              </h3>
              <form onSubmit={handleCommentSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={500}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Share a comment..."
                  aria-label="Add a comment"
                  className="flex-1 rounded-lg border border-black/12 dark:border-white/15 bg-transparent px-3 py-2 text-xs focus:outline-none focus:border-[#7C5CFF]"
                />
                <button
                  type="submit"
                  aria-label="Post comment"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#7C5CFF] text-white hover:bg-[#6D4DF2]"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>

              <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                {wpComments.length === 0 ? (
                  <p className="text-xs text-[#6B7280] dark:text-[#8E95AA]">
                    Be the first to comment on this wallpaper.
                  </p>
                ) : (
                  wpComments.map((cmt) => {
                    const canDelete = cmt.authorId === currentProfile.uid || isAdmin;
                    return (
                      <div
                        key={cmt.id}
                        className="rounded-lg bg-black/[0.03] dark:bg-white/[0.04] p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#111318] dark:text-[#F4F5F8]">
                            {cmt.authorName}
                          </span>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => deleteComment(cmt.id)}
                              aria-label="Delete comment"
                              className="text-[#6B7280] hover:text-rose-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="text-[#3C4252] dark:text-[#C5CAD8] leading-relaxed">
                          {cmt.body}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Similar Wallpapers Strip */}
        {similar.length > 0 && (
          <div className="p-5 md:p-7 border-t border-black/[0.06] dark:border-white/[0.08] space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#111318] dark:text-[#F4F5F8]">
              Similar Wallpapers
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {similar.map((item) => (
                <WallpaperCard key={item.id} wallpaper={item} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
