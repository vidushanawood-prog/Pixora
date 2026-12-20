import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {AlertCircle, Clock, Globe, Loader2, Search, X} from 'lucide-react';
import {TRENDING_SEARCHES} from '../data/seedData';
import {usePixora} from '../context/PixoraContext';
import type {
  DiscoverySearchResponse,
  ExternalProviderId,
  FeedSort,
  ProviderStatusInfo,
} from '../types/pixora';
import {fetchJsonChecked, isApiUnavailableError} from '../utils/apiClient';
import {
  FALLBACK_PROVIDER_LIST,
  fetchClientDiscoverySearch,
} from '../utils/clientDiscoveryFallback';
import {discoveredRecordToWallpaperItem} from '../utils/discoveryLogic';
import {filterAndSortWallpapers, getSearchSuggestions} from '../utils/wallpaperLogic';
import {MasonryGrid} from './MasonryGrid';

type SearchMode = 'library' | 'global';

const DEFAULT_ACTIVE_PROVIDERS: ExternalProviderId[] = [
  'wikimedia',
  'openverse',
  'nasa',
  'internet-archive',
];

export const SearchView: React.FC = () => {
  const {
    wallpapers,
    categories,
    recentSearches,
    addRecentSearch,
    removeRecentSearch,
    mergeDiscoveredRecords,
    showToast,
  } = usePixora();

  const [mode, setMode] = useState<SearchMode>('library');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [sort, setSort] = useState<FeedSort>('popular');
  const [inputFocused, setInputFocused] = useState(false);

  // Global live discovery state
  const [providers, setProviders] = useState<ProviderStatusInfo[]>([]);
  const [selectedProviders, setSelectedProviders] = useState<ExternalProviderId[]>(DEFAULT_ACTIVE_PROVIDERS);
  const [licenseMode, setLicenseMode] = useState<'open' | 'all'>('open');
  const [globalLoading, setGlobalLoading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [globalResults, setGlobalResults] = useState<DiscoverySearchResponse | null>(null);
  const [globalPage, setGlobalPage] = useState(1);

  useEffect(() => {
    let active = true;
    fetchJsonChecked<{providers?: ProviderStatusInfo[]}>('/api/discovery/providers')
      .then((data) => {
        if (!active || !data?.providers) return;
        setProviders(data.providers);
      })
      .catch(() => {
        if (active) setProviders(FALLBACK_PROVIDER_LIST);
      });
    return () => {
      active = false;
    };
  }, []);

  const enabledCategoryNames = useMemo(
    () => categories.filter((c) => c.enabled).map((c) => c.name),
    [categories],
  );

  const suggestions = useMemo(
    () => getSearchSuggestions(query, wallpapers, enabledCategoryNames),
    [query, wallpapers, enabledCategoryNames],
  );

  const libraryResults = useMemo(
    () =>
      filterAndSortWallpapers(wallpapers, {
        query,
        category,
        sort,
      }),
    [wallpapers, query, category, sort],
  );

  const globalWallpaperItems = useMemo(
    () => (globalResults?.items ?? []).map(discoveredRecordToWallpaperItem),
    [globalResults],
  );

  const executeGlobalSearch = useCallback(
    async (opts?: {page?: number; append?: boolean; overrideQuery?: string; overrideCategory?: string}) => {
      const targetPage = opts?.page ?? 1;
      const targetQuery = (opts?.overrideQuery ?? query).trim();
      const targetCategory = opts?.overrideCategory ?? category;

      setGlobalLoading(true);
      setGlobalError(null);
      try {
        const params = new URLSearchParams({
          q: targetQuery,
          category: targetCategory,
          providers: selectedProviders.join(','),
          page: String(targetPage),
          perPage: '6',
          licenseMode,
        });
        let payload: DiscoverySearchResponse;
        try {
          payload = await fetchJsonChecked<DiscoverySearchResponse>(
            `/api/discovery/search?${params.toString()}`,
          );
        } catch (err) {
          if (!isApiUnavailableError(err)) throw err;
          payload = await fetchClientDiscoverySearch({
            query: targetQuery,
            category: targetCategory,
            providers: selectedProviders,
            page: targetPage,
            perPage: 6,
            licenseMode,
          });
        }
        setGlobalPage(targetPage);
        setGlobalResults((prev) =>
          opts?.append && prev
            ? {
                ...payload,
                items: [
                  ...prev.items,
                  ...payload.items.filter((item) => !prev.items.some((e) => e.id === item.id)),
                ],
                totalReturned: prev.totalReturned + payload.items.length,
              }
            : payload,
        );
        mergeDiscoveredRecords(payload.items);
        if (targetQuery) addRecentSearch(targetQuery);
        if (!opts?.append && payload.stats.added > 0) {
          showToast(
            `Indexed ${payload.stats.added} new open-licensed images (${payload.stats.duplicatesSkipped} duplicates skipped)`,
            'success',
          );
        }
      } catch (err) {
        setGlobalError(err instanceof Error ? err.message : 'Unable to reach external wallpaper providers.');
      } finally {
        setGlobalLoading(false);
      }
    },
    [query, category, selectedProviders, licenseMode, mergeDiscoveredRecords, addRecentSearch, showToast],
  );

  useEffect(() => {
    if (mode === 'global' && !globalResults && !globalLoading) {
      void executeGlobalSearch({page: 1, append: false});
    }
  }, [mode, globalResults, globalLoading, executeGlobalSearch]);

  const toggleProvider = (id: ExternalProviderId, configured: boolean) => {
    if (!configured) {
      showToast(`Configure server key for ${id} to query its official API.`);
      return;
    }
    setSelectedProviders((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((p) => p !== id);
      }
      return [...prev, id];
    });
  };

  const applySearchTerm = (term: string) => {
    setQuery(term);
    addRecentSearch(term);
    setInputFocused(false);
    if (mode === 'global') {
      void executeGlobalSearch({page: 1, append: false, overrideQuery: term});
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) addRecentSearch(query.trim());
    setInputFocused(false);
    if (mode === 'global') {
      void executeGlobalSearch({page: 1, append: false});
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 md:px-8 py-6 md:py-10 space-y-8">
      <div className="max-w-4xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#111318] dark:text-[#F4F5F8]">
              Search Wallpapers
            </h1>
            <p className="mt-2 text-sm text-[#5A6072] dark:text-[#9CA3B8]">
              Search the indexed library or query legally verified global sources live.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] w-fit shrink-0">
            <button
              type="button"
              onClick={() => setMode('library')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'library'
                  ? 'bg-white dark:bg-[#1E1E2B] text-[#111318] dark:text-[#F4F5F8] shadow-sm'
                  : 'text-[#5A6072] dark:text-[#9CA3B8]'
              }`}
            >
              Indexed Library
            </button>
            <button
              type="button"
              onClick={() => setMode('global')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'global'
                  ? 'bg-[#7C5CFF] text-white shadow-sm'
                  : 'text-[#5A6072] dark:text-[#9CA3B8]'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Global Live Sources
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="relative flex gap-2.5">
          <div className="relative flex-1">
            <label htmlFor="pixora-search-input" className="sr-only">
              Search wallpapers
            </label>
            <Search className="w-5 h-5 text-[#6B7280] dark:text-[#8E95AA] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="pixora-search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setInputFocused(true)}
              onBlur={() => setTimeout(() => setInputFocused(false), 160)}
              placeholder={
                mode === 'global'
                  ? 'Search NASA nebulas, alpine lakes, fantasy castles…'
                  : 'Search AMOLED, hypercar, nebula, Elena Vance…'
              }
              className="w-full rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#13131C] pl-12 pr-10 py-3.5 text-sm text-[#111318] dark:text-[#F4F5F8] placeholder:text-[#7B8296] focus:outline-none focus:border-[#7C5CFF] transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search query"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#6B7280] hover:text-[#111318] dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {inputFocused && suggestions.length > 0 && mode === 'library' && (
              <div className="absolute z-30 inset-x-0 top-full mt-2 rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#151520] shadow-xl overflow-hidden">
                {suggestions.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applySearchTerm(item);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm text-[#111318] dark:text-[#F4F5F8] hover:bg-black/5 dark:hover:bg-white/8 flex items-center gap-2.5 transition-colors"
                  >
                    <Search className="w-3.5 h-3.5 text-[#7C5CFF]" />
                    <span>{item}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {mode === 'global' && (
            <button
              type="submit"
              disabled={globalLoading}
              className="inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4DF2] disabled:opacity-60 px-5 py-3 text-sm font-semibold text-white transition-colors shrink-0"
            >
              {globalLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
              Search
            </button>
          )}
        </form>

        {/* Global Provider Toggles */}
        {mode === 'global' && (
          <div className="space-y-3 rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#111318] dark:text-[#F4F5F8]">
                Official API Providers
              </p>
              <select
                aria-label="License filter mode"
                value={licenseMode}
                onChange={(e) => setLicenseMode(e.target.value as 'open' | 'all')}
                className="rounded-lg border border-black/10 dark:border-white/15 bg-transparent px-2.5 py-1 text-xs font-medium text-[#111318] dark:text-[#F4F5F8] focus:outline-none focus:border-[#7C5CFF]"
              >
                <option value="open">Open Licenses Only (CC0 / PD / BY / BY-SA)</option>
                <option value="all">Include Pending NC/ND for Review</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(providers.length > 0
                ? providers
                : DEFAULT_ACTIVE_PROVIDERS.map((id) => ({id, name: id, configured: true}))
              ).map((p) => {
                const active = selectedProviders.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleProvider(p.id, p.configured)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors ${
                      !p.configured
                        ? 'border-dashed border-black/15 dark:border-white/15 text-[#7B8296] opacity-75'
                        : active
                          ? 'border-[#7C5CFF] bg-[#7C5CFF]/15 text-[#7C5CFF] dark:text-[#A78BFA]'
                          : 'border-black/10 dark:border-white/12 text-[#5A6072] dark:text-[#9CA3B8]'
                    }`}
                  >
                    {p.name}
                    {!p.configured ? ' · Key required' : ''}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Recent & Trending Searches */}
        <div className="flex flex-col gap-3">
          {recentSearches.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] dark:text-[#8E95AA] mr-1">
                <Clock className="w-3.5 h-3.5" />
                Recent
              </span>
              {recentSearches.map((term) => (
                <div
                  key={term}
                  className="inline-flex items-center gap-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] px-2.5 py-1 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => applySearchTerm(term)}
                    className="text-[#262B38] dark:text-[#D5D9E4] hover:text-[#7C5CFF] font-medium"
                  >
                    {term}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeRecentSearch(term)}
                    aria-label={`Remove recent search ${term}`}
                    className="text-[#6B7280] hover:text-rose-500 p-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
            <span className="font-medium text-[#6B7280] dark:text-[#8E95AA]">Trending:</span>
            {TRENDING_SEARCHES.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => applySearchTerm(term)}
                className="text-[#3C4252] dark:text-[#C5CAD8] hover:text-[#7C5CFF] dark:hover:text-[#A78BFA] font-medium transition-colors"
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Category & Sort Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-y border-black/[0.06] dark:border-white/[0.08] py-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="search-category-select" className="text-xs font-medium text-[#5A6072] dark:text-[#9CA3B8]">
              Category
            </label>
            <select
              id="search-category-select"
              value={category}
              onChange={(e) => {
                const next = e.target.value;
                setCategory(next);
                if (mode === 'global') void executeGlobalSearch({page: 1, append: false, overrideCategory: next});
              }}
              className="rounded-lg border border-black/12 dark:border-white/15 bg-white dark:bg-[#14141D] px-3 py-1.5 text-xs font-medium text-[#111318] dark:text-[#F4F5F8] focus:outline-none focus:border-[#7C5CFF]"
            >
              <option value="All">All categories</option>
              {enabledCategoryNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          {mode === 'library' && (
            <div className="flex items-center gap-2">
              <label htmlFor="search-sort-select" className="text-xs font-medium text-[#5A6072] dark:text-[#9CA3B8]">
                Sort by
              </label>
              <select
                id="search-sort-select"
                value={sort}
                onChange={(e) => setSort(e.target.value as FeedSort)}
                className="rounded-lg border border-black/12 dark:border-white/15 bg-white dark:bg-[#14141D] px-3 py-1.5 text-xs font-medium text-[#111318] dark:text-[#F4F5F8] focus:outline-none focus:border-[#7C5CFF]"
              >
                <option value="popular">Popularity</option>
                <option value="newest">Newest</option>
                <option value="trending">Trending</option>
              </select>
            </div>
          )}
        </div>

        <p className="text-xs text-[#6B7280] dark:text-[#8E95AA] tabular-nums">
          {mode === 'global'
            ? `${globalWallpaperItems.length} verified global results${globalResults?.cached ? ' (cached)' : ''}`
            : `${libraryResults.length} ${libraryResults.length === 1 ? 'result' : 'results'}${query.trim() ? ` for “${query.trim()}”` : ''}`}
        </p>
      </div>

      {/* Honest Errors / Provider Warnings */}
      {mode === 'global' && globalError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-center gap-3 text-xs text-rose-700 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{globalError}</span>
        </div>
      )}

      {mode === 'global' && globalResults?.errors && globalResults.errors.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200 space-y-1">
          {globalResults.errors.map((err, idx) => (
            <p key={`${err.provider}-${idx}`}>
              <span className="font-semibold capitalize">{err.provider}:</span> {err.message}
            </p>
          ))}
        </div>
      )}

      {mode === 'global' ? (
        <div className="space-y-6">
          {globalLoading && globalWallpaperItems.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-sm text-[#6B7280] dark:text-[#8E95AA]">
              <Loader2 className="w-6 h-6 animate-spin text-[#7C5CFF]" />
              <span>Querying official APIs and verifying open licenses…</span>
            </div>
          ) : (
            <MasonryGrid
              items={globalWallpaperItems}
              showStatus
              emptyTitle="No verified open-licensed results"
              emptySubtitle="Try another keyword, switch providers, or include pending NC/ND items for review."
            />
          )}

          {globalResults?.hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={globalLoading}
                onClick={() => void executeGlobalSearch({page: globalPage + 1, append: true})}
                className="inline-flex items-center gap-2 rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#14141D] hover:border-[#7C5CFF] px-5 py-2.5 text-sm font-medium text-[#111318] dark:text-[#F4F5F8] transition-colors disabled:opacity-60"
              >
                {globalLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Load page {globalPage + 1} from sources
              </button>
            </div>
          )}
        </div>
      ) : (
        <MasonryGrid
          items={libraryResults}
          emptyTitle="No matching wallpapers"
          emptySubtitle="Try a broader keyword, switch to Global Live Sources, or remove a category filter."
        />
      )}
    </div>
  );
};
