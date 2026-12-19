import React, {useMemo, useState} from 'react';
import {Clock, Search, X} from 'lucide-react';
import {TRENDING_SEARCHES} from '../data/seedData';
import {usePixora} from '../context/PixoraContext';
import type {FeedSort} from '../types/pixora';
import {filterAndSortWallpapers, getSearchSuggestions} from '../utils/wallpaperLogic';
import {MasonryGrid} from './MasonryGrid';

export const SearchView: React.FC = () => {
  const {wallpapers, categories, recentSearches, addRecentSearch, removeRecentSearch} = usePixora();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [sort, setSort] = useState<FeedSort>('popular');
  const [inputFocused, setInputFocused] = useState(false);

  const enabledCategoryNames = useMemo(
    () => categories.filter((c) => c.enabled).map((c) => c.name),
    [categories],
  );

  const suggestions = useMemo(
    () => getSearchSuggestions(query, wallpapers, enabledCategoryNames),
    [query, wallpapers, enabledCategoryNames],
  );

  const results = useMemo(
    () =>
      filterAndSortWallpapers(wallpapers, {
        query,
        category,
        sort,
      }),
    [wallpapers, query, category, sort],
  );

  const applySearchTerm = (term: string) => {
    setQuery(term);
    addRecentSearch(term);
    setInputFocused(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      addRecentSearch(query.trim());
    }
    setInputFocused(false);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 md:px-8 py-6 md:py-10 space-y-8">
      <div className="max-w-3xl space-y-5">
        <div>
          <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#111318] dark:text-[#F4F5F8]">
            Search Wallpapers
          </h1>
          <p className="mt-2 text-sm text-[#5A6072] dark:text-[#9CA3B8]">
            Filter by title, category, tags, keywords, or creator name.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="relative">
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
            placeholder="Search AMOLED, hypercar, nebula, Elena Vance..."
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

          {/* Live Suggestions Dropdown */}
          {inputFocused && suggestions.length > 0 && (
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
        </form>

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
              onChange={(e) => setCategory(e.target.value)}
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
        </div>

        <p className="text-xs text-[#6B7280] dark:text-[#8E95AA] tabular-nums">
          {results.length} {results.length === 1 ? 'result' : 'results'}
          {query.trim() ? ` for “${query.trim()}”` : ''}
        </p>
      </div>

      <MasonryGrid
        items={results}
        emptyTitle="No matching wallpapers"
        emptySubtitle="Try a broader keyword, remove a category filter, or explore trending searches above."
      />
    </div>
  );
};
