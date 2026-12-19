import React, {useRef, useState} from 'react';
import {AlertCircle, CheckCircle2, ImagePlus, UploadCloud, X} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {usePixora} from '../context/PixoraContext';
import {uploadWallpaperFileToStorage} from '../lib/firebaseSync';
import type {WallpaperItem} from '../types/pixora';
import {
  computeResolutionLabel,
  formatFileSize,
  normalizeTags,
  validateUploadInput,
} from '../utils/wallpaperLogic';

async function computeFileSha256(file: File): Promise<string> {
  try {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return `${file.name}-${file.size}-${file.lastModified}`;
  }
}

export const UploadView: React.FC = () => {
  const {categories, wallpapers, addUploadedWallpaper, setActiveView, showToast} = usePixora();
  const {currentProfile, firebaseUser, isAuthenticated} = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [dimensions, setDimensions] = useState<{width: number; height: number} | null>(null);
  const [contentHash, setContentHash] = useState<string>('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('AMOLED');
  const [tagsRaw, setTagsRaw] = useState('');
  const [ownershipConfirmed, setOwnershipConfirmed] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadResult, setUploadResult] = useState<{title: string; id: string; cloudSynced: boolean} | null>(null);

  const enabledCategories = categories.filter((c) => c.enabled);

  const processSelectedFile = async (selected: File) => {
    setUploadResult(null);
    setErrors((prev) => ({...prev, file: '', dimensions: ''}));
    setFile(selected);

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      setPreviewUrl(dataUrl);
      const img = new Image();
      img.onload = () => {
        setDimensions({width: img.naturalWidth, height: img.naturalHeight});
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(selected);

    const hash = await computeFileSha256(selected);
    setContentHash(hash);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) void processSelectedFile(dropped);
  };

  const clearSelection = () => {
    setFile(null);
    setPreviewUrl('');
    setDimensions(null);
    setContentHash('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const tags = normalizeTags(tagsRaw);
    const existingHashes = wallpapers.map((w) => w.contentHash).filter(Boolean);

    const validation = validateUploadInput({
      title,
      description,
      category,
      tags,
      fileName: file?.name,
      fileType: file?.type,
      fileSizeBytes: file?.size,
      width: dimensions?.width,
      height: dimensions?.height,
      ownershipConfirmed,
      contentHash,
      existingHashes,
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      showToast('Please fix the highlighted upload fields.', 'error');
      return;
    }

    setErrors({});
    setUploading(true);
    setProgress(12);

    const wallpaperId = `wp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const width = dimensions?.width ?? 1440;
    const height = dimensions?.height ?? 2560;
    let finalUrl = previewUrl;
    let cloudSynced = false;

    try {
      if (file && firebaseUser?.emailVerified) {
        try {
          finalUrl = await uploadWallpaperFileToStorage(
            firebaseUser.uid,
            wallpaperId,
            file,
            (pct) => setProgress(Math.max(15, pct)),
          );
          cloudSynced = true;
        } catch (storageErr) {
          console.warn('Storage upload unavailable, storing in local moderation queue:', storageErr);
          setProgress(78);
        }
      } else {
        setProgress(68);
      }

      const newWallpaper: WallpaperItem = {
        id: wallpaperId,
        title: title.trim(),
        description: description.trim(),
        category,
        tags,
        creatorId: currentProfile.uid,
        creatorName: currentProfile.displayName,
        creatorHandle: currentProfile.username,
        creatorAvatar: currentProfile.avatarUrl,
        thumbnailUrl: finalUrl,
        originalUrl: finalUrl,
        width,
        height,
        fileSizeBytes: file?.size ?? 0,
        resolutionLabel: computeResolutionLabel(width, height),
        dominantColors: ['#0A0A0F', '#7C5CFF'],
        contentHash,
        ownershipConfirmed: true,
        status: 'pending',
        likesCount: 0,
        savesCount: 0,
        downloadsCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await addUploadedWallpaper(newWallpaper);
      setProgress(100);
      setUploadResult({title: newWallpaper.title, id: wallpaperId, cloudSynced});
      setTitle('');
      setDescription('');
      setTagsRaw('');
      setOwnershipConfirmed(false);
      clearSelection();
      showToast('Submitted to moderation review queue', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed. Please try again.';
      setErrors({submit: msg});
      showToast('Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 md:px-8 py-6 md:py-10 space-y-8">
      <div>
        <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#111318] dark:text-[#F4F5F8]">
          Upload Wallpaper
        </h1>
        <p className="mt-2 text-sm text-[#5A6072] dark:text-[#9CA3B8]">
          Share original high-resolution artwork. Every submission enters moderation review before appearing in public feeds.
        </p>
      </div>

      {!isAuthenticated && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            You are browsing as a guest. Uploads submitted now enter your local moderation queue; sign in with Google to sync uploads to Firebase Storage and Firestore.
          </span>
        </div>
      )}

      {uploadResult && (
        <div className="rounded-2xl border border-[#3B82F6]/30 bg-[#3B82F6]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#3B82F6] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#111318] dark:text-[#F4F5F8]">
                “{uploadResult.title}” submitted for review
              </p>
              <p className="text-xs text-[#5A6072] dark:text-[#A1A8BD] mt-1">
                Status: Pending moderation
                {uploadResult.cloudSynced ? ' · Uploaded to Firebase Storage' : ' · Saved to local moderation queue'}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveView('profile')}
            className="rounded-lg bg-[#7C5CFF] hover:bg-[#6D4DF2] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
          >
            View my uploads
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Image Picker & Preview */}
        <div className="lg:col-span-5 space-y-3">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            className={`relative overflow-hidden rounded-2xl border-2 border-dashed transition-colors ${
              errors.file || errors.dimensions
                ? 'border-rose-500/70 bg-rose-500/5'
                : 'border-black/15 dark:border-white/15 bg-white dark:bg-[#13131C]'
            }`}
          >
            {previewUrl ? (
              <div className="relative">
                <img
                  src={previewUrl}
                  alt="Wallpaper upload preview"
                  className="w-full max-h-[420px] object-contain bg-black/5 dark:bg-black/40"
                />
                <button
                  type="button"
                  onClick={clearSelection}
                  aria-label="Remove selected image"
                  className="absolute top-3 right-3 inline-flex items-center justify-center w-8 h-8 rounded-full bg-black/70 text-white hover:bg-black"
                >
                  <X className="w-4 h-4" />
                </button>
                {dimensions && file && (
                  <div className="p-3 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between text-xs text-[#5A6072] dark:text-[#A1A8BD] tabular-nums">
                    <span>{dimensions.width} × {dimensions.height} px</span>
                    <span>{computeResolutionLabel(dimensions.width, dimensions.height)} · {formatFileSize(file.size)}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-8 sm:p-10 text-center flex flex-col items-center justify-center min-h-[280px]">
                <ImagePlus className="w-10 h-10 text-[#7C5CFF] mb-3" />
                <p className="text-sm font-medium text-[#111318] dark:text-[#F4F5F8]">
                  Drop an image here or browse
                </p>
                <p className="mt-1.5 text-xs text-[#6B7280] dark:text-[#8E95AA]">
                  JPG, PNG, WebP, or AVIF · Max 15 MB · Min 400×400 px
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-5 rounded-lg bg-[#7C5CFF] hover:bg-[#6D4DF2] px-4 py-2 text-xs font-semibold text-white transition-colors"
                >
                  Select image
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={(e) => {
                const chosen = e.target.files?.[0];
                if (chosen) void processSelectedFile(chosen);
              }}
              className="sr-only"
              aria-label="Choose wallpaper image file"
            />
          </div>

          {errors.file && <p className="text-xs text-rose-500 font-medium">{errors.file}</p>}
          {errors.dimensions && <p className="text-xs text-rose-500 font-medium">{errors.dimensions}</p>}
        </div>

        {/* Metadata Form */}
        <div className="lg:col-span-7 space-y-5">
          <div>
            <label htmlFor="upload-title" className="block text-xs font-semibold text-[#262B38] dark:text-[#D5D9E4] mb-1.5">
              Title
            </label>
            <input
              id="upload-title"
              type="text"
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Obsidian Ridge at Midnight"
              className="w-full rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#13131C] px-4 py-2.5 text-sm text-[#111318] dark:text-[#F4F5F8] focus:outline-none focus:border-[#7C5CFF]"
            />
            {errors.title && <p className="mt-1 text-xs text-rose-500">{errors.title}</p>}
          </div>

          <div>
            <label htmlFor="upload-description" className="block text-xs font-semibold text-[#262B38] dark:text-[#D5D9E4] mb-1.5">
              Description
            </label>
            <textarea
              id="upload-description"
              rows={3}
              maxLength={600}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the mood, camera setup, or palette..."
              className="w-full rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#13131C] px-4 py-2.5 text-sm text-[#111318] dark:text-[#F4F5F8] focus:outline-none focus:border-[#7C5CFF] resize-none"
            />
            {errors.description && <p className="mt-1 text-xs text-rose-500">{errors.description}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="upload-category" className="block text-xs font-semibold text-[#262B38] dark:text-[#D5D9E4] mb-1.5">
                Category
              </label>
              <select
                id="upload-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#13131C] px-3.5 py-2.5 text-sm text-[#111318] dark:text-[#F4F5F8] focus:outline-none focus:border-[#7C5CFF]"
              >
                {enabledCategories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              {errors.category && <p className="mt-1 text-xs text-rose-500">{errors.category}</p>}
            </div>

            <div>
              <label htmlFor="upload-tags" className="block text-xs font-semibold text-[#262B38] dark:text-[#D5D9E4] mb-1.5">
                Tags (comma separated)
              </label>
              <input
                id="upload-tags"
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="amoled, dark, minimal"
                className="w-full rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#13131C] px-4 py-2.5 text-sm text-[#111318] dark:text-[#F4F5F8] focus:outline-none focus:border-[#7C5CFF]"
              />
              {errors.tags && <p className="mt-1 text-xs text-rose-500">{errors.tags}</p>}
            </div>
          </div>

          <label className="flex items-start gap-3 cursor-pointer rounded-xl border border-black/[0.08] dark:border-white/10 p-3.5 bg-black/[0.02] dark:bg-white/[0.02]">
            <input
              type="checkbox"
              checked={ownershipConfirmed}
              onChange={(e) => setOwnershipConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#7C5CFF]"
            />
            <span className="text-xs leading-relaxed text-[#3C4252] dark:text-[#C5CAD8]">
              I confirm that I own the rights to this image or have explicit permission to distribute it on PIXORA.
            </span>
          </label>
          {errors.ownership && <p className="text-xs text-rose-500 font-medium">{errors.ownership}</p>}
          {errors.submit && <p className="text-xs text-rose-500 font-medium">{errors.submit}</p>}

          {uploading && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-[#5A6072] dark:text-[#A1A8BD] tabular-nums">
                <span>Uploading wallpaper...</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] transition-all duration-200"
                  style={{width: `${progress}%`}}
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={uploading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#7C5CFF] hover:bg-[#6D4DF2] disabled:opacity-60 px-6 py-3 text-sm font-semibold text-white transition-colors"
          >
            <UploadCloud className="w-4 h-4" />
            {uploading ? 'Submitting...' : 'Submit for review'}
          </button>
        </div>
      </form>
    </div>
  );
};
