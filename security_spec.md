# BAATPAKKI Security Specification (Phase 0)

## 1. Data Invariants

1. **Authentication & Verification**: No unauthenticated or unverified user (`request.auth == null || request.auth.token.email_verified != true`) may read, list, create, update, or delete any document.
2. **PII Isolation (`users`)**: User profiles containing emails may only be read or written by the owning user (`request.auth.uid == userId`). Blanket `list` on `/users` is denied.
3. **Participant-Only Agreement Access**: An agreement in `/agreements/{agreementDocId}` may only be read, listed, or updated by its `createdBy` UID, a UID in `participantUids`, or a verified email matching `customerEmail`, `providerEmail`, or `sharedWith`.
4. **Independent Two-Party Confirmation**:
   - No user may create an agreement directly in `status == 'confirmed'`.
   - No user may set the other party's confirmation (`customerConfirmation` or `providerConfirmation`) to `confirmed: true` or forge `confirmedByUid != request.auth.uid`.
   - `status` may become `'confirmed'` ONLY when BOTH `customerConfirmation.confirmed == true` and `providerConfirmation.confirmed == true` at the current `version`.
5. **Version & Edit Reset**: Editing any core agreement term (`title`, `serviceDescription`, `agreedPrice`, `additionalCharges`, `appointmentDate`, `appointmentTime`, `conditions`, `notes`, `customerName`, `providerName`) MUST increment `version == existing.version + 1`, reset BOTH `customerConfirmation.confirmed = false` and `providerConfirmation.confirmed = false`, and set `status = 'awaiting_confirmation'`.
6. **Atomic Invite Link Claiming, Expiry & Revocation**: Joining an agreement via shareable link requires an atomic batch/transaction write creating `/agreementInvites/{inviteToken}/claims/{uid}` alongside updating `participantUids` (strictly `1 -> 2` participants) and `sharedWith`. Invite tokens expire automatically (`expiresAt`), can be revoked/rotated by the creator (`revoked: true`), and enforce counterparty email matching when an email was pre-assigned.
7. **Temporal & ID Integrity**: `createdAt` and `updatedAt` are validated strictly against `request.time`. All path IDs match `^[a-zA-Z0-9_\-]+$` and bounded string lengths.
8. **Duplicate & Post-Confirmation Locks**: Parties cannot confirm the same `version` twice, cannot mutate emails/invites or call `requestChanges` once `status == 'confirmed'`, and cannot alter `customerEmail`/`providerEmail`/`sharedWith` during term amendments (`Action 6`).

## 2. The "Dirty Dozen" Attack Payloads

1. **Unauthenticated Read**: Anonymous client attempts `getDoc(doc(db, 'agreements', 'id1'))` -> MUST fail (`PERMISSION_DENIED`).
2. **Unverified Email Spoof**: Signed-in user with `email_verified: false` attempts `setDoc` or `updateDoc` -> MUST fail (`PERMISSION_DENIED`).
3. **Cross-User PII Scrape**: Authenticated user B attempts `getDoc(doc(db, 'users', 'userA_uid'))` or `getDocs(collection(db, 'users'))` -> MUST fail (`PERMISSION_DENIED`).
4. **UID Spoofing on Create**: User B creates agreement with `createdBy: 'userA_uid'` -> MUST fail (`PERMISSION_DENIED`).
5. **Pre-Confirmed Agreement Creation**: Creator attempts `setDoc` on new agreement with `status: 'confirmed'` and both confirmations `true` -> MUST fail (`PERMISSION_DENIED`).
6. **Shadow Field Injection**: Creator adds `"isVerified": true` or `"adminOverride": true` in payload -> MUST fail via `hasOnly` (`PERMISSION_DENIED`).
7. **Confirming on Behalf of Other Party**: Customer updates `providerConfirmation: { confirmed: true, ... }` -> MUST fail (`PERMISSION_DENIED`).
8. **Silent Edit Without Resetting Confirmations**: Creator changes `agreedPrice` from `500` to `1500` while keeping `status: 'confirmed'` and `version` unchanged -> MUST fail (`PERMISSION_DENIED`).
9. **Unauthorized Invite Claim**: Random user C knows `agreementDocId` (but NOT `inviteToken`) and tries `updateDoc` adding themselves to `participantUids` -> MUST fail (`PERMISSION_DENIED` because `/claims/userC` does not exist for `existing().inviteToken`).
10. **Invite Enumeration**: Random user runs `getDocs(collection(db, 'agreementInvites'))` -> MUST fail (`allow list: if false`).
11. **Non-Creator Deletion**: Invited party B attempts `deleteDoc(doc(db, 'agreements', 'id1'))` -> MUST fail (`PERMISSION_DENIED`).
12. **Resource / ID Poisoning**: User submits a 2,000-character document ID or 100KB `serviceDescription` -> MUST fail (`PERMISSION_DENIED`).
