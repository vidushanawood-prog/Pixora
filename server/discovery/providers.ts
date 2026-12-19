import crypto from 'node:crypto';
import type {DiscoveredImageRecord, ExternalProviderId} from '../../src/types/pixora.ts';
import {
  classifyLicense,
  computeSourceDedupKey,
  inferCategoryFromQuery,
  isWallpaperCompatible,
  sanitizeExternalUrl,
  stripHtmlTags,
} from '../../src/utils/discoveryLogic.ts';

export const PIXORA_USER_AGENT = 'PIXORA-DiscoveryEngine/1.0 (https://pixora.app; legal-api-discovery)';

export interface ProviderDefinition {
  id: ExternalProviderId;
  name: string;
  description: string;
  apiEndpoint: string;
  requiresApiKey: boolean;
  envVarName?: string;
  legalSummary: string;
  supportsHotlinking: boolean;
  allowsLocalStorageCache: boolean;
}

export const PROVIDER_DEFINITIONS: ProviderDefinition[] = [
  {
    id: 'wikimedia',
    name: 'Wikimedia Commons',
    description: 'Open educational media repository with structured license extmetadata.',
    apiEndpoint: 'https://commons.wikimedia.org/w/api.php',
    requiresApiKey: false,
    legalSummary: 'Verifies CC0, Public Domain, CC BY, and CC BY-SA via extmetadata. Excludes non-free or unknown files.',
    supportsHotlinking: true,
    allowsLocalStorageCache: true,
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
  },
  {
    id: 'unsplash',
    name: 'Unsplash',
    description: 'Official Unsplash search API with remote CDN delivery and photographer attribution.',
    apiEndpoint: 'https://api.unsplash.com/search/photos',
    requiresApiKey: true,
    envVarName: 'UNSPLASH_ACCESS_KEY',
    legalSummary: 'Hotlinks official Unsplash CDN URLs with attribution. Never bulk re-hosts images into Firebase Storage.',
    supportsHotlinking: true,
    allowsLocalStorageCache: false,
  },
  {
    id: 'pexels',
    name: 'Pexels',
    description: 'Official Pexels photography API serving crisp desktop and mobile compositions.',
    apiEndpoint: 'https://api.pexels.com/v1/search',
    requiresApiKey: true,
    envVarName: 'PEXELS_API_KEY',
    legalSummary: 'Hotlinks official Pexels CDN URLs with photographer credit. Excludes bulk Firebase re-hosting.',
    supportsHotlinking: true,
    allowsLocalStorageCache: false,
  },
];

export const ALLOWLISTED_DOWNLOAD_HOSTS = new Set([
  'upload.wikimedia.org',
  'thumb.wikimedia.org',
  'images-assets.nasa.gov',
  'archive.org',
  'images.unsplash.com',
  'images.pexels.com',
  'live.staticflickr.com',
  'cdn.stocksnap.io',
]);

export interface RateLimitSnapshot {
  limit: number | null;
  remaining: number | null;
  resetAt: string | null;
}

export interface ProviderFetchResult {
  provider: ExternalProviderId;
  configured: boolean;
  records: DiscoveredImageRecord[];
  rateLimit: RateLimitSnapshot;
  requestsMade: number;
  hasMore: boolean;
  error: string | null;
}

export interface ProviderSearchParams {
  query: string;
  category?: string;
  page: number;
  perPage: number;
  licenseMode?: 'open' | 'all';
}

export function isProviderConfigured(id: ExternalProviderId): boolean {
  if (id === 'unsplash') {
    const k = process.env.UNSPLASH_ACCESS_KEY?.trim();
    return Boolean(k && k.length > 5 && !k.startsWith('MY_'));
  }
  if (id === 'pexels') {
    const k = process.env.PEXELS_API_KEY?.trim();
    return Boolean(k && k.length > 5 && !k.startsWith('MY_'));
  }
  return true;
}

function makeContentHash(provider: ExternalProviderId, externalId: string, canonicalUrl: string): string {
  return crypto
    .createHash('sha256')
    .update(`${computeSourceDedupKey(provider, externalId)}::${canonicalUrl}`)
    .digest('hex')
    .slice(0, 32);
}

function makeRecordId(provider: ExternalProviderId, externalId: string): string {
  const shortHash = crypto
    .createHash('sha1')
    .update(computeSourceDedupKey(provider, externalId))
    .digest('hex')
    .slice(0, 14);
  return `${provider}_${shortHash}`;
}

function parseRateLimitHeaders(headers: Headers): RateLimitSnapshot {
  const rawLimit = headers.get('x-ratelimit-limit') ?? headers.get('x-ratelimit-req-limit');
  const rawRemaining = headers.get('x-ratelimit-remaining') ?? headers.get('x-ratelimit-req-remaining');
  const rawReset = headers.get('x-ratelimit-reset') ?? headers.get('retry-after');

  const limit = rawLimit && /^\d+$/.test(rawLimit) ? Number(rawLimit) : null;
  const remaining = rawRemaining && /^\d+$/.test(rawRemaining) ? Number(rawRemaining) : null;

  let resetAt: string | null = null;
  if (rawReset && /^\d+$/.test(rawReset)) {
    const num = Number(rawReset);
    resetAt = num > 1_600_000_000
      ? new Date(num * 1000).toISOString()
      : new Date(Date.now() + num * 1000).toISOString();
  }
  return {limit, remaining, resetAt};
}

async function fetchJsonWithRetry(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 10_000,
): Promise<{data: unknown; rateLimit: RateLimitSnapshot; attempts: number}> {
  let attempts = 0;
  let lastError: Error | null = null;

  while (attempts < 2) {
    attempts += 1;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': PIXORA_USER_AGENT,
          ...headers,
        },
        signal: controller.signal,
      });
      const rateLimit = parseRateLimitHeaders(response.headers);

      if (response.status === 429 || (response.status >= 500 && response.status <= 504)) {
        if (attempts < 2) {
          const retryAfter = Number(response.headers.get('retry-after') || '1');
          const waitMs = Math.min(2500, Math.max(600, (Number.isFinite(retryAfter) ? retryAfter : 1) * 1000));
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }
        throw new Error(`HTTP ${response.status} (${response.statusText || 'rate limit/server error'})`);
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`.trim());
      }

      const data = await response.json();
      return {data, rateLimit, attempts};
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempts >= 2) break;
      await new Promise((r) => setTimeout(r, 400));
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new Error('Provider request failed');
}

// ── 1. Wikimedia Commons Adapter ────────────────────────────────────────────
async function fetchWikimedia(params: ProviderSearchParams): Promise<ProviderFetchResult> {
  const safePage = Math.max(1, Math.min(25, params.page));
  const safeLimit = Math.max(4, Math.min(24, params.perPage));
  const offset = (safePage - 1) * safeLimit;
  const searchQuery = `${params.query} filetype:bitmap`.trim();

  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('format', 'json');
  url.searchParams.set('generator', 'search');
  url.searchParams.set('gsrnamespace', '6');
  url.searchParams.set('gsrsearch', searchQuery);
  url.searchParams.set('gsrlimit', String(safeLimit));
  url.searchParams.set('gsroffset', String(offset));
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|size|mime|extmetadata');
  url.searchParams.set('iiurlwidth', '960');

  const {data, rateLimit, attempts} = await fetchJsonWithRetry(url.toString());
  const payload = data as {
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

  const pages = Object.values(payload.query?.pages ?? {});
  const category = params.category && params.category !== 'All' ? params.category : inferCategoryFromQuery(params.query);
  const now = new Date().toISOString();
  const records: DiscoveredImageRecord[] = [];

  for (const page of pages) {
    const info = page.imageinfo?.[0];
    if (!info) continue;
    const mime = (info.mime ?? '').toLowerCase();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) continue;

    const width = Number(info.width ?? 0);
    const height = Number(info.height ?? 0);
    if (!isWallpaperCompatible(width, height)) continue;

    // Never serve massive un-thumbnailed raw originals directly in browser feeds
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
    const description = stripHtmlTags(ext.ImageDescription?.value || '').slice(0, 400);
    const rawLicenseName = stripHtmlTags(ext.LicenseShortName?.value || '');
    const rawLicenseUrl = sanitizeExternalUrl(ext.LicenseUrl?.value || '');
    const usageTerms = stripHtmlTags(ext.UsageTerms?.value || '');
    const attributionRequiredFlag = (ext.AttributionRequired?.value ?? '').toLowerCase() === 'true';

    const license = classifyLicense({
      provider: 'wikimedia',
      licenseName: rawLicenseName,
      licenseUrl: rawLicenseUrl,
      usageTerms,
      attributionRequiredFlag,
      creator,
      sourceUrl,
      title: cleanTitle,
    });

    if (params.licenseMode === 'open' && license.verificationStatus === 'excluded') {
      continue;
    }

    const categoriesRaw = stripHtmlTags(ext.Categories?.value || '');
    const tags = [
      ...new Set(
        [
          category.toLowerCase(),
          'wikimedia',
          ...params.query.toLowerCase().split(/\s+/).filter((t) => t.length >= 3),
          ...categoriesRaw
            .split('|')
            .slice(0, 3)
            .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9\s-]/g, '').slice(0, 22))
            .filter((t) => t.length >= 3),
        ].slice(0, 8),
      ),
    ];

    const externalId = String(page.pageid);
    records.push({
      id: makeRecordId('wikimedia', externalId),
      title: cleanTitle || 'Untitled Wikimedia Image',
      description,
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
      tags,
      category,
      contentHash: makeContentHash('wikimedia', externalId, origUrl || previewUrl),
      importedAt: now,
      verificationStatus: license.verificationStatus,
      exclusionReason: license.exclusionReason,
    });
  }

  return {
    provider: 'wikimedia',
    configured: true,
    records,
    rateLimit,
    requestsMade: attempts,
    hasMore: Boolean(payload.continue),
    error: null,
  };
}

// ── 2. Openverse Adapter (Fast CC Photography Sources) ─────────────────────
let cachedOpenverseToken: {token: string; expiresAt: number} | null = null;

async function getOpenverseAuthHeaders(): Promise<Record<string, string>> {
  const clientId = process.env.OPENVERSE_CLIENT_ID?.trim();
  const clientSecret = process.env.OPENVERSE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret || clientId.startsWith('MY_')) return {};

  if (cachedOpenverseToken && cachedOpenverseToken.expiresAt > Date.now() + 60_000) {
    return {Authorization: `Bearer ${cachedOpenverseToken.token}`};
  }

  try {
    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
    });
    const res = await fetch('https://api.openverse.org/v1/auth_tokens/token/', {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': PIXORA_USER_AGENT},
      body: body.toString(),
    });
    if (!res.ok) return {};
    const json = (await res.json()) as {access_token?: string; expires_in?: number};
    if (json.access_token) {
      cachedOpenverseToken = {
        token: json.access_token,
        expiresAt: Date.now() + Number(json.expires_in ?? 3600) * 1000,
      };
      return {Authorization: `Bearer ${json.access_token}`};
    }
  } catch {
    return {};
  }
  return {};
}

async function fetchOpenverse(params: ProviderSearchParams): Promise<ProviderFetchResult> {
  const safePage = Math.max(1, Math.min(20, params.page));
  const safeLimit = Math.max(4, Math.min(20, params.perPage));
  const url = new URL('https://api.openverse.org/v1/images/');
  url.searchParams.set('q', params.query);
  url.searchParams.set('page', String(safePage));
  url.searchParams.set('page_size', String(safeLimit));
  url.searchParams.set('size', 'large');
  // Focus on high-speed photography collections to avoid duplicating Wikimedia Commons
  // and prevent oversized raw multi-megapixel files from slowing browser masonry grids.
  url.searchParams.set('source', 'stocksnap,flickr,wordpress,rawpixel');
  url.searchParams.set('license', params.licenseMode === 'all' ? 'cc0,pdm,by,by-sa,by-nc,by-nd' : 'cc0,pdm,by,by-sa');
  url.searchParams.set('mature', 'false');

  const authHeaders = await getOpenverseAuthHeaders();
  const {data, rateLimit, attempts} = await fetchJsonWithRetry(url.toString(), authHeaders);
  const payload = data as {
    page_count?: number;
    results?: Array<{
      id: string;
      title?: string;
      creator?: string;
      creator_url?: string;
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

  for (const item of payload.results ?? []) {
    const width = Number(item.width ?? 0);
    const height = Number(item.height ?? 0);
    if (!isWallpaperCompatible(width, height)) continue;

    const origUrl = sanitizeExternalUrl(item.url);
    const thumbUrl = sanitizeExternalUrl(item.thumbnail);
    const previewUrl = origUrl || thumbUrl;
    const sourceUrl = sanitizeExternalUrl(item.foreign_landing_url || origUrl || thumbUrl);
    if (!previewUrl || !sourceUrl) continue;

    const cleanTitle = stripHtmlTags(
      (item.title || 'Untitled Openverse Image')
        .replace(/^File:/i, '')
        .replace(/\.(jpe?g|png|webp|gif|tiff?)$/i, ''),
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

    const tags = [
      ...new Set(
        [
          category.toLowerCase(),
          'openverse',
          ...(item.tags ?? [])
            .map((t) => (t.name ?? '').toLowerCase().trim())
            .filter((t) => t.length >= 2)
            .slice(0, 6),
        ].slice(0, 8),
      ),
    ];

    records.push({
      id: makeRecordId('openverse', item.id),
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
      tags,
      category,
      contentHash: makeContentHash('openverse', item.id, origUrl || previewUrl),
      importedAt: now,
      verificationStatus: license.verificationStatus,
      exclusionReason: license.exclusionReason,
    });
  }

  return {
    provider: 'openverse',
    configured: true,
    records,
    rateLimit,
    requestsMade: attempts,
    hasMore: safePage < Number(payload.page_count ?? safePage),
    error: null,
  };
}

// ── 3. NASA Image & Video Library Adapter ───────────────────────────────────
async function fetchNasa(params: ProviderSearchParams): Promise<ProviderFetchResult> {
  const safePage = Math.max(1, Math.min(25, params.page));
  const safeLimit = Math.max(4, Math.min(24, params.perPage));
  const url = new URL('https://images-api.nasa.gov/search');
  url.searchParams.set('q', params.query);
  url.searchParams.set('media_type', 'image');
  url.searchParams.set('page', String(safePage));
  url.searchParams.set('page_size', String(safeLimit));

  const {data, rateLimit, attempts} = await fetchJsonWithRetry(url.toString());
  const payload = data as {
    collection?: {
      metadata?: {total_hits?: number};
      items?: Array<{
        href?: string;
        data?: Array<{
          nasa_id?: string;
          title?: string;
          description?: string;
          center?: string;
          photographer?: string;
          secondary_creator?: string;
          keywords?: string[];
          date_created?: string;
        }>;
        links?: Array<{
          href?: string;
          rel?: string;
          render?: string;
        }>;
      }>;
    };
  };

  const items = payload.collection?.items ?? [];
  const totalHits = Number(payload.collection?.metadata?.total_hits ?? 0);
  const category = params.category && params.category !== 'All' ? params.category : inferCategoryFromQuery(params.query, 'Space');
  const now = new Date().toISOString();
  const records: DiscoveredImageRecord[] = [];

  for (const item of items) {
    const meta = item.data?.[0];
    const nasaId = meta?.nasa_id?.trim();
    if (!nasaId) continue;

    const previewLink = item.links?.find((l) => l.rel === 'preview' && l.href)?.href;
    const canonicalLink = item.links?.find((l) => l.rel === 'canonical' && l.href)?.href;
    const previewUrl = sanitizeExternalUrl(previewLink);
    if (!previewUrl) continue;

    const origCandidate = previewUrl.includes('~thumb.')
      ? previewUrl.replace('~thumb.', '~large.')
      : previewUrl.includes('~small.')
        ? previewUrl.replace('~small.', '~large.')
        : previewUrl;
    const origUrl = sanitizeExternalUrl(origCandidate) || previewUrl;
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

    const tags = [
      ...new Set(
        [
          category.toLowerCase(),
          'nasa',
          ...(meta?.keywords ?? [])
            .map((k) => k.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().slice(0, 22))
            .filter((k) => k.length >= 2)
            .slice(0, 6),
        ].slice(0, 8),
      ),
    ];

    records.push({
      id: makeRecordId('nasa', nasaId),
      title: cleanTitle,
      description,
      creator,
      creatorHandle: 'nasa',
      sourceProvider: 'nasa',
      sourceExternalId: nasaId,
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
      width: 1920,
      height: 1280,
      tags,
      category,
      contentHash: makeContentHash('nasa', nasaId, origUrl),
      importedAt: now,
      verificationStatus: license.verificationStatus,
      exclusionReason: license.exclusionReason,
    });
  }

  return {
    provider: 'nasa',
    configured: true,
    records,
    rateLimit,
    requestsMade: attempts,
    hasMore: safePage * safeLimit < totalHits,
    error: null,
  };
}

// ── 4. Internet Archive Adapter (Verified Open Licenses Only) ───────────────
async function fetchInternetArchive(params: ProviderSearchParams): Promise<ProviderFetchResult> {
  const safePage = Math.max(1, Math.min(20, params.page));
  const safeLimit = Math.max(4, Math.min(20, params.perPage));
  const sanitizedQuery = params.query.replace(/["'()\\]/g, ' ').trim();
  if (!sanitizedQuery) {
    return {
      provider: 'internet-archive',
      configured: true,
      records: [],
      rateLimit: {limit: null, remaining: null, resetAt: null},
      requestsMade: 0,
      hasMore: false,
      error: null,
    };
  }

  // Avoid literal '/' inside Solr wildcard expressions; classifyLicense() strictly verifies every returned licenseurl.
  const qExpr = `(${sanitizedQuery}) AND mediatype:(image) AND licenseurl:*creativecommons*`;

  const url = new URL('https://archive.org/advancedsearch.php');
  url.searchParams.set('q', qExpr);
  url.searchParams.set('output', 'json');
  url.searchParams.set('rows', String(safeLimit));
  url.searchParams.set('page', String(safePage));
  url.searchParams.append('fl[]', 'identifier');
  url.searchParams.append('fl[]', 'title');
  url.searchParams.append('fl[]', 'creator');
  url.searchParams.append('fl[]', 'description');
  url.searchParams.append('fl[]', 'licenseurl');
  url.searchParams.append('fl[]', 'subject');

  const {data, rateLimit, attempts} = await fetchJsonWithRetry(url.toString());
  const payload = data as {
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

  const docs = payload.response?.docs ?? [];
  const totalFound = Number(payload.response?.numFound ?? 0);
  const category = params.category && params.category !== 'All' ? params.category : inferCategoryFromQuery(params.query);
  const now = new Date().toISOString();
  const records: DiscoveredImageRecord[] = [];

  for (const doc of docs) {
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
    const description = stripHtmlTags(descRaw || '').slice(0, 360);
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

    if (params.licenseMode === 'open' && license.verificationStatus === 'excluded') {
      continue;
    }

    const tags = [
      ...new Set(
        [
          category.toLowerCase(),
          'internet-archive',
          ...subjects
            .map((s) => stripHtmlTags(s).toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().slice(0, 22))
            .filter((s) => s.length >= 2)
            .slice(0, 5),
        ].slice(0, 8),
      ),
    ];

    records.push({
      id: makeRecordId('internet-archive', id),
      title: cleanTitle,
      description: description || 'Open-licensed archival media from Internet Archive.',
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
      tags,
      category,
      contentHash: makeContentHash('internet-archive', id, sourceUrl),
      importedAt: now,
      verificationStatus: license.verificationStatus,
      exclusionReason: license.exclusionReason,
    });
  }

  return {
    provider: 'internet-archive',
    configured: true,
    records,
    rateLimit,
    requestsMade: attempts,
    hasMore: safePage * safeLimit < totalFound,
    error: null,
  };
}

// ── 5. Unsplash Official API Adapter ────────────────────────────────────────
async function fetchUnsplash(params: ProviderSearchParams): Promise<ProviderFetchResult> {
  const apiKey = process.env.UNSPLASH_ACCESS_KEY?.trim();
  if (!apiKey || apiKey.length <= 5 || apiKey.startsWith('MY_')) {
    return {
      provider: 'unsplash',
      configured: false,
      records: [],
      rateLimit: {limit: null, remaining: null, resetAt: null},
      requestsMade: 0,
      hasMore: false,
      error: 'Server key UNSPLASH_ACCESS_KEY is not configured.',
    };
  }

  const safePage = Math.max(1, Math.min(30, params.page));
  const safeLimit = Math.max(4, Math.min(30, params.perPage));
  const url = new URL('https://api.unsplash.com/search/photos');
  url.searchParams.set('query', params.query);
  url.searchParams.set('page', String(safePage));
  url.searchParams.set('per_page', String(safeLimit));
  url.searchParams.set('content_filter', 'high');

  const {data, rateLimit, attempts} = await fetchJsonWithRetry(url.toString(), {
    Authorization: `Client-ID ${apiKey}`,
    'Accept-Version': 'v1',
  });
  const payload = data as {
    total_pages?: number;
    results?: Array<{
      id: string;
      alt_description?: string;
      description?: string;
      width: number;
      height: number;
      urls?: {regular?: string; full?: string; small?: string};
      links?: {html?: string; download_location?: string};
      user?: {name?: string; username?: string};
      tags?: Array<{title?: string}>;
    }>;
  };

  const category = params.category && params.category !== 'All' ? params.category : inferCategoryFromQuery(params.query);
  const now = new Date().toISOString();
  const records: DiscoveredImageRecord[] = [];

  for (const photo of payload.results ?? []) {
    if (!isWallpaperCompatible(photo.width, photo.height)) continue;
    const previewUrl = sanitizeExternalUrl(photo.urls?.regular || photo.urls?.small);
    const sourceUrl = sanitizeExternalUrl(photo.links?.html);
    if (!previewUrl || !sourceUrl) continue;

    const creator = stripHtmlTags(photo.user?.name || photo.user?.username || 'Unsplash Photographer').slice(0, 80);
    const title = stripHtmlTags(photo.alt_description || photo.description || `Unsplash Photo ${photo.id}`).slice(0, 100);
    const license = classifyLicense({
      provider: 'unsplash',
      creator,
      sourceUrl,
      title,
    });

    records.push({
      id: makeRecordId('unsplash', photo.id),
      title: title.charAt(0).toUpperCase() + title.slice(1),
      description: stripHtmlTags(photo.description || photo.alt_description || 'Official Unsplash API photography.').slice(0, 360),
      creator,
      creatorHandle: (photo.user?.username || 'unsplash').slice(0, 40),
      sourceProvider: 'unsplash',
      sourceExternalId: photo.id,
      sourceUrl,
      previewUrl,
      downloadUrl: sanitizeExternalUrl(photo.urls?.full) || previewUrl,
      downloadTrackingUrl: sanitizeExternalUrl(photo.links?.download_location) || undefined,
      licenseName: license.licenseName,
      licenseUrl: license.licenseUrl,
      attributionText: license.attributionText,
      attributionRequired: license.attributionRequired,
      allowsRedistribution: license.allowsRedistribution,
      allowsCommercialUse: license.allowsCommercialUse,
      shareAlike: license.shareAlike,
      storeInFirebaseStorage: license.storeInFirebaseStorage,
      width: photo.width,
      height: photo.height,
      tags: [category.toLowerCase(), 'unsplash', ...(photo.tags ?? []).map((t) => t.title ?? '').filter(Boolean)].slice(0, 8),
      category,
      contentHash: makeContentHash('unsplash', photo.id, sourceUrl),
      importedAt: now,
      verificationStatus: license.verificationStatus,
    });
  }

  return {
    provider: 'unsplash',
    configured: true,
    records,
    rateLimit,
    requestsMade: attempts,
    hasMore: safePage < Number(payload.total_pages ?? safePage),
    error: null,
  };
}

// ── 6. Pexels Official API Adapter ──────────────────────────────────────────
async function fetchPexels(params: ProviderSearchParams): Promise<ProviderFetchResult> {
  const apiKey = process.env.PEXELS_API_KEY?.trim();
  if (!apiKey || apiKey.length <= 5 || apiKey.startsWith('MY_')) {
    return {
      provider: 'pexels',
      configured: false,
      records: [],
      rateLimit: {limit: null, remaining: null, resetAt: null},
      requestsMade: 0,
      hasMore: false,
      error: 'Server key PEXELS_API_KEY is not configured.',
    };
  }

  const safePage = Math.max(1, Math.min(30, params.page));
  const safeLimit = Math.max(4, Math.min(30, params.perPage));
  const url = new URL('https://api.pexels.com/v1/search');
  url.searchParams.set('query', params.query);
  url.searchParams.set('page', String(safePage));
  url.searchParams.set('per_page', String(safeLimit));

  const {data, rateLimit, attempts} = await fetchJsonWithRetry(url.toString(), {
    Authorization: apiKey,
  });
  const payload = data as {
    next_page?: string;
    photos?: Array<{
      id: number;
      width: number;
      height: number;
      url?: string;
      alt?: string;
      photographer?: string;
      src?: {original?: string; large2x?: string; large?: string};
    }>;
  };

  const category = params.category && params.category !== 'All' ? params.category : inferCategoryFromQuery(params.query);
  const now = new Date().toISOString();
  const records: DiscoveredImageRecord[] = [];

  for (const photo of payload.photos ?? []) {
    if (!isWallpaperCompatible(photo.width, photo.height)) continue;
    const previewUrl = sanitizeExternalUrl(photo.src?.large2x || photo.src?.large || photo.src?.original);
    const sourceUrl = sanitizeExternalUrl(photo.url);
    if (!previewUrl || !sourceUrl) continue;

    const creator = stripHtmlTags(photo.photographer || 'Pexels Photographer').slice(0, 80);
    const title = stripHtmlTags(photo.alt || `Pexels Photo ${photo.id}`).slice(0, 100);
    const license = classifyLicense({
      provider: 'pexels',
      creator,
      sourceUrl,
      title,
    });

    const externalId = String(photo.id);
    records.push({
      id: makeRecordId('pexels', externalId),
      title,
      description: stripHtmlTags(photo.alt || 'Official Pexels API photography.').slice(0, 360),
      creator,
      creatorHandle: 'pexels',
      sourceProvider: 'pexels',
      sourceExternalId: externalId,
      sourceUrl,
      previewUrl,
      downloadUrl: sanitizeExternalUrl(photo.src?.original) || previewUrl,
      licenseName: license.licenseName,
      licenseUrl: license.licenseUrl,
      attributionText: license.attributionText,
      attributionRequired: license.attributionRequired,
      allowsRedistribution: license.allowsRedistribution,
      allowsCommercialUse: license.allowsCommercialUse,
      shareAlike: license.shareAlike,
      storeInFirebaseStorage: license.storeInFirebaseStorage,
      width: photo.width,
      height: photo.height,
      tags: [category.toLowerCase(), 'pexels', ...params.query.toLowerCase().split(/\s+/).filter((t) => t.length >= 3)].slice(0, 8),
      category,
      contentHash: makeContentHash('pexels', externalId, sourceUrl),
      importedAt: now,
      verificationStatus: license.verificationStatus,
    });
  }

  return {
    provider: 'pexels',
    configured: true,
    records,
    rateLimit,
    requestsMade: attempts,
    hasMore: Boolean(payload.next_page),
    error: null,
  };
}

export async function fetchFromProvider(
  provider: ExternalProviderId,
  params: ProviderSearchParams,
): Promise<ProviderFetchResult> {
  try {
    switch (provider) {
      case 'wikimedia':
        return await fetchWikimedia(params);
      case 'openverse':
        return await fetchOpenverse(params);
      case 'nasa':
        return await fetchNasa(params);
      case 'internet-archive':
        return await fetchInternetArchive(params);
      case 'unsplash':
        return await fetchUnsplash(params);
      case 'pexels':
        return await fetchPexels(params);
    }
  } catch (err) {
    return {
      provider,
      configured: isProviderConfigured(provider),
      records: [],
      rateLimit: {limit: null, remaining: null, resetAt: null},
      requestsMade: 1,
      hasMore: false,
      error: err instanceof Error ? err.message : 'Provider request failed.',
    };
  }
}
