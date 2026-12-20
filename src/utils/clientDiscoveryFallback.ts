import type {
  DiscoveredImageRecord,
  DiscoverySearchResponse,
  ExternalProviderId,
  ProviderStatusInfo,
} from '../types/pixora';
import {
  classifyLicense,
  computeSourceDedupKey,
  inferCategoryFromQuery,
  isWallpaperCompatible,
  mapQueryForCategory,
  sanitizeExternalUrl,
  stripHtmlTags,
} from './discoveryLogic';

function simpleHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

function makeClientRecordId(provider: ExternalProviderId, externalId: string): string {
  return `${provider}_${simpleHash(computeSourceDedupKey(provider, externalId)).slice(0, 14)}`;
}

function makeClientContentHash(provider: ExternalProviderId, externalId: string, canonicalUrl: string): string {
  return `${simpleHash(`${computeSourceDedupKey(provider, externalId)}::${canonicalUrl}`)}${simpleHash(canonicalUrl)}`;
}

async function fetchJsonDirect(url: string, timeoutMs = 10_000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {Accept: 'application/json'},
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`.trim());
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export const FALLBACK_PROVIDER_LIST: ProviderStatusInfo[] = [
  {
    id: 'wikimedia',
    name: 'Wikimedia Commons',
    description: 'Open educational media repository with structured license extmetadata.',
    apiEndpoint: 'https://commons.wikimedia.org/w/api.php',
    requiresApiKey: false,
    legalSummary: 'Verifies CC0, Public Domain, CC BY, and CC BY-SA via extmetadata. Excludes non-free or unknown files.',
    supportsHotlinking: true,
    allowsLocalStorageCache: true,
    configured: true,
    requestsMade: 0,
    requestsSucceeded: 0,
    requestsFailed: 0,
    itemsDiscovered: 0,
    itemsApproved: 0,
    itemsPending: 0,
    itemsExcluded: 0,
    duplicatesSkipped: 0,
    rateLimitLimit: null,
    rateLimitRemaining: null,
    rateLimitResetAt: null,
    lastError: null,
    lastRunAt: null,
  },
  {
    id: 'openverse',
    name: 'Openverse',
    description: 'Public Creative Commons & Public Domain image index (StockSnap, Flickr, WordPress, Rawpixel).',
    apiEndpoint: 'https://api.openverse.org/v1/images/',
    requiresApiKey: false,
    envVarName: 'OPENVERSE_CLIENT_ID',
    legalSummary: 'Queries explicitly open-licensed photography (CC0, PDM, BY, BY-SA) and preserves attribution strings.',
    supportsHotlinking: true,
    allowsLocalStorageCache: true,
    configured: true,
    requestsMade: 0,
    requestsSucceeded: 0,
    requestsFailed: 0,
    itemsDiscovered: 0,
    itemsApproved: 0,
    itemsPending: 0,
    itemsExcluded: 0,
    duplicatesSkipped: 0,
    rateLimitLimit: null,
    rateLimitRemaining: null,
    rateLimitResetAt: null,
    lastError: null,
    lastRunAt: null,
  },
  {
    id: 'nasa',
    name: 'NASA Image & Video Library',
    description: 'Official NASA space exploration, astronomy, nebula, and Earth observation archive.',
    apiEndpoint: 'https://images-api.nasa.gov/search',
    requiresApiKey: false,
    envVarName: 'NASA_API_KEY',
    legalSummary: 'US government public-domain media guidelines with NASA credit. Flags third-party copyright mentions for review.',
    supportsHotlinking: true,
    allowsLocalStorageCache: true,
    configured: true,
    requestsMade: 0,
    requestsSucceeded: 0,
    requestsFailed: 0,
    itemsDiscovered: 0,
    itemsApproved: 0,
    itemsPending: 0,
    itemsExcluded: 0,
    duplicatesSkipped: 0,
    rateLimitLimit: null,
    rateLimitRemaining: null,
    rateLimitResetAt: null,
    lastError: null,
    lastRunAt: null,
  },
  {
    id: 'internet-archive',
    name: 'Internet Archive',
    description: 'Digital library queried strictly where explicit open reuse licenseurl metadata exists.',
    apiEndpoint: 'https://archive.org/advancedsearch.php',
    requiresApiKey: false,
    legalSummary: 'Only fetches records declaring Creative Commons or Public Domain licenseurl. Flags NC/ND for manual review.',
    supportsHotlinking: true,
    allowsLocalStorageCache: true,
    configured: true,
    requestsMade: 0,
    requestsSucceeded: 0,
    requestsFailed: 0,
    itemsDiscovered: 0,
    itemsApproved: 0,
    itemsPending: 0,
    itemsExcluded: 0,
    duplicatesSkipped: 0,
    rateLimitLimit: null,
    rateLimitRemaining: null,
    rateLimitResetAt: null,
    lastError: null,
    lastRunAt: null,
  },
  {
    id: 'unsplash',
    name: 'Unsplash',
    description: 'Official Unsplash search API with remote CDN delivery and photographer attribution.',
    apiEndpoint: 'https://api.unsplash.com/search/photos',
    requiresApiKey: true,
    envVarName: 'UNSPLASH_ACCESS_KEY',
    legalSummary: 'Hotlinks official Unsplash CDN URLs with attribution. Requires server API proxy key.',
    supportsHotlinking: true,
    allowsLocalStorageCache: false,
    configured: false,
    requestsMade: 0,
    requestsSucceeded: 0,
    requestsFailed: 0,
    itemsDiscovered: 0,
    itemsApproved: 0,
    itemsPending: 0,
    itemsExcluded: 0,
    duplicatesSkipped: 0,
    rateLimitLimit: null,
    rateLimitRemaining: null,
    rateLimitResetAt: null,
    lastError: null,
    lastRunAt: null,
  },
  {
    id: 'pexels',
    name: 'Pexels',
    description: 'Official Pexels photography API serving crisp desktop and mobile compositions.',
    apiEndpoint: 'https://api.pexels.com/v1/search',
    requiresApiKey: true,
    envVarName: 'PEXELS_API_KEY',
    legalSummary: 'Hotlinks official Pexels CDN URLs with photographer credit. Requires server API proxy key.',
    supportsHotlinking: true,
    allowsLocalStorageCache: false,
    configured: false,
    requestsMade: 0,
    requestsSucceeded: 0,
    requestsFailed: 0,
    itemsDiscovered: 0,
    itemsApproved: 0,
    itemsPending: 0,
    itemsExcluded: 0,
    duplicatesSkipped: 0,
    rateLimitLimit: null,
    rateLimitRemaining: null,
    rateLimitResetAt: null,
    lastError: null,
    lastRunAt: null,
  },
];

interface ClientQueryParams {
  query: string;
  category?: string;
  page: number;
  perPage: number;
  licenseMode: 'open' | 'all';
}

interface ProviderRunResult {
  records: DiscoveredImageRecord[];
  hasMore: boolean;
  error: string | null;
}

async function queryWikimediaDirect(params: ClientQueryParams): Promise<ProviderRunResult> {
  const safePage = Math.max(1, Math.min(25, params.page));
  const safeLimit = Math.max(4, Math.min(20, params.perPage));
  const offset = (safePage - 1) * safeLimit;
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('format', 'json');
  url.searchParams.set('origin', '*');
  url.searchParams.set('generator', 'search');
  url.searchParams.set('gsrnamespace', '6');
  url.searchParams.set('gsrsearch', `${params.query} filetype:bitmap`.trim());
  url.searchParams.set('gsrlimit', String(safeLimit));
  url.searchParams.set('gsroffset', String(offset));
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|size|mime|extmetadata');
  url.searchParams.set('iiurlwidth', '960');

  const data = (await fetchJsonDirect(url.toString())) as {
    continue?: Record<string, unknown>;
    query?: {
      pages?: Record<
        string,
        {
          pageid: number;
          title: string;
          imageinfo?: Array<{
            url?: string;
            thumburl?: string;
            descriptionurl?: string;
            width?: number;
            height?: number;
            mime?: string;
            extmetadata?: Record<string, {value?: string}>;
          }>;
        }
      >;
    };
  };

  const category = params.category && params.category !== 'All' ? params.category : inferCategoryFromQuery(params.query);
  const now = new Date().toISOString();
  const records: DiscoveredImageRecord[] = [];

  for (const page of Object.values(data.query?.pages ?? {})) {
    const info = page.imageinfo?.[0];
    if (!info) continue;
    const mime = (info.mime ?? '').toLowerCase();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) continue;
    const width = Number(info.width ?? 0);
    const height = Number(info.height ?? 0);
    if (!isWallpaperCompatible(width, height)) continue;

    const thumbUrl = sanitizeExternalUrl(info.thumburl);
    const rawOrigUrl = sanitizeExternalUrl(info.url);
    if (!thumbUrl && (width > 4000 || height > 4000)) continue;
    const previewUrl = thumbUrl || rawOrigUrl;
    const origUrl = rawOrigUrl || thumbUrl;
    const sourceUrl = sanitizeExternalUrl(info.descriptionurl || `https://commons.wikimedia.org/?curid=${page.pageid}`);
    if (!previewUrl || !sourceUrl) continue;

    const ext = info.extmetadata ?? {};
    const cleanTitle = stripHtmlTags(page.title.replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '')).slice(0, 100);
    const creator = stripHtmlTags(ext.Artist?.value || ext.Credit?.value || 'Wikimedia Commons Contributor').slice(0, 80);
    const license = classifyLicense({
      provider: 'wikimedia',
      licenseName: stripHtmlTags(ext.LicenseShortName?.value || ''),
      licenseUrl: sanitizeExternalUrl(ext.LicenseUrl?.value || ''),
      usageTerms: stripHtmlTags(ext.UsageTerms?.value || ''),
      attributionRequiredFlag: (ext.AttributionRequired?.value ?? '').toLowerCase() === 'true',
      creator,
      sourceUrl,
      title: cleanTitle,
    });
    if (params.licenseMode === 'open' && license.verificationStatus === 'excluded') continue;

    const externalId = String(page.pageid);
    records.push({
      id: makeClientRecordId('wikimedia', externalId),
      title: cleanTitle || 'Untitled Wikimedia Image',
      description: stripHtmlTags(ext.ImageDescription?.value || '').slice(0, 400),
      creator,
      creatorHandle: 'wikimedia',
      sourceProvider: 'wikimedia',
      sourceExternalId: externalId,
      sourceUrl,
      previewUrl,
      downloadUrl: license.allowsRedistribution ? origUrl : null,
      licenseName: license.licenseName,
      licenseUrl: license.licenseUrl,
      attributionText: license.attributionText,
      attributionRequired: license.attributionRequired,
      allowsRedistribution: license.allowsRedistribution,
      allowsCommercialUse: license.allowsCommercialUse,
      shareAlike: license.shareAlike,
      storeInFirebaseStorage: license.storeInFirebaseStorage,
      width,
      height,
      tags: [...new Set([category.toLowerCase(), 'wikimedia', ...params.query.toLowerCase().split(/\s+/).filter((t) => t.length >= 3)])].slice(0, 8),
      category,
      contentHash: makeClientContentHash('wikimedia', externalId, origUrl || previewUrl),
      importedAt: now,
      verificationStatus: license.verificationStatus,
      exclusionReason: license.exclusionReason,
    });
  }

  return {records, hasMore: Boolean(data.continue), error: null};
}

async function queryOpenverseDirect(params: ClientQueryParams): Promise<ProviderRunResult> {
  const safePage = Math.max(1, Math.min(20, params.page));
  const safeLimit = Math.max(4, Math.min(20, params.perPage));
  const url = new URL('https://api.openverse.org/v1/images/');
  url.searchParams.set('q', params.query);
  url.searchParams.set('page', String(safePage));
  url.searchParams.set('page_size', String(safeLimit));
  url.searchParams.set('size', 'large');
  url.searchParams.set('source', 'stocksnap,flickr,wordpress,rawpixel');
  url.searchParams.set('license', params.licenseMode === 'all' ? 'cc0,pdm,by,by-sa,by-nc,by-nd' : 'cc0,pdm,by,by-sa');
  url.searchParams.set('mature', 'false');

  const data = (await fetchJsonDirect(url.toString())) as {
    page_count?: number;
    results?: Array<{
      id: string;
      title?: string;
      creator?: string;
      url?: string;
      thumbnail?: string;
      foreign_landing_url?: string;
      license?: string;
      license_version?: string;
      license_url?: string;
      attribution?: string;
      width?: number;
      height?: number;
      tags?: Array<{name?: string}>;
      source?: string;
    }>;
  };

  const category = params.category && params.category !== 'All' ? params.category : inferCategoryFromQuery(params.query);
  const now = new Date().toISOString();
  const records: DiscoveredImageRecord[] = [];

  for (const item of data.results ?? []) {
    const width = Number(item.width ?? 0);
    const height = Number(item.height ?? 0);
    if (!isWallpaperCompatible(width, height)) continue;
    const origUrl = sanitizeExternalUrl(item.url);
    const thumbUrl = sanitizeExternalUrl(item.thumbnail);
    const previewUrl = origUrl || thumbUrl;
    const sourceUrl = sanitizeExternalUrl(item.foreign_landing_url || origUrl || thumbUrl);
    if (!previewUrl || !sourceUrl) continue;

    const cleanTitle = stripHtmlTags(
      (item.title || 'Untitled Openverse Image').replace(/^File:/i, '').replace(/\.(jpe?g|png|webp|gif|tiff?)$/i, ''),
    ).slice(0, 100);
    const creator = stripHtmlTags(item.creator || item.source || 'Openverse Creator').slice(0, 80);
    const licenseShort = [item.license?.toUpperCase(), item.license_version].filter(Boolean).join(' ');
    const license = classifyLicense({
      provider: 'openverse',
      licenseName: licenseShort || item.license || '',
      licenseUrl: sanitizeExternalUrl(item.license_url),
      creator,
      sourceUrl,
      title: cleanTitle,
    });

    records.push({
      id: makeClientRecordId('openverse', item.id),
      title: cleanTitle,
      description: `Open-licensed image indexed via Openverse${item.source ? ` (${item.source})` : ''}.`,
      creator,
      creatorHandle: (item.source || 'openverse').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 30) || 'openverse',
      sourceProvider: 'openverse',
      sourceExternalId: item.id,
      sourceUrl,
      previewUrl,
      downloadUrl: license.allowsRedistribution ? (origUrl || previewUrl) : null,
      licenseName: license.licenseName,
      licenseUrl: license.licenseUrl,
      attributionText: stripHtmlTags(item.attribution || '') || license.attributionText,
      attributionRequired: license.attributionRequired,
      allowsRedistribution: license.allowsRedistribution,
      allowsCommercialUse: license.allowsCommercialUse,
      shareAlike: license.shareAlike,
      storeInFirebaseStorage: license.storeInFirebaseStorage,
      width,
      height,
      tags: [...new Set([category.toLowerCase(), 'openverse', ...(item.tags ?? []).map((t) => (t.name ?? '').toLowerCase().trim()).filter((t) => t.length >= 2).slice(0, 6)])].slice(0, 8),
      category,
      contentHash: makeClientContentHash('openverse', item.id, origUrl || previewUrl),
      importedAt: now,
      verificationStatus: license.verificationStatus,
      exclusionReason: license.exclusionReason,
    });
  }

  return {records, hasMore: safePage < Number(data.page_count ?? safePage), error: null};
}

async function queryNasaDirect(params: ClientQueryParams): Promise<ProviderRunResult> {
  const safePage = Math.max(1, Math.min(25, params.page));
  const safeLimit = Math.max(4, Math.min(20, params.perPage));
  const url = new URL('https://images-api.nasa.gov/search');
  url.searchParams.set('q', params.query);
  url.searchParams.set('media_type', 'image');
  url.searchParams.set('page', String(safePage));
  url.searchParams.set('page_size', String(safeLimit));

  const data = (await fetchJsonDirect(url.toString())) as {
    collection?: {
      metadata?: {total_hits?: number};
      items?: Array<{
        data?: Array<{
          nasa_id?: string;
          title?: string;
          description?: string;
          center?: string;
          photographer?: string;
          secondary_creator?: string;
          keywords?: string[];
        }>;
        links?: Array<{href?: string; rel?: string}>;
      }>;
    };
  };

  const category = params.category && params.category !== 'All' ? params.category : inferCategoryFromQuery(params.query, 'Space');
  const now = new Date().toISOString();
  const records: DiscoveredImageRecord[] = [];
  const totalHits = Number(data.collection?.metadata?.total_hits ?? 0);

  for (const item of data.collection?.items ?? []) {
    const meta = item.data?.[0];
    const nasaId = meta?.nasa_id?.trim();
    if (!nasaId) continue;

    // Always use verified links[rel=preview] instead of guessing ~large.jpg (403)
    const previewLink = item.links?.find((l) => l.rel === 'preview' && l.href)?.href;
    const canonicalLink = item.links?.find((l) => l.rel === 'canonical' && l.href)?.href;
    const previewUrl = sanitizeExternalUrl(previewLink);
    if (!previewUrl) continue;

    const sourceUrl = sanitizeExternalUrl(canonicalLink) || `https://images.nasa.gov/details/${encodeURIComponent(nasaId)}`;
    const cleanTitle = stripHtmlTags(meta?.title || nasaId).slice(0, 100);
    const description = stripHtmlTags(meta?.description || '').slice(0, 420);
    const creator = stripHtmlTags(meta?.photographer || meta?.secondary_creator || meta?.center || 'NASA').slice(0, 80);
    const license = classifyLicense({
      provider: 'nasa',
      usageTerms: description,
      creator,
      sourceUrl,
      title: cleanTitle,
    });

    records.push({
      id: makeClientRecordId('nasa', nasaId),
      title: cleanTitle,
      description,
      creator,
      creatorHandle: 'nasa',
      sourceProvider: 'nasa',
      sourceExternalId: nasaId,
      sourceUrl,
      previewUrl,
      downloadUrl: license.allowsRedistribution ? previewUrl : null,
      licenseName: license.licenseName,
      licenseUrl: license.licenseUrl,
      attributionText: license.attributionText,
      attributionRequired: license.attributionRequired,
      allowsRedistribution: license.allowsRedistribution,
      allowsCommercialUse: license.allowsCommercialUse,
      shareAlike: license.shareAlike,
      storeInFirebaseStorage: license.storeInFirebaseStorage,
      width: 1920,
      height: 1280,
      tags: [...new Set([category.toLowerCase(), 'nasa', ...(meta?.keywords ?? []).map((k) => k.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().slice(0, 22)).filter((k) => k.length >= 2).slice(0, 6)])].slice(0, 8),
      category,
      contentHash: makeClientContentHash('nasa', nasaId, previewUrl),
      importedAt: now,
      verificationStatus: license.verificationStatus,
      exclusionReason: license.exclusionReason,
    });
  }

  return {records, hasMore: safePage * safeLimit < totalHits, error: null};
}

async function queryInternetArchiveDirect(params: ClientQueryParams): Promise<ProviderRunResult> {
  const safePage = Math.max(1, Math.min(20, params.page));
  const safeLimit = Math.max(4, Math.min(20, params.perPage));
  const sanitizedQuery = params.query.replace(/["'()\\]/g, ' ').trim();
  if (!sanitizedQuery) return {records: [], hasMore: false, error: null};

  const url = new URL('https://archive.org/advancedsearch.php');
  url.searchParams.set('q', `(${sanitizedQuery}) AND mediatype:(image) AND licenseurl:*creativecommons*`);
  url.searchParams.set('output', 'json');
  url.searchParams.set('rows', String(safeLimit));
  url.searchParams.set('page', String(safePage));
  url.searchParams.append('fl[]', 'identifier');
  url.searchParams.append('fl[]', 'title');
  url.searchParams.append('fl[]', 'creator');
  url.searchParams.append('fl[]', 'description');
  url.searchParams.append('fl[]', 'licenseurl');
  url.searchParams.append('fl[]', 'subject');

  const data = (await fetchJsonDirect(url.toString())) as {
    response?: {
      numFound?: number;
      docs?: Array<{
        identifier?: string;
        title?: string | string[];
        creator?: string | string[];
        description?: string | string[];
        licenseurl?: string | string[];
        subject?: string | string[];
      }>;
    };
  };

  const category = params.category && params.category !== 'All' ? params.category : inferCategoryFromQuery(params.query);
  const now = new Date().toISOString();
  const totalFound = Number(data.response?.numFound ?? 0);
  const records: DiscoveredImageRecord[] = [];

  for (const doc of data.response?.docs ?? []) {
    const id = doc.identifier?.trim();
    if (!id) continue;
    const rawLicenseUrl = Array.isArray(doc.licenseurl) ? doc.licenseurl[0] : doc.licenseurl;
    const licenseUrl = sanitizeExternalUrl(rawLicenseUrl);
    if (!licenseUrl) continue;

    const titleRaw = Array.isArray(doc.title) ? doc.title[0] : doc.title;
    const creatorRaw = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator;
    const descRaw = Array.isArray(doc.description) ? doc.description[0] : doc.description;
    const subjects = Array.isArray(doc.subject)
      ? doc.subject
      : typeof doc.subject === 'string'
        ? doc.subject.split(/[,;]+/)
        : [];

    const cleanTitle = stripHtmlTags(titleRaw || id).slice(0, 100);
    const creator = stripHtmlTags(creatorRaw || 'Internet Archive Contributor').slice(0, 80);
    const sourceUrl = `https://archive.org/details/${encodeURIComponent(id)}`;
    const previewUrl = `https://archive.org/services/img/${encodeURIComponent(id)}`;
    const license = classifyLicense({
      provider: 'internet-archive',
      licenseName: '',
      licenseUrl,
      creator,
      sourceUrl,
      title: cleanTitle,
    });
    if (params.licenseMode === 'open' && license.verificationStatus === 'excluded') continue;

    records.push({
      id: makeClientRecordId('internet-archive', id),
      title: cleanTitle,
      description: stripHtmlTags(descRaw || '').slice(0, 360) || 'Open-licensed archival media from Internet Archive.',
      creator,
      creatorHandle: 'archiveorg',
      sourceProvider: 'internet-archive',
      sourceExternalId: id,
      sourceUrl,
      previewUrl,
      downloadUrl: license.allowsRedistribution ? previewUrl : null,
      licenseName: license.licenseName,
      licenseUrl: license.licenseUrl,
      attributionText: license.attributionText,
      attributionRequired: license.attributionRequired,
      allowsRedistribution: license.allowsRedistribution,
      allowsCommercialUse: license.allowsCommercialUse,
      shareAlike: license.shareAlike,
      storeInFirebaseStorage: license.storeInFirebaseStorage,
      width: 1440,
      height: 1920,
      tags: [...new Set([category.toLowerCase(), 'internet-archive', ...subjects.map((s) => stripHtmlTags(s).toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().slice(0, 22)).filter((s) => s.length >= 2).slice(0, 5)])].slice(0, 8),
      category,
      contentHash: makeClientContentHash('internet-archive', id, sourceUrl),
      importedAt: now,
      verificationStatus: license.verificationStatus,
      exclusionReason: license.exclusionReason,
    });
  }

  return {records, hasMore: safePage * safeLimit < totalFound, error: null};
}

const KEYLESS_PROVIDERS: ExternalProviderId[] = ['wikimedia', 'openverse', 'nasa', 'internet-archive'];

export async function fetchClientDiscoverySearch(opts: {
  query?: string;
  category?: string;
  providers?: ExternalProviderId[];
  page?: number;
  perPage?: number;
  licenseMode?: 'open' | 'all';
}): Promise<DiscoverySearchResponse> {
  const category = opts.category && opts.category !== 'All' ? opts.category : 'All';
  const resolvedQuery = opts.query?.trim() || mapQueryForCategory(category, 'landscape nebula architecture');
  const page = Math.max(1, opts.page ?? 1);
  const perPage = Math.max(4, Math.min(18, opts.perPage ?? 6));
  const licenseMode = opts.licenseMode ?? 'open';
  const requestedProviders = (opts.providers?.length ? opts.providers : KEYLESS_PROVIDERS).filter((p) =>
    KEYLESS_PROVIDERS.includes(p),
  );

  const runners: Record<string, (p: ClientQueryParams) => Promise<ProviderRunResult>> = {
    wikimedia: queryWikimediaDirect,
    openverse: queryOpenverseDirect,
    nasa: queryNasaDirect,
    'internet-archive': queryInternetArchiveDirect,
  };

  const settled = await Promise.all(
    requestedProviders.map(async (provider) => {
      const fn = runners[provider];
      if (!fn) {
        return {provider, records: [] as DiscoveredImageRecord[], hasMore: false, error: 'Provider requires server API key.'};
      }
      try {
        const res = await fn({query: resolvedQuery, category, page, perPage, licenseMode});
        return {provider, ...res};
      } catch (err) {
        return {
          provider,
          records: [] as DiscoveredImageRecord[],
          hasMore: false,
          error: err instanceof Error ? err.message : 'Direct provider request failed.',
        };
      }
    }),
  );

  const seen = new Set<string>();
  const items: DiscoveredImageRecord[] = [];
  const errors: Array<{provider: ExternalProviderId; message: string}> = [];
  let hasMore = false;
  let approved = 0;
  let pending = 0;
  let excluded = 0;
  let duplicatesSkipped = 0;

  for (const res of settled) {
    if (res.error) errors.push({provider: res.provider, message: res.error});
    if (res.hasMore) hasMore = true;
    for (const rec of res.records) {
      const key = computeSourceDedupKey(rec.sourceProvider, rec.sourceExternalId);
      if (seen.has(key)) {
        duplicatesSkipped += 1;
        continue;
      }
      seen.add(key);
      if (rec.verificationStatus === 'excluded') {
        excluded += 1;
        if (licenseMode === 'open') continue;
      } else if (rec.verificationStatus === 'pending_verification') {
        pending += 1;
        if (licenseMode === 'open') continue;
      } else {
        approved += 1;
      }
      items.push(rec);
    }
  }

  // Round-robin interleave so cards showcase variety across providers
  const grouped = new Map<ExternalProviderId, DiscoveredImageRecord[]>();
  for (const item of items) {
    const arr = grouped.get(item.sourceProvider) ?? [];
    arr.push(item);
    grouped.set(item.sourceProvider, arr);
  }
  const interleaved: DiscoveredImageRecord[] = [];
  let addedAny = true;
  let idx = 0;
  while (addedAny) {
    addedAny = false;
    for (const [, arr] of grouped) {
      if (idx < arr.length) {
        interleaved.push(arr[idx]);
        addedAny = true;
      }
    }
    idx += 1;
  }

  return {
    query: resolvedQuery,
    category,
    page,
    perPage,
    cached: false,
    items: interleaved,
    totalReturned: interleaved.length,
    hasMore,
    stats: {
      added: interleaved.length,
      duplicatesSkipped,
      approved,
      pending,
      excluded,
    },
    providersUsed: requestedProviders,
    errors,
  };
}

export async function fetchClientDiscoveryFeed(opts?: {
  category?: string;
  limit?: number;
}): Promise<DiscoveredImageRecord[]> {
  if (opts?.category && opts.category !== 'All') {
    const res = await fetchClientDiscoverySearch({
      category: opts.category,
      perPage: 6,
      licenseMode: 'open',
      providers: ['wikimedia', 'openverse', 'nasa'],
    });
    return res.items.slice(0, opts.limit ?? 30);
  }

  const seedBatches = await Promise.all([
    fetchClientDiscoverySearch({category: 'Space', perPage: 5, licenseMode: 'open', providers: ['nasa', 'wikimedia']}),
    fetchClientDiscoverySearch({category: 'Nature', perPage: 5, licenseMode: 'open', providers: ['openverse', 'wikimedia']}),
    fetchClientDiscoverySearch({category: 'Fantasy', perPage: 5, licenseMode: 'open', providers: ['openverse', 'wikimedia']}),
  ]);

  const seen = new Set<string>();
  const combined: DiscoveredImageRecord[] = [];
  for (const batch of seedBatches) {
    for (const rec of batch.items) {
      if (seen.has(rec.id)) continue;
      seen.add(rec.id);
      combined.push(rec);
    }
  }
  return combined.slice(0, opts?.limit ?? 36);
}
