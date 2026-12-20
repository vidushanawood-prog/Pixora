import type {
  DiscoveredImageRecord,
  DiscoveryJobRun,
  DiscoverySearchResponse,
  ExternalProviderId,
} from '../../src/types/pixora.ts';
import {mapQueryForCategory} from '../../src/utils/discoveryLogic.ts';
import {fetchFromProvider, isProviderConfigured, PROVIDER_DEFINITIONS} from './providers.ts';
import {discoveryStore} from './store.ts';

const VALID_PROVIDERS = new Set<ExternalProviderId>(PROVIDER_DEFINITIONS.map((p) => p.id));
const RESPONSE_CACHE_TTL_MS = 5 * 60 * 1000;

interface CacheEntry {
  expiresAt: number;
  response: DiscoverySearchResponse;
}

const searchCache = new Map<string, CacheEntry>();
let schedulerTimer: ReturnType<typeof setInterval> | null = null;

function sanitizeProviders(requested?: ExternalProviderId[]): ExternalProviderId[] {
  if (!requested || requested.length === 0) {
    return PROVIDER_DEFINITIONS.filter((p) => isProviderConfigured(p.id)).map((p) => p.id);
  }
  const filtered = requested.filter((p) => VALID_PROVIDERS.has(p));
  return filtered.length > 0 ? filtered : ['wikimedia', 'openverse', 'nasa', 'internet-archive'];
}

function interleaveByProvider(groups: DiscoveredImageRecord[][]): DiscoveredImageRecord[] {
  const out: DiscoveredImageRecord[] = [];
  const maxLen = groups.reduce((acc, g) => Math.max(acc, g.length), 0);
  for (let i = 0; i < maxLen; i += 1) {
    for (const g of groups) {
      if (i < g.length) out.push(g[i]);
    }
  }
  return out;
}

export async function runGlobalSearch(params: {
  query: string;
  category?: string;
  providers?: ExternalProviderId[];
  page?: number;
  perPage?: number;
  licenseMode?: 'open' | 'all';
  trigger?: DiscoveryJobRun['trigger'];
  bypassCache?: boolean;
}): Promise<DiscoverySearchResponse> {
  const page = Math.max(1, Math.min(20, Number(params.page ?? 1)));
  const perPage = Math.max(4, Math.min(18, Number(params.perPage ?? 6)));
  const category = params.category?.trim() || 'All';
  const query = (params.query ?? '').trim() || mapQueryForCategory(category, 'mountain landscape');
  const licenseMode = params.licenseMode === 'all' ? 'all' : 'open';
  const providers = sanitizeProviders(params.providers);
  const trigger = params.trigger ?? 'search';

  const cacheKey = JSON.stringify({q: query.toLowerCase(), category, providers: [...providers].sort(), page, perPage, licenseMode});
  if (!params.bypassCache) {
    const cached = searchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return {...cached.response, cached: true};
    }
  }

  const startedAt = new Date().toISOString();
  const providerResults = await Promise.all(
    providers.map((provider) =>
      fetchFromProvider(provider, {query, category, page, perPage, licenseMode}),
    ),
  );

  const errors: Array<{provider: ExternalProviderId; message: string}> = [];
  const groupedRecords: DiscoveredImageRecord[][] = [];
  let hasMore = false;

  for (const res of providerResults) {
    if (res.configured) {
      discoveryStore.recordProviderCall(res.provider, res.requestsMade, res.rateLimit, res.error);
    }
    if (res.error) {
      errors.push({provider: res.provider, message: res.error});
    }
    if (res.hasMore) hasMore = true;
    groupedRecords.push(res.records);
  }

  const interleaved = interleaveByProvider(groupedRecords);
  const ingestStats = discoveryStore.ingestRecords(interleaved);
  const visibleItems =
    licenseMode === 'open'
      ? ingestStats.acceptedRecords.filter((r) => r.verificationStatus === 'approved')
      : ingestStats.acceptedRecords;

  const job: DiscoveryJobRun = {
    id: `job_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    trigger,
    query,
    category,
    providers,
    startedAt,
    completedAt: new Date().toISOString(),
    discovered: ingestStats.added,
    approved: ingestStats.approved,
    pending: ingestStats.pending,
    excluded: ingestStats.excluded,
    duplicatesSkipped: ingestStats.duplicatesSkipped,
    failures: errors.filter((e) => !e.message.includes('not configured')).length,
    errors,
  };
  discoveryStore.recordJob(job);

  const response: DiscoverySearchResponse = {
    query,
    category,
    page,
    perPage,
    cached: false,
    items: visibleItems,
    totalReturned: visibleItems.length,
    hasMore,
    stats: {
      added: ingestStats.added,
      duplicatesSkipped: ingestStats.duplicatesSkipped,
      approved: ingestStats.approved,
      pending: ingestStats.pending,
      excluded: ingestStats.excluded,
    },
    providersUsed: providers,
    errors,
  };

  if (searchCache.size > 120) {
    const oldest = searchCache.keys().next().value;
    if (oldest) searchCache.delete(oldest);
  }
  searchCache.set(cacheKey, {expiresAt: Date.now() + RESPONSE_CACHE_TTL_MS, response});
  return response;
}

export async function runImportJob(params: {
  query?: string;
  category?: string;
  providers?: ExternalProviderId[];
  pages?: number;
  perPage?: number;
  trigger?: 'manual' | 'scheduled' | 'startup';
}): Promise<{
  totalAdded: number;
  totalApproved: number;
  totalPending: number;
  totalExcluded: number;
  totalDuplicates: number;
  errors: Array<{provider: ExternalProviderId; message: string}>;
}> {
  const pages = Math.max(1, Math.min(3, Number(params.pages ?? 1)));
  const category = params.category || 'All';
  const query = params.query?.trim() || mapQueryForCategory(category, 'scenic nature architecture');
  const trigger = params.trigger ?? 'manual';

  let totalAdded = 0;
  let totalApproved = 0;
  let totalPending = 0;
  let totalExcluded = 0;
  let totalDuplicates = 0;
  const errors: Array<{provider: ExternalProviderId; message: string}> = [];

  for (let p = 1; p <= pages; p += 1) {
    const res = await runGlobalSearch({
      query,
      category,
      providers: params.providers,
      page: p,
      perPage: params.perPage ?? 8,
      licenseMode: 'all',
      trigger,
      bypassCache: true,
    });
    totalAdded += res.stats.added;
    totalApproved += res.stats.approved;
    totalPending += res.stats.pending;
    totalExcluded += res.stats.excluded;
    totalDuplicates += res.stats.duplicatesSkipped;
    errors.push(...res.errors);
  }

  return {totalAdded, totalApproved, totalPending, totalExcluded, totalDuplicates, errors};
}

export function refreshScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
  const config = discoveryStore.getSchedule();
  if (!config.enabled) return;

  const intervalMs = Math.max(15, config.intervalMinutes) * 60_000;
  schedulerTimer = setInterval(() => {
    const latest = discoveryStore.getSchedule();
    if (!latest.enabled || latest.categories.length === 0) return;
    const pickedCategory = latest.categories[Math.floor(Math.random() * latest.categories.length)];
    void runImportJob({
      category: pickedCategory,
      providers: latest.providers,
      pages: 1,
      perPage: 6,
      trigger: 'scheduled',
    }).finally(() => {
      discoveryStore.updateSchedule({
        lastRunAt: new Date().toISOString(),
        nextRunAt: new Date(Date.now() + intervalMs).toISOString(),
      });
    });
  }, intervalMs);
}

let warmPromise: Promise<void> | null = null;

export function ensureWarmIndex(timeoutMs = 8000): Promise<void> {
  if (discoveryStore.getTotalCount() >= 8) {
    return Promise.resolve();
  }
  if (!warmPromise) {
    const seeds: Array<{category: string; query: string}> = [
      {category: 'Space', query: 'nebula galaxy deep space'},
      {category: 'Nature', query: 'mountain lake sunset landscape'},
      {category: 'Fantasy', query: 'fantasy castle misty mountain'},
    ];
    warmPromise = Promise.all(
      seeds.map((s) =>
        runGlobalSearch({
          query: s.query,
          category: s.category,
          providers: ['wikimedia', 'openverse', 'nasa', 'internet-archive'],
          page: 1,
          perPage: 5,
          licenseMode: 'all',
          trigger: 'startup',
          bypassCache: true,
        }).catch(() => {}),
      ),
    )
      .then(() => undefined)
      .finally(() => {
        warmPromise = null;
      });
  }

  return Promise.race([
    warmPromise,
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

export function warmInitialDiscoveryIndex(): void {
  void ensureWarmIndex(15_000);
}
