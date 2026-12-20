import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {
  SEED_CATEGORIES,
  SEED_COLLECTIONS,
  SEED_COMMENTS,
  SEED_CREATORS,
  SEED_REPORTS,
  SEED_WALLPAPERS,
} from '../data/seedData';
import {
  addCommentInFirestore,
  createReportInFirestore,
  createWallpaperDocInFirestore,
  fetchApprovedDiscoveredFromFirestore,
  fetchApprovedWallpapersFromFirestore,
  moderateWallpaperInFirestore,
  saveCollectionInFirestore,
  toggleLikeInFirestore,
} from '../lib/firebaseSync';
import type {
  CategoryItem,
  CollectionItem,
  CommentItem,
  CreatorProfile,
  DiscoveredImageRecord,
  ModerationStatus,
  NavView,
  ReportItem,
  StudioGenerationRecord,
  WallpaperItem,
} from '../types/pixora';
import {fetchJsonChecked, isApiUnavailableError} from '../utils/apiClient';
import {fetchClientDiscoveryFeed} from '../utils/clientDiscoveryFallback';
import {discoveredRecordToWallpaperItem} from '../utils/discoveryLogic';
import {sanitizeSlug} from '../utils/wallpaperLogic';
import {useAuth} from './AuthContext';

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'default' | 'success' | 'error';
}

interface PixoraState {
  wallpapers: WallpaperItem[];
  categories: CategoryItem[];
  creators: CreatorProfile[];
  collections: CollectionItem[];
  comments: CommentItem[];
  reports: ReportItem[];
  likedIds: string[];
  savedIds: string[];
  followedCreatorIds: string[];
  recentSearches: string[];
  studioHistory: StudioGenerationRecord[];
}

interface PixoraContextValue extends PixoraState {
  activeView: NavView;
  setActiveView: (view: NavView) => void;
  selectedWallpaper: WallpaperItem | null;
  setSelectedWallpaper: (wp: WallpaperItem | null) => void;
  selectedCreatorId: string | null;
  openCreatorProfile: (creatorId: string) => void;
  selectedCollectionId: string | null;
  setSelectedCollectionId: (id: string | null) => void;
  openCollection: (collectionId: string) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  toasts: ToastMessage[];
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  // Global discovery state
  discoveryLoading: boolean;
  discoveryError: string | null;
  discoveredCount: number;
  refreshDiscoveredFeed: (category?: string) => Promise<void>;
  mergeDiscoveredRecords: (records: DiscoveredImageRecord[]) => void;
  // Actions
  toggleLike: (wallpaperId: string) => void;
  toggleSave: (wallpaperId: string) => void;
  incrementDownload: (wallpaperId: string) => void;
  toggleFollow: (creatorId: string) => void;
  createCollection: (name: string, description: string, isPublic: boolean) => CollectionItem;
  renameCollection: (id: string, name: string, description: string, isPublic: boolean) => void;
  deleteCollection: (id: string) => void;
  addWallpaperToCollection: (collectionId: string, wallpaperId: string) => void;
  removeWallpaperFromCollection: (collectionId: string, wallpaperId: string) => void;
  addComment: (wallpaperId: string, body: string) => void;
  deleteComment: (commentId: string) => void;
  submitReport: (targetType: 'wallpaper' | 'user', targetId: string, targetTitle: string, reason: string, details: string) => void;
  resolveReport: (reportId: string, action: 'resolved' | 'dismissed', removeTarget?: boolean) => void;
  addUploadedWallpaper: (item: WallpaperItem) => Promise<void>;
  moderateWallpaper: (wallpaperId: string, status: ModerationStatus) => void;
  deleteWallpaper: (wallpaperId: string) => void;
  addCategory: (name: string, description: string) => void;
  toggleCategoryEnabled: (categoryId: string) => void;
  addRecentSearch: (term: string) => void;
  removeRecentSearch: (term: string) => void;
  addStudioRecord: (record: StudioGenerationRecord) => void;
}

const STORAGE_KEY = 'pixora_state_v1';

const DEFAULT_STATE: PixoraState = {
  wallpapers: SEED_WALLPAPERS,
  categories: SEED_CATEGORIES,
  creators: SEED_CREATORS,
  collections: SEED_COLLECTIONS,
  comments: SEED_COMMENTS,
  reports: SEED_REPORTS,
  likedIds: ['wp-obsidian-folds', 'wp-midnight-hypercar'],
  savedIds: ['wp-obsidian-folds', 'wp-sapphire-nebula', 'wp-alpine-blue-hour'],
  followedCreatorIds: ['creator-elena', 'creator-sora'],
  recentSearches: ['AMOLED', 'Hypercar', 'Nebula'],
  studioHistory: [],
};

const PixoraContext = createContext<PixoraContextValue | null>(null);

function loadInitialState(): PixoraState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<PixoraState>;
    const savedWallpapers = Array.isArray(parsed.wallpapers) ? parsed.wallpapers : [];
    const customUploads = savedWallpapers.filter((w) => {
      if (SEED_WALLPAPERS.some((s) => s.id === w.id)) return false;
      const thumb = typeof w.thumbnailUrl === 'string' ? w.thumbnailUrl : '';
      const orig = typeof w.originalUrl === 'string' ? w.originalUrl : '';
      // Drop stale unbundled dev paths that break on production deployments
      if (thumb.startsWith('/src/assets/images/') || orig.startsWith('/src/assets/images/')) return false;
      // Drop stale Openverse thumbnail proxy URLs that frequently expire or 404
      if (/^https:\/\/api\.openverse\.org\/v1\/images\/[^/]+\/thumb\//i.test(thumb)) return false;
      // Drop previously guessed NASA ~large.jpg URLs known to return HTTP 403
      if (/^https:\/\/images-assets\.nasa\.gov\/image\/.*~large\./i.test(orig)) return false;
      if (/^https:\/\/images-assets\.nasa\.gov\/image\/.*~large\./i.test(thumb)) return false;
      return true;
    });
    const mergedSeeds = SEED_WALLPAPERS.map((seed) => {
      const override = savedWallpapers.find((w) => w.id === seed.id);
      if (!override) return seed;
      return {
        ...seed,
        status: override.status ?? seed.status,
        likesCount: override.likesCount ?? seed.likesCount,
        savesCount: override.savesCount ?? seed.savesCount,
        downloadsCount: override.downloadsCount ?? seed.downloadsCount,
      };
    });

    // Always merge newly introduced seed categories (e.g., Fantasy) into persisted lists
    const savedCats = Array.isArray(parsed.categories) && parsed.categories.length > 0 ? parsed.categories : SEED_CATEGORIES;
    const missingSeedCats = SEED_CATEGORIES.filter(
      (sc) => !savedCats.some((existing) => existing.slug === sc.slug || existing.id === sc.id),
    );
    const mergedCategories = [...savedCats, ...missingSeedCats];

    return {
      wallpapers: [...customUploads.slice(0, 80), ...mergedSeeds],
      categories: mergedCategories,
      creators: Array.isArray(parsed.creators) && parsed.creators.length > 0 ? parsed.creators : SEED_CREATORS,
      collections: Array.isArray(parsed.collections) && parsed.collections.length > 0 ? parsed.collections : SEED_COLLECTIONS,
      comments: Array.isArray(parsed.comments) ? parsed.comments : SEED_COMMENTS,
      reports: Array.isArray(parsed.reports) ? parsed.reports : SEED_REPORTS,
      likedIds: Array.isArray(parsed.likedIds) ? parsed.likedIds : DEFAULT_STATE.likedIds,
      savedIds: Array.isArray(parsed.savedIds) ? parsed.savedIds : DEFAULT_STATE.savedIds,
      followedCreatorIds: Array.isArray(parsed.followedCreatorIds) ? parsed.followedCreatorIds : DEFAULT_STATE.followedCreatorIds,
      recentSearches: Array.isArray(parsed.recentSearches) ? parsed.recentSearches : DEFAULT_STATE.recentSearches,
      studioHistory: Array.isArray(parsed.studioHistory) ? parsed.studioHistory : [],
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function PixoraProvider({children}: {children: React.ReactNode}) {
  const {currentProfile, firebaseUser, isAdmin} = useAuth();
  const [state, setState] = useState<PixoraState>(loadInitialState);
  const [activeView, setActiveViewState] = useState<NavView>('home');
  const [selectedWallpaper, setSelectedWallpaper] = useState<WallpaperItem | null>(null);
  const [selectedCreatorId, setSelectedCreatorId] = useState<string | null>(null);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);

  // Persist lightweight state capped at 120 wallpapers so localStorage stays fast
  useEffect(() => {
    try {
      const toSave: PixoraState = {
        ...state,
        wallpapers: state.wallpapers.slice(0, 120),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch {
      // Ignore quota exceeded errors gracefully
    }
  }, [state]);

  const mergeDiscoveredRecords = useCallback((records: DiscoveredImageRecord[]) => {
    if (records.length === 0) return;
    const mapped = records
      .filter((r) => r.verificationStatus === 'approved')
      .map(discoveredRecordToWallpaperItem);
    if (mapped.length === 0) return;

    setState((prev) => {
      const existingIds = new Set(prev.wallpapers.map((w) => w.id));
      const newOnes = mapped.filter((m) => !existingIds.has(m.id));
      if (newOnes.length === 0) return prev;
      return {...prev, wallpapers: [...prev.wallpapers, ...newOnes]};
    });
  }, []);

  const refreshDiscoveredFeed = useCallback(
    async (category?: string) => {
      setDiscoveryLoading(true);
      setDiscoveryError(null);
      try {
        const params = new URLSearchParams({limit: '60', status: 'approved'});
        if (category && category !== 'All') params.set('category', category);
        const data = await fetchJsonChecked<{items?: DiscoveredImageRecord[]}>(
          `/api/discovery/feed?${params.toString()}`,
        );
        if (Array.isArray(data.items) && data.items.length > 0) {
          mergeDiscoveredRecords(data.items);
        }
      } catch (err) {
        if (isApiUnavailableError(err)) {
          try {
            const directItems = await fetchClientDiscoveryFeed({category, limit: 36});
            if (directItems.length > 0) {
              mergeDiscoveredRecords(directItems);
              setDiscoveryError(null);
            } else {
              setDiscoveryError('Global discovery returned no open-licensed images right now.');
            }
          } catch (directErr) {
            setDiscoveryError(
              directErr instanceof Error
                ? `Global sources unavailable: ${directErr.message}`
                : 'Unable to reach global wallpaper sources.',
            );
          }
        } else {
          setDiscoveryError(
            err instanceof Error ? err.message : 'Unable to load global discovery feed.',
          );
        }
      } finally {
        setDiscoveryLoading(false);
      }
    },
    [mergeDiscoveredRecords],
  );

  // Pull remote approved wallpapers + global discovery feed on boot
  useEffect(() => {
    let active = true;
    fetchApprovedWallpapersFromFirestore(30).then((remote) => {
      if (!active || remote.length === 0) return;
      setState((prev) => {
        const existingIds = new Set(prev.wallpapers.map((w) => w.id));
        const newOnes = remote.filter((r) => !existingIds.has(r.id));
        if (newOnes.length === 0) return prev;
        return {...prev, wallpapers: [...newOnes, ...prev.wallpapers]};
      });
    });
    fetchApprovedDiscoveredFromFirestore(30).then((remoteDiscovered) => {
      if (!active || remoteDiscovered.length === 0) return;
      mergeDiscoveredRecords(remoteDiscovered);
    });
    void refreshDiscoveredFeed();
    // Re-check once after initial server warm-up completes
    const timer = setTimeout(() => {
      if (active) void refreshDiscoveredFeed();
    }, 3500);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [mergeDiscoveredRecords, refreshDiscoveredFeed]);

  const discoveredCount = useMemo(
    () => state.wallpapers.filter((w) => w.sourceProvider && w.sourceProvider !== 'pixora').length,
    [state.wallpapers],
  );

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'default') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), {id, text, tone}]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const setActiveView = useCallback((view: NavView) => {
    setActiveViewState(view);
    if (view !== 'profile') {
      setSelectedCreatorId(null);
    }
    if (view !== 'saved') {
      setSelectedCollectionId(null);
    }
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const openCreatorProfile = useCallback((creatorId: string) => {
    setSelectedWallpaper(null);
    setSelectedCreatorId(creatorId);
    setActiveViewState('profile');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const openCollection = useCallback((collectionId: string) => {
    setSelectedWallpaper(null);
    setSelectedCollectionId(collectionId);
    setActiveViewState('saved');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const toggleLike = useCallback(
    (wallpaperId: string) => {
      setState((prev) => {
        const isLiked = prev.likedIds.includes(wallpaperId);
        const likedIds = isLiked
          ? prev.likedIds.filter((id) => id !== wallpaperId)
          : [...prev.likedIds, wallpaperId];
        const wallpapers = prev.wallpapers.map((w) =>
          w.id === wallpaperId
            ? {...w, likesCount: Math.max(0, w.likesCount + (isLiked ? -1 : 1))}
            : w,
        );
        if (firebaseUser?.emailVerified && !wallpaperId.includes('_')) {
          toggleLikeInFirestore(wallpaperId, firebaseUser.uid, !isLiked).catch(() => {});
        }
        return {...prev, likedIds, wallpapers};
      });
    },
    [firebaseUser],
  );

  const toggleSave = useCallback(
    (wallpaperId: string) => {
      setState((prev) => {
        const isSaved = prev.savedIds.includes(wallpaperId);
        const savedIds = isSaved
          ? prev.savedIds.filter((id) => id !== wallpaperId)
          : [...prev.savedIds, wallpaperId];
        const wallpapers = prev.wallpapers.map((w) =>
          w.id === wallpaperId
            ? {...w, savesCount: Math.max(0, w.savesCount + (isSaved ? -1 : 1))}
            : w,
        );
        showToast(isSaved ? 'Removed from Saved' : 'Saved to your library', 'success');
        return {...prev, savedIds, wallpapers};
      });
    },
    [showToast],
  );

  const incrementDownload = useCallback((wallpaperId: string) => {
    setState((prev) => ({
      ...prev,
      wallpapers: prev.wallpapers.map((w) =>
        w.id === wallpaperId ? {...w, downloadsCount: w.downloadsCount + 1} : w,
      ),
    }));
  }, []);

  const toggleFollow = useCallback(
    (creatorId: string) => {
      setState((prev) => {
        const isFollowing = prev.followedCreatorIds.includes(creatorId);
        const followedCreatorIds = isFollowing
          ? prev.followedCreatorIds.filter((id) => id !== creatorId)
          : [...prev.followedCreatorIds, creatorId];
        const creators = prev.creators.map((c) =>
          c.uid === creatorId
            ? {...c, followersCount: Math.max(0, c.followersCount + (isFollowing ? -1 : 1))}
            : c,
        );
        showToast(isFollowing ? 'Unfollowed creator' : 'Following creator', 'success');
        return {...prev, followedCreatorIds, creators};
      });
    },
    [showToast],
  );

  const createCollection = useCallback(
    (name: string, description: string, isPublic: boolean): CollectionItem => {
      const now = new Date().toISOString();
      const newCol: CollectionItem = {
        id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ownerId: currentProfile.uid,
        ownerName: currentProfile.displayName,
        name: name.trim().slice(0, 80),
        description: description.trim().slice(0, 280),
        isPublic,
        wallpaperIds: [],
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({...prev, collections: [newCol, ...prev.collections]}));
      if (firebaseUser?.emailVerified) {
        saveCollectionInFirestore(newCol).catch(() => {});
      }
      showToast(`Collection "${newCol.name}" created`, 'success');
      return newCol;
    },
    [currentProfile.displayName, currentProfile.uid, firebaseUser, showToast],
  );

  const renameCollection = useCallback(
    (id: string, name: string, description: string, isPublic: boolean) => {
      setState((prev) => ({
        ...prev,
        collections: prev.collections.map((c) =>
          c.id === id
            ? {
                ...c,
                name: name.trim().slice(0, 80) || c.name,
                description: description.trim().slice(0, 280),
                isPublic,
                updatedAt: new Date().toISOString(),
              }
            : c,
        ),
      }));
      showToast('Collection updated', 'success');
    },
    [showToast],
  );

  const deleteCollection = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        collections: prev.collections.filter((c) => c.id !== id),
      }));
      showToast('Collection deleted');
    },
    [showToast],
  );

  const addWallpaperToCollection = useCallback(
    (collectionId: string, wallpaperId: string) => {
      setState((prev) => {
        const targetCol = prev.collections.find((c) => c.id === collectionId);
        if (!targetCol || targetCol.wallpaperIds.includes(wallpaperId)) return prev;
        const collections = prev.collections.map((c) =>
          c.id === collectionId
            ? {
                ...c,
                wallpaperIds: [wallpaperId, ...c.wallpaperIds],
                updatedAt: new Date().toISOString(),
              }
            : c,
        );
        const savedIds = prev.savedIds.includes(wallpaperId)
          ? prev.savedIds
          : [wallpaperId, ...prev.savedIds];
        showToast(`Added to "${targetCol.name}"`, 'success');
        return {...prev, collections, savedIds};
      });
    },
    [showToast],
  );

  const removeWallpaperFromCollection = useCallback(
    (collectionId: string, wallpaperId: string) => {
      setState((prev) => ({
        ...prev,
        collections: prev.collections.map((c) =>
          c.id === collectionId
            ? {
                ...c,
                wallpaperIds: c.wallpaperIds.filter((id) => id !== wallpaperId),
                updatedAt: new Date().toISOString(),
              }
            : c,
        ),
      }));
      showToast('Removed from collection');
    },
    [showToast],
  );

  const addComment = useCallback(
    (wallpaperId: string, body: string) => {
      const trimmed = body.trim().slice(0, 500);
      if (!trimmed) return;
      const newComment: CommentItem = {
        id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        wallpaperId,
        authorId: currentProfile.uid,
        authorName: currentProfile.displayName,
        authorHandle: currentProfile.username,
        authorAvatar: currentProfile.avatarUrl,
        body: trimmed,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({...prev, comments: [newComment, ...prev.comments]}));
      if (firebaseUser?.emailVerified && !wallpaperId.includes('_')) {
        addCommentInFirestore(newComment).catch(() => {});
      }
      showToast('Comment posted', 'success');
    },
    [currentProfile, firebaseUser, showToast],
  );

  const deleteComment = useCallback(
    (commentId: string) => {
      setState((prev) => {
        const target = prev.comments.find((c) => c.id === commentId);
        if (!target) return prev;
        if (target.authorId !== currentProfile.uid && !isAdmin) return prev;
        return {...prev, comments: prev.comments.filter((c) => c.id !== commentId)};
      });
      showToast('Comment deleted');
    },
    [currentProfile.uid, isAdmin, showToast],
  );

  const submitReport = useCallback(
    (
      targetType: 'wallpaper' | 'user',
      targetId: string,
      targetTitle: string,
      reason: string,
      details: string,
    ) => {
      const report: ReportItem = {
        id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        reporterId: currentProfile.uid,
        reporterName: currentProfile.displayName,
        targetType,
        targetId,
        targetTitle,
        reason: reason.trim().slice(0, 120),
        details: details.trim().slice(0, 500),
        status: 'open',
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({...prev, reports: [report, ...prev.reports]}));
      if (firebaseUser?.emailVerified) {
        createReportInFirestore(report).catch(() => {});
      }
      showToast('Report submitted for moderation', 'success');
    },
    [currentProfile.displayName, currentProfile.uid, firebaseUser, showToast],
  );

  const resolveReport = useCallback(
    (reportId: string, action: 'resolved' | 'dismissed', removeTarget = false) => {
      setState((prev) => {
        const targetReport = prev.reports.find((r) => r.id === reportId);
        const reports = prev.reports.map((r) =>
          r.id === reportId ? {...r, status: action} : r,
        );
        const wallpapers =
          removeTarget && targetReport?.targetType === 'wallpaper'
            ? prev.wallpapers.map((w) =>
                w.id === targetReport.targetId ? {...w, status: 'rejected' as ModerationStatus} : w,
              )
            : prev.wallpapers;
        return {...prev, reports, wallpapers};
      });
      showToast(removeTarget ? 'Content removed and report resolved' : `Report ${action}`, 'success');
    },
    [showToast],
  );

  const addUploadedWallpaper = useCallback(
    async (item: WallpaperItem) => {
      setState((prev) => ({...prev, wallpapers: [item, ...prev.wallpapers]}));
      if (firebaseUser?.emailVerified && item.originalUrl.startsWith('http')) {
        await createWallpaperDocInFirestore(item).catch(() => {});
      }
    },
    [firebaseUser],
  );

  const moderateWallpaper = useCallback(
    (wallpaperId: string, status: ModerationStatus) => {
      setState((prev) => ({
        ...prev,
        wallpapers: prev.wallpapers.map((w) =>
          w.id === wallpaperId ? {...w, status, updatedAt: new Date().toISOString()} : w,
        ),
      }));
      if (firebaseUser?.emailVerified && (status === 'approved' || status === 'rejected')) {
        moderateWallpaperInFirestore(wallpaperId, status).catch(() => {});
      }
      showToast(
        status === 'approved'
          ? 'Wallpaper approved and published'
          : status === 'rejected'
            ? 'Wallpaper rejected'
            : 'Moved back to pending review',
        status === 'approved' ? 'success' : 'default',
      );
    },
    [firebaseUser, showToast],
  );

  const deleteWallpaper = useCallback(
    (wallpaperId: string) => {
      setState((prev) => ({
        ...prev,
        wallpapers: prev.wallpapers.filter((w) => w.id !== wallpaperId),
      }));
      if (selectedWallpaper?.id === wallpaperId) {
        setSelectedWallpaper(null);
      }
      showToast('Wallpaper removed');
    },
    [selectedWallpaper?.id, showToast],
  );

  const addCategory = useCallback(
    (name: string, description: string) => {
      const slug = sanitizeSlug(name);
      if (!slug) return;
      setState((prev) => {
        if (prev.categories.some((c) => c.slug === slug)) return prev;
        const item: CategoryItem = {
          id: `cat-${slug}`,
          name: name.trim().slice(0, 40),
          slug,
          description: description.trim().slice(0, 200),
          enabled: true,
          order: prev.categories.length + 1,
        };
        return {...prev, categories: [...prev.categories, item]};
      });
      showToast(`Category "${name.trim()}" added`, 'success');
    },
    [showToast],
  );

  const toggleCategoryEnabled = useCallback((categoryId: string) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === categoryId ? {...c, enabled: !c.enabled} : c,
      ),
    }));
  }, []);

  const addRecentSearch = useCallback((term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setState((prev) => ({
      ...prev,
      recentSearches: [clean, ...prev.recentSearches.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, 8),
    }));
  }, []);

  const removeRecentSearch = useCallback((term: string) => {
    setState((prev) => ({
      ...prev,
      recentSearches: prev.recentSearches.filter((t) => t !== term),
    }));
  }, []);

  const addStudioRecord = useCallback((record: StudioGenerationRecord) => {
    setState((prev) => ({
      ...prev,
      studioHistory: [record, ...prev.studioHistory].slice(0, 12),
    }));
  }, []);

  return (
    <PixoraContext.Provider
      value={{
        ...state,
        activeView,
        setActiveView,
        selectedWallpaper,
        setSelectedWallpaper,
        selectedCreatorId,
        openCreatorProfile,
        selectedCollectionId,
        setSelectedCollectionId,
        openCollection,
        authModalOpen,
        setAuthModalOpen,
        toasts,
        showToast,
        dismissToast,
        discoveryLoading,
        discoveryError,
        discoveredCount,
        refreshDiscoveredFeed,
        mergeDiscoveredRecords,
        toggleLike,
        toggleSave,
        incrementDownload,
        toggleFollow,
        createCollection,
        renameCollection,
        deleteCollection,
        addWallpaperToCollection,
        removeWallpaperFromCollection,
        addComment,
        deleteComment,
        submitReport,
        resolveReport,
        addUploadedWallpaper,
        moderateWallpaper,
        deleteWallpaper,
        addCategory,
        toggleCategoryEnabled,
        addRecentSearch,
        removeRecentSearch,
        addStudioRecord,
      }}
    >
      {children}
    </PixoraContext.Provider>
  );
}

export function usePixora() {
  const ctx = useContext(PixoraContext);
  if (!ctx) throw new Error('usePixora must be used inside PixoraProvider');
  return ctx;
}
