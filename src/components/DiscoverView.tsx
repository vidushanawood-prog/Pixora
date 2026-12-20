import React, {useMemo, useState} from 'react';
import {ArrowRight, Moon, Sun} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {usePixora} from '../context/PixoraContext';
import {useTheme} from '../context/ThemeContext';
import type {DiscoveredImageRecord, FeedSort} from '../types/pixora';
import {fetchJsonChecked, isApiUnavailableError} from '../utils/apiClient';
import {fetchClientDiscoverySearch} from '../utils/clientDiscoveryFallback';
import {filterAndSortWallpapers} from '../utils/wallpaperLogic';
import {MasonryGrid} from './MasonryGrid';
import {PWAInstallButton} from './PWAInstallButton';

const SORT_TABS: {id: FeedSort; label: string}[] = [
  {id: 'for-you', label: 'For You'},
  {id: 'trending', label: 'Trending'},
  {id: 'popular', label: 'Popular'},
  {id: 'newest', label: 'Recent'},
];

export const DiscoverView: React.FC = () => {
  const {
    wallpapers,
    categories,
    collections,
    discoveredCount,
    discoveryLoading,
    discoveryError,
    mergeDiscoveredRecords,
    showToast,
    setActiveView,
    setSelectedWallpaper,
    openCollection,
  } = usePixora();
  const {currentProfile} = useAuth();
  const {theme, toggleTheme} = useTheme();
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [sort, setSort] = useState<FeedSort>('for-you');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'curated' | 'global'>('all');
  const [fetchingCategory, setFetchingCategory] = useState(false);

  const enabledCategories = useMemo(
    () => categories.filter((c) => c.enabled).sort((a, b) => a.order - b.order),
    [categories],
  );

  const featuredCollections = useMemo(
    () => collections.filter((c) => c.isPublic).slice(0, 4),
    [collections],
  );

  const spotlightWallpaper = useMemo(
    () =>
      wallpapers.find((w) => w.id === 'wp-midnight-hypercar') ??
      wallpapers.find((w) => w.status === 'approved'),
    [wallpapers],
  );

  const feedWallpapers = useMemo(
    () =>
      filterAndSortWallpapers(wallpapers, {
        category: selectedCategory,
        sort,
        sourceFilter,
        includePendingForUserId: currentProfile.uid,
      }),
    [wallpapers, selectedCategory, sort, sourceFilter, currentProfile.uid],
  );

  const handleDiscoverCategory = async () => {
    setFetchingCategory(true);
    try {
      const cat = selectedCategory === 'All' ? 'Nature' : selectedCategory;
      let items: DiscoveredImageRecord[] = [];
      try {
        const data = await fetchJsonChecked<{items?: DiscoveredImageRecord[]}>(
          `/api/discovery/search?category=${encodeURIComponent(cat)}&perPage=6&licenseMode=open`,
        );
        items = Array.isArray(data.items) ? data.items : [];
      } catch (err) {
        if (!isApiUnavailableError(err)) throw err;
        const direct = await fetchClientDiscoverySearch({
          category: cat,
          perPage: 6,
          licenseMode: 'open',
        });
        items = direct.items;
      }
      if (items.length > 0) {
        mergeDiscoveredRecords(items);
        setSourceFilter('all');
        showToast(`Discovered ${items.length} legally verified ${cat} wallpapers`, 'success');
      } else {
        showToast(`No new open-licensed results returned for ${cat}`);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to reach global discovery sources right now.',
        'error',
      );
    } finally {
      setFetchingCategory(false);
    }
  };

  const getCoverImage = (ids: string[]) => {
    const first = wallpapers.find((w) => ids.includes(w.id));
    return first?.thumbnailUrl ?? '';
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 md:px-8 py-5 md:py-8 space-y-8">
      {/* Editorial Hero Split */}
      {spotlightWallpaper && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center gap-5 py-1">
            <div>
              <p className="text-xs font-medium text-[#7C5CFF] dark:text-[#A78BFA] tracking-wide">
                Curated Wallpaper Discovery
              </p>
              <h1 className="mt-2.5 font-display text-4xl sm:text-[44px] font-bold tracking-tight leading-[1.06] text-[#111318] dark:text-[#F4F5F8] [text-wrap:balance]">
                Discover Your Next Wallpaper.
              </h1>
              <p className="mt-3 text-sm sm:text-base text-[#5A6072] dark:text-[#A1A8BD] max-w-md leading-relaxed">
                High-resolution frames built for OLED phones, ultrawide monitors, and calm minimalist desks.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedWallpaper(spotlightWallpaper)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#7C5CFF] hover:bg-[#6D4DF2] px-5 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                >
                  View spotlight
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('upload')}
                  className="rounded-lg border border-black/12 dark:border-white/15 bg-white dark:bg-[#14141D] hover:border-[#7C5CFF] px-5 py-2.5 text-sm font-medium text-[#111318] dark:text-[#F4F5F8] transition-colors whitespace-nowrap shrink-0"
                >
                  Share artwork
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                className="inline-flex items-center gap-2 rounded-lg border border-black/10 dark:border-white/12 px-3.5 py-1.5 text-xs font-medium text-[#3C4252] dark:text-[#C5CAD8] hover:border-[#7C5CFF] transition-colors whitespace-nowrap shrink-0"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {theme === 'dark' ? 'Light theme' : 'Dark theme'}
              </button>
              <PWAInstallButton compact />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSelectedWallpaper(spotlightWallpaper)}
            className="lg:col-span-7 group relative overflow-hidden rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-[#14141D] h-[250px] sm:h-[300px] lg:h-[330px] text-left focus-visible:outline-2 focus-visible:outline-[#7C5CFF]"
          >
            <img
              src={spotlightWallpaper.thumbnailUrl}
              alt={spotlightWallpaper.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent flex flex-col justify-end p-5 sm:p-6">
              <p className="text-[11px] sm:text-xs font-medium text-white/80 tabular-nums">
                {spotlightWallpaper.category} · {spotlightWallpaper.resolutionLabel} · {spotlightWallpaper.width}×{spotlightWallpaper.height}
              </p>
              <p className="mt-0.5 font-display text-xl sm:text-2xl font-semibold text-white">
                {spotlightWallpaper.title}
              </p>
              <p className="text-xs sm:text-sm text-white/80 mt-0.5">by {spotlightWallpaper.creatorName}</p>
            </div>
          </button>
        </section>
      )}

      {/* Featured Collections Strip */}
      <section aria-labelledby="featured-collections-heading" className="space-y-3.5">
        <div className="flex items-end justify-between gap-4">
          <h2
            id="featured-collections-heading"
            className="font-display text-xl font-semibold text-[#111318] dark:text-[#F4F5F8]"
          >
            Featured Collections
          </h2>
          <button
            type="button"
            onClick={() => setActiveView('saved')}
            className="text-xs font-medium text-[#7C5CFF] dark:text-[#A78BFA] hover:underline whitespace-nowrap shrink-0"
          >
            Browse collections
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {featuredCollections.map((col) => {
            const cover = getCoverImage(col.wallpaperIds);
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => openCollection(col.id)}
                className="group relative overflow-hidden rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-[#14141D] h-32 text-left focus-visible:outline-2 focus-visible:outline-[#7C5CFF]"
              >
                {cover && (
                  <img
                    src={cover}
                    alt={col.name}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/10 p-4 flex flex-col justify-end">
                  <p className="font-display text-base font-semibold text-white truncate">{col.name}</p>
                  <p className="text-xs text-white/75 mt-0.5 tabular-nums">
                    {col.ownerName} · {col.wallpaperIds.length} items
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Feed Toolbar: Sort Tabs & 17-Category Filter Bar */}
      <section className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-black/[0.06] dark:border-white/[0.08] pb-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] w-fit">
              {SORT_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSort(tab.id)}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    sort === tab.id
                      ? 'bg-white dark:bg-[#1E1E2B] text-[#111318] dark:text-[#F4F5F8] shadow-sm'
                      : 'text-[#5A6072] dark:text-[#9CA3B8] hover:text-[#111318] dark:hover:text-[#F4F5F8]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] w-fit">
              {(
                [
                  {id: 'all', label: 'All'},
                  {id: 'curated', label: 'Curated'},
                  {id: 'global', label: `Global (${discoveredCount})`},
                ] as const
              ).map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => setSourceFilter(src.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    sourceFilter === src.id
                      ? 'bg-[#7C5CFF] text-white'
                      : 'text-[#5A6072] dark:text-[#9CA3B8] hover:text-[#111318] dark:hover:text-[#F4F5F8]'
                  }`}
                >
                  {src.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <p className="text-xs text-[#6B7280] dark:text-[#8E95AA] tabular-nums">
              Showing {feedWallpapers.length} {feedWallpapers.length === 1 ? 'wallpaper' : 'wallpapers'}
              {selectedCategory !== 'All' ? ` in ${selectedCategory}` : ''}
            </p>
            <button
              type="button"
              disabled={fetchingCategory}
              onClick={() => void handleDiscoverCategory()}
              className="rounded-lg border border-black/12 dark:border-white/15 bg-white dark:bg-[#14141D] hover:border-[#7C5CFF] disabled:opacity-60 px-3.5 py-1.5 text-xs font-medium text-[#111318] dark:text-[#F4F5F8] transition-colors whitespace-nowrap shrink-0"
            >
              {fetchingCategory
                ? 'Discovering…'
                : `Discover ${selectedCategory === 'All' ? 'more' : selectedCategory}`}
            </button>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Wallpaper categories"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar md:flex-wrap md:overflow-visible pb-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'All'}
            onClick={() => setSelectedCategory('All')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === 'All'
                ? 'bg-[#111318] text-white dark:bg-[#F4F5F8] dark:text-[#0A0A0F]'
                : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#3C4252] dark:text-[#C5CAD8] hover:bg-black/[0.08] dark:hover:bg-white/[0.11]'
            }`}
          >
            All
          </button>
          {enabledCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat.name}
              onClick={() => setSelectedCategory(cat.name)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat.name
                  ? 'bg-[#111318] text-white dark:bg-[#F4F5F8] dark:text-[#0A0A0F]'
                  : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#3C4252] dark:text-[#C5CAD8] hover:bg-black/[0.08] dark:hover:bg-white/[0.11]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Pinterest-Style Masonry Feed */}
        {sourceFilter === 'global' && discoveryError && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
            {discoveryError}
          </div>
        )}
        <div className="pt-2">
          <MasonryGrid
            items={feedWallpapers}
            showStatus
            emptyTitle={
              sourceFilter === 'global' && discoveryLoading
                ? 'Loading global wallpapers…'
                : `No wallpapers in ${selectedCategory}`
            }
            emptySubtitle={
              sourceFilter === 'global'
                ? 'Click Discover above or switch to Search → Global Live Sources to query official open APIs.'
                : 'Select another category or upload the first wallpaper for this category.'
            }
          />
        </div>
      </section>
    </div>
  );
};
