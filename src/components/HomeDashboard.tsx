import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Keyboard,
  Mic,
  MicOff,
  RotateCcw,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import React from 'react';
import type { UseSpeechRecognitionReturn } from '../hooks/useSpeechRecognition';
import type { AgreementRecord, LanguageCode, UserProfile } from '../types/agreement';
import { EXAMPLE_PHRASES, LANGUAGE_OPTIONS, UI_COPY } from '../utils/i18n';
import { formatCurrencyINR, formatFriendlyDate, formatStatusLabel } from '../utils/storage';

export type DashboardFilterShortcut = 'all' | 'awaiting' | 'confirmed' | 'shared';

interface HomeDashboardProps {
  userProfile: UserProfile | null;
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  speech: UseSpeechRecognitionReturn;
  manualText: string;
  onManualTextChange: (text: string) => void;
  showTextInputPanel: boolean;
  onToggleTextInputPanel: (open: boolean) => void;
  onExtractAndReview: (text: string) => void;
  onOpenBlankForm: () => void;
  agreements: AgreementRecord[];
  isLoadingAgreements: boolean;
  onOpenAgreements: (filter?: DashboardFilterShortcut) => void;
  onOpenVoiceSearch: () => void;
  onSelectAgreement: (record: AgreementRecord) => void;
  onOpenProfile: () => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  userProfile,
  language,
  onChangeLanguage,
  speech,
  manualText,
  onManualTextChange,
  showTextInputPanel,
  onToggleTextInputPanel,
  onExtractAndReview,
  onOpenBlankForm,
  agreements,
  isLoadingAgreements,
  onOpenAgreements,
  onOpenVoiceSearch,
  onSelectAgreement,
  onOpenProfile,
}) => {
  const copy = UI_COPY[language];
  const examples = EXAMPLE_PHRASES[language];

  const totalCount = agreements.length;
  const awaitingCount = agreements.filter((a) => a.status !== 'confirmed').length;
  const confirmedCount = agreements.filter((a) => a.status === 'confirmed').length;
  const sharedWithMeCount = agreements.filter(
    (a) => userProfile && a.createdBy !== userProfile.uid
  ).length;

  const recentAgreements = agreements.slice(0, 4);

  const activeText = speech.isListening
    ? [speech.transcript, speech.interimTranscript].filter(Boolean).join(' ')
    : manualText;

  const handleMicPress = () => {
    if (speech.isListening) {
      speech.stopListening();
      return;
    }
    onToggleTextInputPanel(true);
    speech.startListening({
      onComplete: (finalText) => {
        onManualTextChange(finalText);
      },
    });
  };

  const handleUseExample = (phraseText: string) => {
    speech.clearError();
    onManualTextChange(phraseText);
    onToggleTextInputPanel(true);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12">
      {/* Top Greeting & Language Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold text-blue-800 tracking-tight">{copy.tagline}</span>
            {userProfile && (
              <>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="text-xs font-medium text-slate-600 hover:text-slate-950 underline underline-offset-2 cursor-pointer"
                >
                  Signed in as {userProfile.name}
                </button>
              </>
            )}
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight text-balance">
            {copy.greeting}
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-slate-600 max-w-2xl">
            {copy.greetingSub}
          </p>
        </div>

        {/* Language Selector (Hindi / Bengali / English) */}
        <div className="shrink-0">
          <div
            role="group"
            aria-label="Select speech and display language"
            className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200"
          >
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = language === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => onChangeLanguage(opt.code)}
                  className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-white/70'
                  }`}
                >
                  {opt.nativeLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Responsive Two-Column Workspace on Desktop, Single-Column on Mobile */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Voice & Text Capture Studio */}
        <section
          aria-label="Voice agreement capture"
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-7"
        >
          {/* Microphone Focal Anchor */}
          <div className="flex flex-col items-center text-center py-3 sm:py-5">
            <div className="relative flex items-center justify-center">
              {speech.isListening && (
                <>
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-blue-600/25 animate-mic-ripple"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-blue-600/20 animate-mic-ripple-delay"
                  />
                </>
              )}
              <button
                type="button"
                onClick={handleMicPress}
                aria-label={speech.isListening ? copy.stopListeningBtn : copy.speakBtn}
                className={`relative z-10 w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center transition-transform active:scale-95 cursor-pointer shadow-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 ${
                  speech.isListening
                    ? 'bg-red-600 hover:bg-red-700 text-white shadow-red-600/25'
                    : 'bg-gradient-to-br from-slate-900 via-blue-950 to-blue-800 hover:from-blue-950 hover:to-blue-700 text-white shadow-blue-950/20'
                }`}
              >
                {speech.isListening ? (
                  <MicOff className="w-10 h-10" aria-hidden="true" />
                ) : (
                  <Mic className="w-10 h-10" aria-hidden="true" />
                )}
              </button>
            </div>

            <h2 className="mt-5 font-display text-lg sm:text-xl font-bold text-slate-950">
              {speech.isListening ? copy.listeningLabel : copy.speakBtn}
            </h2>

            <p className="mt-1 text-xs sm:text-sm text-slate-500">
              {speech.isSupported
                ? `Active voice language: ${
                    LANGUAGE_OPTIONS.find((l) => l.code === language)?.label
                  }`
                : 'Speech recognition unavailable in this browser — text entry is ready below.'}
            </p>

            {/* Secondary Text Entry & Blank Form Triggers */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onToggleTextInputPanel(!showTextInputPanel)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Keyboard className="w-4 h-4 text-blue-800 shrink-0" aria-hidden="true" />
                <span>{copy.typeInsteadBtn}</span>
              </button>

              <button
                type="button"
                onClick={onOpenBlankForm}
                className="min-h-[44px] px-4 py-2 rounded-xl text-blue-800 hover:bg-blue-50 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Blank Form
              </button>
            </div>
          </div>

          {/* Speech Error / Browser Fallback Recovery Notice */}
          {speech.errorMessage && (
            <div
              role="alert"
              className="mt-4 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-sm flex items-start gap-3"
            >
              <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex-1 min-w-0">
                <p className="font-semibold">Voice input needs attention</p>
                <p className="mt-0.5 text-amber-900">{speech.errorMessage}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      speech.clearError();
                      onToggleTextInputPanel(true);
                    }}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-950 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                  >
                    Type details instead
                  </button>
                  <button
                    type="button"
                    onClick={handleMicPress}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-amber-800 text-white text-xs font-semibold hover:bg-amber-900 cursor-pointer"
                  >
                    Try microphone again
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Transcript Editor & Extraction Trigger */}
          {(showTextInputPanel || activeText.length > 0 || !speech.isSupported) && (
            <div className="mt-5 pt-5 border-t border-slate-200">
              <div className="flex items-center justify-between gap-2 mb-2">
                <label
                  htmlFor="agreement-transcript-input"
                  className="text-sm font-semibold text-slate-900"
                >
                  Recognized Speech or Typed Agreement
                </label>
                {manualText && !speech.isListening && (
                  <button
                    type="button"
                    onClick={() => {
                      onManualTextChange('');
                      speech.setTranscript('');
                    }}
                    className="min-h-[36px] px-2.5 text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Clear
                  </button>
                )}
              </div>

              <textarea
                id="agreement-transcript-input"
                rows={3}
                value={activeText}
                onChange={(e) => {
                  if (!speech.isListening) {
                    onManualTextChange(e.target.value);
                  }
                }}
                readOnly={speech.isListening}
                placeholder='e.g. "Kal plumber ko bhejna, bathroom repair ke 500 rupaye, parts extra. Subah 10 baje aana hai."'
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 px-3.5 py-3 text-sm sm:text-base text-slate-900 placeholder:text-slate-400 outline-none transition-colors"
              />

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  Edit any word before extracting fields and inviting the second party.
                </p>
                <button
                  type="button"
                  disabled={!activeText.trim() || speech.isListening}
                  onClick={() => onExtractAndReview(activeText)}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-800 hover:bg-blue-900 disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>Extract &amp; Review</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* One-Tap Example Phrases for Quick Testing */}
          <div className="mt-6 pt-5 border-t border-slate-100">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-2.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
              <span>Quick example phrases (tap to fill &amp; test):</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {examples.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => handleUseExample(ex.text)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-xs font-medium text-slate-800 transition-colors text-left cursor-pointer"
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right Column: Live Cloud Dashboard Metrics & Recently Updated Agreements */}
        <aside className="lg:col-span-5 flex flex-col gap-5">
          {/* 4 Live Firestore Dashboard Metric Cards */}
          <div className="grid grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => onOpenAgreements('all')}
              className="text-left bg-white border border-slate-200 hover:border-blue-400 rounded-2xl p-4 transition-colors cursor-pointer min-h-[96px]"
            >
              <p className="text-xs font-medium text-slate-600">Total Agreements</p>
              <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-slate-950 tabular-nums">
                {isLoadingAgreements ? '—' : totalCount}
              </p>
              <p className="mt-1 text-xs font-medium text-blue-800">View all →</p>
            </button>

            <button
              type="button"
              onClick={() => onOpenAgreements('awaiting')}
              className="text-left bg-white border border-slate-200 hover:border-amber-400 rounded-2xl p-4 transition-colors cursor-pointer min-h-[96px]"
            >
              <p className="text-xs font-medium text-slate-600">Awaiting Confirmation</p>
              <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-amber-700 tabular-nums">
                {isLoadingAgreements ? '—' : awaitingCount}
              </p>
              <p className="mt-1 text-xs font-medium text-amber-800">Needs review →</p>
            </button>

            <button
              type="button"
              onClick={() => onOpenAgreements('confirmed')}
              className="text-left bg-white border border-slate-200 hover:border-emerald-400 rounded-2xl p-4 transition-colors cursor-pointer min-h-[96px]"
            >
              <p className="text-xs font-medium text-slate-600">Fully Confirmed</p>
              <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-emerald-700 tabular-nums">
                {isLoadingAgreements ? '—' : confirmedCount}
              </p>
              <p className="mt-1 text-xs font-medium text-emerald-800">Both agreed →</p>
            </button>

            <button
              type="button"
              onClick={() => onOpenAgreements('shared')}
              className="text-left bg-white border border-slate-200 hover:border-blue-400 rounded-2xl p-4 transition-colors cursor-pointer min-h-[96px]"
            >
              <p className="text-xs font-medium text-slate-600">Shared With Me</p>
              <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-blue-900 tabular-nums">
                {isLoadingAgreements ? '—' : sharedWithMeCount}
              </p>
              <p className="mt-1 text-xs font-medium text-blue-800 inline-flex items-center gap-1">
                <Users className="w-3 h-3" aria-hidden="true" />
                <span>Invited deals →</span>
              </p>
            </button>
          </div>

          {/* Search Agreements Action Card */}
          <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold">Need to check an old rate?</h2>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-300">
                Ask by voice or search your synced agreements anytime.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenVoiceSearch}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-blue-50 text-slate-950 text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="w-4 h-4 text-blue-800 shrink-0" aria-hidden="true" />
              <span>{copy.searchAgreementsBtn}</span>
            </button>
          </div>

          {/* Recently Updated Agreements */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="font-display text-base font-bold text-slate-950">
                Recently Updated Agreements
              </h2>
              {agreements.length > 4 && (
                <button
                  type="button"
                  onClick={() => onOpenAgreements('all')}
                  className="text-xs font-semibold text-blue-800 hover:underline cursor-pointer"
                >
                  See all
                </button>
              )}
            </div>

            {isLoadingAgreements ? (
              <div className="space-y-3 py-2">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-16 rounded-xl bg-slate-100 animate-pulse"
                    aria-hidden="true"
                  />
                ))}
              </div>
            ) : recentAgreements.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm font-medium text-slate-700">No cloud agreements yet.</p>
                <p className="mt-1 text-xs text-slate-500">
                  Tap &ldquo;Speak your agreement&rdquo; or pick an example phrase to create your
                  first shared record.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentAgreements.map((item) => {
                  const isSharedWithMe = userProfile && item.createdBy !== userProfile.uid;
                  return (
                    <button
                      key={item.docId}
                      type="button"
                      onClick={() => onSelectAgreement(item)}
                      className="w-full py-3.5 text-left hover:bg-slate-50 -mx-2 px-2 rounded-xl transition-colors flex items-start justify-between gap-3 cursor-pointer min-h-[60px]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono tabular-nums">{item.agreementId}</span>
                          <span aria-hidden="true">·</span>
                          <span>v{item.version}</span>
                          {isSharedWithMe && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-blue-800">Shared with you</span>
                            </>
                          )}
                        </div>
                        <p className="mt-0.5 text-sm font-semibold text-slate-950 truncate">
                          {item.title || item.serviceDescription || 'Service Agreement'}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600 truncate">
                          {[
                            item.appointmentDate
                              ? formatFriendlyDate(item.appointmentDate)
                              : 'Date not set',
                            item.appointmentTime,
                            item.additionalCharges,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-bold text-slate-950 tabular-nums">
                          {item.agreedPrice !== null ? formatCurrencyINR(item.agreedPrice) : '—'}
                        </p>
                        <p
                          className={`mt-1 inline-flex items-center gap-1 text-xs font-semibold ${
                            item.status === 'confirmed'
                              ? 'text-emerald-700'
                              : item.status === 'changes_requested'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {item.status === 'confirmed' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          ) : item.status === 'changes_requested' ? (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span className="max-w-[130px] truncate">
                            {item.status === 'confirmed'
                              ? 'Confirmed'
                              : item.status === 'changes_requested'
                              ? 'Changes requested'
                              : 'Awaiting confirm'}
                          </span>
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
