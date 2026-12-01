import { AlertCircle, CheckCircle2, Lock, Mic, Users } from 'lucide-react';
import React from 'react';

interface AuthSignInScreenProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  authError: string | null;
  hasPendingInvite: boolean;
}

export const AuthSignInScreen: React.FC<AuthSignInScreenProps> = ({
  onSignIn,
  isSigningIn,
  authError,
  hasPendingInvite,
}) => {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between p-4 sm:p-6">
      <div className="max-w-5xl w-full mx-auto flex-1 flex items-center justify-center py-8">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Column: Brand Story & Trust Pillars */}
          <div className="lg:col-span-7 space-y-6">
            <div className="flex items-center gap-3">
              <svg
                width="36"
                height="36"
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
              <div>
                <span className="font-display text-xl font-extrabold tracking-tight text-slate-950">
                  BAATPAKKI
                </span>
                <p className="text-xs font-semibold text-blue-800">Baat clear. Agreement clear.</p>
              </div>
            </div>

            <div className="space-y-3">
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight text-balance">
                Namaste! Turn everyday verbal agreements into trusted cloud records.
              </h1>
              <p className="text-base text-slate-600 max-w-xl leading-relaxed">
                Speak in Hindi, Bengali, or English to capture rates, dates, and extra charges—then
                confirm together in real time with your plumber, electrician, mechanic, or customer.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1.5">
                <Mic className="w-5 h-5 text-blue-800" aria-hidden="true" />
                <p className="text-sm font-bold text-slate-950">Voice-First Capture</p>
                <p className="text-xs text-slate-600">
                  Speak naturally in hi-IN, bn-IN, or en-IN with spoken readback confirmation.
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1.5">
                <Users className="w-5 h-5 text-emerald-700" aria-hidden="true" />
                <p className="text-sm font-bold text-slate-950">Two-Party Sync</p>
                <p className="text-xs text-slate-600">
                  Both customer and provider confirm the same agreement version in real time.
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1.5">
                <Lock className="w-5 h-5 text-slate-800" aria-hidden="true" />
                <p className="text-sm font-bold text-slate-950">Private &amp; Secure</p>
                <p className="text-xs text-slate-600">
                  Protected by Google Sign-In and strict participant-only cloud security rules.
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Google Sign-In Card */}
          <div className="lg:col-span-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
              {hasPendingInvite && (
                <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs sm:text-sm text-blue-950 flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-800 shrink-0 mt-0.5" aria-hidden="true" />
                  <p>
                    You received an agreement invitation link. Sign in with Google to review and
                    confirm it securely.
                  </p>
                </div>
              )}

              <div>
                <h2 className="font-display text-xl font-bold text-slate-950">
                  Sign in to BAATPAKKI
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Your agreements stay safely synced across phones and computers.
                </p>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs sm:text-sm flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <p>{authError}</p>
                </div>
              )}

              <button
                type="button"
                disabled={isSigningIn}
                onClick={onSignIn}
                className="w-full min-h-[52px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-blue-950 disabled:bg-slate-400 text-white text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:cursor-not-allowed shadow-sm"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.2-1.5 3.6-5.5 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.3 12 2.3 6.6 2.3 2.3 6.6 2.3 12S6.6 21.7 12 21.7c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.2H12z"
                  />
                  <path
                    fill="#34A853"
                    d="M3.4 7.3l3.2 2.3C7.5 7.4 9.6 5.9 12 5.9c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.3 12 2.3c-3.8 0-7.1 2.2-8.6 5z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M12 21.7c2.5 0 4.7-.8 6.3-2.3l-2.9-2.4c-.8.6-1.9 1-3.4 1-2.6 0-4.9-1.8-5.7-4.2l-3.2 2.5c1.5 3.2 4.8 5.4 8.9 5.4z"
                  />
                  <path
                    fill="#4285F4"
                    d="M21.5 13.2H12v-3h9.4c.1.5.2 1 .2 1.8 0 .4 0 .8-.1 1.2z"
                  />
                </svg>
                <span>{isSigningIn ? 'Signing in...' : 'Continue with Google'}</span>
              </button>

              <p className="text-xs text-slate-500 leading-relaxed">
                By signing in, a private profile is created with your name, email, and unique user
                ID so only you and the people you invite can access your agreements.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
