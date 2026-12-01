import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Mic,
  MicOff,
  Search,
  Share2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useState } from 'react';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import type { UseSpeechSynthesisReturn } from '../hooks/useSpeechSynthesis';
import type { AgreementRecord, LanguageCode, VoiceQueryResult } from '../types/agreement';
import { LANGUAGE_OPTIONS, VOICE_SEARCH_EXAMPLES } from '../utils/i18n';
import { queryAgreementsByVoice } from '../utils/parser';
import { formatCurrencyINR, formatFriendlyDate, formatStatusLabel } from '../utils/storage';

interface VoiceRetrievalViewProps {
  agreements: AgreementRecord[];
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  tts: UseSpeechSynthesisReturn;
  onOpenAgreement: (record: AgreementRecord) => void;
  onShareAgreement: (record: AgreementRecord) => void;
}

export const VoiceRetrievalView: React.FC<VoiceRetrievalViewProps> = ({
  agreements,
  language,
  onChangeLanguage,
  tts,
  onOpenAgreement,
  onShareAgreement,
}) => {
  const voiceSearch = useSpeechRecognition(language);
  const [queryText, setQueryText] = useState('');
  const [result, setResult] = useState<VoiceQueryResult | null>(null);

  const examples = VOICE_SEARCH_EXAMPLES[language];

  const runSearch = (text: string) => {
    const res = queryAgreementsByVoice(text, agreements, language);
    setResult(res);
    tts.speak(res.spokenText, language);
  };

  const handleMicPress = () => {
    if (voiceSearch.isListening) {
      voiceSearch.stopListening();
      return;
    }
    tts.stop();
    voiceSearch.startListening({
      onComplete: (finalText) => {
        setQueryText(finalText);
        runSearch(finalText);
      },
    });
  };

  const handleSelectDisambiguated = (record: AgreementRecord) => {
    const pricePart =
      record.agreedPrice !== null
        ? language === 'bn-IN'
          ? `${record.agreedPrice} taka`
          : language === 'hi-IN'
          ? `${record.agreedPrice} rupaye`
          : `${record.agreedPrice} rupees`
        : 'unspecified price';
    const datePart = record.appointmentDate
      ? formatFriendlyDate(record.appointmentDate)
      : 'date not set';

    const specificSpoken = `${record.title || record.serviceDescription}: ${pricePart}${
      record.additionalCharges ? `, ${record.additionalCharges}` : ''
    }. ${datePart}${record.appointmentTime ? ` at ${record.appointmentTime}` : ''}. Status: ${formatStatusLabel(
      record.status
    )}.`;

    setResult((prev) =>
      prev
        ? {
            ...prev,
            answerText: specificSpoken,
            spokenText: specificSpoken,
            needsDisambiguation: false,
            matches: [record],
          }
        : null
    );
    tts.speak(specificSpoken, language);
  };

  const liveDisplayText = voiceSearch.isListening
    ? [voiceSearch.transcript, voiceSearch.interimTranscript].filter(Boolean).join(' ')
    : queryText;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight">
            Voice Agreement Search
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Ask naturally about any saved service, price, date, or pending work.
          </p>
        </div>

        <div
          role="group"
          aria-label="Voice search language"
          className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200 self-start"
        >
          {LANGUAGE_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => onChangeLanguage(opt.code)}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                language === opt.code
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              {opt.nativeLabel}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Ask by Voice or Type */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          <div className="flex flex-col items-center text-center py-2">
            <div className="relative flex items-center justify-center">
              {voiceSearch.isListening && (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-blue-600/25 animate-mic-ripple"
                />
              )}
              <button
                type="button"
                onClick={handleMicPress}
                aria-label={voiceSearch.isListening ? 'Stop voice search' : 'Ask by voice'}
                className={`relative z-10 w-20 h-20 rounded-full flex items-center justify-center transition-transform active:scale-95 cursor-pointer shadow-md ${
                  voiceSearch.isListening
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-900 hover:bg-blue-900 text-white'
                }`}
              >
                {voiceSearch.isListening ? (
                  <MicOff className="w-8 h-8" aria-hidden="true" />
                ) : (
                  <Mic className="w-8 h-8" aria-hidden="true" />
                )}
              </button>
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-900">
              {voiceSearch.isListening ? 'Listening for your question...' : 'Tap mic & ask a question'}
            </p>
          </div>

          {voiceSearch.errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <p>{voiceSearch.errorMessage}</p>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (queryText.trim()) runSearch(queryText);
            }}
            className="space-y-2.5"
          >
            <label htmlFor="voice-search-input" className="block text-xs font-semibold text-slate-700">
              Your question
            </label>
            <div className="flex gap-2">
              <input
                id="voice-search-input"
                type="text"
                value={liveDisplayText}
                onChange={(e) => setQueryText(e.target.value)}
                readOnly={voiceSearch.isListening}
                placeholder='e.g. "Kitne agreements pending hain?"'
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-blue-700 text-sm text-slate-900 outline-none"
              />
              <button
                type="submit"
                disabled={!liveDisplayText.trim() || voiceSearch.isListening}
                aria-label="Search agreements"
                className="min-h-[44px] px-4 rounded-xl bg-blue-800 hover:bg-blue-900 disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed shrink-0"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
                <span>Ask</span>
              </button>
            </div>
          </form>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <p className="text-xs font-semibold text-slate-600">Try asking:</p>
            <div className="flex flex-col gap-1.5">
              {examples.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    voiceSearch.clearError();
                    setQueryText(q);
                    runSearch(q);
                  }}
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-left text-xs font-medium text-slate-800 transition-colors cursor-pointer"
                >
                  &ldquo;{q}&rdquo;
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right: Answer & Disambiguation Matches */}
        <section className="lg:col-span-7 space-y-4">
          {!result ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
              <p className="font-display text-lg font-bold text-slate-900">
                Ask anything about your cloud agreements
              </p>
              <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">
                BAATPAKKI searches providers, customers, dates, prices, and confirmation status,
                then reads the answer aloud.
              </p>
            </div>
          ) : (
            <>
              <div className="bg-slate-900 text-white rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold text-blue-200">
                    Answer for &ldquo;{result.query}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (tts.isSpeaking) {
                        tts.stop();
                      } else {
                        tts.speak(result.spokenText, language);
                      }
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {tts.isSpeaking ? (
                      <>
                        <VolumeX className="w-4 h-4" aria-hidden="true" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                        <span>Read Aloud</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-base sm:text-lg font-medium leading-relaxed text-white">
                  {result.answerText}
                </p>
              </div>

              {result.matches.length > 0 && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-slate-600">
                    {result.needsDisambiguation
                      ? 'Multiple agreements matched — tap the one you mean:'
                      : `Matching Agreement${result.matches.length > 1 ? 's' : ''}`}
                  </p>

                  {result.matches.map((item) => (
                    <div
                      key={item.docId}
                      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono tabular-nums">{item.agreementId}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              item.status === 'confirmed'
                                ? 'text-emerald-700'
                                : item.status === 'changes_requested'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {item.status === 'confirmed' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : item.status === 'changes_requested' ? (
                              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            {formatStatusLabel(item.status)}
                          </span>
                        </div>
                        <h3 className="font-display text-base font-bold text-slate-950">
                          {item.title || item.serviceDescription}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600">
                          {[
                            item.providerName,
                            item.customerName,
                            item.appointmentDate ? formatFriendlyDate(item.appointmentDate) : '',
                            item.appointmentTime,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                        <span className="font-mono text-lg font-bold text-slate-950 tabular-nums">
                          {item.agreedPrice !== null ? formatCurrencyINR(item.agreedPrice) : '—'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {result.needsDisambiguation && (
                            <button
                              type="button"
                              onClick={() => handleSelectDisambiguated(item)}
                              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-blue-800 hover:bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                            >
                              This one
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenAgreement(item)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-semibold cursor-pointer"
                          >
                            Open
                          </button>
                          <button
                            type="button"
                            onClick={() => onShareAgreement(item)}
                            aria-label={`Share ${item.title}`}
                            className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center cursor-pointer"
                          >
                            <Share2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};
