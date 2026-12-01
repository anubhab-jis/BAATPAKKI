import { AlertCircle, CheckCircle2, ShieldCheck, X } from 'lucide-react';
import React from 'react';
import type { AgreementInvitePreview } from '../types/agreement';
import { formatCurrencyINR, formatFriendlyDate } from '../utils/storage';

interface InviteClaimModalProps {
  invite: AgreementInvitePreview | null;
  isLoading: boolean;
  isClaiming: boolean;
  error: string | null;
  onAccept: () => void;
  onDismiss: () => void;
}

export const InviteClaimModal: React.FC<InviteClaimModalProps> = ({
  invite,
  isLoading,
  isClaiming,
  error,
  onAccept,
  onDismiss,
}) => {
  if (!invite && !isLoading && !error) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-claim-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 id="invite-claim-title" className="font-display text-lg font-bold text-slate-950">
            Agreement Invitation
          </h2>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss invitation"
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {isLoading ? (
            <div className="py-8 text-center text-sm text-slate-600">
              Verifying secure invitation link...
            </div>
          ) : error ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
                <p>{error}</p>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold cursor-pointer"
              >
                Continue to Dashboard
              </button>
            </div>
          ) : (
            invite && (
              <>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <p className="text-xs font-mono text-slate-500">{invite.agreementId}</p>
                  <p className="font-display text-lg font-bold text-slate-950">{invite.title}</p>
                  <p className="text-sm text-slate-700">
                    Invited by <span className="font-semibold">{invite.creatorName}</span> as{' '}
                    <span className="font-semibold capitalize">{invite.invitedRole}</span>
                  </p>
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-sm">
                    <span className="text-slate-600">
                      {invite.appointmentDate
                        ? formatFriendlyDate(invite.appointmentDate)
                        : 'Date flexible'}
                    </span>
                    <span className="font-mono font-bold text-slate-950 tabular-nums">
                      {formatCurrencyINR(invite.agreedPrice)}
                    </span>
                  </div>
                  {invite.expiresAt && (
                    <p className="text-[11px] text-slate-500">
                      Link valid until{' '}
                      {new Date(invite.expiresAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-950 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-800 shrink-0 mt-0.5" aria-hidden="true" />
                  <p>
                    {invite.restrictedToEmail
                      ? 'This invitation is restricted to a specific email address. Only the invited verified Google account can join and confirm.'
                      : 'Accepting joins your Google account to this agreement so you can review all terms, request changes, or confirm independently.'}
                  </p>
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    disabled={isClaiming}
                    onClick={onDismiss}
                    className="flex-1 min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold cursor-pointer"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={isClaiming}
                    onClick={onAccept}
                    className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>{isClaiming ? 'Joining...' : 'Open & Review'}</span>
                  </button>
                </div>
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
};
