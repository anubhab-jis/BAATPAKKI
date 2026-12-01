export type LanguageCode = 'hi-IN' | 'bn-IN' | 'en-IN';

export type AgreementStatus =
  | 'pending'
  | 'awaiting_confirmation'
  | 'changes_requested'
  | 'confirmed';

export type CreatorRole = 'customer' | 'provider';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  photoURL: string;
  createdAt: string;
  updatedAt: string;
}

export interface PartyConfirmation {
  confirmed: boolean;
  confirmedByUid: string;
  confirmedByEmail: string;
  confirmedAt: string | null;
  version: number;
}

export interface ChangeRequest {
  requested: boolean;
  message: string;
  requestedByUid: string;
  requestedByEmail: string;
  requestedAt: string | null;
}

export interface AgreementRecord {
  docId: string;
  agreementId: string;
  createdBy: string;
  createdByEmail: string;
  creatorRole: CreatorRole;
  title: string;
  customerName: string;
  providerName: string;
  customerEmail: string;
  providerEmail: string;
  serviceDescription: string;
  agreedPrice: number | null;
  additionalCharges: string;
  appointmentDate: string; // ISO YYYY-MM-DD or ''
  appointmentTime: string; // e.g. "10:00 AM" or ''
  conditions: string;
  notes: string;
  originalTranscript: string;
  language: LanguageCode;
  createdAt: string;
  updatedAt: string;
  status: AgreementStatus;
  version: number;
  customerConfirmation: PartyConfirmation;
  providerConfirmation: PartyConfirmation;
  changeRequest: ChangeRequest;
  sharedWith: string[];
  participantUids: string[];
  inviteToken: string;
}

export interface AgreementInvitePreview {
  inviteToken: string;
  agreementDocId: string;
  agreementId: string;
  createdBy: string;
  creatorName: string;
  invitedRole: CreatorRole;
  title: string;
  agreedPrice: number | null;
  appointmentDate: string;
  restrictedToEmail: boolean;
  revoked: boolean;
  createdAt: string;
  expiresAt: string;
}

export interface AgreementDraft {
  docId?: string;
  agreementId?: string;
  creatorRole: CreatorRole;
  title: string;
  customerName: string;
  providerName: string;
  customerEmail: string;
  providerEmail: string;
  serviceDescription: string;
  agreedPrice: number | null;
  additionalCharges: string;
  appointmentDate: string;
  appointmentTime: string;
  conditions: string;
  notes: string;
  language: LanguageCode;
  originalTranscript: string;
  creatorConfirmedOnSave?: boolean;
}

export type WarningField = 'price' | 'date' | 'service' | 'unclear' | 'mixedLanguage';

export interface ExtractionWarning {
  field: WarningField;
  message: string;
}

export interface ExtractionResult {
  draft: AgreementDraft;
  warnings: ExtractionWarning[];
  confidence: 'high' | 'partial' | 'low';
}

export interface VoiceQueryResult {
  query: string;
  answerText: string;
  spokenText: string;
  matches: AgreementRecord[];
  needsDisambiguation: boolean;
  queryType: 'pending_count' | 'search' | 'empty';
}
