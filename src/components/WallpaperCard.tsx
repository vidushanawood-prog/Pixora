import React, {useEffect, useRef, useState} from 'react';
import {Bookmark, Heart, RotateCw} from 'lucide-react';
import {usePixora} from '../context/PixoraContext';
import type {WallpaperItem} from '../types/pixora';
import {formatCompactCount} from '../utils/wallpaperLogic';

interface WallpaperCardProps {
  wallpaper: WallpaperItem;
  showStatus?: boolean;
  onRemoveFromCollection?: () => void;
}

export const WallpaperCard: React.FC<WallpaperCardProps> = ({
  wallpaper,
  showStatus = false,
  onRemoveFromCollection,
}) => {
  const {likedIds, savedIds, toggleLike, toggleSave, setSelectedWallpaper, openCreatorProfile} =
    usePixora();
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [triedFallback, setTriedFallback] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const prevIdRef = useRef(wallpaper.id);

  useEffect(() => {
    if (prevIdRef.current !== wallpaper.id) {
      prevIdRef.current = wallpaper.id;
      setLoaded(false);
      setFailed(false);
      setTriedFallback(false);
    }
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [wallpaper.id, triedFallback, retryKey]);

  const canTryOriginalFallback =
    !triedFallback &&
    Boolean(wallpaper.originalUrl) &&
    wallpaper.originalUrl !== wallpaper.thumbnailUrl &&
    wallpaper.width <= 2500;
  const activeSrc = triedFallback ? wallpaper.originalUrl : wallpaper.thumbnailUrl;
  const providerLabel =
    wallpaper.sourceProvider && wallpaper.sourceProvider !== 'pixora'
      ? wallpaper.sourceProvider === 'nasa'
        ? 'NASA'
        : wallpaper.sourceProvider === 'internet-archive'
          ? 'Archive'
          : wallpaper.sourceProvider
      : null;

  const isLiked = likedIds.includes(wallpaper.id);
  const isSaved = savedIds.includes(wallpaper.id);

  // Clamp aspect ratio smoothly to avoid extreme needle cards while preserving true proportions
  const rawRatio = wallpaper.width > 0 && wallpaper.height > 0 ? wallpaper.width / wallpaper.height : 0.75;
  const clampedRatio = Math.max(0.55, Math.min(1.85, rawRatio));

  const bgFallback = wallpaper.dominantColors?.[0] || '#14141D';
  const accentFallback = wallpaper.dominantColors?.[1] || '#7C5CFF';

  return (
    <article className="group flex flex-col gap-2">
      <div
        className="relative w-full overflow-hidden rounded-2xl bg-[#EAECEF] dark:bg-[#14141D] border border-black/[0.05] dark:border-white/[0.07] transition-transform duration-200 ease-out group-hover:-translate-y-0.5"
        style={{aspectRatio: `${clampedRatio}`}}
      >
        {/* Loading Skeleton */}
        {!loaded && !failed && (
          <div
            aria-hidden="true"
            className="absolute inset-0 skeleton-shimmer bg-gradient-to-r from-black/[0.04] via-black/[0.09] to-black/[0.04] dark:from-white/[0.04] dark:via-white/[0.09] dark:to-white/[0.04]"
          />
        )}

        {/* Resilient Fallback */}
        {failed ? (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center"
            style={{
              background: `linear-gradient(145deg, ${bgFallback}, ${accentFallback}33)`,
            }}
          >
            <p className="text-sm font-medium text-white/90 line-clamp-2">{wallpaper.title}</p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFailed(false);
                setLoaded(false);
                setTriedFallback(false);
                setRetryKey((k) => k + 1);
              }}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-medium text-white transition-colors"
            >
              <RotateCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSelectedWallpaper(wallpaper)}
            aria-label={`Open wallpaper ${wallpaper.title}`}
            className="block w-full h-full focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#7C5CFF]"
          >
            <img
              ref={imgRef}
              key={`${retryKey}-${triedFallback ? 'orig' : 'thumb'}`}
              src={activeSrc}
              alt={wallpaper.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onLoad={() => setLoaded(true)}
              onError={() => {
                if (canTryOriginalFallback) {
                  setTriedFallback(true);
                  setLoaded(false);
                } else {
                  setFailed(true);
                }
              }}
              className={`w-full h-full object-cover transition-all duration-300 ease-out group-hover:scale-[1.03] ${
                loaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </button>
        )}

        {/* Top-Right Hover Quick Actions */}
        <div className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200 absolute inset-x-0 top-0 p-3 flex items-start justify-end gap-1.5 bg-gradient-to-b from-black/55 via-black/20 to-transparent">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleLike(wallpaper.id);
            }}
            aria-label={isLiked ? `Unlike ${wallpaper.title}` : `Like ${wallpaper.title}`}
            aria-pressed={isLiked}
            className={`pointer-events-auto inline-flex items-center justify-center w-9 h-9 rounded-full backdrop-blur-md transition-colors ${
              isLiked
                ? 'bg-[#7C5CFF] text-white'
                : 'bg-black/50 text-white hover:bg-black/75'
            }`}
          >
            <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onRemoveFromCollection) {
                onRemoveFromCollection();
              } else {
                toggleSave(wallpaper.id);
              }
            }}
            aria-label={
              onRemoveFromCollection
                ? `Remove ${wallpaper.title} from collection`
                : isSaved
                  ? `Unsave ${wallpaper.title}`
                  : `Save ${wallpaper.title}`
            }
            aria-pressed={onRemoveFromCollection ? undefined : isSaved}
            className={`pointer-events-auto inline-flex items-center justify-center w-9 h-9 rounded-full backdrop-blur-md transition-colors ${
              isSaved && !onRemoveFromCollection
                ? 'bg-[#3B82F6] text-white'
                : 'bg-black/50 text-white hover:bg-black/75'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isSaved && !onRemoveFromCollection ? 'fill-current' : ''}`} />
          </button>
        </div>

        {/* Bottom Scrim Title on Hover */}
        <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute inset-x-0 bottom-0 p-3 pt-10 bg-gradient-to-t from-black/80 via-black/35 to-transparent">
          <p className="text-sm font-medium text-white truncate">{wallpaper.title}</p>
          <p className="text-[11px] text-white/75 mt-0.5 tabular-nums">
            {wallpaper.resolutionLabel} · {wallpaper.width}×{wallpaper.height}
          </p>
        </div>
      </div>

      {/* Quiet Unboxed Metadata Footer (Zero Pill Enclosures) */}
      <div className="px-1 flex items-center justify-between gap-2 min-w-0">
        <button
          type="button"
          onClick={() => openCreatorProfile(wallpaper.creatorId)}
          className="text-xs font-medium text-[#3C4252] dark:text-[#C5CAD8] hover:text-[#7C5CFF] dark:hover:text-[#A78BFA] transition-colors truncate text-left"
        >
          {wallpaper.creatorName}
        </button>
        <div className="flex items-center gap-1.5 text-[11px] text-[#6B7280] dark:text-[#8E95AA] tabular-nums shrink-0">
          {showStatus && wallpaper.status !== 'approved' ? (
            <span className={wallpaper.status === 'pending' ? 'text-amber-500 font-medium' : 'text-rose-500 font-medium'}>
              {wallpaper.status === 'pending' ? 'Pending' : 'Rejected'}
            </span>
          ) : providerLabel ? (
            <>
              <span className="capitalize">{providerLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{wallpaper.resolutionLabel}</span>
            </>
          ) : (
            <>
              <span>{wallpaper.resolutionLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{formatCompactCount(wallpaper.likesCount)}</span>
            </>
          )}
        </div>
      </div>
    </article>
  );
};
