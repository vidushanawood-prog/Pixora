import type {
  DiscoveredImageRecord,
  ExternalProviderId,
  LegalLicenseInfo,
  WallpaperItem,
} from '../types/pixora.ts';
import {computeResolutionLabel} from './wallpaperLogic.ts';

export const CATEGORY_QUERY_MAP: Record<string, string> = {
  Cars: 'sports car night photography',
  Motorcycles: 'motorcycle highway sunset',
  Nature: 'mountain lake landscape',
  Anime: 'japan twilight sky lanterns',
  Gaming: 'cyberpunk neon city street',
  AMOLED: 'dark eclipse night minimal',
  Abstract: 'abstract fluid geometric art',
  Aesthetic: 'pastel architecture minimal shadows',
  Technology: 'circuit board server microchip',
  Space: 'nebula galaxy deep space',
  Animals: 'wildlife snow leopard eagle',
  Architecture: 'modern brutalist glass architecture',
  Football: 'football stadium night lights',
  '3D': '3d geometric sculpture glass render',
  'Dark Wallpapers': 'moody dark forest fog night',
  'Minimal Wallpapers': 'minimal desert sand dune horizon',
  Fantasy: 'fantasy castle misty mountains',
};

export function mapQueryForCategory(category?: string | null, fallback = 'landscape photography'): string {
  if (!category || category === 'All') return fallback;
  return CATEGORY_QUERY_MAP[category] ?? `${category.toLowerCase()} wallpaper`;
}

export function inferCategoryFromQuery(query: string, defaultCategory = 'Nature'): string {
  const q = query.toLowerCase();
  if (/(nebula|galaxy|space|planet|moon|mars|nasa|star|astronaut|cosmos|eclipse|aurora)/.test(q)) return 'Space';
  if (/(car|supercar|hypercar|porsche|ferrari|bmw|lamborghini|automotive)/.test(q)) return 'Cars';
  if (/(motorcycle|motorbike|ducati|yamaha|bike)/.test(q)) return 'Motorcycles';
  if (/(fantasy|dragon|castle|myth|medieval|wizard|magic|kingdom)/.test(q)) return 'Fantasy';
  if (/(anime|manga|lantern|tokyo|kyoto|sakura)/.test(q)) return 'Anime';
  if (/(gaming|game|cyberpunk|arcade|neon|synthwave)/.test(q)) return 'Gaming';
  if (/(amoled|oled|black background|void)/.test(q)) return 'AMOLED';
  if (/(football|soccer|stadium|pitch)/.test(q)) return 'Football';
  if (/(architecture|building|skyscraper|bridge|brutalist|interior)/.test(q)) return 'Architecture';
  if (/(animal|wildlife|lion|tiger|wolf|bird|eagle|ocean life|whale|cat|dog)/.test(q)) return 'Animals';
  if (/(tech|technology|circuit|microchip|robot|computer|server|code)/.test(q)) return 'Technology';
  if (/(abstract|fractal|texture|gradient|wave|geometric)/.test(q)) return 'Abstract';
  if (/(minimal|minimalist|horizon|dune|calm|zen)/.test(q)) return 'Minimal Wallpapers';
  if (/(dark|night|shadow|fog|storm|moody)/.test(q)) return 'Dark Wallpapers';
  if (/(3d|render|sculpture|cgi)/.test(q)) return '3D';
  if (/(aesthetic|pastel|vintage|film)/.test(q)) return 'Aesthetic';
  if (/(nature|mountain|forest|lake|ocean|waterfall|sunset|desert|landscape)/.test(q)) return 'Nature';
  return defaultCategory;
}

export function stripHtmlTags(input: string): string {
  return input
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeExternalUrl(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function isWallpaperCompatible(width: number, height: number): boolean {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return false;
  if (width < 600 || height < 400) return false;
  const maxDim = Math.max(width, height);
  if (maxDim < 800) return false;
  const ratio = width / height;
  // Reject ultra-thin banners or tall strips unsuitable for phone/desktop screens
  if (ratio < 0.38 || ratio > 2.6) return false;
  return true;
}

export function computeSourceDedupKey(provider: ExternalProviderId, externalId: string): string {
  return `${provider}:${externalId.trim().toLowerCase()}`;
}

export function computeMetadataFingerprint(title: string, creator: string, width: number, height: number): string {
  const normTitle = title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 48);
  const normCreator = creator.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
  return `${normTitle}|${normCreator}|${Math.round(width / 20)}x${Math.round(height / 20)}`;
}

export interface LicenseClassificationInput {
  provider: ExternalProviderId;
  licenseName?: string;
  licenseUrl?: string;
  usageTerms?: string;
  attributionRequiredFlag?: boolean;
  creator: string;
  sourceUrl: string;
  title?: string;
}

/**
 * Strictly classifies media licenses for legal compliance.
 * - Never assumes public images are open-source.
 * - Routes NC / ND / ambiguous rights to `pending_verification`.
 * - Excludes explicit All Rights Reserved / non-free / unknown terms from redistribution.
 */
export function classifyLicense(input: LicenseClassificationInput): LegalLicenseInfo {
  const rawName = (input.licenseName ?? '').trim();
  const rawUrl = sanitizeExternalUrl(input.licenseUrl);
  const terms = (input.usageTerms ?? '').trim();
  const combined = `${rawName} ${rawUrl} ${terms}`.toLowerCase();
  const safeCreator = input.creator.trim() || 'Unknown Creator';
  const titleLabel = input.title ? `"${input.title}"` : 'Image';

  // Explicit provider license contracts
  if (input.provider === 'unsplash') {
    return {
      licenseName: 'Unsplash License',
      licenseUrl: 'https://unsplash.com/license',
      attributionText: `Photo by ${safeCreator} on Unsplash`,
      attributionRequired: true,
      allowsRedistribution: false, // Official API: hotlink remote CDN, do not bulk re-host
      allowsCommercialUse: true,
      shareAlike: false,
      storeInFirebaseStorage: false,
      verificationStatus: 'approved',
    };
  }

  if (input.provider === 'pexels') {
    return {
      licenseName: 'Pexels License',
      licenseUrl: 'https://www.pexels.com/license/',
      attributionText: `Photo by ${safeCreator} on Pexels`,
      attributionRequired: true,
      allowsRedistribution: false, // Official API: remote link, do not bulk re-host
      allowsCommercialUse: true,
      shareAlike: false,
      storeInFirebaseStorage: false,
      verificationStatus: 'approved',
    };
  }

  if (input.provider === 'nasa') {
    const mentionsThirdParty = /third[- ]party|copyrighted by|all rights reserved|not in the public domain|permission required/.test(combined);
    if (mentionsThirdParty) {
      return {
        licenseName: 'NASA (Third-Party Notice)',
        licenseUrl: 'https://www.nasa.gov/nasa-brand-center/images-and-media/',
        attributionText: `${titleLabel} — Credit: ${safeCreator} / NASA (verify third-party rights)`,
        attributionRequired: true,
        allowsRedistribution: false,
        allowsCommercialUse: false,
        shareAlike: false,
        storeInFirebaseStorage: false,
        verificationStatus: 'pending_verification',
        exclusionReason: 'Description mentions possible third-party copyright restrictions.',
      };
    }
    return {
      licenseName: 'NASA Public Domain',
      licenseUrl: 'https://www.nasa.gov/nasa-brand-center/images-and-media/',
      attributionText: `Credit: ${safeCreator} / NASA`,
      attributionRequired: true,
      allowsRedistribution: true,
      allowsCommercialUse: true,
      shareAlike: false,
      storeInFirebaseStorage: true,
      verificationStatus: 'approved',
    };
  }

  // Reject explicit restricted / non-free declarations first
  if (/(all rights reserved|fair use|copyrighted|non-free|no redistribution|editorial only)/.test(combined)) {
    return {
      licenseName: rawName || 'Restricted / All Rights Reserved',
      licenseUrl: rawUrl,
      attributionText: `${titleLabel} by ${safeCreator} (rights restricted)`,
      attributionRequired: true,
      allowsRedistribution: false,
      allowsCommercialUse: false,
      shareAlike: false,
      storeInFirebaseStorage: false,
      verificationStatus: 'excluded',
      exclusionReason: 'License prohibits redistribution or declares All Rights Reserved.',
    };
  }

  // CC0 / Public Domain Mark / Public Domain
  if (
    /(^|\b)(cc0|cc-0|publicdomain\/zero|publicdomain\/mark|pdm|public domain|pd-us|pd-old|pd-self)(\b|$)/.test(combined) ||
    /publicdomain/.test(rawUrl.toLowerCase())
  ) {
    const isZero = /cc0|cc-0|zero/.test(combined);
    return {
      licenseName: isZero ? 'CC0 1.0' : 'Public Domain',
      licenseUrl:
        rawUrl ||
        (isZero
          ? 'https://creativecommons.org/publicdomain/zero/1.0/'
          : 'https://creativecommons.org/publicdomain/mark/1.0/'),
      attributionText: `${titleLabel} by ${safeCreator} (${isZero ? 'CC0' : 'Public Domain'})`,
      attributionRequired: false,
      allowsRedistribution: true,
      allowsCommercialUse: true,
      shareAlike: false,
      storeInFirebaseStorage: true,
      verificationStatus: 'approved',
    };
  }

  // Creative Commons Non-Commercial or No-Derivatives -> hold for manual review
  if (/by-nc|by-nd|noncommercial|noderivs|licenses\/by-nc|licenses\/by-nd/.test(combined)) {
    const isNc = /by-nc|noncommercial/.test(combined);
    const isNd = /by-nd|noderivs/.test(combined);
    const label = rawName || `CC BY${isNc ? '-NC' : ''}${isNd ? '-ND' : ''}`;
    return {
      licenseName: label.toUpperCase().replace(/\s+/g, ' '),
      licenseUrl: rawUrl,
      attributionText: `${titleLabel} by ${safeCreator} (${label})`,
      attributionRequired: true,
      allowsRedistribution: false,
      allowsCommercialUse: !isNc,
      shareAlike: /sa|sharealike/.test(combined),
      storeInFirebaseStorage: false,
      verificationStatus: 'pending_verification',
      exclusionReason: `Contains ${isNc ? 'Non-Commercial (NC)' : ''}${isNc && isNd ? ' and ' : ''}${isNd ? 'No-Derivatives (ND)' : ''} restrictions.`,
    };
  }

  // Creative Commons BY / BY-SA
  if (/(cc[\s-]?by|licenses\/by|creative commons attribution)/.test(combined)) {
    const shareAlike = /by-sa|sharealike|share-alike/.test(combined);
    const versionMatch = combined.match(/(\d\.\d)/);
    const version = versionMatch ? ` ${versionMatch[1]}` : '';
    const displayName = rawName && /^cc/i.test(rawName) ? rawName : `CC BY${shareAlike ? '-SA' : ''}${version}`;
    return {
      licenseName: displayName,
      licenseUrl:
        rawUrl ||
        `https://creativecommons.org/licenses/by${shareAlike ? '-sa' : ''}/${version.trim() || '4.0'}/`,
      attributionText: `${titleLabel} by ${safeCreator} — ${displayName}`,
      attributionRequired: input.attributionRequiredFlag !== false,
      allowsRedistribution: true,
      allowsCommercialUse: true,
      shareAlike,
      storeInFirebaseStorage: true,
      verificationStatus: 'approved',
    };
  }

  // Default: Never assume publicly accessible images are open-source
  return {
    licenseName: rawName || 'Unknown License',
    licenseUrl: rawUrl,
    attributionText: `${titleLabel} by ${safeCreator} (license unverified)`,
    attributionRequired: true,
    allowsRedistribution: false,
    allowsCommercialUse: false,
    shareAlike: false,
    storeInFirebaseStorage: false,
    verificationStatus: 'excluded',
    exclusionReason: 'Missing verifiable open license declaration.',
  };
}

export function discoveredRecordToWallpaperItem(record: DiscoveredImageRecord): WallpaperItem {
  const providerColor: Record<ExternalProviderId, [string, string]> = {
    wikimedia: ['#0F172A', '#3B82F6'],
    openverse: ['#181024', '#C084FC'],
    nasa: ['#070B19', '#38BDF8'],
    'internet-archive': ['#17130E', '#F59E0B'],
    unsplash: ['#101218', '#A78BFA'],
    pexels: ['#0B1714', '#10B981'],
  };
  const dominantColors = providerColor[record.sourceProvider] ?? ['#10101A', '#7C5CFF'];

  return {
    id: record.id,
    title: record.title,
    description: record.description || `Discovered via ${record.sourceProvider}.`,
    category: record.category,
    tags: record.tags,
    creatorId: `ext-${record.sourceProvider}-${record.creatorHandle}`,
    creatorName: record.creator,
    creatorHandle: record.creatorHandle,
    creatorAvatar: '',
    thumbnailUrl: record.previewUrl,
    originalUrl: record.downloadUrl || record.previewUrl,
    width: record.width,
    height: record.height,
    fileSizeBytes: 0,
    resolutionLabel: computeResolutionLabel(record.width, record.height),
    dominantColors,
    contentHash: record.contentHash,
    ownershipConfirmed: record.verificationStatus === 'approved',
    status: record.verificationStatus === 'approved' ? 'approved' : 'pending',
    likesCount: 0,
    savesCount: 0,
    downloadsCount: 0,
    sourceProvider: record.sourceProvider,
    sourceExternalId: record.sourceExternalId,
    sourceUrl: record.sourceUrl,
    downloadUrl: record.downloadUrl,
    licenseName: record.licenseName,
    licenseUrl: record.licenseUrl,
    attributionText: record.attributionText,
    attributionRequired: record.attributionRequired,
    allowsRedistribution: record.allowsRedistribution,
    allowsCommercialUse: record.allowsCommercialUse,
    shareAlike: record.shareAlike,
    storeInFirebaseStorage: record.storeInFirebaseStorage,
    verificationStatus: record.verificationStatus,
    createdAt: record.importedAt,
    updatedAt: record.importedAt,
  };
}
