import React, {useMemo, useState} from 'react';
import {ArrowLeft, Edit3, FolderPlus, Globe, Lock, Trash2} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {usePixora} from '../context/PixoraContext';
import type {CollectionItem} from '../types/pixora';
import {MasonryGrid} from './MasonryGrid';

type SavedTab = 'saved' | 'liked' | 'collections';

export const SavedView: React.FC = () => {
  const {
    wallpapers,
    savedIds,
    likedIds,
    collections,
    createCollection,
    renameCollection,
    deleteCollection,
    removeWallpaperFromCollection,
    selectedCollectionId: activeCollectionId,
    setSelectedCollectionId: setActiveCollectionId,
  } = usePixora();
  const {currentProfile} = useAuth();

  const [tab, setTab] = useState<SavedTab>('collections');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingCol, setEditingCol] = useState<CollectionItem | null>(null);

  const [colName, setColName] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colPublic, setColPublic] = useState(true);
  const [formError, setFormError] = useState('');

  const savedItems = useMemo(
    () => wallpapers.filter((w) => savedIds.includes(w.id)),
    [wallpapers, savedIds],
  );
  const likedItems = useMemo(
    () => wallpapers.filter((w) => likedIds.includes(w.id)),
    [wallpapers, likedIds],
  );

  const activeCollection = useMemo(
    () => collections.find((c) => c.id === activeCollectionId) ?? null,
    [collections, activeCollectionId],
  );

  const activeCollectionWallpapers = useMemo(() => {
    if (!activeCollection) return [];
    return wallpapers.filter((w) => activeCollection.wallpaperIds.includes(w.id));
  }, [activeCollection, wallpapers]);

  const openCreate = () => {
    setEditingCol(null);
    setColName('');
    setColDesc('');
    setColPublic(true);
    setFormError('');
    setShowCreateForm(true);
  };

  const openEdit = (col: CollectionItem) => {
    setEditingCol(col);
    setColName(col.name);
    setColDesc(col.description);
    setColPublic(col.isPublic);
    setFormError('');
    setShowCreateForm(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!colName.trim()) {
      setFormError('Enter a collection name.');
      return;
    }
    if (editingCol) {
      renameCollection(editingCol.id, colName, colDesc, colPublic);
    } else {
      createCollection(colName, colDesc, colPublic);
    }
    setShowCreateForm(false);
    setEditingCol(null);
    setColName('');
    setColDesc('');
  };

  if (activeCollection) {
    const canManage = activeCollection.ownerId === currentProfile.uid;
    return (
      <div className="mx-auto max-w-[1440px] px-4 md:px-8 py-6 md:py-10 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setActiveCollectionId(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7C5CFF] dark:text-[#A78BFA] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              All collections
            </button>
            <h1 className="font-display text-3xl font-bold text-[#111318] dark:text-[#F4F5F8]">
              {activeCollection.name}
            </h1>
            <p className="text-sm text-[#5A6072] dark:text-[#9CA3B8]">
              {activeCollection.description || 'Curated PIXORA wallpaper collection.'}
            </p>
            <p className="text-xs text-[#6B7280] dark:text-[#8E95AA] tabular-nums">
              {activeCollection.isPublic ? 'Public' : 'Private'} · {activeCollectionWallpapers.length} wallpapers · by {activeCollection.ownerName}
            </p>
          </div>

          {canManage && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openEdit(activeCollection)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-black/12 dark:border-white/15 px-3.5 py-2 text-xs font-medium hover:border-[#7C5CFF]"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteCollection(activeCollection.id);
                  setActiveCollectionId(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 text-rose-500 px-3.5 py-2 text-xs font-medium hover:bg-rose-500/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          )}
        </div>

        <MasonryGrid
          items={activeCollectionWallpapers}
          emptyTitle="This collection is empty"
          emptySubtitle="Open any wallpaper and choose Save to collection to add items here."
          onRemoveItem={(wpId) => removeWallpaperFromCollection(activeCollection.id, wpId)}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 md:px-8 py-6 md:py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#111318] dark:text-[#F4F5F8]">
            Saved Library
          </h1>
          <p className="mt-2 text-sm text-[#5A6072] dark:text-[#9CA3B8]">
            Organize your favorite wallpapers into public and private collections.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-[#7C5CFF] hover:bg-[#6D4DF2] px-4 py-2.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
        >
          <FolderPlus className="w-4 h-4" />
          New collection
        </button>
      </div>

      {/* Create / Edit Collection Inline Modal */}
      {showCreateForm && (
        <form
          onSubmit={handleSaveForm}
          className="rounded-2xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#14141D] p-5 space-y-4 max-w-xl"
        >
          <h2 className="font-display text-lg font-semibold text-[#111318] dark:text-[#F4F5F8]">
            {editingCol ? 'Edit collection' : 'Create collection'}
          </h2>
          <div>
            <label htmlFor="col-name" className="block text-xs font-semibold mb-1.5">
              Name
            </label>
            <input
              id="col-name"
              type="text"
              maxLength={80}
              value={colName}
              onChange={(e) => setColName(e.target.value)}
              placeholder="e.g. Ultrawide Setup"
              className="w-full rounded-lg border border-black/12 dark:border-white/15 bg-transparent px-3.5 py-2 text-sm focus:outline-none focus:border-[#7C5CFF]"
            />
          </div>
          <div>
            <label htmlFor="col-desc" className="block text-xs font-semibold mb-1.5">
              Description (optional)
            </label>
            <input
              id="col-desc"
              type="text"
              maxLength={280}
              value={colDesc}
              onChange={(e) => setColDesc(e.target.value)}
              placeholder="Dark gradients and calm minimalism"
              className="w-full rounded-lg border border-black/12 dark:border-white/15 bg-transparent px-3.5 py-2 text-sm focus:outline-none focus:border-[#7C5CFF]"
            />
          </div>
          <label className="flex items-center gap-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={colPublic}
              onChange={(e) => setColPublic(e.target.checked)}
              className="h-4 w-4 accent-[#7C5CFF]"
            />
            <span>Make collection public on your profile</span>
          </label>
          {formError && <p className="text-xs text-rose-500">{formError}</p>}
          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="rounded-lg bg-[#7C5CFF] hover:bg-[#6D4DF2] px-4 py-2 text-xs font-semibold text-white"
            >
              {editingCol ? 'Save changes' : 'Create collection'}
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-lg border border-black/12 dark:border-white/15 px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Segmented Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] w-fit">
        {(
          [
            {id: 'collections', label: `Collections (${collections.length})`},
            {id: 'saved', label: `Saved (${savedItems.length})`},
            {id: 'liked', label: `Liked (${likedItems.length})`},
          ] as {id: SavedTab; label: string}[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
              tab === item.id
                ? 'bg-white dark:bg-[#1E1E2B] text-[#111318] dark:text-[#F4F5F8] shadow-sm'
                : 'text-[#5A6072] dark:text-[#9CA3B8]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'collections' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {collections.map((col) => {
            const covers = wallpapers
              .filter((w) => col.wallpaperIds.includes(w.id))
              .slice(0, 3);
            return (
              <div
                key={col.id}
                className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setActiveCollectionId(col.id)}
                  className="grid grid-cols-3 gap-0.5 h-36 bg-black/5 dark:bg-white/5 text-left"
                >
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="overflow-hidden bg-[#EAECEF] dark:bg-[#1C1C27]">
                      {covers[idx] && (
                        <img
                          src={covers[idx].thumbnailUrl}
                          alt=""
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                  ))}
                </button>
                <div className="p-4 flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveCollectionId(col.id)}
                    className="text-left min-w-0 flex-1"
                  >
                    <h3 className="font-display text-base font-semibold text-[#111318] dark:text-[#F4F5F8] truncate">
                      {col.name}
                    </h3>
                    <p className="mt-1 text-xs text-[#6B7280] dark:text-[#8E95AA] tabular-nums inline-flex items-center gap-1.5">
                      {col.isPublic ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                      {col.isPublic ? 'Public' : 'Private'} · {col.wallpaperIds.length} items
                    </p>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(col)}
                      aria-label={`Edit collection ${col.name}`}
                      className="p-2 rounded-lg text-[#6B7280] hover:text-[#111318] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteCollection(col.id)}
                      aria-label={`Delete collection ${col.name}`}
                      className="p-2 rounded-lg text-[#6B7280] hover:text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'saved' && (
        <MasonryGrid
          items={savedItems}
          emptyTitle="No saved wallpapers yet"
          emptySubtitle="Tap the bookmark icon on any wallpaper to keep it here."
        />
      )}

      {tab === 'liked' && (
        <MasonryGrid
          items={likedItems}
          emptyTitle="No liked wallpapers yet"
          emptySubtitle="Explore the Discover feed and like the designs that inspire you."
        />
      )}
    </div>
  );
};
