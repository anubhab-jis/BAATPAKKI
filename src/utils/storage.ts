import type { AgreementRecord, LanguageCode } from '../types/agreement';

const LANG_PREF_KEY = 'baatpakki_lang_pref_v1';

export function loadPreferredLanguage(): LanguageCode {
  try {
    const val = localStorage.getItem(LANG_PREF_KEY);
    if (val === 'hi-IN' || val === 'bn-IN' || val === 'en-IN') {
      return val;
    }
  } catch {
    // ignore storage errors
  }
  return 'hi-IN';
}

export function savePreferredLanguage(lang: LanguageCode): void {
  try {
    localStorage.setItem(LANG_PREF_KEY, lang);
  } catch {
    // ignore storage errors
  }
}

export function getLocalISODate(offsetDays = 0): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getNextWeekdayISO(targetDayIndex: number): string {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const current = today.getDay();
  let diff = targetDayIndex - current;
  if (diff <= 0) diff += 7;
  return getLocalISODate(diff);
}

export function generateAgreementId(existing: AgreementRecord[]): string {
  const year = new Date().getFullYear();
  const existingIds = new Set(existing.map((r) => r.agreementId));
  for (let i = 0; i < 20; i++) {
    const num = Math.floor(1000 + Math.random() * 9000);
    const candidate = `BP-${year}-${num}`;
    if (!existingIds.has(candidate)) {
      return candidate;
    }
  }
  return `BP-${year}-${Date.now().toString().slice(-4)}`;
}

export function generateInviteToken(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new Error('Secure random generator unavailable in this browser.');
  }
  const targetLength = 32;
  const maxValid = 256 - (256 % chars.length); // Avoid modulo bias (256 - 8 = 248)
  const result: string[] = [];
  const buf = new Uint8Array(64);
  while (result.length < targetLength) {
    cryptoObj.getRandomValues(buf);
    for (let i = 0; i < buf.length && result.length < targetLength; i++) {
      if (buf[i] < maxValid) {
        result.push(chars[buf[i] % chars.length]);
      }
    }
  }
  return result.join('');
}

export function formatCurrencyINR(amount: number | null): string {
  if (amount === null || Number.isNaN(amount)) {
    return 'Not specified';
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatFriendlyDate(isoDate: string): string {
  if (!isoDate) return 'Not set';
  const today = getLocalISODate(0);
  const tomorrow = getLocalISODate(1);
  const yesterday = getLocalISODate(-1);

  const parsed = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;

  const formatted = parsed.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  if (isoDate === today) return `Today (${formatted})`;
  if (isoDate === tomorrow) return `Tomorrow (${formatted})`;
  if (isoDate === yesterday) return `Yesterday (${formatted})`;
  return formatted;
}

export function formatStatusLabel(status: AgreementRecord['status']): string {
  switch (status) {
    case 'confirmed':
      return 'Confirmed by both parties';
    case 'changes_requested':
      return 'Changes requested';
    case 'awaiting_confirmation':
      return 'Awaiting second-party confirmation';
    case 'pending':
    default:
      return 'Pending confirmation';
  }
}

export function buildAgreementReadbackText(
  record: {
    providerName: string;
    serviceDescription: string;
    agreedPrice: number | null;
    additionalCharges: string;
    appointmentDate: string;
    appointmentTime: string;
    conditions: string;
  },
  language: LanguageCode,
  confirmationPrompt: string
): string {
  const provider = record.providerName || 'Service provider';
  const service = record.serviceDescription || 'service work';
  const pricePart = record.agreedPrice !== null ? `${record.agreedPrice}` : '';
  const datePart = record.appointmentDate ? formatFriendlyDate(record.appointmentDate) : '';
  const timePart = record.appointmentTime || '';

  if (language === 'hi-IN') {
    const parts: string[] = [];
    parts.push(`${provider} ke saath ${service}`);
    if (pricePart) parts.push(`${pricePart} rupaye mein`);
    if (record.additionalCharges) parts.push(`extra charges: ${record.additionalCharges}`);
    if (datePart || timePart) parts.push(`samay: ${[datePart, timePart].filter(Boolean).join(', ')}`);
    if (record.conditions) parts.push(`shart: ${record.conditions}`);
    parts.push(confirmationPrompt);
    return parts.join('. ');
  }

  if (language === 'bn-IN') {
    const parts: string[] = [];
    parts.push(`${provider}-er sathe ${service}`);
    if (pricePart) parts.push(`${pricePart} taka`);
    if (record.additionalCharges) parts.push(`extra charge: ${record.additionalCharges}`);
    if (datePart || timePart) parts.push(`somoy: ${[datePart, timePart].filter(Boolean).join(', ')}`);
    if (record.conditions) parts.push(`shorto: ${record.conditions}`);
    parts.push(confirmationPrompt);
    return parts.join('. ');
  }

  const parts: string[] = [];
  parts.push(`${service} with ${provider}`);
  if (pricePart) parts.push(`for ${pricePart} rupees`);
  if (record.additionalCharges) parts.push(`additional charges: ${record.additionalCharges}`);
  if (datePart || timePart) parts.push(`scheduled for ${[datePart, timePart].filter(Boolean).join(' at ')}`);
  if (record.conditions) parts.push(`conditions: ${record.conditions}`);
  parts.push(confirmationPrompt);
  return parts.join('. ');
}

export function buildInviteUrl(record: AgreementRecord): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('invite', record.docId);
  url.searchParams.set('token', record.inviteToken);
  return url.toString();
}

export function buildShareSummary(record: AgreementRecord): string {
  const inviteUrl = buildInviteUrl(record);
  const lines = [
    `BAATPAKKI Agreement Summary`,
    `Agreement ID: ${record.agreementId}`,
    `Title: ${record.title || `${record.providerName || 'Service'} – ${record.serviceDescription || 'Work'}`}`,
    `Service Provider: ${record.providerName || 'Not specified'}`,
    ...(record.customerName ? [`Customer: ${record.customerName}`] : []),
    `Service Details: ${record.serviceDescription || 'Not specified'}`,
    `Agreed Price: ${formatCurrencyINR(record.agreedPrice)}`,
    `Additional Charges: ${record.additionalCharges || 'None mentioned'}`,
    `Date & Time: ${formatFriendlyDate(record.appointmentDate)}${record.appointmentTime ? ` at ${record.appointmentTime}` : ''}`,
    `Conditions: ${record.conditions || 'None'}`,
    `Status: ${formatStatusLabel(record.status)}`,
    `Customer Confirmation: ${record.customerConfirmation.confirmed ? 'Confirmed' : 'Pending'}`,
    `Provider Confirmation: ${record.providerConfirmation.confirmed ? 'Confirmed' : 'Pending'}`,
    ``,
    ...(inviteUrl ? [`Review & Confirm securely on BAATPAKKI (Sign in required): ${inviteUrl}`] : []),
  ];
  return lines.join('\n');
}
