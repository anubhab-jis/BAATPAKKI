const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const INVITE_TOKEN_REGEX = /^[a-zA-Z0-9_\-]{16,128}$/;
const DOC_ID_REGEX = /^[a-zA-Z0-9_\-]{1,128}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const trimmed = email.trim();
  return trimmed.length >= 5 && trimmed.length <= 254 && EMAIL_REGEX.test(trimmed);
}

export function normalizeEmail(email: string | null | undefined): string {
  return sanitizeText(email, 254).toLowerCase();
}

export function isValidInviteToken(token: string | null | undefined): boolean {
  if (!token) return false;
  return INVITE_TOKEN_REGEX.test(token.trim());
}

export function isValidDocId(id: string | null | undefined): boolean {
  if (!id) return false;
  return DOC_ID_REGEX.test(id.trim());
}

export function isValidISODate(dateStr: string | null | undefined): boolean {
  if (!dateStr) return false;
  return ISO_DATE_REGEX.test(dateStr.trim());
}

/**
 * Strips ASCII control characters (except newlines/tabs when multiline) and enforces max length.
 */
export function sanitizeText(
  value: string | null | undefined,
  maxLength: number,
  allowNewlines = false
): string {
  if (!value) return '';
  const pattern = allowNewlines
    ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g
    : /[\u0000-\u001F\u007F]/g;
  return value.replace(pattern, ' ').trim().slice(0, maxLength);
}

/**
 * Allows only https:// URLs for user profile photos to prevent unsafe URI schemes.
 */
export function sanitizeHttpsUrl(url: string | null | undefined, maxLength = 1024): string {
  const cleaned = sanitizeText(url, maxLength);
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    return parsed.protocol === 'https:' ? parsed.toString().slice(0, maxLength) : '';
  } catch {
    return '';
  }
}

/**
 * Masks email addresses before logging so PII is never leaked in browser consoles.
 */
export function maskEmail(email: string | null | undefined): string {
  if (!email) return '';
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return '***';
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  const visible = local.slice(0, 1);
  return `${visible}***@${domain}`;
}

// --- Client-side sliding-window cooldown / rate-limit guard ---
const actionHistory = new Map<string, number[]>();

export function checkActionRateLimit(
  actionKey: string,
  minIntervalMs = 1200,
  maxPerMinute = 20
): void {
  const now = Date.now();
  const timestamps = (actionHistory.get(actionKey) || []).filter((t) => now - t < 60_000);
  const last = timestamps[timestamps.length - 1];
  if (last !== undefined && now - last < minIntervalMs) {
    throw new Error('Please wait a moment before repeating this action.');
  }
  if (timestamps.length >= maxPerMinute) {
    throw new Error('Too many requests in a short period. Please wait a minute and try again.');
  }
  timestamps.push(now);
  actionHistory.set(actionKey, timestamps);
}

export function resetRateLimitsForTest(): void {
  actionHistory.clear();
}
