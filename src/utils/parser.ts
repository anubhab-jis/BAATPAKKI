import type {
  AgreementRecord,
  ExtractionResult,
  ExtractionWarning,
  LanguageCode,
  VoiceQueryResult,
} from '../types/agreement';
import { UI_COPY } from './i18n';
import { formatCurrencyINR, formatFriendlyDate, getLocalISODate, getNextWeekdayISO } from './storage';

function normalizeIndicDigits(input: string): string {
  const devanagari = '०१२३४५६७८९';
  const bengali = '০১২৩৪৫৬৭৮৯';
  return input
    .replace(/[०-९]/g, (d) => String(devanagari.indexOf(d)))
    .replace(/[০-৯]/g, (d) => String(bengali.indexOf(d)));
}

interface RoleDef {
  canonical: string;
  patterns: RegExp[];
}

const PROVIDER_ROLES: RoleDef[] = [
  {
    canonical: 'Plumber',
    patterns: [/\bplumber\b/i, /प्लम्बर|प्लंबर|नल\s*वाला/u, /প্লাম্বার|কলের\s*মিস্ত্রি/u],
  },
  {
    canonical: 'Electrician',
    patterns: [/\belectrician\b/i, /\bbijli\s*wala\b/i, /इलेक्ट्रीशियन|बिजली\s*वाला/u, /ইলেকট্রিশিয়ান|ইলেকট্রিক\s*মিস্ত্রি/u],
  },
  {
    canonical: 'Mechanic',
    patterns: [/\bmechanic\b/i, /\bmistri\b/i, /मैकेनिक|मिस्त्री/u, /মেকানিক/u],
  },
  {
    canonical: 'Painter',
    patterns: [/\bpainter\b/i, /\brang\s*wala\b/i, /पेंटर|रंग\s*वाला/u, /পেইন্টার|রং\s*মিস্ত্রি/u],
  },
  {
    canonical: 'Carpenter',
    patterns: [/\bcarpenter\b/i, /\bbarhai\b/i, /कारपेंटर|बढ़ई/u, /কার্পেন্টার|ছুতোর/u],
  },
  {
    canonical: 'AC Technician',
    patterns: [/\bac\s*(?:technician|mechanic|wala|repair)\b/i, /एसी\s*(?:वाला|मैकेनिक|टेक्नीशियन)/u, /এসি\s*(?:মিস্ত্রি|টেকনিশিয়ান)/u],
  },
  {
    canonical: 'Mason',
    patterns: [/\bmason\b/i, /\braj\s*mistri\b/i, /राज\s*मिस्त्री/u, /রাজমিস্ত্রি/u],
  },
  {
    canonical: 'Cleaner',
    patterns: [/\bcleaner\b/i, /\bhousekeeping\b/i, /\bsafai\s*wala\b/i, /सफाई\s*वाला/u],
  },
];

interface ServiceDef {
  label: string;
  patterns: RegExp[];
}

const SERVICE_KEYWORDS: ServiceDef[] = [
  {
    label: 'Bathroom tap repair',
    patterns: [
      /\bbathroom\s*(?:tap|pipe|leak|repair|kaam)\b/i,
      /\btap\s*repair\b/i,
      /बाथरूम\s*(?:नल|रिपेयर|मरम्मत)/u,
      /বাথরুম\s*(?:কল|মেরামত|রিপেয়ার)/u,
    ],
  },
  {
    label: 'Bathroom repair',
    patterns: [/\bbathroom\s*repair\b/i, /बाथरूम\s*रिपेयर/u, /বাথরুম\s*রিপেয়ার/u],
  },
  {
    label: 'Fan installation',
    patterns: [
      /\bfan\s*(?:lagana|lagane|install|installation|fitting|lagabe)\b/i,
      /\b(?:\d+\s*)?fan\s*lagane\b/i,
      /पंखा\s*(?:लगाना|लगाने|फिटिंग)/u,
      /পাখা\s*(?:লাগানো|লাগাবে)/u,
    ],
  },
  {
    label: 'Bike servicing',
    patterns: [/\bbike\s*(?:servic(?:e|ing)|repair)\b/i, /बाइक\s*सर्विसिंग/u, /বাইক\s*সার্ভিসিং/u],
  },
  {
    label: 'AC servicing',
    patterns: [/\b(?:split|window)?\s*ac\s*(?:servic(?:e|ing)|repair|gas)\b/i, /एसी\s*सर्विस/u, /এসি\s*সার্ভিসিং/u],
  },
  {
    label: 'Room painting',
    patterns: [/\b(?:room|kamra|wall|house)\s*(?:paint|painting|rang)\b/i, /कमरा\s*पेंट/u, /ঘর\s*রং/u],
  },
  {
    label: 'Door lock repair',
    patterns: [/\b(?:door|main\s*door|darwaza)\s*(?:lock|repair|fixing)\b/i, /दरवाजा\s*(?:ताला|लॉक|मरम्मत)/u],
  },
  {
    label: 'Wiring & switch repair',
    patterns: [/\b(?:wiring|switch|board|socket|mcb)\s*(?:repair|work|change|fitting)?\b/i, /वायरिंग|स्विच/u],
  },
  {
    label: 'Pipe leakage repair',
    patterns: [/\b(?:pipe|water|sink|tank)\s*(?:leak|leakage|repair|cleaning)\b/i, /पाइप\s*लीकेज|टंकी/u],
  },
];

const WORD_NUMBERS: Record<string, number> = {
  'ek sau': 100,
  'one hundred': 100,
  'dedh sau': 150,
  'do sau': 200,
  'two hundred': 200,
  'dhai sau': 250,
  'teen sau': 300,
  'three hundred': 300,
  'char sau': 400,
  'four hundred': 400,
  'paanch sau': 500,
  'panch sau': 500,
  'panchsho': 500,
  'five hundred': 500,
  'chhah sau': 600,
  'chhe sau': 600,
  'six hundred': 600,
  'saat sau': 700,
  'seven hundred': 700,
  'aath sau': 800,
  'eight hundred': 800,
  'nau sau': 900,
  'nine hundred': 900,
  'ek hazaar': 1000,
  'ek hajar': 1000,
  'one thousand': 1000,
  'barah sau': 1200,
  'twelve hundred': 1200,
  'dedh hazaar': 1500,
  'pandrah sau': 1500,
  'do hazaar': 2000,
  'two thousand': 2000,
  'teen hazaar': 3000,
  'paanch hazaar': 5000,
  'पांच सौ': 500,
  'पाँच सौ': 500,
  'आठ सौ': 800,
  'एक हजार': 1000,
  'बारह सौ': 1200,
  'পাঁচশো': 500,
  'আটশো': 800,
  'এক হাজার': 1000,
};

function extractPrice(normalizedText: string): {
  price: number | null;
  ambiguous: boolean;
} {
  if (/-\s*\d+\s*(?:rupaye|rupees|rs|taka|₹)/i.test(normalizedText)) {
    return { price: null, ambiguous: true };
  }

  const currencyPatterns = [
    /(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)/gi,
    /([\d,]+(?:\.\d+)?)\s*(?:\/-|rupaye|rupye|rupaiye|rupees|rupee|rs\.?|taka|tk|रुपये|रुपए|টাকা)/gi,
  ];

  const foundPrices: number[] = [];

  for (const regex of currencyPatterns) {
    let match: RegExpExecArray | null;
    while ((match = regex.exec(normalizedText)) !== null) {
      const cleaned = match[1].replace(/,/g, '');
      const val = Number(cleaned);
      if (Number.isFinite(val) && val > 0 && val <= 10000000) {
        foundPrices.push(Math.round(val));
      }
    }
  }

  if (foundPrices.length === 0) {
    const contextPrice = normalizedText.match(
      /(?:ke|ka|ki|for|charge|rate|amount|price|cost|bill|fees?)\s+(\d{2,6})\b/i
    );
    if (contextPrice) {
      const val = Number(contextPrice[1]);
      if (Number.isFinite(val) && val > 0) {
        foundPrices.push(val);
      }
    }
  }

  if (foundPrices.length === 0) {
    const lower = normalizedText.toLowerCase();
    for (const [phrase, value] of Object.entries(WORD_NUMBERS)) {
      if (lower.includes(phrase)) {
        foundPrices.push(value);
        break;
      }
    }
  }

  const unique = Array.from(new Set(foundPrices));
  if (unique.length === 0) {
    return { price: null, ambiguous: false };
  }
  if (unique.length > 1) {
    const hasAdvance = /\b(?:advance|pehle|token|visit\s*charge)\b/i.test(normalizedText);
    return {
      price: unique[0],
      ambiguous: !hasAdvance,
    };
  }
  return { price: unique[0], ambiguous: false };
}

function extractDate(normalizedText: string): string {
  const lower = normalizedText.toLowerCase();

  if (/\b(?:parso|parson|day after tomorrow)\b/i.test(lower) || /परसों|পরশু/u.test(normalizedText)) {
    return getLocalISODate(2);
  }
  if (/\b(?:kal|tomorrow|agla din|next day)\b/i.test(lower) || /कल|কাল/u.test(normalizedText)) {
    return getLocalISODate(1);
  }
  if (/\b(?:aaj|today|aajke|ajke)\b/i.test(lower) || /आज|আজ/u.test(normalizedText)) {
    return getLocalISODate(0);
  }

  const weekdays: Array<{ index: number; pattern: RegExp }> = [
    { index: 0, pattern: /\b(?:sunday|ravivar|rabiwar|robibar)\b|रविवार|রবিবার/iu },
    { index: 1, pattern: /\b(?:monday|somwar|somvar|shombar)\b|सोमवार|সোমবার/iu },
    { index: 2, pattern: /\b(?:tuesday|mangalwar|mangalvar|mongolbar)\b|मंगलवार|মঙ্গলবার/iu },
    { index: 3, pattern: /\b(?:wednesday|budhwar|budhvar|budhbar)\b|बुधवार|বুধবার/iu },
    { index: 4, pattern: /\b(?:thursday|guruwar|veerwar|brihaspatibar)\b|गुरुवार|বৃহস্পতিবার/iu },
    { index: 5, pattern: /\b(?:friday|shukrawar|shukravar|shukrobar)\b|शुक्रवार|শুক্রবার/iu },
    { index: 6, pattern: /\b(?:saturday|shaniwar|shanivar|shonibar)\b|शनिवार|শনিবার/iu },
  ];

  for (const w of weekdays) {
    if (w.pattern.test(normalizedText)) {
      return getNextWeekdayISO(w.index);
    }
  }

  const dmy = normalizedText.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const yearRaw = dmy[3] ? Number(dmy[3]) : new Date().getFullYear();
    const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return '';
}

function extractTime(normalizedText: string): string {
  const amPmMatch = normalizedText.match(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i);
  if (amPmMatch) {
    const hour = amPmMatch[1];
    const min = amPmMatch[2] || '00';
    const meridiem = amPmMatch[3].toUpperCase();
    return `${hour}:${min} ${meridiem}`;
  }

  const periodBefore = normalizedText.match(
    /(?:(subah|morning|sokal|dopahar|afternoon|dupur|shaam|sham|evening|bikal|raat|night|सुबह|दोपहर|शाम|रात|সকাল|দুপুর|বিকাল|রাত)\s+)?\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(?:baje|bje|ta|tay|te|बजे|টা|টায়|টে)\b(?:\s*(subah|morning|sokal|dopahar|afternoon|shaam|evening|bikal|raat|night|सुबह|दोपहर|शाम|रात))?/iu
  );

  if (periodBefore) {
    const periodRaw = (periodBefore[1] || periodBefore[4] || '').toLowerCase();
    const hourNum = Number(periodBefore[2]);
    const min = periodBefore[3] || '00';
    let meridiem = '';
    if (/(subah|morning|sokal|सुबह|সকাল)/i.test(periodRaw)) {
      meridiem = 'AM';
    } else if (/(dopahar|afternoon|dupur|shaam|sham|evening|bikal|raat|night|दोपहर|शाम|रात|দুপুর|বিকাল|রাত)/i.test(periodRaw)) {
      meridiem = 'PM';
    } else {
      meridiem = hourNum >= 7 && hourNum <= 11 ? 'AM' : 'PM';
    }
    return `${hourNum}:${min} ${meridiem}`;
  }

  return '';
}

function extractAdditionalCharges(normalizedText: string): string {
  const matches: string[] = [];
  const patterns: Array<{ pattern: RegExp; label: string }> = [
    {
      pattern: /\b(?:parts?\s*extra|spare\s*parts?\s*extra|parts\s*alag(?:\s*se)?)\b|पार्ट्स\s*(?:एक्स्ट्रा|अलग)|পার্টস\s*এক্সট্রা/iu,
      label: 'Parts extra',
    },
    {
      pattern: /\b(?:wire\s*(?:extra|alag(?:\s*se)?|alada)|cable\s*extra)\b/i,
      label: 'Wire / cable extra',
    },
    {
      pattern: /\b(?:material\s*(?:extra|alag(?:\s*se)?|alada)|saaman\s*alag(?:\s*se)?|excluding\s*material)\b|सामान\s*अलग/iu,
      label: 'Material extra',
    },
    {
      pattern: /\b(?:material\s*included|with\s*material|sab\s*milake|all\s*included|no\s*extra)\b/i,
      label: 'Material included (no extra charges)',
    },
    {
      pattern: /\b(?:gas\s*(?:refill|charge)?\s*extra(?:\s*if\s*needed)?)\b/i,
      label: 'Gas refill extra if needed',
    },
    {
      pattern: /\b(?:oil\s*(?:and\s*filter\s*)?extra|engine\s*oil\s*extra)\b/i,
      label: 'Engine oil extra',
    },
  ];

  for (const item of patterns) {
    if (item.pattern.test(normalizedText)) {
      matches.push(item.label);
    }
  }

  const visitCharge = normalizedText.match(/\bvisit\s*charge\s*(\d+)\b/i);
  if (visitCharge) {
    matches.push(`Visit charge ₹${visitCharge[1]}`);
  }

  return Array.from(new Set(matches)).join(', ');
}

function extractProvider(normalizedText: string): { role: string; name: string } {
  let detectedRole = '';
  for (const role of PROVIDER_ROLES) {
    if (role.patterns.some((p) => p.test(normalizedText))) {
      detectedRole = role.canonical;
      break;
    }
  }

  const stopWords = new Set([
    'kal', 'aaj', 'parso', 'tomorrow', 'today', 'friday', 'monday', 'tuesday',
    'wednesday', 'thursday', 'saturday', 'sunday', 'subah', 'shaam', 'morning',
    'evening', 'plumber', 'electrician', 'mechanic', 'painter', 'carpenter',
    'technician', 'bathroom', 'fan', 'bike', 'ac', 'mera', 'mere', 'meri',
    'bhai', 'sir', 'ji', 'ko', 'se', 'ke', 'ka', 'ki', 'for', 'with', 'coming',
  ]);

  let detectedName = '';
  const nameBeforeRole = normalizedText.match(
    /\b([A-Z][a-z]{2,15})\s+(?:plumber|electrician|mechanic|painter|carpenter|ac\s*technician|bhai)\b/
  );
  const roleBeforeName = normalizedText.match(
    /\b(?:plumber|electrician|mechanic|painter|carpenter)\s+([A-Z][a-z]{2,15})\b/
  );
  const withName = normalizedText.match(
    /\b(?:with|from|provider|worker)\s+([A-Z][a-z]{2,15})\b/
  );

  const candidate =
    nameBeforeRole?.[1] || roleBeforeName?.[1] || withName?.[1] || '';

  if (candidate && !stopWords.has(candidate.toLowerCase())) {
    detectedName = candidate;
  }

  if (detectedName && detectedRole) {
    return { role: detectedRole, name: `${detectedName} (${detectedRole})` };
  }
  if (detectedName) {
    return { role: '', name: detectedName };
  }
  return { role: detectedRole, name: detectedRole };
}

function extractCustomerName(normalizedText: string): string {
  const match = normalizedText.match(
    /\b(?:for|customer|client|at)\s+(?:Mrs\.?\s+|Mr\.?\s+)?([A-Z][a-z]{2,18}(?:\s+[A-Z][a-z]{2,18})?)\b/
  );
  if (!match) return '';
  const candidate = match[1].trim();
  const nonCustomerWords = /^(Bathroom|Kitchen|Bedroom|Room|Fan|Bike|Split|Main|Door|Today|Tomorrow|Friday|Monday|Plumber|Electrician|Repair|Work|Servicing|Installation)$/i;
  if (nonCustomerWords.test(candidate)) return '';
  return candidate;
}

function extractConditions(normalizedText: string): string {
  const conditions: string[] = [];
  if (/\b(?:upi|gpay|phonepe|paytm|online\s*payment)\b/i.test(normalizedText)) {
    conditions.push('Payment via UPI');
  } else if (/\b(?:cash)\b/i.test(normalizedText)) {
    conditions.push('Cash payment');
  }
  if (/\b(?:after\s*work|kaam\s*ke\s*baad|completion)\b/i.test(normalizedText)) {
    conditions.push('Pay after work completion');
  }
  const warranty = normalizedText.match(/\b(\d+\s*(?:day|days|din|month|months|mahine)\s*(?:warranty|guarantee))\b/i);
  if (warranty) {
    conditions.push(warranty[1]);
  }
  const advance = normalizedText.match(/\b(?:advance|pehle)\s*(?:₹|rs\.?)?\s*(\d+)\b/i);
  if (advance) {
    conditions.push(`Advance ₹${advance[1]}`);
  }
  return conditions.join(' · ');
}

function extractServiceDescription(normalizedText: string): string {
  for (const s of SERVICE_KEYWORDS) {
    if (s.patterns.some((p) => p.test(normalizedText))) {
      return s.label;
    }
  }
  const forMatch = normalizedText.match(
    /\bfor\s+([a-z0-9\s]{3,35}?)(?:,|\.|at\s+\d|\d+\s*(?:rupees|rs)|tomorrow|today|$)/i
  );
  if (forMatch && forMatch[1].trim().length >= 4) {
    const cleaned = forMatch[1].trim();
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }
  return '';
}

export function parseAgreementText(
  rawText: string,
  language: LanguageCode,
  defaults?: { customerName?: string; customerEmail?: string }
): ExtractionResult {
  const trimmed = rawText.trim();
  const normalized = normalizeIndicDigits(trimmed);
  const copy = UI_COPY[language];
  const warnings: ExtractionWarning[] = [];

  if (!trimmed) {
    return {
      draft: {
        creatorRole: 'customer',
        title: '',
        customerName: defaults?.customerName || '',
        providerName: '',
        customerEmail: defaults?.customerEmail || '',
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
      },
      warnings: [{ field: 'unclear', message: copy.unclearSpeechPrompt }],
      confidence: 'low',
    };
  }

  const provider = extractProvider(normalized);
  const service = extractServiceDescription(normalized);
  const priceInfo = extractPrice(normalized);
  const additionalCharges = extractAdditionalCharges(normalized);
  const appointmentDate = extractDate(normalized);
  const appointmentTime = extractTime(normalized);
  const customerName = extractCustomerName(normalized) || defaults?.customerName || '';
  const conditions = extractConditions(normalized);

  if (priceInfo.price === null || priceInfo.ambiguous) {
    warnings.push({
      field: 'price',
      message: copy.missingPricePrompt,
    });
  }
  if (!appointmentDate) {
    warnings.push({
      field: 'date',
      message: copy.missingDatePrompt,
    });
  }
  if (!service) {
    warnings.push({
      field: 'service',
      message: copy.missingServicePrompt,
    });
  }

  const extractedFieldCount = [
    provider.name,
    service,
    priceInfo.price !== null ? 'price' : '',
    appointmentDate,
  ].filter(Boolean).length;

  if (extractedFieldCount <= 1 && trimmed.split(/\s+/).length >= 3) {
    warnings.push({
      field: 'mixedLanguage',
      message: copy.mixedLanguageHint,
    });
  }

  const titleParts = [provider.name, service].filter(Boolean);
  const title = titleParts.length > 0 ? titleParts.join(' – ') : '';

  const confidence: ExtractionResult['confidence'] =
    warnings.length === 0 ? 'high' : extractedFieldCount >= 2 ? 'partial' : 'low';

  return {
    draft: {
      creatorRole: 'customer',
      title,
      customerName,
      providerName: provider.name,
      customerEmail: defaults?.customerEmail || '',
      providerEmail: '',
      serviceDescription: service,
      agreedPrice: priceInfo.price,
      additionalCharges,
      appointmentDate,
      appointmentTime,
      conditions,
      notes: '',
      language,
      originalTranscript: trimmed,
    },
    warnings,
    confidence,
  };
}

export function queryAgreementsByVoice(
  rawQuery: string,
  records: AgreementRecord[],
  language: LanguageCode
): VoiceQueryResult {
  const query = rawQuery.trim();
  const copy = UI_COPY[language];
  const lower = normalizeIndicDigits(query).toLowerCase();

  if (!query) {
    return {
      query: '',
      answerText: copy.unclearSpeechPrompt,
      spokenText: copy.unclearSpeechPrompt,
      matches: [],
      needsDisambiguation: false,
      queryType: 'empty',
    };
  }

  const isPendingCountQuery =
    /\b(?:kitne|koto|how\s*many|count)\b.*\bpending\b/i.test(lower) ||
    /\bpending\b.*\b(?:kitne|koto|how\s*many|hai|hain|ache|are)\b/i.test(lower);

  if (isPendingCountQuery) {
    const pendingList = records.filter((r) => r.status !== 'confirmed');
    const answer = copy.pendingCountAnswer(pendingList.length);
    return {
      query,
      answerText: answer,
      spokenText: answer,
      matches: pendingList,
      needsDisambiguation: false,
      queryType: 'pending_count',
    };
  }

  const matchedRoles: string[] = [];
  for (const role of PROVIDER_ROLES) {
    if (role.patterns.some((p) => p.test(query))) {
      matchedRoles.push(role.canonical.toLowerCase());
    }
  }

  const wantsKal = /\bkal\b|कल|কাল/iu.test(query);
  const wantsTomorrow = /\btomorrow\b/i.test(lower);
  const wantsYesterday = /\byesterday\b/i.test(lower);
  const wantsToday = /\b(?:aaj|today|ajke)\b|आज|আজ/iu.test(query);
  const yesterdayISO = getLocalISODate(-1);
  const todayISO = getLocalISODate(0);
  const tomorrowISO = getLocalISODate(1);

  const stopTokens = new Set([
    'kal', 'aaj', 'kya', 'tha', 'the', 'thi', 'ke', 'ka', 'ki', 'ko', 'se', 'me', 'mein',
    'saath', 'sathe', 'decide', 'hua', 'hue', 'hui', 'mere', 'mera', 'meri', 'amar',
    'agreement', 'agreements', 'dikhao', 'dekhao', 'batao', 'show', 'my', 'the', 'what',
    'was', 'agreed', 'with', 'how', 'much', 'many', 'kitne', 'koto', 'rupaye', 'rupees',
    'taka', 'thik', 'hoyechilo', 'ache', 'hai', 'hain', 'for', 'about', 'pending',
    'yesterday', 'tomorrow', 'today', 'on', 'er',
  ]);

  const queryTokens = lower
    .replace(/[?!.,।]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stopTokens.has(t));

  const scored = records
    .map((record) => {
      let score = 0;
      const haystack = [
        record.agreementId,
        record.title,
        record.providerName,
        record.customerName,
        record.providerEmail,
        record.customerEmail,
        record.serviceDescription,
        record.additionalCharges,
        record.conditions,
        record.notes,
        record.originalTranscript,
      ]
        .join(' ')
        .toLowerCase();

      for (const role of matchedRoles) {
        if (haystack.includes(role)) score += 5;
      }

      if (wantsKal && (record.appointmentDate === tomorrowISO || record.appointmentDate === yesterdayISO)) {
        score += 3;
      }
      if (wantsTomorrow && record.appointmentDate === tomorrowISO) score += 3;
      if (wantsYesterday && record.appointmentDate === yesterdayISO) score += 3;
      if (wantsToday && record.appointmentDate === todayISO) score += 3;

      for (const tok of queryTokens) {
        if (haystack.includes(tok)) score += 3;
      }

      if (/\bpending\b/i.test(lower) && record.status !== 'confirmed') score += 2;
      if (/\bconfirm(?:ed)?\b/i.test(lower) && record.status === 'confirmed') score += 2;

      return { record, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const matches = scored.map((s) => s.record);

  if (matches.length === 0) {
    return {
      query,
      answerText: copy.noMatchVoiceAnswer,
      spokenText: copy.noMatchVoiceAnswer,
      matches: [],
      needsDisambiguation: false,
      queryType: 'search',
    };
  }

  if (matches.length === 1) {
    const m = matches[0];
    const priceStr = m.agreedPrice !== null ? formatCurrencyINR(m.agreedPrice) : 'unspecified amount';
    const dateStr = m.appointmentDate ? formatFriendlyDate(m.appointmentDate) : 'date not set';
    const timeStr = m.appointmentTime ? ` at ${m.appointmentTime}` : '';
    const extraStr = m.additionalCharges ? `, ${m.additionalCharges}` : '';

    let spoken = '';
    if (language === 'hi-IN') {
      spoken = `${m.providerName || 'Provider'} ke saath ${m.serviceDescription || m.title}: ${m.agreedPrice !== null ? `${m.agreedPrice} rupaye` : 'rakam tay nahi'}${m.additionalCharges ? `, ${m.additionalCharges}` : ''}. Tareekh: ${dateStr}${timeStr}. Status: ${m.status === 'confirmed' ? 'Confirmed by both parties' : 'Awaiting confirmation'}.`;
    } else if (language === 'bn-IN') {
      spoken = `${m.providerName || 'Provider'}-er sathe ${m.serviceDescription || m.title}: ${m.agreedPrice !== null ? `${m.agreedPrice} taka` : 'taka ullekh nei'}${m.additionalCharges ? `, ${m.additionalCharges}` : ''}. Tarikh: ${dateStr}${timeStr}. Status: ${m.status === 'confirmed' ? 'Confirmed' : 'Pending'}.`;
    } else {
      spoken = `${m.title || m.serviceDescription} with ${m.providerName || 'provider'}: ${priceStr}${extraStr}. Scheduled for ${dateStr}${timeStr}. Status is ${m.status}.`;
    }

    return {
      query,
      answerText: spoken,
      spokenText: spoken,
      matches,
      needsDisambiguation: false,
      queryType: 'search',
    };
  }

  const prefix = copy.multipleMatchesPrefix(matches.length);
  const optionsPreview = matches
    .slice(0, 3)
    .map((m, idx) => `${idx + 1}. ${m.title || m.serviceDescription} (${formatCurrencyINR(m.agreedPrice)})`)
    .join(', ');

  return {
    query,
    answerText: prefix,
    spokenText: `${prefix} ${optionsPreview}`,
    matches,
    needsDisambiguation: true,
    queryType: 'search',
  };
}
