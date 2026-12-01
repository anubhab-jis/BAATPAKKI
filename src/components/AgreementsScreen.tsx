import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit3,
  Mail,
  MessageSquareWarning,
  Plus,
  Search,
  Send,
  Share2,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import type { UseSpeechSynthesisReturn } from '../hooks/useSpeechSynthesis';
import { getUserRoleOnAgreement } from '../services/firestoreAgreements';
import type { AgreementRecord, LanguageCode } from '../types/agreement';
import { UI_COPY } from '../utils/i18n';
import {
  buildAgreementReadbackText,
  formatCurrencyINR,
  formatFriendlyDate,
  formatStatusLabel,
  getLocalISODate,
} from '../utils/storage';
import type { DashboardFilterShortcut } from './HomeDashboard';

interface AgreementsScreenProps {
  currentUser: User;
  agreements: AgreementRecord[];
  isLoading: boolean;
  language: LanguageCode;
  tts: UseSpeechSynthesisReturn;
  statusFilter: DashboardFilterShortcut;
  onChangeStatusFilter: (filter: DashboardFilterShortcut) => void;
  selectedRecord: AgreementRecord | null;
  onSelectRecord: (record: AgreementRecord | null) => void;
  onEditRecord: (record: AgreementRecord) => void;
  onConfirmMySide: (record: AgreementRecord) => Promise<void>;
  onRequestCorrections: (record: AgreementRecord, message: string) => Promise<void>;
  onInviteByEmail: (record: AgreementRecord, email: string) => Promise<void>;
  onDeleteRecord: (record: AgreementRecord) => Promise<void>;
  onShareRecord: (record: AgreementRecord) => void;
  onCreateNew: () => void;
}

type DateFilter = 'all' | 'today' | 'tomorrow' | 'upcoming' | 'past';

export const AgreementsScreen: React.FC<AgreementsScreenProps> = ({
  currentUser,
  agreements,
  isLoading,
  language,
  tts,
  statusFilter,
  onChangeStatusFilter,
  selectedRecord,
  onSelectRecord,
  onEditRecord,
  onConfirmMySide,
  onRequestCorrections,
  onInviteByEmail,
  onDeleteRecord,
  onShareRecord,
  onCreateNew,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [deleteTarget, setDeleteTarget] = useState<AgreementRecord | null>(null);

  const [inviteEmailInput, setInviteEmailInput] = useState('');
  const [changeRequestOpen, setChangeRequestOpen] = useState(false);
  const [changeRequestMsg, setChangeRequestMsg] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const todayISO = getLocalISODate(0);
  const tomorrowISO = getLocalISODate(1);
  const copy = UI_COPY[language];

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return agreements.filter((item) => {
      if (statusFilter === 'awaiting' && item.status === 'confirmed') return false;
      if (statusFilter === 'confirmed' && item.status !== 'confirmed') return false;
      if (statusFilter === 'shared' && item.createdBy === currentUser.uid) return false;

      if (dateFilter !== 'all') {
        if (!item.appointmentDate) return false;
        if (dateFilter === 'today' && item.appointmentDate !== todayISO) return false;
        if (dateFilter === 'tomorrow' && item.appointmentDate !== tomorrowISO) return false;
        if (dateFilter === 'upcoming' && item.appointmentDate < todayISO) return false;
        if (dateFilter === 'past' && item.appointmentDate >= todayISO) return false;
      }

      if (!q) return true;
      const haystack = [
        item.agreementId,
        item.title,
        item.customerName,
        item.providerName,
        item.customerEmail,
        item.providerEmail,
        item.serviceDescription,
        item.additionalCharges,
        item.conditions,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [agreements, currentUser.uid, dateFilter, searchQuery, statusFilter, todayISO, tomorrowISO]);

  const awaitingCount = agreements.filter((a) => a.status !== 'confirmed').length;

  const handleRunAction = async (fn: () => Promise<void>) => {
    if (actionBusy) return;
    setActionError(null);
    setActionBusy(true);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed. Please try again.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12 space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight">
            Cloud Agreements
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            {agreements.length} synced · {awaitingCount} awaiting confirmation
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-blue-900 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>New Agreement</span>
        </button>
      </div>

      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by customer, provider, email, service, or ID..."
              aria-label="Search agreements"
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 text-sm text-slate-900 outline-none"
            />
          </div>

          {/* Status Segmented Filter */}
          <div
            role="group"
            aria-label="Filter by status"
            className="inline-flex flex-wrap items-center p-1 bg-slate-100 rounded-xl border border-slate-200 self-start"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'awaiting', label: 'Awaiting Confirm' },
                { id: 'confirmed', label: 'Confirmed' },
                { id: 'shared', label: 'Shared With Me' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeStatusFilter(tab.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Date Filter Row */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 mr-1">Date:</span>
          {(
            [
              { id: 'all', label: 'All Dates' },
              { id: 'today', label: 'Today' },
              { id: 'tomorrow', label: 'Tomorrow' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'past', label: 'Past' },
            ] as const
          ).map((df) => (
            <button
              key={df.id}
              type="button"
              onClick={() => setDateFilter(df.id)}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                dateFilter === df.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {df.label}
            </button>
          ))}
        </div>
      </div>

      {/* Agreements Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-44 rounded-2xl bg-white border border-slate-200 animate-pulse"
              aria-hidden="true"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <p className="font-display text-lg font-bold text-slate-900">
            No matching agreements found
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {agreements.length === 0
              ? 'Speak or type a new agreement to create your first cloud-synced record.'
              : 'Try clearing your search or changing the date/status filters.'}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            {agreements.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDateFilter('all');
                  onChangeStatusFilter('all');
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 cursor-pointer"
              >
                Reset Filters
              </button>
            )}
            <button
              type="button"
              onClick={onCreateNew}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-800 hover:bg-blue-900 text-white text-sm font-semibold cursor-pointer"
            >
              Create Agreement
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const isCreator = item.createdBy === currentUser.uid;
            const customerDone =
              item.customerConfirmation.confirmed &&
              item.customerConfirmation.version === item.version;
            const providerDone =
              item.providerConfirmation.confirmed &&
              item.providerConfirmation.version === item.version;

            return (
              <article
                key={item.docId}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div>
                  {/* Top Metadata Line (Zero-Pill Rule) */}
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono tabular-nums font-medium">{item.agreementId}</span>
                      <span aria-hidden="true">·</span>
                      <span>v{item.version}</span>
                      {!isCreator && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-blue-800 inline-flex items-center gap-1">
                            <Users className="w-3 h-3" aria-hidden="true" />
                            Shared
                          </span>
                        </>
                      )}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap shrink-0 ${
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
                      <span>{formatStatusLabel(item.status)}</span>
                    </span>
                  </div>

                  {/* Title & Price */}
                  <div className="mt-2.5 flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setActionError(null);
                        setChangeRequestOpen(false);
                        setInviteEmailInput('');
                        onSelectRecord(item);
                      }}
                      className="text-left group cursor-pointer min-w-0"
                    >
                      <h2 className="font-display text-lg font-bold text-slate-950 group-hover:text-blue-800 transition-colors">
                        {item.title || item.serviceDescription || 'Service Agreement'}
                      </h2>
                    </button>
                    <p className="font-mono text-xl font-bold text-slate-950 tabular-nums shrink-0">
                      {item.agreedPrice !== null ? formatCurrencyINR(item.agreedPrice) : '—'}
                    </p>
                  </div>

                  {/* Key Details */}
                  <div className="mt-2 text-sm text-slate-600 space-y-1">
                    <p>
                      <span className="text-slate-500">Provider:</span>{' '}
                      <span className="font-medium text-slate-900">
                        {item.providerName || 'Not specified'}
                      </span>
                      {item.customerName && (
                        <>
                          {' · '}
                          <span className="text-slate-500">Customer:</span>{' '}
                          <span className="font-medium text-slate-900">{item.customerName}</span>
                        </>
                      )}
                    </p>
                    <p>
                      {item.appointmentDate
                        ? formatFriendlyDate(item.appointmentDate)
                        : 'Date not set'}
                      {item.appointmentTime ? ` · ${item.appointmentTime}` : ''}
                      {item.additionalCharges ? ` · ${item.additionalCharges}` : ''}
                    </p>
                  </div>

                  {/* Two-Party Confirmation Summary Line */}
                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    <span className={customerDone ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                      Customer: {customerDone ? 'Confirmed' : 'Pending'}
                    </span>
                    <span className={providerDone ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                      Provider: {providerDone ? 'Confirmed' : 'Pending'}
                    </span>
                  </div>
                </div>

                {/* Card Action Bar */}
                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActionError(null);
                      setChangeRequestOpen(false);
                      setInviteEmailInput('');
                      onSelectRecord(item);
                    }}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-semibold cursor-pointer"
                  >
                    Open &amp; Review
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onShareRecord(item)}
                      aria-label={`Share ${item.title}`}
                      className="min-h-[40px] min-w-[40px] rounded-lg text-slate-600 hover:bg-blue-50 hover:text-blue-800 flex items-center justify-center cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditRecord(item)}
                      aria-label={`Edit ${item.title}`}
                      className="min-h-[40px] min-w-[40px] rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-950 flex items-center justify-center cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {isCreator && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        aria-label={`Delete ${item.title}`}
                        className="min-h-[40px] min-w-[40px] rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-700 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Individual Agreement Detail Modal with Real-Time Two-Party Confirmation */}
      {selectedRecord && (() => {
        const myRole = getUserRoleOnAgreement(selectedRecord, currentUser);
        const isCreator = selectedRecord.createdBy === currentUser.uid;
        const customerConfirmedCurrent =
          selectedRecord.customerConfirmation.confirmed &&
          selectedRecord.customerConfirmation.version === selectedRecord.version;
        const providerConfirmedCurrent =
          selectedRecord.providerConfirmation.confirmed &&
          selectedRecord.providerConfirmation.version === selectedRecord.version;
        const mySideConfirmed =
          myRole === 'customer'
            ? customerConfirmedCurrent
            : myRole === 'provider'
            ? providerConfirmedCurrent
            : false;

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-modal-title"
            className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div className="w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-mono text-slate-500 tabular-nums">
                    {selectedRecord.agreementId} · Version {selectedRecord.version}
                  </p>
                  <h2
                    id="detail-modal-title"
                    className="font-display text-lg font-bold text-slate-950 truncate"
                  >
                    {selectedRecord.title || selectedRecord.serviceDescription}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    tts.stop();
                    onSelectRecord(null);
                  }}
                  aria-label="Close agreement details"
                  className="min-h-[44px] min-w-[44px] rounded-xl text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {actionError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs sm:text-sm"
                  >
                    {actionError}
                  </div>
                )}

                {/* Change Request Alert */}
                {selectedRecord.changeRequest.requested && (
                  <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-950 space-y-1">
                    <p className="text-xs font-bold uppercase tracking-wide text-rose-800 inline-flex items-center gap-1.5">
                      <MessageSquareWarning className="w-4 h-4" aria-hidden="true" />
                      Changes requested by {selectedRecord.changeRequest.requestedByEmail}
                    </p>
                    <p className="text-sm font-medium">
                      &ldquo;{selectedRecord.changeRequest.message}&rdquo;
                    </p>
                  </div>
                )}

                {/* Price & Overall Status */}
                <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div>
                    <p className="text-xs text-slate-500">Agreed Price</p>
                    <p className="font-mono text-2xl font-bold text-slate-950 tabular-nums">
                      {formatCurrencyINR(selectedRecord.agreedPrice)}
                    </p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
                        selectedRecord.status === 'confirmed'
                          ? 'text-emerald-700'
                          : selectedRecord.status === 'changes_requested'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {selectedRecord.status === 'confirmed' ? (
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      ) : selectedRecord.status === 'changes_requested' ? (
                        <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Clock className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>{formatStatusLabel(selectedRecord.status)}</span>
                    </span>
                    {selectedRecord.version > 1 && (
                      <p className="text-xs text-slate-500 mt-0.5">
                        Updated agreement · Version {selectedRecord.version}
                      </p>
                    )}
                  </div>
                </div>

                {/* Two-Party Confirmation Status Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div
                    className={`p-3.5 rounded-xl border ${
                      customerConfirmedCurrent
                        ? 'bg-emerald-50 border-emerald-200'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-500">Customer Confirmation</p>
                    <p
                      className={`mt-1 text-sm font-bold inline-flex items-center gap-1.5 ${
                        customerConfirmedCurrent ? 'text-emerald-800' : 'text-amber-800'
                      }`}
                    >
                      {customerConfirmedCurrent ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>Confirmed (v{selectedRecord.version})</span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-4 h-4" aria-hidden="true" />
                          <span>Awaiting customer</span>
                        </>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 truncate">
                      {selectedRecord.customerConfirmation.confirmedByEmail ||
                        selectedRecord.customerEmail ||
                        'Pending party sign-in'}
                    </p>
                  </div>

                  <div
                    className={`p-3.5 rounded-xl border ${
                      providerConfirmedCurrent
                        ? 'bg-emerald-50 border-emerald-200'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-500">Provider Confirmation</p>
                    <p
                      className={`mt-1 text-sm font-bold inline-flex items-center gap-1.5 ${
                        providerConfirmedCurrent ? 'text-emerald-800' : 'text-amber-800'
                      }`}
                    >
                      {providerConfirmedCurrent ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>Confirmed (v{selectedRecord.version})</span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-4 h-4" aria-hidden="true" />
                          <span>Awaiting provider</span>
                        </>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 truncate">
                      {selectedRecord.providerConfirmation.confirmedByEmail ||
                        selectedRecord.providerEmail ||
                        'Pending invite'}
                    </p>
                  </div>
                </div>

                {/* Invite Second Party by Email (Creator Control, only before 2nd party joins or confirmation) */}
                {isCreator &&
                  selectedRecord.status !== 'confirmed' &&
                  selectedRecord.participantUids.length < 2 && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-800">
                          Invite {selectedRecord.creatorRole === 'customer' ? 'Provider' : 'Customer'}{' '}
                          via Google Email
                        </p>
                        <button
                          type="button"
                          onClick={() => onShareRecord(selectedRecord)}
                          className="text-xs font-semibold text-blue-800 hover:underline cursor-pointer"
                        >
                          Or copy / rotate invite link →
                        </button>
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!inviteEmailInput.trim()) return;
                          handleRunAction(async () => {
                            await onInviteByEmail(selectedRecord, inviteEmailInput);
                            setInviteEmailInput('');
                          });
                        }}
                        className="flex gap-2"
                      >
                        <div className="relative flex-1">
                          <Mail
                            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            type="email"
                            maxLength={254}
                            value={inviteEmailInput}
                            onChange={(e) => setInviteEmailInput(e.target.value)}
                            placeholder={
                              (selectedRecord.creatorRole === 'customer'
                                ? selectedRecord.providerEmail
                                : selectedRecord.customerEmail) || 'Enter email address to invite...'
                            }
                            className="w-full min-h-[42px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 outline-none focus:border-blue-700"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={actionBusy || !inviteEmailInput.trim()}
                          className="min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-blue-900 disabled:bg-slate-300 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Invite</span>
                        </button>
                      </form>
                    </div>
                  )}

                {/* Agreement Details */}
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Service Provider</dt>
                    <dd className="font-semibold text-slate-900">
                      {selectedRecord.providerName || 'Not specified'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Customer Name</dt>
                    <dd className="font-semibold text-slate-900">
                      {selectedRecord.customerName || 'Not specified'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Service Description</dt>
                    <dd className="font-semibold text-slate-900">
                      {selectedRecord.serviceDescription || 'Not specified'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Additional Charges</dt>
                    <dd className="font-semibold text-slate-900">
                      {selectedRecord.additionalCharges || 'None mentioned'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Appointment Date</dt>
                    <dd className="font-semibold text-slate-900">
                      {selectedRecord.appointmentDate
                        ? formatFriendlyDate(selectedRecord.appointmentDate)
                        : 'Not set'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Appointment Time</dt>
                    <dd className="font-semibold text-slate-900">
                      {selectedRecord.appointmentTime || 'Not set'}
                    </dd>
                  </div>
                  {selectedRecord.conditions && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-slate-500">Special Conditions</dt>
                      <dd className="font-medium text-slate-900">{selectedRecord.conditions}</dd>
                    </div>
                  )}
                  {selectedRecord.notes && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-slate-500">Notes</dt>
                      <dd className="text-slate-700">{selectedRecord.notes}</dd>
                    </div>
                  )}
                  {selectedRecord.originalTranscript && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-slate-500">Original Spoken / Typed Note</dt>
                      <dd className="mt-1 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                        &ldquo;{selectedRecord.originalTranscript}&rdquo;
                      </dd>
                    </div>
                  )}
                </dl>

                {/* Request Corrections Input Box */}
                {changeRequestOpen && selectedRecord.status !== 'confirmed' && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!changeRequestMsg.trim()) return;
                      handleRunAction(async () => {
                        await onRequestCorrections(selectedRecord, changeRequestMsg);
                        setChangeRequestMsg('');
                        setChangeRequestOpen(false);
                      });
                    }}
                    className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-2.5"
                  >
                    <label
                      htmlFor="change-request-msg"
                      className="block text-xs font-semibold text-rose-950"
                    >
                      What correction should be made?
                    </label>
                    <textarea
                      id="change-request-msg"
                      rows={2}
                      maxLength={500}
                      value={changeRequestMsg}
                      onChange={(e) => setChangeRequestMsg(e.target.value)}
                      placeholder='e.g. "Please change price to ₹600 including valve"'
                      className="w-full px-3 py-2 rounded-xl border border-rose-300 bg-white text-sm text-slate-900 outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setChangeRequestOpen(false)}
                        className="min-h-[38px] px-3 rounded-lg bg-white border border-rose-300 text-xs font-semibold text-rose-900 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={actionBusy || !changeRequestMsg.trim()}
                        className="min-h-[38px] px-4 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:bg-rose-300 text-white text-xs font-semibold cursor-pointer"
                      >
                        Send Change Request
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Detail Modal Footer */}
              <div className="px-5 py-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (tts.isSpeaking) {
                        tts.stop();
                      } else {
                        const text = buildAgreementReadbackText(
                          selectedRecord,
                          language,
                          copy.confirmationQuestion
                        );
                        tts.speak(text, language);
                      }
                    }}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {tts.isSpeaking ? (
                      <>
                        <VolumeX className="w-4 h-4 text-red-600" aria-hidden="true" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-4 h-4 text-blue-800" aria-hidden="true" />
                        <span>Listen</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onShareRecord(selectedRecord)}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 text-blue-800" aria-hidden="true" />
                    <span>Share</span>
                  </button>
                  {isCreator && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(selectedRecord)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-red-50 hover:border-red-300 text-red-700 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedRecord.status !== 'confirmed' && (
                    <button
                      type="button"
                      onClick={() => setChangeRequestOpen((v) => !v)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-rose-50 text-slate-900 text-xs sm:text-sm font-semibold cursor-pointer"
                    >
                      Request Changes
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onEditRecord(selectedRecord)}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" aria-hidden="true" />
                    <span>{selectedRecord.status === 'confirmed' ? 'Propose Amendment' : 'Edit'}</span>
                  </button>
                  {myRole && !mySideConfirmed && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        handleRunAction(() => onConfirmMySide(selectedRecord))
                      }
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {actionBusy
                          ? 'Confirming...'
                          : `Confirm as ${myRole === 'customer' ? 'Customer' : 'Provider'}`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4">
            <h3 id="delete-confirm-title" className="font-display text-lg font-bold text-slate-950">
              Delete this agreement?
            </h3>
            <p className="text-sm text-slate-600">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-slate-900">
                {deleteTarget.title || deleteTarget.agreementId}
              </span>
              ? This deletes the agreement from Cloud Firestore for both parties.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => {
                  handleRunAction(async () => {
                    await onDeleteRecord(deleteTarget);
                    if (selectedRecord?.docId === deleteTarget.docId) {
                      onSelectRecord(null);
                    }
                    setDeleteTarget(null);
                  });
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:bg-red-300 text-white text-sm font-semibold cursor-pointer"
              >
                {actionBusy ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
