import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {getDownloadURL, ref, uploadBytesResumable} from 'firebase/storage';
import {db, handleFirestoreError, OperationType, storage} from './firebase';
import type {
  CollectionItem,
  CommentItem,
  CreatorProfile,
  DiscoveredImageRecord,
  ReportItem,
  WallpaperItem,
} from '../types/pixora';

export const ADMIN_EMAIL = 'vidushanawood@gmail.com';

export async function syncUserProfileToFirestore(
  uid: string,
  profile: {
    email: string;
    displayName: string;
    username: string;
    bio?: string;
    avatarUrl?: string;
  },
): Promise<void> {
  if (!db) return;
  const publicPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;
  try {
    await setDoc(
      doc(db, 'users', uid),
      {
        uid,
        username: profile.username.slice(0, 40),
        displayName: profile.displayName.slice(0, 60),
        bio: (profile.bio ?? '').slice(0, 280),
        avatarUrl: (profile.avatarUrl ?? '').slice(0, 500),
        followersCount: 0,
        followingCount: 0,
        uploadsCount: 0,
        verified: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {merge: true},
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, publicPath);
  }

  try {
    await setDoc(
      doc(db, 'users', uid, 'private', 'info'),
      {
        uid,
        email: profile.email.slice(0, 160),
        updatedAt: serverTimestamp(),
      },
      {merge: true},
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }
}

export async function updateUserProfileInFirestore(
  uid: string,
  updates: Pick<CreatorProfile, 'displayName' | 'username' | 'bio' | 'avatarUrl'>,
): Promise<void> {
  if (!db) return;
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: updates.displayName.slice(0, 60),
      username: updates.username.slice(0, 40),
      bio: updates.bio.slice(0, 280),
      avatarUrl: updates.avatarUrl.slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchApprovedWallpapersFromFirestore(maxCount = 40): Promise<WallpaperItem[]> {
  if (!db) return [];
  const path = 'wallpapers';
  try {
    const q = query(
      collection(db, path),
      where('status', '==', 'approved'),
      orderBy('createdAt', 'desc'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        title: String(data.title ?? ''),
        description: String(data.description ?? ''),
        category: String(data.category ?? 'Abstract'),
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        creatorId: String(data.creatorId ?? ''),
        creatorName: String(data.creatorName ?? 'Creator'),
        creatorHandle: String(data.creatorHandle ?? 'creator'),
        creatorAvatar: '',
        thumbnailUrl: String(data.thumbnailUrl ?? ''),
        originalUrl: String(data.originalUrl ?? ''),
        width: Number(data.width ?? 1440),
        height: Number(data.height ?? 2560),
        fileSizeBytes: Number(data.fileSizeBytes ?? 0),
        resolutionLabel: String(data.resolutionLabel ?? 'HD'),
        dominantColors: ['#0A0A0F', '#7C5CFF'],
        contentHash: String(data.contentHash ?? ''),
        ownershipConfirmed: Boolean(data.ownershipConfirmed),
        status: (data.status as WallpaperItem['status']) ?? 'approved',
        likesCount: Number(data.likesCount ?? 0),
        savesCount: Number(data.savesCount ?? 0),
        downloadsCount: Number(data.downloadsCount ?? 0),
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
        updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
      };
    });
  } catch (error) {
    // Allow graceful fallback if index or initial empty collection occurs
    console.warn('Firestore wallpaper fetch skipped:', error);
    return [];
  }
}

export async function uploadWallpaperFileToStorage(
  userId: string,
  wallpaperId: string,
  file: File,
  onProgress: (pct: number) => void,
): Promise<string> {
  if (!storage) {
    throw new Error('Firebase Storage is not initialized.');
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const storageRef = ref(storage, `wallpapers/${userId}/${wallpaperId}/${safeName}`);
  const task = uploadBytesResumable(storageRef, file, {
    contentType: file.type,
  });

  return new Promise<string>((resolve, reject) => {
    task.on(
      'state_changed',
      (snapshot) => {
        const pct = snapshot.totalBytes > 0 ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100) : 0;
        onProgress(pct);
      },
      (err) => reject(err),
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      },
    );
  });
}

export async function createWallpaperDocInFirestore(item: WallpaperItem): Promise<void> {
  if (!db) return;
  const path = `wallpapers/${item.id}`;
  try {
    await setDoc(doc(db, 'wallpapers', item.id), {
      id: item.id,
      title: item.title.slice(0, 100),
      description: item.description.slice(0, 600),
      category: item.category.slice(0, 40),
      tags: item.tags.slice(0, 10),
      creatorId: item.creatorId,
      creatorName: item.creatorName.slice(0, 60),
      creatorHandle: item.creatorHandle.slice(0, 40),
      thumbnailUrl: item.thumbnailUrl.slice(0, 1000),
      originalUrl: item.originalUrl.slice(0, 1000),
      width: item.width,
      height: item.height,
      fileSizeBytes: item.fileSizeBytes,
      resolutionLabel: item.resolutionLabel.slice(0, 20),
      contentHash: item.contentHash.slice(0, 128),
      ownershipConfirmed: true,
      status: 'pending',
      likesCount: 0,
      savesCount: 0,
      downloadsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleLikeInFirestore(
  wallpaperId: string,
  userId: string,
  shouldLike: boolean,
): Promise<void> {
  if (!db) return;
  const likeId = `${wallpaperId}_${userId}`;
  try {
    if (shouldLike) {
      await setDoc(doc(db, 'likes', likeId), {
        wallpaperId,
        userId,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'wallpapers', wallpaperId), {
        likesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'likes', likeId));
      await updateDoc(doc(db, 'wallpapers', wallpaperId), {
        likesCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `likes/${likeId}`);
  }
}

export async function saveCollectionInFirestore(col: CollectionItem): Promise<void> {
  if (!db) return;
  const path = `collections/${col.id}`;
  try {
    await setDoc(doc(db, 'collections', col.id), {
      id: col.id,
      ownerId: col.ownerId,
      name: col.name.slice(0, 80),
      description: col.description.slice(0, 280),
      isPublic: col.isPublic,
      wallpaperIds: col.wallpaperIds.slice(0, 100),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addCommentInFirestore(comment: CommentItem): Promise<void> {
  if (!db) return;
  const path = `comments/${comment.id}`;
  try {
    await setDoc(doc(db, 'comments', comment.id), {
      id: comment.id,
      wallpaperId: comment.wallpaperId,
      authorId: comment.authorId,
      authorName: comment.authorName.slice(0, 60),
      body: comment.body.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createReportInFirestore(report: ReportItem): Promise<void> {
  if (!db) return;
  const path = `reports/${report.id}`;
  try {
    await setDoc(doc(db, 'reports', report.id), {
      id: report.id,
      reporterId: report.reporterId,
      targetType: report.targetType,
      targetId: report.targetId,
      reason: report.reason.slice(0, 120),
      details: report.details.slice(0, 500),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function moderateWallpaperInFirestore(
  wallpaperId: string,
  status: 'approved' | 'rejected',
): Promise<void> {
  if (!db) return;
  const path = `wallpapers/${wallpaperId}`;
  try {
    await updateDoc(doc(db, 'wallpapers', wallpaperId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncDiscoveredImageMetadataToFirestore(record: DiscoveredImageRecord): Promise<void> {
  if (!db) return;
  const path = `discovered_images/${record.id}`;
  try {
    await setDoc(
      doc(db, 'discovered_images', record.id),
      {
        id: record.id,
        title: record.title.slice(0, 120),
        creator: record.creator.slice(0, 100),
        sourceProvider: record.sourceProvider,
        sourceExternalId: record.sourceExternalId.slice(0, 160),
        sourceUrl: record.sourceUrl.slice(0, 1000),
        previewUrl: record.previewUrl.slice(0, 1000),
        downloadUrl: record.downloadUrl ? record.downloadUrl.slice(0, 1000) : null,
        licenseName: record.licenseName.slice(0, 100),
        licenseUrl: record.licenseUrl.slice(0, 1000),
        attributionText: record.attributionText.slice(0, 400),
        attributionRequired: record.attributionRequired,
        allowsRedistribution: record.allowsRedistribution,
        allowsCommercialUse: record.allowsCommercialUse,
        shareAlike: record.shareAlike,
        storeInFirebaseStorage: record.storeInFirebaseStorage,
        width: record.width,
        height: record.height,
        tags: record.tags.slice(0, 12),
        category: record.category.slice(0, 40),
        contentHash: record.contentHash.slice(0, 128),
        verificationStatus: record.verificationStatus,
        importedAt: serverTimestamp(),
      },
      {merge: true},
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchApprovedDiscoveredFromFirestore(maxCount = 40): Promise<DiscoveredImageRecord[]> {
  if (!db) return [];
  try {
    const q = query(
      collection(db, 'discovered_images'),
      where('verificationStatus', '==', 'approved'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        title: String(data.title ?? ''),
        description: '',
        creator: String(data.creator ?? 'Creator'),
        creatorHandle: String(data.sourceProvider ?? 'external'),
        sourceProvider: data.sourceProvider as DiscoveredImageRecord['sourceProvider'],
        sourceExternalId: String(data.sourceExternalId ?? d.id),
        sourceUrl: String(data.sourceUrl ?? ''),
        previewUrl: String(data.previewUrl ?? ''),
        downloadUrl: data.downloadUrl ? String(data.downloadUrl) : null,
        licenseName: String(data.licenseName ?? 'Open License'),
        licenseUrl: String(data.licenseUrl ?? ''),
        attributionText: String(data.attributionText ?? ''),
        attributionRequired: Boolean(data.attributionRequired),
        allowsRedistribution: Boolean(data.allowsRedistribution),
        allowsCommercialUse: Boolean(data.allowsCommercialUse),
        shareAlike: Boolean(data.shareAlike),
        storeInFirebaseStorage: Boolean(data.storeInFirebaseStorage),
        width: Number(data.width ?? 1600),
        height: Number(data.height ?? 1000),
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        category: String(data.category ?? 'Nature'),
        contentHash: String(data.contentHash ?? ''),
        importedAt: data.importedAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
        verificationStatus: 'approved',
      };
    });
  } catch {
    return [];
  }
}

