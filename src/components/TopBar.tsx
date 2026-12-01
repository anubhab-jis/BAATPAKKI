import { Mic, User as UserIcon } from 'lucide-react';
import React from 'react';

export type AppView = 'home' | 'agreements' | 'voice-search';

interface TopBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onStartQuickVoice: () => void;
  onOpenTextEntry: () => void;
  onOpenProfile: () => void;
  userName?: string;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onNavigate,
  onStartQuickVoice,
  onOpenTextEntry,
  onOpenProfile,
  userName,
}) => {
  return (
    <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 min-h-[44px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded-lg cursor-pointer"
          aria-label="BAATPAKKI Home"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="32" height="32" rx="8" fill="#0F172A" />
            <path
              d="M9 12.5C9 10.567 10.567 9 12.5 9H19.5C21.433 9 23 10.567 23 12.5V17.5C23 19.433 21.433 21 19.5 21H14.5L10.5 24V21H12.5C10.567 21 9 19.433 9 17.5V12.5Z"
              stroke="#FFFFFF"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path
              d="M13 15L15 17L19.5 12.5"
              stroke="#34D399"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            BAATPAKKI
          </span>
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`min-h-[44px] px-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'home'
                ? 'border-blue-700 text-slate-950 font-semibold'
                : 'border-transparent hover:text-slate-950 hover:border-slate-300'
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => onNavigate('agreements')}
            className={`min-h-[44px] px-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'agreements'
                ? 'border-blue-700 text-slate-950 font-semibold'
                : 'border-transparent hover:text-slate-950 hover:border-slate-300'
            }`}
          >
            Agreements
          </button>
          <button
            type="button"
            onClick={() => onNavigate('voice-search')}
            className={`min-h-[44px] px-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'voice-search'
                ? 'border-blue-700 text-slate-950 font-semibold'
                : 'border-transparent hover:text-slate-950 hover:border-slate-300'
            }`}
          >
            Voice Search
          </button>
          <button
            type="button"
            onClick={onOpenTextEntry}
            className="min-h-[44px] px-1 border-b-2 border-transparent hover:text-slate-950 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            New Text
          </button>
          <button
            type="button"
            onClick={onOpenProfile}
            className="min-h-[44px] px-1 border-b-2 border-transparent hover:text-slate-950 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
          >
            <UserIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="max-w-[110px] truncate">{userName || 'Profile'}</span>
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open account profile"
            className="md:hidden min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-slate-50 text-slate-700 flex items-center justify-center cursor-pointer"
          >
            <UserIcon className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onStartQuickVoice}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-blue-900 active:scale-[0.98] text-white text-sm font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Speak Now</span>
          </button>
        </div>
      </div>
    </header>
  );
};
