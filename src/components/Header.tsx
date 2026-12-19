import React from 'react';
import {Bookmark, Compass, PlusSquare, Search, User} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {usePixora} from '../context/PixoraContext';
import type {NavView} from '../types/pixora';

const PRIMARY_NAV: {id: NavView; label: string; icon: React.ComponentType<{className?: string}>}[] = [
  {id: 'home', label: 'Home', icon: Compass},
  {id: 'search', label: 'Search', icon: Search},
  {id: 'upload', label: 'Upload', icon: PlusSquare},
  {id: 'saved', label: 'Saved', icon: Bookmark},
  {id: 'profile', label: 'Profile', icon: User},
];

export const Header: React.FC = () => {
  const {activeView, setActiveView, setAuthModalOpen} = usePixora();
  const {isAuthenticated, currentProfile} = useAuth();

  return (
    <>
      <header className="sticky top-0 z-40 h-14 md:h-16 border-b border-black/[0.06] dark:border-white/[0.08] bg-[#F8F9FC]/90 dark:bg-[#0A0A0F]/90 backdrop-blur-md">
        <div className="mx-auto max-w-[1440px] h-full px-4 md:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="font-display text-xl font-bold tracking-tight text-[#111318] dark:text-[#F4F5F8] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#7C5CFF] rounded-md"
          >
            PIXORA
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {PRIMARY_NAV.map((item) => {
              const isActive =
                activeView === item.id ||
                (item.id === 'profile' &&
                  (activeView === 'admin' || activeView === 'studio' || activeView === 'android'));
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`relative py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#7C5CFF] rounded ${
                    isActive
                      ? 'text-[#111318] dark:text-[#F4F5F8]'
                      : 'text-[#5A6072] dark:text-[#9CA3B8] hover:text-[#111318] dark:hover:text-[#F4F5F8]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center shrink-0">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => setActiveView('profile')}
                className="inline-flex items-center gap-2 rounded-lg border border-black/10 dark:border-white/15 bg-white dark:bg-[#14141D] px-3.5 py-1.5 text-xs font-medium text-[#111318] dark:text-[#F4F5F8] hover:border-[#7C5CFF]/60 transition-colors whitespace-nowrap shrink-0"
              >
                <span className="max-w-[110px] truncate">{currentProfile.displayName}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="rounded-lg bg-[#7C5CFF] hover:bg-[#6D4DF2] px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C5CFF]"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 h-14 border-t border-black/[0.08] dark:border-white/[0.09] bg-[#F8F9FC]/95 dark:bg-[#0A0A0F]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-full">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeView === item.id ||
              (item.id === 'profile' &&
                (activeView === 'admin' || activeView === 'studio' || activeView === 'android'));
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'text-[#7C5CFF] dark:text-[#A78BFA]'
                    : 'text-[#5A6072] dark:text-[#8E95AA]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
