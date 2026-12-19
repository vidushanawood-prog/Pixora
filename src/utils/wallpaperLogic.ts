import type {
  FilterOptions,
  UploadValidationInput,
  UploadValidationResult,
  WallpaperItem,
} from '../types/pixora';

export const MAX_UPLOAD_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
export const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
]);

export const MAX_TITLE_LENGTH = 100;
export const MAX_DESCRIPTION_LENGTH = 600;
export const MAX_TAGS_COUNT = 10;
export const MAX_TAG_LENGTH = 24;

export function normalizeTags(raw: string): string[] {
  const parts = raw
    .split(/[,#\n]+/)
    .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9\s\-]/g, '').replace(/\s+/g, '-'))
    .filter((t) => t.length >= 2);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of parts) {
    const clipped = tag.slice(0, MAX_TAG_LENGTH);
    if (!seen.has(clipped)) {
      seen.add(clipped);
      result.push(clipped);
      if (result.length >= MAX_TAGS_COUNT) break;
    }
  }
  return result;
}

export function computePopularityScore(wallpaper: Pick<WallpaperItem, 'likesCount' | 'savesCount' | 'downloadsCount'>): number {
  return wallpaper.likesCount + wallpaper.savesCount * 2 + wallpaper.downloadsCount * 3;
}

export function computeTrendingScore(
  wallpaper: Pick<WallpaperItem, 'likesCount' | 'savesCount' | 'downloadsCount' | 'createdAt'>,
  nowMs: number = Date.now(),
): number {
  const pop = computePopularityScore(wallpaper);
  const ageDays = Math.max(0.25, (nowMs - new Date(wallpaper.createdAt).getTime()) / (1000 * 60 * 60 * 24));
  return pop / Math.pow(ageDays + 1.5, 0.75);
}

export function filterAndSortWallpapers(
  wallpapers: WallpaperItem[],
  options: FilterOptions = {},
  nowMs: number = Date.now(),
): WallpaperItem[] {
  const query = (options.query ?? '').trim().toLowerCase();
  const category = options.category && options.category !== 'All' ? options.category.toLowerCase() : null;
  const sort = options.sort ?? 'for-you';
  const statusFilter = options.statusFilter ?? 'approved';

  const filtered = wallpapers.filter((item) => {
    if (statusFilter !== 'all') {
      const isAllowedPending =
        statusFilter === 'approved' &&
        options.includePendingForUserId &&
        item.creatorId === options.includePendingForUserId &&
        item.status === 'pending';
      if (item.status !== statusFilter && !isAllowedPending) {
        return false;
      }
    }

    if (category && item.category.toLowerCase() !== category) {
      return false;
    }

    if (options.sourceFilter && options.sourceFilter !== 'all') {
      const provider = item.sourceProvider ?? 'pixora';
      if (options.sourceFilter === 'curated' && provider !== 'pixora') {
        return false;
      }
      if (options.sourceFilter === 'global' && provider === 'pixora') {
        return false;
      }
      if (
        options.sourceFilter !== 'curated' &&
        options.sourceFilter !== 'global' &&
        provider !== options.sourceFilter
      ) {
        return false;
      }
    }

    if (query) {
      const haystack = [
        item.title,
        item.description,
        item.category,
        item.creatorName,
        item.creatorHandle,
        ...item.tags,
      ]
        .join(' ')
        .toLowerCase();
      const tokens = query.split(/\s+/).filter(Boolean);
      const matchesAll = tokens.every((tok) => haystack.includes(tok));
      if (!matchesAll) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sort === 'newest') {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    if (sort === 'popular') {
      return computePopularityScore(b) - computePopularityScore(a);
    }
    if (sort === 'trending') {
      return computeTrendingScore(b, nowMs) - computeTrendingScore(a, nowMs);
    }
    // for-you: boost featured slightly + blend recency and engagement
    const aScore = computeTrendingScore(a, nowMs) * (a.featured ? 1.25 : 1);
    const bScore = computeTrendingScore(b, nowMs) * (b.featured ? 1.25 : 1);
    return bScore - aScore;
  });

  return sorted;
}

export function validateUploadInput(input: UploadValidationInput): UploadValidationResult {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  const description = input.description.trim();

  if (title.length < 2) {
    errors.title = 'Title must be at least 2 characters.';
  } else if (title.length > MAX_TITLE_LENGTH) {
    errors.title = `Title must be ${MAX_TITLE_LENGTH} characters or fewer.`;
  }

  if (description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`;
  }

  if (!input.category || input.category.trim().length < 2) {
    errors.category = 'Select a category for this wallpaper.';
  }

  if (input.tags.length > MAX_TAGS_COUNT) {
    errors.tags = `Maximum ${MAX_TAGS_COUNT} tags allowed.`;
  }

  if (!input.fileType) {
    errors.file = 'Select a wallpaper image file to upload.';
  } else if (!ALLOWED_IMAGE_TYPES.has(input.fileType.toLowerCase())) {
    errors.file = 'Supported formats: JPG, PNG, WebP, or AVIF.';
  } else if (typeof input.fileSizeBytes === 'number' && input.fileSizeBytes > MAX_UPLOAD_SIZE_BYTES) {
    errors.file = 'File size must be 15 MB or smaller.';
  } else if (typeof input.fileSizeBytes === 'number' && input.fileSizeBytes <= 0) {
    errors.file = 'Selected image file appears empty.';
  }

  if (typeof input.width === 'number' && typeof input.height === 'number') {
    if (input.width < 400 || input.height < 400) {
      errors.dimensions = 'Image resolution must be at least 400 x 400 pixels.';
    }
  }

  if (input.contentHash && input.existingHashes && isDuplicateHash(input.contentHash, input.existingHashes)) {
    errors.file = 'A wallpaper with this exact image file has already been uploaded.';
  }

  if (!input.ownershipConfirmed) {
    errors.ownership = 'You must confirm you own or have permission to share this image.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function isDuplicateHash(hash: string, existingHashes: string[]): boolean {
  if (!hash) return false;
  return existingHashes.some((existing) => existing && existing === hash);
}

export function findSimilarWallpapers(
  target: WallpaperItem,
  pool: WallpaperItem[],
  maxResults = 6,
): WallpaperItem[] {
  const targetTags = new Set(target.tags.map((t) => t.toLowerCase()));
  return pool
    .filter((w) => w.id !== target.id && w.status === 'approved')
    .map((candidate) => {
      let score = 0;
      if (candidate.category.toLowerCase() === target.category.toLowerCase()) score += 5;
      if (candidate.creatorId === target.creatorId) score += 1.5;
      for (const tag of candidate.tags) {
        if (targetTags.has(tag.toLowerCase())) score += 2;
      }
      score += Math.min(1.5, computePopularityScore(candidate) / 5000);
      return {candidate, score};
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults)
    .map((entry) => entry.candidate);
}

export function getSearchSuggestions(
  rawQuery: string,
  wallpapers: WallpaperItem[],
  categories: string[],
  maxSuggestions = 7,
): string[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const results = new Set<string>();

  for (const cat of categories) {
    if (cat.toLowerCase().includes(q)) results.add(cat);
  }
  for (const wp of wallpapers) {
    if (wp.status !== 'approved') continue;
    if (wp.title.toLowerCase().includes(q)) results.add(wp.title);
    if (wp.creatorName.toLowerCase().includes(q)) results.add(wp.creatorName);
    for (const tag of wp.tags) {
      if (tag.toLowerCase().includes(q)) results.add(tag);
    }
    if (results.size >= maxSuggestions * 2) break;
  }

  return Array.from(results).slice(0, maxSuggestions);
}

/**
 * Packs wallpapers into balanced Pinterest-style masonry columns
 * using each image's natural height/width aspect ratio.
 */
export function buildMasonryColumns<T extends {width: number; height: number}>(
  items: T[],
  columnCount: number,
): T[][] {
  const count = Math.max(1, Math.min(6, Math.floor(columnCount)));
  const columns: T[][] = Array.from({length: count}, () => []);
  const heights = new Array<number>(count).fill(0);

  for (const item of items) {
    let shortestIndex = 0;
    for (let i = 1; i < count; i++) {
      if (heights[i] < heights[shortestIndex]) {
        shortestIndex = i;
      }
    }
    columns[shortestIndex].push(item);
    const ratio = item.width > 0 ? item.height / item.width : 1.25;
    heights[shortestIndex] += Math.max(0.5, Math.min(2.2, ratio)) + 0.16;
  }

  return columns;
}

export function formatCompactCount(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '0';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.floor(value));
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function computeResolutionLabel(width: number, height: number): string {
  const maxDim = Math.max(width, height);
  if (maxDim >= 5120) return '5K';
  if (maxDim >= 3800) return '4K';
  if (maxDim >= 2500) return 'QHD+';
  if (maxDim >= 1900) return 'FHD';
  return 'HD';
}

export function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s\-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 48);
}
