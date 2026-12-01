import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  getUserRoleOnAgreement,
  resolveConfirmationUpdate,
} from '../services/firestoreAgreements';
import type { AgreementRecord } from '../types/agreement';
import {
  checkActionRateLimit,
  isValidDocId,
  isValidEmail,
  isValidISODate,
  isValidInviteToken,
  maskEmail,
  resetRateLimitsForTest,
  sanitizeHttpsUrl,
  sanitizeText,
} from './security';
import { generateInviteToken } from './storage';

function makeBaseAgreement(overrides: Partial<AgreementRecord> = {}): AgreementRecord {
  return {
    docId: 'doc_12345',
    agreementId: 'BP-2026-1001',
    createdBy: 'uid_customer_a',
    createdByEmail: 'customer.a@example.com',
    creatorRole: 'customer',
    title: 'Plumber – Bathroom tap repair',
    customerName: 'Aarav',
    providerName: 'Ramesh (Plumber)',
    customerEmail: 'customer.a@example.com',
    providerEmail: 'provider.b@example.com',
    serviceDescription: 'Bathroom tap repair',
    agreedPrice: 500,
    additionalCharges: 'Parts extra',
    appointmentDate: '2026-12-02',
    appointmentTime: '10:00 AM',
    conditions: 'Payment via UPI',
    notes: '',
    originalTranscript: 'Kal plumber ko bhejna 500 rupaye',
    language: 'hi-IN',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    status: 'awaiting_confirmation',
    version: 1,
    customerConfirmation: {
      confirmed: true,
      confirmedByUid: 'uid_customer_a',
      confirmedByEmail: 'customer.a@example.com',
      confirmedAt: '2026-12-01T10:00:00.000Z',
      version: 1,
    },
    providerConfirmation: {
      confirmed: false,
      confirmedByUid: '',
      confirmedByEmail: '',
      confirmedAt: null,
      version: 0,
    },
    changeRequest: {
      requested: false,
      message: '',
      requestedByUid: '',
      requestedByEmail: '',
      requestedAt: null,
    },
    sharedWith: ['provider.b@example.com'],
    participantUids: ['uid_customer_a'],
    inviteToken: 'AbCdEfGhIjKlMnOpQrStUvWxYz123456',
    ...overrides,
  };
}

test('Security input validation rejects malformed emails, tokens, doc IDs, and unsafe URLs', () => {
  assert.equal(isValidEmail('rahul@gmail.com'), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidEmail('bad@'), false);
  assert.equal(isValidEmail('a@b.c'), false);

  assert.equal(isValidInviteToken('AbCdEfGhIjKlMnOpQrStUvWxYz123456'), true);
  assert.equal(isValidInviteToken('short'), false);
  assert.equal(isValidInviteToken('../../etc/passwd'), false);
  assert.equal(isValidInviteToken('<script>alert(1)</script>'), false);

  assert.equal(isValidDocId('doc_123-ABC'), true);
  assert.equal(isValidDocId('../agreements/other'), false);
  assert.equal(isValidDocId(''), false);

  assert.equal(isValidISODate('2026-12-02'), true);
  assert.equal(isValidISODate('02/12/2026'), false);

  assert.equal(sanitizeHttpsUrl('https://lh3.googleusercontent.com/avatar.png'), 'https://lh3.googleusercontent.com/avatar.png');
  assert.equal(sanitizeHttpsUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeHttpsUrl('http://insecure.example.com/a.png'), '');
});

test('Sanitize text strips control chars, enforces bounds, and preserves plain text without HTML execution', () => {
  const payload = '<img src=x onerror=alert(1)>\u0000\u0007';
  const cleaned = sanitizeText(payload, 120);
  assert.equal(cleaned.includes('\u0000'), false);
  assert.equal(cleaned.includes('\u0007'), false);
  assert.equal(cleaned.length <= 120, true);

  const oversized = 'A'.repeat(1000);
  assert.equal(sanitizeText(oversized, 160).length, 160);
});

test('Invite token generator produces 32-char CSPRNG URL-safe tokens with zero collisions', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 500; i++) {
    const token = generateInviteToken();
    assert.equal(token.length, 32);
    assert.equal(isValidInviteToken(token), true);
    assert.equal(seen.has(token), false);
    seen.add(token);
  }
});

test('Role resolution blocks unverified users, unrelated users, and 3rd parties after 2-party lock', () => {
  const rec = makeBaseAgreement({
    participantUids: ['uid_customer_a', 'uid_provider_b'],
  });

  // Authorized customer & provider
  assert.equal(
    getUserRoleOnAgreement(rec, {
      uid: 'uid_customer_a',
      email: 'customer.a@example.com',
      emailVerified: true,
    }),
    'customer'
  );
  assert.equal(
    getUserRoleOnAgreement(rec, {
      uid: 'uid_provider_b',
      email: 'provider.b@example.com',
      emailVerified: true,
    }),
    'provider'
  );

  // Unverified email rejected
  assert.equal(
    getUserRoleOnAgreement(rec, {
      uid: 'uid_provider_b',
      email: 'provider.b@example.com',
      emailVerified: false,
    }),
    null
  );

  // Third party rejected even if email matches sharedWith once 2 UIDs are bound
  assert.equal(
    getUserRoleOnAgreement(rec, {
      uid: 'uid_attacker_c',
      email: 'provider.b@example.com',
      emailVerified: true,
    }),
    null
  );

  // Uninvited user rejected before 2nd party joins
  const openRec = makeBaseAgreement({ participantUids: ['uid_customer_a'] });
  assert.equal(
    getUserRoleOnAgreement(openRec, {
      uid: 'uid_attacker_c',
      email: 'attacker.c@example.com',
      emailVerified: true,
    }),
    null
  );
});

test('Confirmation state machine blocks duplicate confirmations, impersonation, and post-confirmation writes', () => {
  const rec = makeBaseAgreement();

  // Duplicate confirmation by customer on v1 is blocked
  assert.throws(
    () =>
      resolveConfirmationUpdate(rec, {
        uid: 'uid_customer_a',
        email: 'customer.a@example.com',
        emailVerified: true,
      }),
    /already confirmed/i
  );

  // Third party cannot confirm on behalf of provider
  assert.throws(
    () =>
      resolveConfirmationUpdate(rec, {
        uid: 'uid_attacker_c',
        email: 'attacker.c@example.com',
        emailVerified: true,
      }),
    /not authorized/i
  );

  // Authorized invited provider confirms v1 -> transitions to confirmed & binds UID
  const transition = resolveConfirmationUpdate(rec, {
    uid: 'uid_provider_b',
    email: 'provider.b@example.com',
    emailVerified: true,
  });
  assert.equal(transition.role, 'provider');
  assert.equal(transition.nextStatus, 'confirmed');
  assert.equal(transition.shouldBindParticipantUid, true);

  // Already-confirmed agreement cannot be re-confirmed
  const confirmedRec = makeBaseAgreement({
    status: 'confirmed',
    participantUids: ['uid_customer_a', 'uid_provider_b'],
    providerConfirmation: {
      confirmed: true,
      confirmedByUid: 'uid_provider_b',
      confirmedByEmail: 'provider.b@example.com',
      confirmedAt: '2026-12-01T10:05:00.000Z',
      version: 1,
    },
  });
  assert.throws(
    () =>
      resolveConfirmationUpdate(confirmedRec, {
        uid: 'uid_provider_b',
        email: 'provider.b@example.com',
        emailVerified: true,
      }),
    /already confirmed/i
  );
});

test('PII masking hides raw local-part email characters for safe error logging', () => {
  assert.equal(maskEmail('anubhab@gmail.com'), 'a***@gmail.com');
  assert.equal(maskEmail(''), '');
  assert.equal(maskEmail('invalid'), '***');
});

test('Rate limiter blocks rapid-fire duplicate submissions', () => {
  resetRateLimitsForTest();
  checkActionRateLimit('test:action', 1000, 5);
  assert.throws(() => checkActionRateLimit('test:action', 1000, 5), /Please wait a moment/i);
  resetRateLimitsForTest();
});

test('firestore.rules enforces all mandatory hardened security invariants', () => {
  const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /data\.participantUids\.size\(\) >= 1 && data\.participantUids\.size\(\) <= 2/);
  assert.match(rules, /existing\(\)\.participantUids\.size\(\) == 1/);
  assert.match(rules, /incoming\(\)\.participantUids\.size\(\) == 2/);
  assert.match(rules, /data\.revoked == false/);
  assert.match(rules, /request\.time < .*\.expiresAt/);
  assert.match(rules, /existing\(\)\.status != 'confirmed'/);
  assert.match(rules, /isEmptyConfirmationMap\(incoming\(\)\.customerConfirmation\)/);
  assert.match(rules, /isEmptyConfirmationMap\(incoming\(\)\.providerConfirmation\)/);
  assert.match(rules, /incoming\(\)\.createdBy == existing\(\)\.createdBy/);
});
