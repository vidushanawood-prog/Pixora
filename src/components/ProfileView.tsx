import React, {useMemo, useState} from 'react';
import {
  ArrowLeft,
  Edit3,
  LogOut,
  Moon,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {usePixora} from '../context/PixoraContext';
import {useTheme} from '../context/ThemeContext';
import {updateUserProfileInFirestore} from '../lib/firebaseSync';
import {formatCompactCount} from '../utils/wallpaperLogic';
import {MasonryGrid} from './MasonryGrid';
import {PWAInstallButton} from './PWAInstallButton';

type ProfileTab = 'uploads' | 'saved' | 'collections';

export const ProfileView: React.FC = () => {
  const {
    wallpapers,
    creators,
    collections,
    savedIds,
    followedCreatorIds,
    selectedCreatorId,
    openCreatorProfile,
    openCollection,
    setActiveView,
    setAuthModalOpen,
    toggleFollow,
    showToast,
  } = usePixora();
  const {currentProfile, firebaseUser, isAuthenticated, isAdmin, signOut, updateLocalProfile} =
    useAuth();
  const {theme, toggleTheme} = useTheme();

  const [tab, setTab] = useState<ProfileTab>('uploads');
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(currentProfile.displayName);
  const [username, setUsername] = useState(currentProfile.username);
  const [bio, setBio] = useState(currentProfile.bio);

  const viewedCreator = useMemo(() => {
    if (!selectedCreatorId || selectedCreatorId === currentProfile.uid) return null;
    return creators.find((c) => c.uid === selectedCreatorId) ?? null;
  }, [selectedCreatorId, creators, currentProfile.uid]);

  const activeProfile = viewedCreator ?? currentProfile;
  const isOwnProfile = !viewedCreator;
  const isFollowing = viewedCreator ? followedCreatorIds.includes(viewedCreator.uid) : false;

  const profileUploads = useMemo(
    () =>
      wallpapers.filter((w) => {
        if (w.creatorId !== activeProfile.uid) return false;
        return isOwnProfile || w.status === 'approved';
      }),
    [wallpapers, activeProfile.uid, isOwnProfile],
  );

  const savedWallpapers = useMemo(
    () => wallpapers.filter((w) => savedIds.includes(w.id)),
    [wallpapers, savedIds],
  );

  const publicCollections = useMemo(
    () =>
      collections.filter((c) => {
        if (isOwnProfile) return true;
        return c.ownerId === activeProfile.uid && c.isPublic;
      }),
    [collections, isOwnProfile, activeProfile.uid],
  );

  const openEdit = () => {
    setDisplayName(currentProfile.displayName);
    setUsername(currentProfile.username);
    setBio(currentProfile.bio);
    setEditing(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const updates = {
      displayName: displayName.trim() || currentProfile.displayName,
      username: username.trim() || currentProfile.username,
      bio: bio.trim(),
      avatarUrl: currentProfile.avatarUrl,
    };
    updateLocalProfile(updates);
    if (firebaseUser?.emailVerified) {
      updateUserProfileInFirestore(firebaseUser.uid, updates).catch(() => {});
    }
    setEditing(false);
    showToast('Profile updated', 'success');
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 md:px-8 py-6 md:py-10 space-y-8">
      {viewedCreator && (
        <button
          type="button"
          onClick={() => openCreatorProfile(currentProfile.uid)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7C5CFF] dark:text-[#A78BFA] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to my profile
        </button>
      )}

      {/* Profile Header */}
      <section className="rounded-3xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-6 md:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div
            className="w-20 h-20 rounded-2xl flex items-center justify-center font-display text-2xl font-bold text-white shrink-0 overflow-hidden"
            style={{
              background: `linear-gradient(135deg, ${activeProfile.accentColor || '#7C5CFF'}, #3B82F6)`,
            }}
          >
            {activeProfile.avatarUrl ? (
              <img
                src={activeProfile.avatarUrl}
                alt={activeProfile.displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              activeProfile.displayName.slice(0, 2).toUpperCase()
            )}
          </div>

          <div className="space-y-1.5 max-w-xl">
            <h1 className="font-display text-2xl md:text-3xl font-bold text-[#111318] dark:text-[#F4F5F8]">
              {activeProfile.displayName}
            </h1>
            <p className="text-xs text-[#6B7280] dark:text-[#8E95AA]">
              @{activeProfile.username}
              {isAdmin && isOwnProfile && ' · Administrator'}
              {activeProfile.verified && !isAdmin && ' · Verified Creator'}
            </p>
            <p className="text-sm text-[#4B5263] dark:text-[#B4BAC9] leading-relaxed">
              {activeProfile.bio || 'No bio added yet.'}
            </p>

            <dl className="flex flex-wrap items-center gap-6 pt-2 text-xs">
              <div>
                <dd className="font-mono font-semibold text-base text-[#111318] dark:text-[#F4F5F8] tabular-nums">
                  {formatCompactCount(profileUploads.length)}
                </dd>
                <dt className="text-[#6B7280] dark:text-[#8E95AA]">Uploads</dt>
              </div>
              <div>
                <dd className="font-mono font-semibold text-base text-[#111318] dark:text-[#F4F5F8] tabular-nums">
                  {formatCompactCount(activeProfile.followersCount)}
                </dd>
                <dt className="text-[#6B7280] dark:text-[#8E95AA]">Followers</dt>
              </div>
              <div>
                <dd className="font-mono font-semibold text-base text-[#111318] dark:text-[#F4F5F8] tabular-nums">
                  {formatCompactCount(
                    isOwnProfile ? followedCreatorIds.length : activeProfile.followingCount,
                  )}
                </dd>
                <dt className="text-[#6B7280] dark:text-[#8E95AA]">Following</dt>
              </div>
            </dl>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isOwnProfile ? (
            <>
              <button
                type="button"
                onClick={openEdit}
                className="inline-flex items-center gap-1.5 rounded-lg border border-black/12 dark:border-white/15 px-3.5 py-2 text-xs font-medium hover:border-[#7C5CFF]"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit profile
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 rounded-lg border border-black/12 dark:border-white/15 px-3.5 py-2 text-xs font-medium hover:border-[#7C5CFF]"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {theme === 'dark' ? 'Light' : 'Dark'}
              </button>
              <PWAInstallButton compact />
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 text-rose-500 px-3.5 py-2 text-xs font-medium hover:bg-rose-500/10"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="rounded-lg bg-[#7C5CFF] hover:bg-[#6D4DF2] px-4 py-2 text-xs font-semibold text-white"
                >
                  Sign in with Firebase
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => toggleFollow(viewedCreator.uid)}
              className={`inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors ${
                isFollowing
                  ? 'border border-black/12 dark:border-white/15 text-[#111318] dark:text-[#F4F5F8]'
                  : 'bg-[#7C5CFF] text-white hover:bg-[#6D4DF2]'
              }`}
            >
              {isFollowing ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              {isFollowing ? 'Following' : 'Follow creator'}
            </button>
          )}
        </div>
      </section>

      {/* Edit Profile Form */}
      {editing && isOwnProfile && (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#14141D] p-5 space-y-4 max-w-xl"
        >
          <h2 className="font-display text-lg font-semibold">Edit profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-semibold mb-1.5">
                Display name
              </label>
              <input
                id="prof-name"
                type="text"
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-lg border border-black/12 dark:border-white/15 bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[#7C5CFF]"
              />
            </div>
            <div>
              <label htmlFor="prof-handle" className="block text-xs font-semibold mb-1.5">
                Username
              </label>
              <input
                id="prof-handle"
                type="text"
                maxLength={40}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg border border-black/12 dark:border-white/15 bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[#7C5CFF]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="prof-bio" className="block text-xs font-semibold mb-1.5">
              Bio
            </label>
            <textarea
              id="prof-bio"
              rows={2}
              maxLength={280}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-lg border border-black/12 dark:border-white/15 bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[#7C5CFF] resize-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="rounded-lg bg-[#7C5CFF] text-white px-4 py-2 text-xs font-semibold hover:bg-[#6D4DF2]"
            >
              Save profile
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-lg border border-black/12 dark:border-white/15 px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Platform Modules Row (Admin, Studio, Android Companion) */}
      {isOwnProfile && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => setActiveView('admin')}
            className="text-left rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] hover:border-[#7C5CFF]/60 p-5 transition-colors space-y-2"
          >
            <ShieldCheck className="w-5 h-5 text-[#7C5CFF]" />
            <h2 className="font-display text-base font-semibold text-[#111318] dark:text-[#F4F5F8]">
              Admin Dashboard
            </h2>
            <p className="text-xs text-[#5A6072] dark:text-[#9CA3B8] leading-relaxed">
              Moderate pending uploads, review abuse reports, and manage all categories.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('studio')}
            className="text-left rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] hover:border-[#3B82F6]/60 p-5 transition-colors space-y-2"
          >
            <Sparkles className="w-5 h-5 text-[#3B82F6]" />
            <h2 className="font-display text-base font-semibold text-[#111318] dark:text-[#F4F5F8]">
              Pixora Studio
            </h2>
            <p className="text-xs text-[#5A6072] dark:text-[#9CA3B8] leading-relaxed">
              Expandable server-backed AI wallpaper generation module (ready for API key).
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('android')}
            className="text-left rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] hover:border-[#7C5CFF]/60 p-5 transition-colors space-y-2"
          >
            <Smartphone className="w-5 h-5 text-[#A78BFA]" />
            <h2 className="font-display text-base font-semibold text-[#111318] dark:text-[#F4F5F8]">
              Android App &amp; Docs
            </h2>
            <p className="text-xs text-[#5A6072] dark:text-[#9CA3B8] leading-relaxed">
              Separate Kotlin + Jetpack Compose project, Firebase rules, and deployment guide.
            </p>
          </button>
        </section>
      )}

      {/* Profile Content Tabs */}
      <div className="space-y-5">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] w-fit">
          <button
            type="button"
            onClick={() => setTab('uploads')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium tabular-nums ${
              tab === 'uploads'
                ? 'bg-white dark:bg-[#1E1E2B] text-[#111318] dark:text-[#F4F5F8] shadow-sm'
                : 'text-[#5A6072] dark:text-[#9CA3B8]'
            }`}
          >
            Uploads ({profileUploads.length})
          </button>
          {isOwnProfile && (
            <button
              type="button"
              onClick={() => setTab('saved')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium tabular-nums ${
                tab === 'saved'
                  ? 'bg-white dark:bg-[#1E1E2B] text-[#111318] dark:text-[#F4F5F8] shadow-sm'
                  : 'text-[#5A6072] dark:text-[#9CA3B8]'
              }`}
            >
              Saved ({savedWallpapers.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('collections')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium tabular-nums ${
              tab === 'collections'
                ? 'bg-white dark:bg-[#1E1E2B] text-[#111318] dark:text-[#F4F5F8] shadow-sm'
                : 'text-[#5A6072] dark:text-[#9CA3B8]'
            }`}
          >
            Collections ({publicCollections.length})
          </button>
        </div>

        {tab === 'uploads' && (
          <MasonryGrid
            items={profileUploads}
            showStatus
            emptyTitle="No uploads yet"
            emptySubtitle={
              isOwnProfile
                ? 'Share your first high-resolution wallpaper from the Upload tab.'
                : 'This creator has not published any wallpapers yet.'
            }
          />
        )}

        {tab === 'saved' && isOwnProfile && (
          <MasonryGrid
            items={savedWallpapers}
            emptyTitle="No saved wallpapers"
            emptySubtitle="Bookmark wallpapers from Discover or Search to view them here."
          />
        )}

        {tab === 'collections' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {publicCollections.map((col) => (
              <button
                key={col.id}
                type="button"
                onClick={() => openCollection(col.id)}
                className="text-left rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#13131C] p-5 hover:border-[#7C5CFF]/60 transition-colors"
              >
                <p className="font-display text-base font-semibold text-[#111318] dark:text-[#F4F5F8]">
                  {col.name}
                </p>
                <p className="text-xs text-[#6B7280] dark:text-[#8E95AA] mt-1 line-clamp-2">
                  {col.description || 'Curated PIXORA wallpaper collection.'}
                </p>
                <p className="text-xs text-[#7C5CFF] dark:text-[#A78BFA] mt-3 tabular-nums">
                  {col.isPublic ? 'Public' : 'Private'} · {col.wallpaperIds.length} items
                </p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
