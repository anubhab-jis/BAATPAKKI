import { FileText, Home, Search } from 'lucide-react';
import React from 'react';
import type { AppView } from './TopBar';

interface MobileNavProps {
  activeView: AppView;
  pendingCount: number;
  onNavigate: (view: AppView) => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  activeView,
  pendingCount,
  onNavigate,
}) => {
  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200"
    >
      <div className="grid grid-cols-3 h-full max-w-md mx-auto">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors cursor-pointer ${
            activeView === 'home' ? 'text-blue-800 font-semibold' : 'text-slate-600'
          }`}
        >
          <Home className="w-5 h-5" aria-hidden="true" />
          <span className="text-[11px] leading-none whitespace-nowrap">Home</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('agreements')}
          className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors cursor-pointer ${
            activeView === 'agreements' ? 'text-blue-800 font-semibold' : 'text-slate-600'
          }`}
        >
          <FileText className="w-5 h-5" aria-hidden="true" />
          <span className="text-[11px] leading-none whitespace-nowrap">
            Agreements{pendingCount > 0 ? ` (${pendingCount})` : ''}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('voice-search')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors cursor-pointer ${
            activeView === 'voice-search' ? 'text-blue-800 font-semibold' : 'text-slate-600'
          }`}
        >
          <Search className="w-5 h-5" aria-hidden="true" />
          <span className="text-[11px] leading-none whitespace-nowrap">Ask Voice</span>
        </button>
      </div>
    </nav>
  );
};
