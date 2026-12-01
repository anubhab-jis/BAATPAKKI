import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type {
  AgreementDraft,
  AgreementInvitePreview,
  AgreementRecord,
  ChangeRequest,
  CreatorRole,
  PartyConfirmation,
  UserProfile,
} from '../types/agreement';
import {
  checkActionRateLimit,
  isValidDocId,
  isValidEmail,
  isValidISODate,
  isValidInviteToken,
  normalizeEmail,
  sanitizeHttpsUrl,
  sanitizeText,
} from '../utils/security';
import { generateAgreementId, generateInviteToken } from '../utils/storage';

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function toNullableIsoString(val: unknown): string | null {
  if (!val) return null;
  return toIsoString(val);
}

function assertVerifiedUser(user: User | null | undefined): asserts user is User {
  if (!user || !user.uid || !user.emailVerified || !isValidEmail(user.email)) {
    throw new Error('A verified Google account is required to access or modify agreements.');
  }
}

function mapPartyConfirmation(raw: unknown): PartyConfirmation {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    confirmed: Boolean(obj.confirmed),
    confirmedByUid: typeof obj.confirmedByUid === 'string' ? obj.confirmedByUid : '',
    confirmedByEmail: typeof obj.confirmedByEmail === 'string' ? obj.confirmedByEmail : '',
    confirmedAt: toNullableIsoString(obj.confirmedAt),
    version: typeof obj.version === 'number' ? obj.version : 0,
  };
}

function mapChangeRequest(raw: unknown): ChangeRequest {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    requested: Boolean(obj.requested),
    message: typeof obj.message === 'string' ? obj.message : '',
    requestedByUid: typeof obj.requestedByUid === 'string' ? obj.requestedByUid : '',
    requestedByEmail: typeof obj.requestedByEmail === 'string' ? obj.requestedByEmail : '',
    requestedAt: toNullableIsoString(obj.requestedAt),
  };
}

export function mapDocToAgreement(docId: string, data: Record<string, unknown>): AgreementRecord {
  return {
    docId,
    agreementId: typeof data.agreementId === 'string' ? data.agreementId : docId,
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
    createdByEmail: typeof data.createdByEmail === 'string' ? data.createdByEmail : '',
    creatorRole: data.creatorRole === 'provider' ? 'provider' : 'customer',
    title: typeof data.title === 'string' ? data.title : '',
    customerName: typeof data.customerName === 'string' ? data.customerName : '',
    providerName: typeof data.providerName === 'string' ? data.providerName : '',
    customerEmail: typeof data.customerEmail === 'string' ? data.customerEmail : '',
    providerEmail: typeof data.providerEmail === 'string' ? data.providerEmail : '',
    serviceDescription: typeof data.serviceDescription === 'string' ? data.serviceDescription : '',
    agreedPrice: typeof data.agreedPrice === 'number' ? data.agreedPrice : null,
    additionalCharges: typeof data.additionalCharges === 'string' ? data.additionalCharges : '',
    appointmentDate: typeof data.appointmentDate === 'string' ? data.appointmentDate : '',
    appointmentTime: typeof data.appointmentTime === 'string' ? data.appointmentTime : '',
    conditions: typeof data.conditions === 'string' ? data.conditions : '',
    notes: typeof data.notes === 'string' ? data.notes : '',
    originalTranscript: typeof data.originalTranscript === 'string' ? data.originalTranscript : '',
    language:
      data.language === 'bn-IN' || data.language === 'en-IN' ? data.language : 'hi-IN',
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
    status:
      data.status === 'confirmed' ||
      data.status === 'changes_requested' ||
      data.status === 'awaiting_confirmation'
        ? data.status
        : 'pending',
    version: typeof data.version === 'number' ? data.version : 1,
    customerConfirmation: mapPartyConfirmation(data.customerConfirmation),
    providerConfirmation: mapPartyConfirmation(data.providerConfirmation),
    changeRequest: mapChangeRequest(data.changeRequest),
    sharedWith: Array.isArray(data.sharedWith)
      ? data.sharedWith.filter((x): x is string => typeof x === 'string')
      : [],
    participantUids: Array.isArray(data.participantUids)
      ? data.participantUids.filter((x): x is string => typeof x === 'string')
      : [],
    inviteToken: typeof data.inviteToken === 'string' ? data.inviteToken : '',
  };
}

export async function syncUserProfile(user: User): Promise<UserProfile> {
  assertVerifiedUser(user);
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const cleanEmail = normalizeEmail(user.email);
  const cleanName =
    sanitizeText(user.displayName || cleanEmail.split('@')[0] || 'BAATPAKKI User', 120) ||
    'BAATPAKKI User';
  const cleanPhoto = sanitizeHttpsUrl(user.photoURL, 1024);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        name: cleanName,
        email: cleanEmail,
        photoURL: cleanPhoto,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const fresh = await getDoc(ref);
      const data = fresh.data() || {};
      return {
        uid: user.uid,
        name: cleanName,
        email: cleanEmail,
        photoURL: cleanPhoto,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    } else {
      const existing = snap.data();
      if (existing.name !== cleanName || existing.photoURL !== cleanPhoto) {
        await updateDoc(ref, {
          name: cleanName,
          photoURL: cleanPhoto,
          updatedAt: serverTimestamp(),
        });
      }
      return {
        uid: user.uid,
        name: cleanName,
        email: cleanEmail,
        photoURL: cleanPhoto,
        createdAt: toIsoString(existing.createdAt),
        updatedAt: toIsoString(existing.updatedAt),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToUserAgreements(
  user: User,
  onUpdate: (records: AgreementRecord[]) => void,
  onError: (error: unknown) => void
): () => void {
  assertVerifiedUser(user);
  const emailLower = normalizeEmail(user.email);
  const uidMap = new Map<string, AgreementRecord>();
  const sharedMap = new Map<string, AgreementRecord>();

  const emitMerged = () => {
    const combined = new Map<string, AgreementRecord>();
    uidMap.forEach((v, k) => combined.set(k, v));
    sharedMap.forEach((v, k) => combined.set(k, v));

    const sorted = Array.from(combined.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    onUpdate(sorted);
  };

  const qByUid = query(
    collection(db, 'agreements'),
    where('participantUids', 'array-contains', user.uid)
  );
  const unsubUid = onSnapshot(
    qByUid,
    (snapshot) => {
      uidMap.clear();
      snapshot.forEach((docSnap) => {
        uidMap.set(docSnap.id, mapDocToAgreement(docSnap.id, docSnap.data()));
      });
      emitMerged();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'agreements');
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );

  let unsubShared: () => void = () => {};
  if (emailLower) {
    const qByEmail = query(
      collection(db, 'agreements'),
      where('sharedWith', 'array-contains', emailLower)
    );
    unsubShared = onSnapshot(
      qByEmail,
      (snapshot) => {
        sharedMap.clear();
        snapshot.forEach((docSnap) => {
          const rec = mapDocToAgreement(docSnap.id, docSnap.data());
          // Client defense-in-depth: once 2 UIDs are bound, only accept if current user is in participantUids
          if (rec.participantUids.length < 2 || rec.participantUids.includes(user.uid)) {
            sharedMap.set(docSnap.id, rec);
          }
        });
        emitMerged();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'agreements');
        } catch (wrapped) {
          onError(wrapped);
        }
      }
    );
  }

  return () => {
    unsubUid();
    unsubShared();
  };
}

export async function createAgreementInFirestore(
  draft: AgreementDraft,
  user: User,
  existingRecords: AgreementRecord[]
): Promise<{ docId: string; agreementId: string }> {
  assertVerifiedUser(user);
  checkActionRateLimit(`create:${user.uid}`, 1500, 12);

  const userEmail = normalizeEmail(user.email);
  const agreementRef = doc(collection(db, 'agreements'));
  const docId = agreementRef.id;
  const agreementId = generateAgreementId(existingRecords);
  const inviteToken = generateInviteToken();

  const creatorRole: CreatorRole = draft.creatorRole === 'provider' ? 'provider' : 'customer';
  const rawCustomerEmail = normalizeEmail(draft.customerEmail);
  const rawProviderEmail = normalizeEmail(draft.providerEmail);

  const customerEmail =
    creatorRole === 'customer'
      ? userEmail
      : rawCustomerEmail === userEmail
      ? ''
      : rawCustomerEmail;

  const providerEmail =
    creatorRole === 'provider'
      ? userEmail
      : rawProviderEmail === userEmail
      ? ''
      : rawProviderEmail;

  if (customerEmail && !isValidEmail(customerEmail)) {
    throw new Error('Customer email address format is invalid.');
  }
  if (providerEmail && !isValidEmail(providerEmail)) {
    throw new Error('Provider email address format is invalid.');
  }

  const counterpartyEmail = creatorRole === 'customer' ? providerEmail : customerEmail;
  const sharedWith = counterpartyEmail ? [counterpartyEmail] : [];

  const creatorConfirmed = draft.creatorConfirmedOnSave !== false;
  const emptyConfirm = {
    confirmed: false,
    confirmedByUid: '',
    confirmedByEmail: '',
    confirmedAt: null,
    version: 0,
  };
  const creatorConfirmObj = creatorConfirmed
    ? {
        confirmed: true,
        confirmedByUid: user.uid,
        confirmedByEmail: userEmail,
        confirmedAt: serverTimestamp(),
        version: 1,
      }
    : emptyConfirm;

  const cleanTitle =
    sanitizeText(
      draft.title ||
        [draft.providerName, draft.serviceDescription].filter(Boolean).join(' – ') ||
        'Service Agreement',
      160
    ) || 'Service Agreement';
  const cleanService = sanitizeText(draft.serviceDescription || cleanTitle, 500) || cleanTitle;
  const cleanPrice =
    draft.agreedPrice !== null && Number.isFinite(draft.agreedPrice) && draft.agreedPrice >= 0
      ? Math.min(Math.round(draft.agreedPrice), 100000000)
      : null;
  const cleanDate = isValidISODate(draft.appointmentDate) ? draft.appointmentDate.trim() : '';

  const inviteRef = doc(db, 'agreementInvites', inviteToken);
  const expiresAtTs = Timestamp.fromMillis(Date.now() + INVITE_TTL_MS);
  const batch = writeBatch(db);

  batch.set(agreementRef, {
    agreementId,
    createdBy: user.uid,
    createdByEmail: userEmail,
    creatorRole,
    title: cleanTitle,
    customerName: sanitizeText(draft.customerName, 120),
    providerName: sanitizeText(draft.providerName, 120),
    customerEmail,
    providerEmail,
    serviceDescription: cleanService,
    agreedPrice: cleanPrice,
    additionalCharges: sanitizeText(draft.additionalCharges, 300),
    appointmentDate: cleanDate,
    appointmentTime: sanitizeText(draft.appointmentTime, 40),
    conditions: sanitizeText(draft.conditions, 500),
    notes: sanitizeText(draft.notes, 1000, true),
    originalTranscript: sanitizeText(draft.originalTranscript, 2000, true),
    language: draft.language,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    status: 'awaiting_confirmation',
    version: 1,
    customerConfirmation: creatorRole === 'customer' ? creatorConfirmObj : emptyConfirm,
    providerConfirmation: creatorRole === 'provider' ? creatorConfirmObj : emptyConfirm,
    changeRequest: {
      requested: false,
      message: '',
      requestedByUid: '',
      requestedByEmail: '',
      requestedAt: null,
    },
    sharedWith,
    participantUids: [user.uid],
    inviteToken,
  });

  batch.set(inviteRef, {
    inviteToken,
    agreementDocId: docId,
    agreementId,
    createdBy: user.uid,
    creatorName:
      sanitizeText(user.displayName || userEmail.split('@')[0] || 'BAATPAKKI User', 120) ||
      'BAATPAKKI User',
    invitedRole: creatorRole === 'customer' ? 'provider' : 'customer',
    title: cleanTitle,
    agreedPrice: cleanPrice,
    appointmentDate: cleanDate,
    restrictedToEmail: Boolean(counterpartyEmail),
    revoked: false,
    createdAt: serverTimestamp(),
    expiresAt: expiresAtTs,
  });

  try {
    await batch.commit();
    return { docId, agreementId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `agreements/${docId}`);
  }
}

export async function updateAgreementTermsInFirestore(
  current: AgreementRecord,
  draft: AgreementDraft,
  user: User
): Promise<void> {
  assertVerifiedUser(user);
  if (!isValidDocId(current.docId)) {
    throw new Error('Invalid agreement identifier.');
  }
  checkActionRateLimit(`edit:${current.docId}`, 1000, 15);

  const path = `agreements/${current.docId}`;
  const ref = doc(db, 'agreements', current.docId);

  const resetConfirm = {
    confirmed: false,
    confirmedByUid: '',
    confirmedByEmail: '',
    confirmedAt: null,
    version: 0,
  };

  const cleanTitle =
    sanitizeText(
      draft.title ||
        [draft.providerName, draft.serviceDescription].filter(Boolean).join(' – ') ||
        'Service Agreement',
      160
    ) || 'Service Agreement';
  const cleanService = sanitizeText(draft.serviceDescription || cleanTitle, 500) || cleanTitle;
  const cleanPrice =
    draft.agreedPrice !== null && Number.isFinite(draft.agreedPrice) && draft.agreedPrice >= 0
      ? Math.min(Math.round(draft.agreedPrice), 100000000)
      : null;
  const cleanDate = isValidISODate(draft.appointmentDate) ? draft.appointmentDate.trim() : '';

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('This agreement no longer exists.');
      }
      const serverData = mapDocToAgreement(snap.id, snap.data());
      if (serverData.version !== current.version) {
        throw new Error(
          `This agreement was already updated to version ${serverData.version}. Please review the latest terms before editing.`
        );
      }
      if (!getUserRoleOnAgreement(serverData, user)) {
        throw new Error('You are not authorized to modify this agreement.');
      }

      tx.update(ref, {
        title: cleanTitle,
        customerName: sanitizeText(draft.customerName, 120),
        providerName: sanitizeText(draft.providerName, 120),
        serviceDescription: cleanService,
        agreedPrice: cleanPrice,
        additionalCharges: sanitizeText(draft.additionalCharges, 300),
        appointmentDate: cleanDate,
        appointmentTime: sanitizeText(draft.appointmentTime, 40),
        conditions: sanitizeText(draft.conditions, 500),
        notes: sanitizeText(draft.notes, 1000, true),
        language: draft.language,
        version: serverData.version + 1,
        status: 'awaiting_confirmation',
        customerConfirmation: resetConfirm,
        providerConfirmation: resetConfirm,
        changeRequest: {
          requested: false,
          message: '',
          requestedByUid: '',
          requestedByEmail: '',
          requestedAt: null,
        },
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && !('code' in error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function inviteCounterpartyByEmail(
  current: AgreementRecord,
  counterpartyEmail: string,
  user: User
): Promise<void> {
  assertVerifiedUser(user);
  if (!isValidDocId(current.docId)) {
    throw new Error('Invalid agreement identifier.');
  }
  const emailLower = normalizeEmail(counterpartyEmail);
  if (!isValidEmail(emailLower)) {
    throw new Error('Please enter a valid email address.');
  }
  if (emailLower === normalizeEmail(user.email) || emailLower === current.createdByEmail) {
    throw new Error('You cannot invite your own email as the second party.');
  }
  checkActionRateLimit(`inviteEmail:${current.docId}`, 1500, 10);

  const path = `agreements/${current.docId}`;
  const ref = doc(db, 'agreements', current.docId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('This agreement no longer exists.');
      }
      const serverData = mapDocToAgreement(snap.id, snap.data());
      if (serverData.createdBy !== user.uid) {
        throw new Error('Only the agreement creator can invite the second party by email.');
      }
      if (serverData.status === 'confirmed') {
        throw new Error('This agreement is already confirmed and participant emails are locked.');
      }
      if (serverData.participantUids.length >= 2) {
        throw new Error('A second party has already joined this agreement.');
      }

      const patch: Record<string, unknown> = {
        sharedWith: [emailLower],
        updatedAt: serverTimestamp(),
      };

      if (serverData.creatorRole === 'customer') {
        patch.providerEmail = emailLower;
        patch.customerEmail = serverData.customerEmail;
      } else {
        patch.customerEmail = emailLower;
        patch.providerEmail = serverData.providerEmail;
      }

      tx.update(ref, patch);
    });
  } catch (error) {
    if (error instanceof Error && !('code' in error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function revokeAndRotateInviteLink(
  current: AgreementRecord,
  user: User
): Promise<string> {
  assertVerifiedUser(user);
  if (!isValidDocId(current.docId)) {
    throw new Error('Invalid agreement identifier.');
  }
  checkActionRateLimit(`rotateInvite:${current.docId}`, 2000, 8);

  const agreementRef = doc(db, 'agreements', current.docId);
  const newToken = generateInviteToken();
  const newInviteRef = doc(db, 'agreementInvites', newToken);
  const expiresAtTs = Timestamp.fromMillis(Date.now() + INVITE_TTL_MS);

  try {
    await runTransaction(db, async (tx) => {
      const agreementSnap = await tx.get(agreementRef);
      if (!agreementSnap.exists()) {
        throw new Error('Agreement no longer exists.');
      }
      const serverData = mapDocToAgreement(agreementSnap.id, agreementSnap.data());
      if (serverData.createdBy !== user.uid) {
        throw new Error('Only the creator can revoke or regenerate the invite link.');
      }
      if (serverData.status === 'confirmed') {
        throw new Error('Confirmed agreements cannot rotate invite links.');
      }
      if (serverData.participantUids.length >= 2) {
        throw new Error('The second party has already joined this agreement.');
      }

      const oldToken = serverData.inviteToken;
      if (oldToken && isValidInviteToken(oldToken)) {
        const oldInviteRef = doc(db, 'agreementInvites', oldToken);
        const oldInviteSnap = await tx.get(oldInviteRef);
        if (oldInviteSnap.exists() && oldInviteSnap.data().revoked !== true) {
          tx.update(oldInviteRef, { revoked: true });
        }
      }

      const counterpartyEmail =
        serverData.creatorRole === 'customer'
          ? serverData.providerEmail
          : serverData.customerEmail;

      tx.set(newInviteRef, {
        inviteToken: newToken,
        agreementDocId: serverData.docId,
        agreementId: serverData.agreementId,
        createdBy: user.uid,
        creatorName:
          sanitizeText(
            user.displayName || serverData.createdByEmail.split('@')[0] || 'BAATPAKKI User',
            120
          ) || 'BAATPAKKI User',
        invitedRole: serverData.creatorRole === 'customer' ? 'provider' : 'customer',
        title: sanitizeText(serverData.title, 160) || 'Service Agreement',
        agreedPrice: serverData.agreedPrice,
        appointmentDate: isValidISODate(serverData.appointmentDate)
          ? serverData.appointmentDate
          : '',
        restrictedToEmail: Boolean(counterpartyEmail),
        revoked: false,
        createdAt: serverTimestamp(),
        expiresAt: expiresAtTs,
      });

      tx.update(agreementRef, {
        inviteToken: newToken,
        updatedAt: serverTimestamp(),
      });
    });

    return newToken;
  } catch (error) {
    if (error instanceof Error && !('code' in error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `agreements/${current.docId}`);
  }
}

export function getUserRoleOnAgreement(
  record: AgreementRecord,
  user: Pick<User, 'uid' | 'email'> & { emailVerified?: boolean }
): 'customer' | 'provider' | null {
  if (!user.uid || !isValidEmail(user.email)) return null;
  if (user.emailVerified === false) return null;

  const userEmail = normalizeEmail(user.email);
  if (record.createdBy === user.uid) {
    return record.creatorRole;
  }

  // Once 2 UIDs are bound, reject anyone whose UID is not in participantUids
  if (record.participantUids.length >= 2 && !record.participantUids.includes(user.uid)) {
    return null;
  }

  if (userEmail !== record.createdByEmail) {
    const isListedOrInvited =
      record.participantUids.includes(user.uid) ||
      record.sharedWith.includes(userEmail) ||
      (record.creatorRole === 'customer' && record.providerEmail === userEmail) ||
      (record.creatorRole === 'provider' && record.customerEmail === userEmail);

    if (!isListedOrInvited) return null;

    if (
      record.creatorRole === 'customer' &&
      (!record.providerEmail || record.providerEmail === userEmail)
    ) {
      return 'provider';
    }
    if (
      record.creatorRole === 'provider' &&
      (!record.customerEmail || record.customerEmail === userEmail)
    ) {
      return 'customer';
    }
  }
  return null;
}

export function resolveConfirmationUpdate(
  serverData: AgreementRecord,
  user: Pick<User, 'uid' | 'email' | 'emailVerified'>
): {
  role: 'customer' | 'provider';
  nextStatus: 'confirmed' | 'awaiting_confirmation';
  shouldBindParticipantUid: boolean;
} {
  if (!user.uid || !user.emailVerified || !isValidEmail(user.email)) {
    throw new Error('A verified Google account is required to confirm.');
  }
  if (serverData.status === 'confirmed') {
    throw new Error('This agreement is already confirmed by both parties.');
  }

  const role = getUserRoleOnAgreement(serverData, user);
  if (!role) {
    throw new Error('You are not authorized to confirm this agreement.');
  }

  const myConfirmation =
    role === 'customer' ? serverData.customerConfirmation : serverData.providerConfirmation;
  if (myConfirmation.confirmed && myConfirmation.version === serverData.version) {
    throw new Error(`You have already confirmed version ${serverData.version} of this agreement.`);
  }

  const otherConfirmedAtSameVersion =
    role === 'customer'
      ? serverData.providerConfirmation.confirmed &&
        serverData.providerConfirmation.version === serverData.version
      : serverData.customerConfirmation.confirmed &&
        serverData.customerConfirmation.version === serverData.version;

  const shouldBindParticipantUid =
    !serverData.participantUids.includes(user.uid) &&
    serverData.participantUids.length === 1 &&
    serverData.createdBy !== user.uid;

  return {
    role,
    nextStatus: otherConfirmedAtSameVersion ? 'confirmed' : 'awaiting_confirmation',
    shouldBindParticipantUid,
  };
}

export async function confirmAgreementParty(
  current: AgreementRecord,
  user: User
): Promise<'confirmed' | 'awaiting_confirmation'> {
  assertVerifiedUser(user);
  if (!isValidDocId(current.docId)) {
    throw new Error('Invalid agreement identifier.');
  }
  checkActionRateLimit(`confirm:${current.docId}:${user.uid}`, 1000, 10);

  const userEmail = normalizeEmail(user.email);
  const path = `agreements/${current.docId}`;
  const ref = doc(db, 'agreements', current.docId);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('This agreement no longer exists.');
      }
      const serverData = mapDocToAgreement(snap.id, snap.data());
      if (serverData.version !== current.version) {
        throw new Error(
          `This agreement was updated to version ${serverData.version}. Please review the latest terms before confirming.`
        );
      }

      const { role, nextStatus, shouldBindParticipantUid } = resolveConfirmationUpdate(
        serverData,
        user
      );

      const confirmPayload = {
        confirmed: true,
        confirmedByUid: user.uid,
        confirmedByEmail: userEmail,
        confirmedAt: serverTimestamp(),
        version: serverData.version,
      };

      const patch: Record<string, unknown> = {
        status: nextStatus,
        changeRequest: {
          requested: false,
          message: '',
          requestedByUid: '',
          requestedByEmail: '',
          requestedAt: null,
        },
        updatedAt: serverTimestamp(),
      };

      if (shouldBindParticipantUid) {
        patch.participantUids = [serverData.participantUids[0], user.uid];
      }

      if (role === 'customer') {
        patch.customerConfirmation = confirmPayload;
      } else {
        patch.providerConfirmation = confirmPayload;
      }

      tx.update(ref, patch);
      return nextStatus;
    });
  } catch (error) {
    if (error instanceof Error && !('code' in error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function requestAgreementCorrections(
  current: AgreementRecord,
  user: User,
  message: string
): Promise<void> {
  assertVerifiedUser(user);
  if (!isValidDocId(current.docId)) {
    throw new Error('Invalid agreement identifier.');
  }
  const cleanMsg = sanitizeText(message, 500, true);
  if (!cleanMsg) {
    throw new Error('Please describe the correction you are requesting.');
  }
  checkActionRateLimit(`changeReq:${current.docId}:${user.uid}`, 1500, 10);

  const path = `agreements/${current.docId}`;
  const ref = doc(db, 'agreements', current.docId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('This agreement no longer exists.');
      }
      const serverData = mapDocToAgreement(snap.id, snap.data());
      if (serverData.status === 'confirmed') {
        throw new Error(
          'This agreement is already confirmed. Use "Edit" to propose an amended version instead.'
        );
      }
      if (serverData.version !== current.version) {
        throw new Error(
          `This agreement was updated to version ${serverData.version}. Please review the latest terms first.`
        );
      }
      if (!getUserRoleOnAgreement(serverData, user)) {
        throw new Error('You are not authorized to request changes on this agreement.');
      }

      tx.update(ref, {
        status: 'changes_requested',
        changeRequest: {
          requested: true,
          message: cleanMsg,
          requestedByUid: user.uid,
          requestedByEmail: normalizeEmail(user.email),
          requestedAt: serverTimestamp(),
        },
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && !('code' in error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAgreementInFirestore(record: AgreementRecord, user: User): Promise<void> {
  assertVerifiedUser(user);
  if (!isValidDocId(record.docId)) {
    throw new Error('Invalid agreement identifier.');
  }
  if (record.createdBy !== user.uid) {
    throw new Error('Only the creator can delete an agreement.');
  }

  const path = `agreements/${record.docId}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'agreements', record.docId));
  if (record.inviteToken && isValidInviteToken(record.inviteToken)) {
    batch.delete(doc(db, 'agreementInvites', record.inviteToken));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchInvitePreview(
  inviteToken: string
): Promise<AgreementInvitePreview | null> {
  const cleanToken = sanitizeText(inviteToken, 128);
  if (!isValidInviteToken(cleanToken)) return null;
  const path = `agreementInvites/${cleanToken}`;
  try {
    const snap = await getDoc(doc(db, 'agreementInvites', cleanToken));
    if (!snap.exists()) return null;
    const data = snap.data();
    const expiresAtIso = toIsoString(data.expiresAt);
    const isExpired = data.expiresAt ? new Date(expiresAtIso).getTime() <= Date.now() : true;
    if (Boolean(data.revoked) || isExpired) {
      return null;
    }
    return {
      inviteToken: cleanToken,
      agreementDocId: typeof data.agreementDocId === 'string' ? data.agreementDocId : '',
      agreementId: typeof data.agreementId === 'string' ? data.agreementId : '',
      createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
      creatorName: typeof data.creatorName === 'string' ? data.creatorName : '',
      invitedRole: data.invitedRole === 'customer' ? 'customer' : 'provider',
      title: typeof data.title === 'string' ? data.title : '',
      agreedPrice: typeof data.agreedPrice === 'number' ? data.agreedPrice : null,
      appointmentDate: typeof data.appointmentDate === 'string' ? data.appointmentDate : '',
      restrictedToEmail: Boolean(data.restrictedToEmail),
      revoked: Boolean(data.revoked),
      createdAt: toIsoString(data.createdAt),
      expiresAt: expiresAtIso,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (msg.includes('permission-denied') || msg.includes('missing or insufficient permissions')) {
      // Expired, revoked, or nonexistent invite docs return null cleanly for UI display
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function acceptInviteLink(
  invite: AgreementInvitePreview,
  user: User
): Promise<void> {
  assertVerifiedUser(user);
  if (!isValidInviteToken(invite.inviteToken) || !isValidDocId(invite.agreementDocId)) {
    throw new Error('Invalid invitation link.');
  }
  checkActionRateLimit(`claim:${invite.inviteToken}:${user.uid}`, 1500, 6);

  const userEmail = normalizeEmail(user.email);
  if (invite.createdBy === user.uid) {
    return;
  }

  const inviteRef = doc(db, 'agreementInvites', invite.inviteToken);
  const claimRef = doc(db, 'agreementInvites', invite.inviteToken, 'claims', user.uid);
  const agreementRef = doc(db, 'agreements', invite.agreementDocId);

  try {
    await runTransaction(db, async (tx) => {
      const inviteSnap = await tx.get(inviteRef);
      if (!inviteSnap.exists()) {
        throw new Error('This invitation link is no longer valid.');
      }
      const inviteData = inviteSnap.data();
      const expiresMs =
        inviteData.expiresAt instanceof Timestamp
          ? inviteData.expiresAt.toMillis()
          : new Date(toIsoString(inviteData.expiresAt)).getTime();
      if (inviteData.revoked === true || expiresMs <= Date.now()) {
        throw new Error('This invitation link has expired or been revoked by the creator.');
      }

      const agreementSnap = await tx.get(agreementRef);
      if (!agreementSnap.exists()) {
        throw new Error('This agreement no longer exists.');
      }
      const serverData = mapDocToAgreement(agreementSnap.id, agreementSnap.data());
      if (serverData.inviteToken !== invite.inviteToken) {
        throw new Error('This invitation link has been rotated and is no longer active.');
      }
      if (serverData.createdBy === user.uid || serverData.createdByEmail === userEmail) {
        throw new Error('You cannot join your own agreement as the second party.');
      }
      if (serverData.status === 'confirmed') {
        throw new Error('This agreement is already confirmed.');
      }
      if (serverData.participantUids.includes(user.uid)) {
        return; // Already joined
      }
      if (serverData.participantUids.length >= 2) {
        throw new Error(
          'This agreement has already been claimed by another participant and cannot accept a third user.'
        );
      }

      const expectedEmail =
        serverData.creatorRole === 'customer'
          ? serverData.providerEmail
          : serverData.customerEmail;
      if (expectedEmail && expectedEmail !== userEmail) {
        throw new Error(
          'This invitation is restricted to a different Google email address. Please sign in with the invited account.'
        );
      }

      tx.set(claimRef, {
        uid: user.uid,
        email: userEmail,
        claimedAt: serverTimestamp(),
      });

      const agreementPatch: Record<string, unknown> = {
        participantUids: [serverData.participantUids[0], user.uid],
        sharedWith: [userEmail],
        updatedAt: serverTimestamp(),
      };

      if (serverData.creatorRole === 'customer') {
        agreementPatch.providerEmail = userEmail;
        agreementPatch.customerEmail = serverData.customerEmail;
      } else {
        agreementPatch.customerEmail = userEmail;
        agreementPatch.providerEmail = serverData.providerEmail;
      }

      tx.update(agreementRef, agreementPatch);
    });
  } catch (error) {
    if (error instanceof Error && !('code' in error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `agreements/${invite.agreementDocId}`);
  }
}
