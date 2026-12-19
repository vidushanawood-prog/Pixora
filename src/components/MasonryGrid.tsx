import React, {useEffect, useMemo, useRef, useState} from 'react';
import type {WallpaperItem} from '../types/pixora';
import {buildMasonryColumns} from '../utils/wallpaperLogic';
import {WallpaperCard} from './WallpaperCard';

interface MasonryGridProps {
  items: WallpaperItem[];
  showStatus?: boolean;
  pageSize?: number;
  emptyTitle?: string;
  emptySubtitle?: string;
  onRemoveItem?: (wallpaperId: string) => void;
}

function getColumnCount(width: number): number {
  if (width >= 1360) return 4;
  if (width >= 1024) return 4;
  if (width >= 680) return 3;
  return 2;
}

export const MasonryGrid: React.FC<MasonryGridProps> = ({
  items,
  showStatus = false,
  pageSize = 12,
  emptyTitle = 'No wallpapers found',
  emptySubtitle = 'Try adjusting your category filter or search terms.',
  onRemoveItem,
}) => {
  const [columnCount, setColumnCount] = useState(() =>
    typeof window !== 'undefined' ? getColumnCount(window.innerWidth) : 4,
  );
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleCount(pageSize);
  }, [items.length, pageSize]);

  useEffect(() => {
    const onResize = () => setColumnCount(getColumnCount(window.innerWidth));
    window.addEventListener('resize', onResize, {passive: true});
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const visibleItems = useMemo(() => items.slice(0, visibleCount), [items, visibleCount]);
  const hasMore = visibleCount < items.length;

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(items.length, prev + pageSize));
        }
      },
      {rootMargin: '240px'},
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, items.length, pageSize]);

  const columns = useMemo(
    () => buildMasonryColumns(visibleItems, columnCount),
    [visibleItems, columnCount],
  );

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-black/15 dark:border-white/15 py-16 px-6 text-center">
        <h3 className="font-display text-xl font-semibold text-[#111318] dark:text-[#F4F5F8]">
          {emptyTitle}
        </h3>
        <p className="mt-2 text-sm text-[#5A6072] dark:text-[#9CA3B8] max-w-md mx-auto">
          {emptySubtitle}
        </p>
      </div>
    );
  }

  return (
    <div>
      <div
        className="grid gap-4 md:gap-5 items-start"
        style={{gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`}}
      >
        {columns.map((col, colIndex) => (
          <div key={colIndex} className="flex flex-col gap-5 md:gap-6 min-w-0">
            {col.map((wp) => (
              <WallpaperCard
                key={wp.id}
                wallpaper={wp}
                showStatus={showStatus}
                onRemoveFromCollection={
                  onRemoveItem ? () => onRemoveItem(wp.id) : undefined
                }
              />
            ))}
          </div>
        ))}
      </div>

      {hasMore && (
        <div ref={sentinelRef} className="mt-10 flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => Math.min(items.length, prev + pageSize))}
            className="rounded-lg border border-black/10 dark:border-white/15 bg-white dark:bg-[#14141D] px-6 py-2.5 text-sm font-medium text-[#111318] dark:text-[#F4F5F8] hover:border-[#7C5CFF] transition-colors"
          >
            Load more wallpapers ({items.length - visibleCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
};
