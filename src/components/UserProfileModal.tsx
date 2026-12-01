import { Calendar, LogOut, Mail, ShieldCheck, User as UserIcon, X } from 'lucide-react';
import React from 'react';
import type { UserProfile } from '../types/agreement';

import { sanitizeHttpsUrl } from '../utils/security';

interface UserProfileModalProps {
  isOpen: boolean;
  profile: UserProfile | null;
  onClose: () => void;
  onSignOut: () => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  profile,
  onClose,
  onSignOut,
}) => {
  if (!isOpen || !profile) return null;

  const safePhotoUrl = sanitizeHttpsUrl(profile.photoURL);
  const createdLabel = new Date(profile.createdAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 id="profile-modal-title" className="font-display text-lg font-bold text-slate-950">
            Account Profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="flex items-center gap-4">
            {safePhotoUrl ? (
              <img
                src={safePhotoUrl}
                alt={profile.name}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-slate-900 text-white flex items-center justify-center font-display text-xl font-bold shrink-0">
                {profile.name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-display text-lg font-bold text-slate-950 truncate">
                {profile.name}
              </p>
              <p className="text-sm text-slate-600 truncate">{profile.email}</p>
            </div>
          </div>

          <dl className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 text-sm">
            <div className="flex items-start gap-2.5">
              <UserIcon className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <dt className="text-xs text-slate-500">Firebase User ID</dt>
                <dd className="font-mono text-xs text-slate-800 break-all">{profile.uid}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Mail className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <dt className="text-xs text-slate-500">Verified Email</dt>
                <dd className="text-slate-900 font-medium break-all">{profile.email}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Calendar className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <dt className="text-xs text-slate-500">Member Since</dt>
                <dd className="text-slate-900 font-medium">{createdLabel}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <dt className="text-xs text-slate-500">Cloud Sync</dt>
                <dd className="text-emerald-800 font-semibold">
                  Real-time Firestore protection active
                </dd>
              </div>
            </div>
          </dl>

          <button
            type="button"
            onClick={onSignOut}
            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
};
