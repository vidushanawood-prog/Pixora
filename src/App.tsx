import React from 'react';
import {AdminDashboardView} from './components/AdminDashboardView';
import {AndroidProjectView} from './components/AndroidProjectView';
import {AuthModal} from './components/AuthModal';
import {DiscoverView} from './components/DiscoverView';
import {ErrorBoundary} from './components/ErrorBoundary';
import {Header} from './components/Header';
import {OfflineBanner} from './components/OfflineBanner';
import {ProfileView} from './components/ProfileView';
import {SavedView} from './components/SavedView';
import {SearchView} from './components/SearchView';
import {StudioView} from './components/StudioView';
import {ToastHost} from './components/ToastHost';
import {UploadView} from './components/UploadView';
import {WallpaperDetailModal} from './components/WallpaperDetailModal';
import {AuthProvider} from './context/AuthContext';
import {PixoraProvider, usePixora} from './context/PixoraContext';
import {ThemeProvider} from './context/ThemeContext';

const PixoraShell: React.FC = () => {
  const {activeView, setActiveView} = usePixora();

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FC] dark:bg-[#0A0A0F] text-[#111318] dark:text-[#F4F5F8] transition-colors duration-200">
      <Header />

      <main className="flex-1 pb-20 md:pb-8">
        {activeView === 'home' && <DiscoverView />}
        {activeView === 'search' && <SearchView />}
        {activeView === 'upload' && <UploadView />}
        {activeView === 'saved' && <SavedView />}
        {activeView === 'profile' && <ProfileView />}
        {activeView === 'admin' && <AdminDashboardView />}
        {activeView === 'studio' && <StudioView />}
        {activeView === 'android' && <AndroidProjectView />}
      </main>

      <footer className="hidden md:block border-t border-black/[0.06] dark:border-white/[0.08] py-6">
        <div className="mx-auto max-w-[1440px] px-8 flex items-center justify-between gap-4 text-xs text-[#6B7280] dark:text-[#8E95AA]">
          <div className="flex items-center gap-3">
            <span className="font-display font-semibold text-[#111318] dark:text-[#F4F5F8]">
              PIXORA
            </span>
            <span aria-hidden="true">·</span>
            <span>Discover Your Next Wallpaper.</span>
          </div>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => setActiveView('studio')} className="hover:text-[#7C5CFF]">
              Studio
            </button>
            <button type="button" onClick={() => setActiveView('android')} className="hover:text-[#7C5CFF]">
              Android App
            </button>
            <button type="button" onClick={() => setActiveView('admin')} className="hover:text-[#7C5CFF]">
              Moderation
            </button>
          </div>
        </div>
      </footer>

      <WallpaperDetailModal />
      <AuthModal />
      <OfflineBanner />
      <ToastHost />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <PixoraProvider>
            <PixoraShell />
          </PixoraProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
