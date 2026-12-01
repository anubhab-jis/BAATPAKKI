# Security Summary

**Reviewed Files**: 19
**Issues Resolved**: 11

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unlimited Invite Claims (3rd-Party Join) | `firestore.rules` | 250 | Link-based invite claims allowed `participantUids` up to 10 users and did not verify a pre-assigned counterparty email. | High | Fixed | Capped `participantUids` and `sharedWith` to 2 parties (`1 -> 2` transition) and enforced verified email matching against pre-assigned `customerEmail` / `providerEmail`. |
| Missing Invite Expiration & Revocation | `firestore.rules`, `src/services/firestoreAgreements.ts`, `src/components/ShareModal.tsx` | 351 | Invitation tokens had no expiration timestamp and could not be revoked or rotated once shared. | High | Fixed | Added 7-day `expiresAt` timestamps, `revoked` state enforcement in Firestore Rules, and a creator-only transactional `revokeAndRotateInviteLink` action. |
| Post-Confirmation Tampering & Party Swapping | `firestore.rules`, `src/components/AgreementsScreen.tsx` | 261 | Creator email-invite updates, change requests, and edits could mutate `confirmed` agreements or swap `customerEmail` / `providerEmail` / `sharedWith`. | High | Fixed | Blocked join, email-invite, change-request, and link-rotation actions when `status == 'confirmed'`; removed email/`sharedWith` keys from term edits (`Action 6`); required complete reset of both confirmation maps on version bump. |
| Duplicate Version Confirmations | `firestore.rules`, `src/services/firestoreAgreements.ts` | 270 | A participant could re-confirm the same agreement version repeatedly, overwriting `confirmedAt`. | Medium | Fixed | Added server-side and transactional guards rejecting confirmation writes when that party already confirmed the current `version`. |
| Concurrent Update Race Conditions | `src/services/firestoreAgreements.ts` | 365 | Agreement edits, confirmations, change requests, invites, and link claims used non-transactional `updateDoc` / `writeBatch` calls against stale React state. | High | Fixed | Converted all agreement state transitions to atomic Firestore `runTransaction` calls verifying live server `version`, `status`, and invite validity. |
| Email-Invited Confirmation UID Binding | `firestore.rules`, `src/services/firestoreAgreements.ts` | 270 | An email-invited participant confirming before clicking an invite link left `participantUids` at length 1. | Medium | Fixed | Bound the verified counterparty UID into `participantUids` atomically during their first confirmation. |
| Unverified Email Client Gate | `src/App.tsx` | 168 | Client auth listener allowed signed-in accounts before verifying `user.emailVerified`. | Medium | Fixed | Enforced `user.emailVerified` on auth state changes and signed out unverified sessions before dashboard access. |
| Unvalidated URL Params & Weak Token Fallback | `src/App.tsx`, `src/utils/storage.ts`, `src/utils/security.ts` | 62 | URL `?invite=` / `?token=` query values lacked format checks and `generateInviteToken` had a `Math.random()` fallback. | Medium | Fixed | Added strict regex validation on URL parameters, strict email regex checks, control-character sanitization, HTTPS avatar URL validation, and rejection-sampled `crypto.getRandomValues` 32-char tokens. |
| Raw PII in Error Logs | `src/firebase.ts`, `src/components/ErrorBoundary.tsx` | 60 | Error handlers printed unmasked user email addresses and provider metadata to the browser console. | Medium | Fixed | Masked email local-parts via `maskEmail` in `handleFirestoreError` and sanitized `ErrorBoundary` console logs. |
| Missing Client Rate Limiting | `src/utils/security.ts`, `src/services/firestoreAgreements.ts`, `src/App.tsx` | 73 | Rapid double-clicks or scripted loops could trigger repeated sign-in, creation, invite, and edit writes. | Low | Fixed | Added sliding-window cooldown rate-limiting (`checkActionRateLimit`) on sign-in, agreement creation, edits, invites, confirmations, and link rotation. |
| Transitive Dependency Advisory (`@grpc/grpc-js`) | `package.json`, `bun.lock` | — | `bun audit` flagged `@grpc/grpc-js@1.9.16` (1 high, 1 low) nested inside `firebase` Node gRPC transport. | Low | Needs Follow-Up | Browser runtime uses Firestore WebChannel rather than Node gRPC; monitor upstream `firebase` SDK releases for `@grpc/grpc-js >= 1.13.6`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Authentication & Session Gate | `src/App.tsx`, `firestore.rules` | Requires verified Google Sign-In (`emailVerified === true` client-side and `request.auth.token.email_verified == true` server-side) before reading or writing any Firestore data. |
| User PII Isolation | `firestore.rules` | `/users/{userId}` denies `list` and `delete`, and restricts `get`/`create`/`update` strictly to `request.auth.uid == userId`. |
| Two-Party Integrity & Anti-Impersonation | `firestore.rules`, `src/services/firestoreAgreements.ts` | `createdBy`, `createdByEmail`, and `creatorRole` are immutable; each party can only write their own confirmation map with `confirmedByUid == request.auth.uid` and `confirmedAt == request.time`. |
| XSS & Injection Defense | `src/components/*`, `src/utils/security.ts` | React JSX text rendering escapes all user/transcript fields with zero `dangerouslySetInnerHTML` or `innerHTML` sinks; `photoURL` is restricted to `https://` URLs. |
| Invitation Enumeration Protection | `firestore.rules` | `agreementInvites` and `claims` disable `list` queries (`allow list: if false`) and require possession of 32-character CSPRNG tokens. |

## PoC Verification

### 1. Third-Party Joining & Pre-Assigned Email Bypass
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Participant Cap & Email Verification on Invite Claim |
| Impact | High |
| Affected File | `firestore.rules:275-320` |
| Test Scenario | User C (`attacker@example.com`) obtains an invite link after User B already joined, or tries to claim an invite pre-assigned to `provider.b@example.com`. |

#### How It Was Fixed
`Action 1` in `firestore.rules` and `acceptInviteLink` in `src/services/firestoreAgreements.ts` now require `existing().participantUids.size() == 1`, `incoming().participantUids.size() == 2`, and `userEmailLower() == existing().providerEmail` (or `customerEmail`) whenever a counterparty email is already set.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User C submits an invite claim batch or transaction against `/agreements/{docId}` | Request enters `Action 1` in `firestore.rules` and `acceptInviteLink` |
| 2 | `acceptInviteLink` (`src/services/firestoreAgreements.ts:641`) and `firestore.rules:280` evaluate `participantUids.size() == 1` and email match | Participant cap and email equality check fail |
| 3 | Firestore rejects the write and rolls back the atomic `claims/{uid}` write | **Handled Safely** |

#### Conclusion
**Fix Verified** - Neither a third user after two-party pairing nor a mismatched email user can join an agreement via an invitation link.

### 2. Expired or Revoked Invitation Token Reuse
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Token Expiration & Revocation Enforcement |
| Impact | High |
| Affected File | `firestore.rules:422-485` |
| Test Scenario | A third party or former recipient attempts to preview or claim an invite token after `expiresAt` has passed or after the creator revoked/rotated the link (`revoked == true`). |

#### How It Was Fixed
`agreementInvites/{inviteToken}` now stores `expiresAt` (7 days) and `revoked: false`. `get`, `claims` `create`, and `Action 1` join all verify `!invite.revoked && request.time < invite.expiresAt` on the server.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Recipient opens `?invite=<docId>&token=<oldToken>` after revocation or expiry | `fetchInvitePreview` queries `/agreementInvites/{oldToken}` |
| 2 | `firestore.rules:427` evaluates `!existing().revoked && request.time < existing().expiresAt` | Server denies read (`PERMISSION_DENIED`) and `claims`/`Action 1` deny any direct write |
| 3 | Client displays invalid/expired/revoked banner in `InviteClaimModal` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Revoked and expired invitation tokens are rejected by Firestore Security Rules across read, claim, and join operations.

### 3. Post-Confirmation Tampering & Concurrent Update Race
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unchecked Post-Confirmation Mutations & Non-Transactional Updates |
| Impact | High |
| Affected File | `firestore.rules:322-415`, `src/services/firestoreAgreements.ts:365-580` |
| Test Scenario | A user attempts to modify a confirmed agreement without resetting confirmations, swap `providerEmail` post-confirmation, confirm the same version twice, or confirm stale `v1` concurrently while `v2` is being saved. |

#### How It Was Fixed
Firestore Rules block `Action 1`, `Action 2`, `Action 3`, `Action 4`, `Action 5`, and `Action 7` whenever `existing().status == 'confirmed'`, block duplicate same-version confirmations, keep emails/`sharedWith` immutable in `Action 6`, and require `runTransaction` version checks (`serverData.version === current.version`) on all client updates.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Concurrent or unauthorized write targets a `confirmed` or version-bumped agreement | Request reaches `runTransaction` (`src/services/firestoreAgreements.ts:460`) and `firestore.rules` |
| 2 | Live `serverData.version !== current.version` or `status == 'confirmed'` / `isEmptyConfirmationMap` rule triggers | Transaction aborts or Firestore rejects with `PERMISSION_DENIED` |
| 3 | User is prompted to review the latest version; existing confirmation integrity remains intact | **Handled Safely** |

#### Conclusion
**Fix Verified** - Confirmed agreements cannot be silently altered, duplicate confirmations are rejected, and simultaneous version updates are serialized safely via transactions.

### 4. Script Payload & Unsafe URL Input
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsanitized User Input / Unsafe URL Handling |
| Impact | Medium |
| Affected File | `src/utils/security.ts:31-65`, `src/components/UserProfileModal.tsx:19` |
| Test Scenario | Attacker submits `<img src=x onerror=alert(1)>` in agreement fields or `javascript:alert(1)` in a profile `photoURL`. |

#### How It Was Fixed
All text fields pass through `sanitizeText` (removing ASCII control chars and clamping length) and render exclusively via escaped React JSX text nodes; `photoURL` is validated by `sanitizeHttpsUrl` in both `syncUserProfile` and `UserProfileModal`, and rejected by `firestore.rules` (`matches('^https://.*')`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Script string or `javascript:` URI enters form/profile state | Routed to `sanitizeText` / `sanitizeHttpsUrl` (`src/utils/security.ts`) |
| 2 | Non-`https://` URLs return `""` and React renders text values as literal strings | No script execution or unsafe URI sink occurs |
| 3 | Output rendered safely in UI and stored within blueprint bounds | **Handled Safely** |

#### Conclusion
**Fix Verified** - Script payloads and `javascript:` URIs cannot execute in the browser or bypass Firestore schema bounds.
