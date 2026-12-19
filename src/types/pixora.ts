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
  createdAt: string;
  updatedAt: string;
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
