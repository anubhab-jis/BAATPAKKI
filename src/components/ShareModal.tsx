import { Check, Copy, Link2, RefreshCw, Share2, ShieldCheck, X } from 'lucide-react';
import React, { useState } from 'react';
import { formatFriendlyFirestoreError } from '../firebase';
import type { AgreementRecord } from '../types/agreement';
import { buildInviteUrl, buildShareSummary } from '../utils/storage';

interface ShareModalProps {
  agreement: AgreementRecord | null;
  currentUserUid?: string;
  onRotateInviteLink?: (agreement: AgreementRecord) => Promise<void>;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  agreement,
  currentUserUid,
  onRotateInviteLink,
  onClose,
  onNotify,
}) => {
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);

  if (!agreement) return null;

  const summaryText = buildShareSummary(agreement);
  const inviteUrl = buildInviteUrl(agreement);
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const isCreator = Boolean(currentUserUid && agreement.createdBy === currentUserUid);
  const canRotate =
    isCreator &&
    agreement.status !== 'confirmed' &&
    agreement.participantUids.length < 2 &&
    Boolean(onRotateInviteLink);

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopiedSummary(true);
      onNotify('Agreement summary & invite link copied.');
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      onNotify('Could not copy automatically. Please select and copy the text.');
    }
  };

  const handleCopyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      onNotify('Secure invitation link copied.');
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      onNotify('Could not copy invite link.');
    }
  };

  const handleRotate = async () => {
    if (!onRotateInviteLink || rotating) return;
    setRotating(true);
    setRotateError(null);
    try {
      await onRotateInviteLink(agreement);
    } catch (err) {
      setRotateError(formatFriendlyFirestoreError(err));
    } finally {
      setRotating(false);
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) {
      await handleCopySummary();
      return;
    }
    try {
      await navigator.share({
        title: `BAATPAKKI: ${agreement.title || agreement.agreementId}`,
        text: summaryText,
        url: inviteUrl,
      });
      onNotify('Share sheet opened.');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      await handleCopySummary();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="share-modal-title" className="font-display text-lg font-bold text-slate-950">
              Share &amp; Invite Second Party
            </h2>
            <p className="text-xs font-mono text-slate-500">{agreement.agreementId}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Secure Invitation Link Box */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-blue-800" aria-hidden="true" />
                Secure Invitation Link (7-day expiry)
              </span>
              <button
                type="button"
                onClick={handleCopyInviteLink}
                className="text-xs font-semibold text-blue-800 hover:underline cursor-pointer"
              >
                {copiedLink ? 'Copied link!' : 'Copy link only'}
              </button>
            </div>
            <p className="font-mono text-[11px] text-slate-600 break-all bg-white border border-slate-200 rounded-lg px-2.5 py-2">
              {inviteUrl}
            </p>
            {canRotate && (
              <div className="pt-1 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  Shared to the wrong person? Revoke &amp; issue a new link.
                </span>
                <button
                  type="button"
                  disabled={rotating}
                  onClick={handleRotate}
                  className="text-xs font-semibold text-amber-800 hover:text-amber-950 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${rotating ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{rotating ? 'Revoking...' : 'Revoke & New Link'}</span>
                </button>
              </div>
            )}
            {agreement.participantUids.length >= 2 && (
              <p className="text-[11px] font-medium text-emerald-800">
                Both parties are connected — new invite claims are locked automatically.
              </p>
            )}
            {rotateError && (
              <p className="text-xs text-red-700 font-medium">{rotateError}</p>
            )}
          </div>

          <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-4 max-h-52 overflow-y-auto leading-relaxed">
            {summaryText}
          </pre>

          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              Only the intended second party can claim this link after signing in with a verified
              Google account. Links expire after 7 days and stop accepting new joins once claimed.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            {canNativeShare && (
              <button
                type="button"
                onClick={handleNativeShare}
                className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-blue-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
                <span>Share (WhatsApp / Apps)</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCopySummary}
              className={`flex-1 min-h-[48px] px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer border ${
                canNativeShare
                  ? 'border-slate-300 bg-white hover:bg-slate-50 text-slate-900'
                  : 'border-slate-900 bg-slate-900 hover:bg-blue-900 text-white'
              }`}
            >
              {copiedSummary ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  <span>Copied Summary</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  <span>Copy Full Summary</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
