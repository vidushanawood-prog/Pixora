export type NavView =
  | 'home'
  | 'search'
  | 'upload'
  | 'saved'
  | 'profile'
  | 'admin'
  | 'studio'
  | 'android';

export type FeedSort = 'for-you' | 'trending' | 'popular' | 'newest';

export type ModerationStatus = 'pending' | 'approved' | 'rejected';

export type SourceProviderId =
  | 'pixora'
  | 'wikimedia'
  | 'openverse'
  | 'unsplash'
  | 'pexels'
  | 'nasa'
  | 'internet-archive';

export type ExternalProviderId = Exclude<SourceProviderId, 'pixora'>;

export type LicenseVerificationStatus = 'approved' | 'pending_verification' | 'excluded';

export const PIXORA_CATEGORIES = [
  'Cars',
  'Motorcycles',
  'Nature',
  'Anime',
  'Gaming',
  'AMOLED',
  'Abstract',
  'Aesthetic',
  'Technology',
  'Space',
  'Animals',
  'Architecture',
  'Football',
  '3D',
  'Dark Wallpapers',
  'Minimal Wallpapers',
  'Fantasy',
] as const;

export type CategoryName = (typeof PIXORA_CATEGORIES)[number] | string;

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  enabled: boolean;
  order: number;
}

export interface CreatorProfile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  accentColor: string;
  followersCount: number;
  followingCount: number;
  uploadsCount: number;
  verified: boolean;
  isAdmin?: boolean;
  createdAt: string;
}

export interface LegalLicenseInfo {
  licenseName: string;
  licenseUrl: string;
  attributionText: string;
  attributionRequired: boolean;
  allowsRedistribution: boolean;
  allowsCommercialUse: boolean;
  shareAlike: boolean;
  storeInFirebaseStorage: boolean;
  verificationStatus: LicenseVerificationStatus;
  exclusionReason?: string;
}

export interface DiscoveredImageRecord {
  id: string;
  title: string;
  description: string;
  creator: string;
  creatorHandle: string;
  sourceProvider: ExternalProviderId;
  sourceExternalId: string;
  sourceUrl: string;
  previewUrl: string;
  downloadUrl: string | null;
  downloadTrackingUrl?: string;
  licenseName: string;
  licenseUrl: string;
  attributionText: string;
  attributionRequired: boolean;
  allowsRedistribution: boolean;
  allowsCommercialUse: boolean;
  shareAlike: boolean;
  storeInFirebaseStorage: boolean;
  width: number;
  height: number;
  tags: string[];
  category: string;
  contentHash: string;
  importedAt: string;
  verificationStatus: LicenseVerificationStatus;
  exclusionReason?: string;
}

export interface WallpaperItem {
  id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  creatorId: string;
  creatorName: string;
  creatorHandle: string;
  creatorAvatar: string;
  thumbnailUrl: string;
  originalUrl: string;
  width: number;
  height: number;
  fileSizeBytes: number;
  resolutionLabel: string;
  dominantColors: string[];
  contentHash: string;
  ownershipConfirmed: boolean;
  status: ModerationStatus;
  likesCount: number;
  savesCount: number;
  downloadsCount: number;
  featured?: boolean;
  isProcedural?: boolean;
  artworkPreset?: string;
  // Global Discovery provenance metadata
  sourceProvider?: SourceProviderId;
  sourceExternalId?: string;
  sourceUrl?: string;
  downloadUrl?: string | null;
  licenseName?: string;
  licenseUrl?: string;
  attributionText?: string;
  attributionRequired?: boolean;
  allowsRedistribution?: boolean;
  allowsCommercialUse?: boolean;
  shareAlike?: boolean;
  storeInFirebaseStorage?: boolean;
  verificationStatus?: LicenseVerificationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderStatusInfo {
  id: ExternalProviderId;
  name: string;
  description: string;
  apiEndpoint: string;
  requiresApiKey: boolean;
  envVarName?: string;
  legalSummary: string;
  supportsHotlinking: boolean;
  allowsLocalStorageCache: boolean;
  configured: boolean;
  requestsMade: number;
  requestsSucceeded: number;
  requestsFailed: number;
  itemsDiscovered: number;
  itemsApproved: number;
  itemsPending: number;
  itemsExcluded: number;
  duplicatesSkipped: number;
  rateLimitLimit: number | null;
  rateLimitRemaining: number | null;
  rateLimitResetAt: string | null;
  lastError: string | null;
  lastRunAt: string | null;
}

export interface DiscoveryJobRun {
  id: string;
  trigger: 'manual' | 'scheduled' | 'startup' | 'search';
  query: string;
  category: string;
  providers: ExternalProviderId[];
  startedAt: string;
  completedAt: string;
  discovered: number;
  approved: number;
  pending: number;
  excluded: number;
  duplicatesSkipped: number;
  failures: number;
  errors: Array<{provider: ExternalProviderId; message: string}>;
}

export interface DiscoveryScheduleConfig {
  enabled: boolean;
  intervalMinutes: number;
  categories: string[];
  providers: ExternalProviderId[];
  lastRunAt: string | null;
  nextRunAt: string | null;
}

export interface DiscoveryStatsResponse {
  totalDiscovered: number;
  approvedCount: number;
  pendingVerificationCount: number;
  excludedCount: number;
  duplicatesSkipped: number;
  importFailures: number;
  totalApiRequests: number;
  byProvider: ProviderStatusInfo[];
  recentJobs: DiscoveryJobRun[];
  schedule: DiscoveryScheduleConfig;
  pendingRecords: DiscoveredImageRecord[];
  excludedRecords: DiscoveredImageRecord[];
}

export interface DiscoverySearchResponse {
  query: string;
  category: string;
  page: number;
  perPage: number;
  cached: boolean;
  items: DiscoveredImageRecord[];
  totalReturned: number;
  hasMore: boolean;
  stats: {
    added: number;
    duplicatesSkipped: number;
    approved: number;
    pending: number;
    excluded: number;
  };
  providersUsed: ExternalProviderId[];
  errors: Array<{provider: ExternalProviderId; message: string}>;
}

export interface CollectionItem {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  description: string;
  isPublic: boolean;
  wallpaperIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CommentItem {
  id: string;
  wallpaperId: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  body: string;
  createdAt: string;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: 'wallpaper' | 'user';
  targetId: string;
  targetTitle: string;
  reason: string;
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface StudioGenerationRecord {
  id: string;
  prompt: string;
  style: string;
  palette: string;
  aspectRatio: string;
  imageDataUrl: string;
  createdAt: string;
}

export interface FilterOptions {
  query?: string;
  category?: string | null;
  sort?: FeedSort;
  includePendingForUserId?: string;
  statusFilter?: ModerationStatus | 'all';
  sourceFilter?: 'all' | 'curated' | 'global' | ExternalProviderId;
}

export interface UploadValidationInput {
  title: string;
  description: string;
  category: string;
  tags: string[];
  fileName?: string;
  fileType?: string;
  fileSizeBytes?: number;
  width?: number;
  height?: number;
  ownershipConfirmed: boolean;
  contentHash?: string;
  existingHashes?: string[];
}

export interface UploadValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}
