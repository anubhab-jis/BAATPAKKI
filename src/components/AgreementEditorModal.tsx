import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Edit3,
  Mail,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import type { UseSpeechSynthesisReturn } from '../hooks/useSpeechSynthesis';
import type {
  AgreementDraft,
  AgreementStatus,
  ExtractionWarning,
  LanguageCode,
} from '../types/agreement';
import { LANGUAGE_OPTIONS, UI_COPY } from '../utils/i18n';
import { parseAgreementText } from '../utils/parser';
import { isValidEmail } from '../utils/security';
import {
  buildAgreementReadbackText,
  formatCurrencyINR,
  formatFriendlyDate,
  getLocalISODate,
} from '../utils/storage';

interface AgreementEditorModalProps {
  isOpen: boolean;
  initialDraft: AgreementDraft;
  initialWarnings: ExtractionWarning[];
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  tts: UseSpeechSynthesisReturn;
  isEditingExisting: boolean;
  editingStatus?: AgreementStatus;
  isSubmitting: boolean;
  submitError: string | null;
  currentUserEmail: string;
  onSave: (draft: AgreementDraft) => Promise<void> | void;
  onCancel: () => void;
}

export const AgreementEditorModal: React.FC<AgreementEditorModalProps> = ({
  isOpen,
  initialDraft,
  initialWarnings,
  language,
  onChangeLanguage,
  tts,
  isEditingExisting,
  editingStatus,
  isSubmitting,
  submitError,
  currentUserEmail,
  onSave,
  onCancel,
}) => {
  const [draft, setDraft] = useState<AgreementDraft>(initialDraft);
  const [warnings, setWarnings] = useState<ExtractionWarning[]>(initialWarnings);
  const [mode, setMode] = useState<'edit' | 'preview' | 'confirming'>(
    isEditingExisting ? 'edit' : 'preview'
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [creatorConfirmedOnSave, setCreatorConfirmedOnSave] = useState(true);

  const priceSpeech = useSpeechRecognition(language);
  const formContainerRef = useRef<HTMLDivElement | null>(null);
  const copy = UI_COPY[language];

  useEffect(() => {
    if (isOpen) {
      setDraft(initialDraft);
      setWarnings(initialWarnings);
      setValidationError(null);
      setCreatorConfirmedOnSave(true);
      setMode(isEditingExisting || initialWarnings.length > 0 ? 'edit' : 'preview');
    } else {
      tts.stop();
    }
  }, [initialDraft, initialWarnings, isEditingExisting, isOpen]);

  if (!isOpen) return null;

  const updateField = <K extends keyof AgreementDraft>(key: K, value: AgreementDraft[K]) => {
    setDraft((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'providerName' || key === 'serviceDescription') {
        const autoTitle = [next.providerName, next.serviceDescription].filter(Boolean).join(' – ');
        if (
          !prev.title ||
          prev.title === [prev.providerName, prev.serviceDescription].filter(Boolean).join(' – ')
        ) {
          next.title = autoTitle;
        }
      }
      return next;
    });
    setValidationError(null);
  };

  const handleSpeakPriceOnly = () => {
    if (priceSpeech.isListening) {
      priceSpeech.stopListening();
      return;
    }
    priceSpeech.startListening({
      onComplete: (spoken) => {
        const reParsed = parseAgreementText(`${spoken} rupaye`, language);
        if (reParsed.draft.agreedPrice !== null) {
          updateField('agreedPrice', reParsed.draft.agreedPrice);
          setWarnings((prev) => prev.filter((w) => w.field !== 'price'));
        } else {
          const digits = spoken.replace(/[^\d]/g, '');
          if (digits && Number(digits) > 0) {
            updateField('agreedPrice', Number(digits));
            setWarnings((prev) => prev.filter((w) => w.field !== 'price'));
          } else {
            setValidationError(copy.missingPricePrompt);
          }
        }
      },
    });
  };

  const validateBeforeConfirm = (): boolean => {
    if (!draft.serviceDescription.trim() && !draft.title.trim()) {
      setValidationError(copy.missingServicePrompt);
      setMode('edit');
      return false;
    }
    if (draft.agreedPrice !== null && (Number.isNaN(draft.agreedPrice) || draft.agreedPrice < 0)) {
      setValidationError(copy.missingPricePrompt);
      setMode('edit');
      return false;
    }
    const counterpartyEmail = (
      draft.creatorRole === 'customer' ? draft.providerEmail : draft.customerEmail
    )
      .trim()
      .toLowerCase();
    if (!isEditingExisting && counterpartyEmail && !isValidEmail(counterpartyEmail)) {
      setValidationError('Please enter a valid email address for the second party, or leave it blank to use a share link.');
      setMode('edit');
      return false;
    }
    if (!isEditingExisting && counterpartyEmail && counterpartyEmail === currentUserEmail.toLowerCase()) {
      setValidationError('Second party email cannot be the same as your own signed-in email.');
      setMode('edit');
      return false;
    }
    return true;
  };

  const handleProceedToConfirm = () => {
    if (!validateBeforeConfirm()) return;
    setValidationError(null);
    setMode('confirming');

    const readback = buildAgreementReadbackText(draft, language, copy.confirmationQuestion);
    tts.speak(readback, language);
  };

  const handleFinalSave = () => {
    if (isSubmitting) return;
    tts.stop();
    const cleanTitle =
      draft.title.trim() ||
      [draft.providerName.trim(), draft.serviceDescription.trim()].filter(Boolean).join(' – ') ||
      'Service Agreement';

    onSave({
      ...draft,
      title: cleanTitle,
      language,
      creatorConfirmedOnSave,
    });
  };

  const handleCancelAll = () => {
    tts.stop();
    if (priceSpeech.isListening) priceSpeech.stopListening();
    onCancel();
  };

  const readbackText = buildAgreementReadbackText(draft, language, copy.confirmationQuestion);
  const invitedEmailFieldKey = draft.creatorRole === 'customer' ? 'providerEmail' : 'customerEmail';
  const invitedEmailValue =
    draft.creatorRole === 'customer' ? draft.providerEmail : draft.customerEmail;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="agreement-editor-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
    >
      <div className="w-full sm:max-w-3xl bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2
              id="agreement-editor-title"
              className="font-display text-lg sm:text-xl font-bold text-slate-950 truncate"
            >
              {isEditingExisting ? 'Update Agreement Details' : 'Review & Save to Cloud'}
            </h2>
            <p className="text-xs text-slate-500">
              {draft.agreementId
                ? `${draft.agreementId} · Updating resets confirmations so both parties re-verify`
                : 'Verify details aloud before saving to Firestore'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCancelAll}
            disabled={isSubmitting}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div ref={formContainerRef} className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Edit Reset Notice when editing an existing agreement */}
          {isEditingExisting && (
            <div
              className={`p-3.5 rounded-xl border text-xs sm:text-sm ${
                editingStatus === 'confirmed'
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : 'bg-blue-50 border-blue-200 text-blue-950'
              }`}
            >
              {editingStatus === 'confirmed'
                ? 'This agreement is currently confirmed by both parties. Saving changes unlocks a new version and resets both confirmations so both parties must review and confirm again.'
                : 'Saving changes creates a new version of this agreement and resets both customer and provider confirmations so both parties review the updated terms.'}
            </div>
          )}

          {/* Missing / Unclear Info Warnings */}
          {warnings.length > 0 && mode !== 'confirming' && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-2"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-sm">
                  <p className="font-semibold">Some details need your check</p>
                  <ul className="mt-1 space-y-1 text-amber-900 list-disc list-inside">
                    {warnings.map((w, idx) => (
                      <li key={`${w.field}-${idx}`}>{w.message}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-amber-900">Switch voice language:</span>
                {LANGUAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => onChangeLanguage(opt.code)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      language === opt.code
                        ? 'bg-amber-900 text-white'
                        : 'bg-white border border-amber-300 text-amber-950 hover:bg-amber-100'
                    }`}
                  >
                    {opt.nativeLabel}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(validationError || submitError) && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm font-medium"
            >
              {validationError || submitError}
            </div>
          )}

          {/* Spoken Readback Confirmation View */}
          {mode === 'confirming' && (
            <div className="space-y-4">
              <div className="p-5 rounded-2xl bg-slate-900 text-white space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-200">
                    Spoken Verification
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (tts.isSpeaking) {
                        tts.stop();
                      } else {
                        tts.speak(readbackText, language);
                      }
                    }}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {tts.isSpeaking ? (
                      <>
                        <VolumeX className="w-4 h-4" aria-hidden="true" />
                        <span>Stop audio</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                        <span>Replay aloud</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="font-display text-lg sm:text-xl font-bold text-white">
                  &ldquo;{copy.confirmationQuestion}&rdquo;
                </p>
                <p className="text-sm text-slate-200 leading-relaxed">{readbackText}</p>
              </div>

              {!isEditingExisting && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Your creator confirmation (Second party will still confirm independently):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setCreatorConfirmedOnSave(true)}
                      className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                        creatorConfirmedOnSave
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      Save &amp; Confirm My Side
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreatorConfirmedOnSave(false)}
                      className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                        !creatorConfirmedOnSave
                          ? 'bg-amber-700 text-white border-amber-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      Save as Draft Pending Both
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Agreement Preview Card */}
          {(mode === 'preview' || mode === 'confirming') && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    {draft.agreementId ? draft.agreementId : 'Preview · Cloud ID assigned on save'}
                  </p>
                  <h3 className="mt-1 font-display text-lg font-bold text-slate-950">
                    {draft.title ||
                      [draft.providerName, draft.serviceDescription].filter(Boolean).join(' – ') ||
                      'Untitled Service Agreement'}
                  </h3>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Agreed Price</p>
                  <p className="font-mono text-2xl font-bold text-slate-950 tabular-nums">
                    {draft.agreedPrice !== null ? formatCurrencyINR(draft.agreedPrice) : 'Not set'}
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Service Provider</dt>
                  <dd className="font-semibold text-slate-900">
                    {draft.providerName || 'Not specified'}
                    {draft.providerEmail ? ` (${draft.providerEmail})` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Customer Name</dt>
                  <dd className="font-semibold text-slate-900">
                    {draft.customerName || 'Not specified'}
                    {draft.customerEmail ? ` (${draft.customerEmail})` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Service Description</dt>
                  <dd className="font-semibold text-slate-900">
                    {draft.serviceDescription || 'Not specified'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Additional Charges</dt>
                  <dd className="font-semibold text-slate-900">
                    {draft.additionalCharges || 'None mentioned'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Appointment Date</dt>
                  <dd className="font-semibold text-slate-900">
                    {draft.appointmentDate ? formatFriendlyDate(draft.appointmentDate) : 'Not set'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Appointment Time</dt>
                  <dd className="font-semibold text-slate-900">
                    {draft.appointmentTime || 'Not set'}
                  </dd>
                </div>
                {draft.conditions && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-slate-500">Special Conditions</dt>
                    <dd className="font-medium text-slate-900">{draft.conditions}</dd>
                  </div>
                )}
                {draft.notes && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-slate-500">Notes</dt>
                    <dd className="text-slate-700">{draft.notes}</dd>
                  </div>
                )}
              </dl>
            </div>
          )}

          {/* Editable Form */}
          {mode === 'edit' && (
            <div className="space-y-4">
              {draft.originalTranscript && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">Captured words: </span>
                  &ldquo;{draft.originalTranscript}&rdquo;
                </div>
              )}

              {!isEditingExisting && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs font-semibold text-slate-700 mb-2">
                    Your role in this agreement:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => updateField('creatorRole', 'customer')}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer ${
                        draft.creatorRole === 'customer'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      I am the Customer
                    </button>
                    <button
                      type="button"
                      onClick={() => updateField('creatorRole', 'provider')}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer ${
                        draft.creatorRole === 'provider'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      I am the Service Provider
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="field-title" className="block text-xs font-semibold text-slate-700 mb-1">
                    Agreement Title
                  </label>
                  <input
                    id="field-title"
                    type="text"
                    maxLength={160}
                    value={draft.title}
                    onChange={(e) => updateField('title', e.target.value)}
                    placeholder="e.g. Plumber – Bathroom repair"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 text-sm text-slate-900 outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="field-provider" className="block text-xs font-semibold text-slate-700 mb-1">
                    Service Provider Name / Role
                  </label>
                  <input
                    id="field-provider"
                    type="text"
                    maxLength={120}
                    value={draft.providerName}
                    onChange={(e) => updateField('providerName', e.target.value)}
                    placeholder="e.g. Plumber or Rahul (Electrician)"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 text-sm text-slate-900 outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="field-customer" className="block text-xs font-semibold text-slate-700 mb-1">
                    Customer Name
                  </label>
                  <input
                    id="field-customer"
                    type="text"
                    maxLength={120}
                    value={draft.customerName}
                    onChange={(e) => updateField('customerName', e.target.value)}
                    placeholder="Customer full name"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 text-sm text-slate-900 outline-none"
                  />
                </div>

                {!isEditingExisting && (
                  <div className="sm:col-span-2">
                    <label htmlFor="field-invite-email" className="block text-xs font-semibold text-slate-700 mb-1">
                      Invite {draft.creatorRole === 'customer' ? 'Service Provider' : 'Customer'} by
                      Google Email (Optional — or share link after saving)
                    </label>
                    <div className="relative">
                      <Mail
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="field-invite-email"
                        type="email"
                        maxLength={254}
                        value={invitedEmailValue}
                        onChange={(e) => updateField(invitedEmailFieldKey, e.target.value)}
                        placeholder="e.g. rahul.plumber@gmail.com"
                        className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-300 focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 text-sm text-slate-900 outline-none"
                      />
                    </div>
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label htmlFor="field-service" className="block text-xs font-semibold text-slate-700 mb-1">
                    Service Description
                  </label>
                  <input
                    id="field-service"
                    type="text"
                    maxLength={500}
                    value={draft.serviceDescription}
                    onChange={(e) => {
                      updateField('serviceDescription', e.target.value);
                      setWarnings((prev) => prev.filter((w) => w.field !== 'service'));
                    }}
                    placeholder="e.g. Bathroom tap repair, 2 fan installation"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 text-sm text-slate-900 outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="field-price" className="block text-xs font-semibold text-slate-700 mb-1">
                    Agreed Price (₹)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="field-price"
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={draft.agreedPrice === null ? '' : draft.agreedPrice}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateField('agreedPrice', val === '' ? null : Number(val));
                        setWarnings((prev) => prev.filter((w) => w.field !== 'price'));
                      }}
                      placeholder="e.g. 500"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 text-sm font-mono tabular-nums text-slate-900 outline-none"
                    />
                    {priceSpeech.isSupported && (
                      <button
                        type="button"
                        onClick={handleSpeakPriceOnly}
                        title="Repeat price by voice"
                        aria-label="Speak price"
                        className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                          priceSpeech.isListening
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-slate-50 hover:bg-blue-50 text-blue-800 border-slate-300'
                        }`}
                      >
                        {priceSpeech.isListening ? (
                          <MicOff className="w-4 h-4" />
                        ) : (
                          <Mic className="w-4 h-4" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="field-extra" className="block text-xs font-semibold text-slate-700 mb-1">
                    Additional Charges
                  </label>
                  <input
                    id="field-extra"
                    type="text"
                    maxLength={300}
                    value={draft.additionalCharges}
                    onChange={(e) => updateField('additionalCharges', e.target.value)}
                    placeholder="e.g. Parts extra, Material included"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 text-sm text-slate-900 outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="field-date" className="text-xs font-semibold text-slate-700">
                      Appointment Date
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          updateField('appointmentDate', getLocalISODate(0));
                          setWarnings((prev) => prev.filter((w) => w.field !== 'date'));
                        }}
                        className="text-[11px] font-semibold text-blue-800 hover:underline cursor-pointer"
                      >
                        Today
                      </button>
                      <span className="text-slate-300">·</span>
                      <button
                        type="button"
                        onClick={() => {
                          updateField('appointmentDate', getLocalISODate(1));
                          setWarnings((prev) => prev.filter((w) => w.field !== 'date'));
                        }}
                        className="text-[11px] font-semibold text-blue-800 hover:underline cursor-pointer"
                      >
                        Tomorrow
                      </button>
                    </div>
                  </div>
                  <input
                    id="field-date"
                    type="date"
                    value={draft.appointmentDate}
                    onChange={(e) => {
                      updateField('appointmentDate', e.target.value);
                      setWarnings((prev) => prev.filter((w) => w.field !== 'date'));
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 text-sm text-slate-900 outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="field-time" className="block text-xs font-semibold text-slate-700 mb-1">
                    Appointment Time
                  </label>
                  <input
                    id="field-time"
                    type="text"
                    maxLength={40}
                    value={draft.appointmentTime}
                    onChange={(e) => updateField('appointmentTime', e.target.value)}
                    placeholder="e.g. 10:00 AM"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 text-sm text-slate-900 outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="field-conditions" className="block text-xs font-semibold text-slate-700 mb-1">
                    Special Conditions
                  </label>
                  <input
                    id="field-conditions"
                    type="text"
                    maxLength={500}
                    value={draft.conditions}
                    onChange={(e) => updateField('conditions', e.target.value)}
                    placeholder="e.g. Payment via UPI after testing, 30-day warranty"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 text-sm text-slate-900 outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="field-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                    Notes
                  </label>
                  <textarea
                    id="field-notes"
                    rows={2}
                    maxLength={1000}
                    value={draft.notes}
                    onChange={(e) => updateField('notes', e.target.value)}
                    placeholder="Any extra reminder or landmark"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 text-sm text-slate-900 outline-none"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer Action Buttons */}
        <div className="px-5 py-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleCancelAll}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            Cancel
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            {mode === 'edit' && (
              <>
                <button
                  type="button"
                  onClick={() => setMode('preview')}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-900 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Calendar className="w-4 h-4 text-slate-600" aria-hidden="true" />
                  <span>Preview Card</span>
                </button>
                <button
                  type="button"
                  onClick={handleProceedToConfirm}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Confirm and save</span>
                </button>
              </>
            )}

            {mode === 'preview' && (
              <>
                <button
                  type="button"
                  onClick={() => setMode('edit')}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Edit3 className="w-4 h-4 text-blue-800" aria-hidden="true" />
                  <span>Edit agreement</span>
                </button>
                <button
                  type="button"
                  onClick={handleProceedToConfirm}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Confirm and save</span>
                </button>
              </>
            )}

            {mode === 'confirming' && (
              <>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    tts.stop();
                    setMode('edit');
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <Edit3 className="w-4 h-4 text-blue-800" aria-hidden="true" />
                  <span>Edit agreement</span>
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleFinalSave}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-sm disabled:cursor-not-allowed"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>{isSubmitting ? 'Saving...' : 'Yes, Save Agreement'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
