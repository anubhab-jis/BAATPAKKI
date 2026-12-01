import { type User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { AlertCircle, CheckCircle2, WifiOff, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AgreementEditorModal } from './components/AgreementEditorModal';
import { AgreementsScreen } from './components/AgreementsScreen';
import { AuthSignInScreen } from './components/AuthSignInScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { type DashboardFilterShortcut, HomeDashboard } from './components/HomeDashboard';
import { InviteClaimModal } from './components/InviteClaimModal';
import { MobileNav } from './components/MobileNav';
import { ShareModal } from './components/ShareModal';
import { type AppView, TopBar } from './components/TopBar';
import { UserProfileModal } from './components/UserProfileModal';
import { VoiceRetrievalView } from './components/VoiceRetrievalView';
import { auth, formatFriendlyFirestoreError, googleProvider, testConnection } from './firebase';
import { useSpeechRecognition } from './hooks/useSpeechRecognition';
import { useSpeechSynthesis } from './hooks/useSpeechSynthesis';
import {
  acceptInviteLink,
  confirmAgreementParty,
  createAgreementInFirestore,
  deleteAgreementInFirestore,
  fetchInvitePreview,
  inviteCounterpartyByEmail,
  requestAgreementCorrections,
  revokeAndRotateInviteLink,
  subscribeToUserAgreements,
  syncUserProfile,
  updateAgreementTermsInFirestore,
} from './services/firestoreAgreements';
import type {
  AgreementDraft,
  AgreementInvitePreview,
  AgreementRecord,
  ExtractionWarning,
  LanguageCode,
  UserProfile,
} from './types/agreement';
import { parseAgreementText } from './utils/parser';
import {
  checkActionRateLimit,
  isValidDocId,
  isValidInviteToken,
} from './utils/security';
import { loadPreferredLanguage, savePreferredLanguage } from './utils/storage';

const EMPTY_DRAFT = (
  language: LanguageCode,
  userProfile: UserProfile | null
): AgreementDraft => ({
  creatorRole: 'customer',
  title: '',
  customerName: userProfile?.name || '',
  providerName: '',
  customerEmail: userProfile?.email || '',
  providerEmail: '',
  serviceDescription: '',
  agreedPrice: null,
  additionalCharges: '',
  appointmentDate: '',
  appointmentTime: '',
  conditions: '',
  notes: '',
  language,
  originalTranscript: '',
});

function getInitialInviteParams(): { inviteDocId: string; inviteToken: string } {
  if (typeof window === 'undefined') return { inviteDocId: '', inviteToken: '' };
  const params = new URLSearchParams(window.location.search);
  const rawDocId = (params.get('invite') || '').trim();
  const rawToken = (params.get('token') || '').trim();
  return {
    inviteDocId: isValidDocId(rawDocId) ? rawDocId : '',
    inviteToken: isValidInviteToken(rawToken) ? rawToken : '',
  };
}

function AppContent() {
  const [language, setLanguage] = useState<LanguageCode>(() => loadPreferredLanguage());
  const [activeView, setActiveView] = useState<AppView>('home');

  // Firebase Auth & Profile state
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Firestore real-time state
  const [agreements, setAgreements] = useState<AgreementRecord[]>([]);
  const [isLoadingAgreements, setIsLoadingAgreements] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);

  // Voice & text capture state
  const [manualText, setManualText] = useState('');
  const [showTextInputPanel, setShowTextInputPanel] = useState(false);

  // Navigation & selection state
  const [agreementsStatusFilter, setAgreementsStatusFilter] =
    useState<DashboardFilterShortcut>('all');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [pendingOpenDocId, setPendingOpenDocId] = useState<string | null>(null);

  // Editor modal state
  const [editorState, setEditorState] = useState<{
    isOpen: boolean;
    draft: AgreementDraft;
    warnings: ExtractionWarning[];
    isEditingExisting: boolean;
    editingRecord: AgreementRecord | null;
  }>({
    isOpen: false,
    draft: EMPTY_DRAFT('hi-IN', null),
    warnings: [],
    isEditingExisting: false,
    editingRecord: null,
  });
  const [isSubmittingEditor, setIsSubmittingEditor] = useState(false);
  const [editorSubmitError, setEditorSubmitError] = useState<string | null>(null);

  // Invite link handling state
  const [pendingInviteParams, setPendingInviteParams] = useState(getInitialInviteParams);
  const [inviteState, setInviteState] = useState<{
    preview: AgreementInvitePreview | null;
    isLoading: boolean;
    isClaiming: boolean;
    error: string | null;
  }>({
    preview: null,
    isLoading: false,
    isClaiming: false,
    error: null,
  });

  const [shareRecord, setShareRecord] = useState<AgreementRecord | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const homeSpeech = useSpeechRecognition(language);
  const tts = useSpeechSynthesis();

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3600);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const handleChangeLanguage = (lang: LanguageCode) => {
    setLanguage(lang);
    savePreferredLanguage(lang);
    homeSpeech.clearError();
  };

  // Startup Firestore connectivity check & online/offline listeners
  useEffect(() => {
    testConnection().then((res) => {
      if (res.offline) setIsOffline(true);
    });
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Firebase Auth listener (requires verified email)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user && !user.emailVerified) {
        setCurrentUser(null);
        setUserProfile(null);
        setAgreements([]);
        setSelectedDocId(null);
        setProfileModalOpen(false);
        setAuthReady(true);
        setAuthError(
          'Your Google account email is not verified. Please sign in with a verified Google account.'
        );
        await signOut(auth).catch(() => {});
        return;
      }

      setCurrentUser(user);
      setAuthReady(true);
      if (user) {
        try {
          const profile = await syncUserProfile(user);
          setUserProfile(profile);
          setAuthError(null);
        } catch (err) {
          setCloudError(formatFriendlyFirestoreError(err));
        }
      } else {
        setUserProfile(null);
        setAgreements([]);
        setSelectedDocId(null);
        setProfileModalOpen(false);
      }
    });
    return () => unsub();
  }, []);

  // Real-time Firestore listener (only when authenticated)
  useEffect(() => {
    if (!authReady || !currentUser) return;
    setIsLoadingAgreements(true);
    setCloudError(null);

    const unsubscribe = subscribeToUserAgreements(
      currentUser,
      (records) => {
        setAgreements(records);
        setIsLoadingAgreements(false);
        setCloudError(null);
      },
      (err) => {
        setIsLoadingAgreements(false);
        setCloudError(formatFriendlyFirestoreError(err));
      }
    );

    return () => unsubscribe();
  }, [authReady, currentUser]);

  // Automatically open newly created or claimed agreement once synced
  useEffect(() => {
    if (!pendingOpenDocId) return;
    const found = agreements.find((a) => a.docId === pendingOpenDocId);
    if (found) {
      setSelectedDocId(found.docId);
      setActiveView('agreements');
      setPendingOpenDocId(null);
    }
  }, [agreements, pendingOpenDocId]);

  // Handle ?invite=<docId>&token=<inviteToken> after user authenticates
  useEffect(() => {
    if (!authReady || !currentUser || !pendingInviteParams.inviteToken) return;

    let cancelled = false;
    setInviteState({ preview: null, isLoading: true, isClaiming: false, error: null });

    fetchInvitePreview(pendingInviteParams.inviteToken)
      .then((preview) => {
        if (cancelled) return;
        if (!preview) {
          setInviteState({
            preview: null,
            isLoading: false,
            isClaiming: false,
            error: 'This invitation link is invalid or has been removed by the creator.',
          });
          return;
        }
        if (preview.createdBy === currentUser.uid) {
          // Creator opened their own link
          window.history.replaceState({}, '', window.location.pathname);
          setPendingInviteParams({ inviteDocId: '', inviteToken: '' });
          setInviteState({ preview: null, isLoading: false, isClaiming: false, error: null });
          setPendingOpenDocId(preview.agreementDocId);
          return;
        }
        setInviteState({
          preview,
          isLoading: false,
          isClaiming: false,
          error: null,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setInviteState({
          preview: null,
          isLoading: false,
          isClaiming: false,
          error: formatFriendlyFirestoreError(err),
        });
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, currentUser, pendingInviteParams.inviteToken]);

  const selectedDetailRecord = useMemo(
    () => agreements.find((a) => a.docId === selectedDocId) || null,
    [agreements, selectedDocId]
  );

  const activeShareRecord = useMemo(
    () =>
      shareRecord
        ? agreements.find((a) => a.docId === shareRecord.docId) || shareRecord
        : null,
    [agreements, shareRecord]
  );

  const handleGoogleSignIn = async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setAuthError(null);
    try {
      checkActionRateLimit('auth:signin', 1200, 10);
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('Please wait')
          ? err.message
          : err instanceof Error && err.message.includes('popup-closed-by-user')
          ? 'Sign-in popup was closed before completing.'
          : err instanceof Error && err.message.includes('popup-blocked')
          ? 'Browser blocked the sign-in popup. Please allow popups for this site and try again.'
          : 'Could not sign in with Google. Please check your connection and try again.';
      setAuthError(msg);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    tts.stop();
    await signOut(auth);
    setProfileModalOpen(false);
    setActiveView('home');
    notify('Signed out safely.');
  };

  const handleAcceptInvite = async () => {
    if (!currentUser || !inviteState.preview || inviteState.isClaiming) return;
    setInviteState((prev) => ({ ...prev, isClaiming: true, error: null }));
    try {
      await acceptInviteLink(inviteState.preview, currentUser);
      const targetDocId = inviteState.preview.agreementDocId;
      window.history.replaceState({}, '', window.location.pathname);
      setPendingInviteParams({ inviteDocId: '', inviteToken: '' });
      setInviteState({ preview: null, isLoading: false, isClaiming: false, error: null });
      setPendingOpenDocId(targetDocId);
      notify('Agreement joined! Review details and confirm your side.');
    } catch (err) {
      setInviteState((prev) => ({
        ...prev,
        isClaiming: false,
        error: formatFriendlyFirestoreError(err),
      }));
    }
  };

  const handleDismissInvite = () => {
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    setPendingInviteParams({ inviteDocId: '', inviteToken: '' });
    setInviteState({ preview: null, isLoading: false, isClaiming: false, error: null });
  };

  const handleExtractAndReview = (text: string) => {
    const result = parseAgreementText(text, language, {
      customerName: userProfile?.name || '',
      customerEmail: userProfile?.email || '',
    });
    setEditorSubmitError(null);
    setEditorState({
      isOpen: true,
      draft: result.draft,
      warnings: result.warnings,
      isEditingExisting: false,
      editingRecord: null,
    });
  };

  const handleOpenBlankForm = () => {
    setEditorSubmitError(null);
    setEditorState({
      isOpen: true,
      draft: EMPTY_DRAFT(language, userProfile),
      warnings: [],
      isEditingExisting: false,
      editingRecord: null,
    });
  };

  const handleEditRecord = (record: AgreementRecord) => {
    setSelectedDocId(null);
    setEditorSubmitError(null);
    setEditorState({
      isOpen: true,
      draft: {
        docId: record.docId,
        agreementId: record.agreementId,
        creatorRole: record.creatorRole,
        title: record.title,
        customerName: record.customerName,
        providerName: record.providerName,
        customerEmail: record.customerEmail,
        providerEmail: record.providerEmail,
        serviceDescription: record.serviceDescription,
        agreedPrice: record.agreedPrice,
        additionalCharges: record.additionalCharges,
        appointmentDate: record.appointmentDate,
        appointmentTime: record.appointmentTime,
        conditions: record.conditions,
        notes: record.notes,
        language: record.language,
        originalTranscript: record.originalTranscript,
      },
      warnings: [],
      isEditingExisting: true,
      editingRecord: record,
    });
  };

  const handleSaveDraft = async (draft: AgreementDraft) => {
    if (!currentUser || isSubmittingEditor) return;
    setIsSubmittingEditor(true);
    setEditorSubmitError(null);

    try {
      if (editorState.isEditingExisting && editorState.editingRecord) {
        await updateAgreementTermsInFirestore(editorState.editingRecord, draft, currentUser);
        notify(
          `${editorState.editingRecord.agreementId} updated. Both parties must confirm the new version.`
        );
        setSelectedDocId(editorState.editingRecord.docId);
      } else {
        const created = await createAgreementInFirestore(draft, currentUser, agreements);
        setManualText('');
        homeSpeech.setTranscript('');
        notify(`Saved ${created.agreementId} to cloud! Invite the second party to confirm.`);
        setPendingOpenDocId(created.docId);
      }
      setEditorState((prev) => ({ ...prev, isOpen: false }));
    } catch (err) {
      setEditorSubmitError(formatFriendlyFirestoreError(err));
    } finally {
      setIsSubmittingEditor(false);
    }
  };

  const handleConfirmMySide = async (record: AgreementRecord) => {
    if (!currentUser) return;
    const nextStatus = await confirmAgreementParty(record, currentUser);
    notify(
      nextStatus === 'confirmed'
        ? `${record.agreementId} is now confirmed by both parties!`
        : `Your confirmation is recorded for ${record.agreementId}. Awaiting second party.`
    );
  };

  const handleRequestCorrections = async (record: AgreementRecord, message: string) => {
    if (!currentUser) return;
    await requestAgreementCorrections(record, currentUser, message);
    notify(`Change request sent for ${record.agreementId}.`);
  };

  const handleInviteByEmail = async (record: AgreementRecord, email: string) => {
    if (!currentUser) return;
    await inviteCounterpartyByEmail(record, email, currentUser);
    notify(`Invited ${email.trim().toLowerCase()} to ${record.agreementId}.`);
  };

  const handleRotateInviteLink = async (record: AgreementRecord) => {
    if (!currentUser) return;
    const newToken = await revokeAndRotateInviteLink(record, currentUser);
    setShareRecord((prev) =>
      prev && prev.docId === record.docId ? { ...prev, inviteToken: newToken } : prev
    );
    notify('Old invite link revoked. New 7-day invitation link created.');
  };

  const handleDeleteRecord = async (record: AgreementRecord) => {
    if (!currentUser) return;
    await deleteAgreementInFirestore(record, currentUser);
    if (selectedDocId === record.docId) {
      setSelectedDocId(null);
    }
    notify(`Agreement ${record.agreementId} deleted.`);
  };

  const handleStartQuickVoiceFromHeader = () => {
    setActiveView('home');
    setShowTextInputPanel(true);
    if (!homeSpeech.isListening) {
      homeSpeech.startListening({
        onComplete: (finalText) => {
          setManualText(finalText);
        },
      });
    }
  };

  const handleOpenTextEntryFromHeader = () => {
    setActiveView('home');
    setShowTextInputPanel(true);
  };

  // Loading auth state
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-4 border-slate-200 border-t-slate-900 animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Connecting to BAATPAKKI Cloud...</p>
        </div>
      </div>
    );
  }

  // Protected route gate: require Google Sign-In
  if (!currentUser) {
    return (
      <AuthSignInScreen
        onSignIn={handleGoogleSignIn}
        isSigningIn={isSigningIn}
        authError={authError}
        hasPendingInvite={Boolean(pendingInviteParams.inviteToken)}
      />
    );
  }

  const awaitingCount = agreements.filter((a) => a.status !== 'confirmed').length;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      <TopBar
        activeView={activeView}
        onNavigate={(view) => {
          tts.stop();
          setActiveView(view);
        }}
        onStartQuickVoice={handleStartQuickVoiceFromHeader}
        onOpenTextEntry={handleOpenTextEntryFromHeader}
        onOpenProfile={() => setProfileModalOpen(true)}
        userName={userProfile?.name}
      />

      {/* Offline / Cloud Error Alert Bar */}
      {(isOffline || cloudError) && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs sm:text-sm flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5">
              {isOffline ? (
                <WifiOff className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
              )}
              <span>
                {isOffline
                  ? 'You appear to be offline. Changes will sync once your connection returns.'
                  : cloudError}
              </span>
            </div>
            {cloudError && !isOffline && (
              <button
                type="button"
                onClick={() => setCloudError(null)}
                className="text-amber-900 hover:text-amber-950 p-1 cursor-pointer"
                aria-label="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      <main className="flex-1">
        {activeView === 'home' && (
          <HomeDashboard
            userProfile={userProfile}
            language={language}
            onChangeLanguage={handleChangeLanguage}
            speech={homeSpeech}
            manualText={manualText}
            onManualTextChange={setManualText}
            showTextInputPanel={showTextInputPanel}
            onToggleTextInputPanel={setShowTextInputPanel}
            onExtractAndReview={handleExtractAndReview}
            onOpenBlankForm={handleOpenBlankForm}
            agreements={agreements}
            isLoadingAgreements={isLoadingAgreements}
            onOpenAgreements={(filter) => {
              setAgreementsStatusFilter(filter || 'all');
              setActiveView('agreements');
            }}
            onOpenVoiceSearch={() => setActiveView('voice-search')}
            onSelectAgreement={(record) => {
              setAgreementsStatusFilter('all');
              setSelectedDocId(record.docId);
              setActiveView('agreements');
            }}
            onOpenProfile={() => setProfileModalOpen(true)}
          />
        )}

        {activeView === 'agreements' && (
          <AgreementsScreen
            currentUser={currentUser}
            agreements={agreements}
            isLoading={isLoadingAgreements}
            language={language}
            tts={tts}
            statusFilter={agreementsStatusFilter}
            onChangeStatusFilter={setAgreementsStatusFilter}
            selectedRecord={selectedDetailRecord}
            onSelectRecord={(rec) => setSelectedDocId(rec ? rec.docId : null)}
            onEditRecord={handleEditRecord}
            onConfirmMySide={handleConfirmMySide}
            onRequestCorrections={handleRequestCorrections}
            onInviteByEmail={handleInviteByEmail}
            onDeleteRecord={handleDeleteRecord}
            onShareRecord={(rec) => setShareRecord(rec)}
            onCreateNew={handleOpenBlankForm}
          />
        )}

        {activeView === 'voice-search' && (
          <VoiceRetrievalView
            agreements={agreements}
            language={language}
            onChangeLanguage={handleChangeLanguage}
            tts={tts}
            onOpenAgreement={(rec) => {
              setSelectedDocId(rec.docId);
              setActiveView('agreements');
            }}
            onShareAgreement={(rec) => setShareRecord(rec)}
          />
        )}
      </main>

      <MobileNav
        activeView={activeView}
        pendingCount={awaitingCount}
        onNavigate={(view) => {
          tts.stop();
          setActiveView(view);
        }}
      />

      {/* Agreement Creation / Review / Edit Modal */}
      <AgreementEditorModal
        isOpen={editorState.isOpen}
        initialDraft={editorState.draft}
        initialWarnings={editorState.warnings}
        language={language}
        onChangeLanguage={handleChangeLanguage}
        tts={tts}
        isEditingExisting={editorState.isEditingExisting}
        editingStatus={editorState.editingRecord?.status}
        isSubmitting={isSubmittingEditor}
        submitError={editorSubmitError}
        currentUserEmail={userProfile?.email || currentUser.email || ''}
        onSave={handleSaveDraft}
        onCancel={() => {
          if (!isSubmittingEditor) {
            setEditorState((prev) => ({
              ...prev,
              isOpen: false,
            }));
          }
        }}
      />

      {/* Share & Invite Summary Modal */}
      <ShareModal
        agreement={activeShareRecord}
        currentUserUid={currentUser.uid}
        onRotateInviteLink={handleRotateInviteLink}
        onClose={() => setShareRecord(null)}
        onNotify={notify}
      />

      {/* Invite Claim Modal for ?invite=<docId>&token=<token> */}
      <InviteClaimModal
        invite={inviteState.preview}
        isLoading={inviteState.isLoading}
        isClaiming={inviteState.isClaiming}
        error={inviteState.error}
        onAccept={handleAcceptInvite}
        onDismiss={handleDismissInvite}
      />

      {/* User Profile & Sign Out Modal */}
      <UserProfileModal
        isOpen={profileModalOpen}
        profile={userProfile}
        onClose={() => setProfileModalOpen(false)}
        onSignOut={handleSignOut}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-18 md:bottom-6 right-4 left-4 sm:left-auto sm:max-w-sm z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg flex items-center justify-between gap-3 text-sm"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-white p-1 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
