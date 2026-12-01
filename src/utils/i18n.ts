import type { LanguageCode } from '../types/agreement';

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  shortCode: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'hi-IN', label: 'Hindi / Hinglish', nativeLabel: 'हिन्दी / Hinglish', shortCode: 'HI' },
  { code: 'bn-IN', label: 'Bengali', nativeLabel: 'বাংলা', shortCode: 'BN' },
  { code: 'en-IN', label: 'English (India)', nativeLabel: 'English', shortCode: 'EN' },
];

export interface ExamplePhrase {
  label: string;
  text: string;
}

export const EXAMPLE_PHRASES: Record<LanguageCode, ExamplePhrase[]> = {
  'hi-IN': [
    {
      label: 'Plumber · ₹500',
      text: 'Kal plumber ko bhejna, bathroom repair ke 500 rupaye, parts extra. Subah 10 baje aana hai.',
    },
    {
      label: 'Electrician · Rahul',
      text: 'Rahul electrician aaj shaam 5 baje aayega, 2 fan lagane ke 800 rupaye, wire alag se.',
    },
    {
      label: 'Painter · ₹3,500',
      text: 'Painter Ramesh ko Friday subah 9 baje bulana hai, ek kamra paint karne ka 3500 rupaye, material included.',
    },
  ],
  'bn-IN': [
    {
      label: 'Plumber · ₹500',
      text: 'Kal plumber asbe, bathroom tap repair er jonno 500 taka, parts extra. Sokal 10 ta naagad.',
    },
    {
      label: 'Electrician · ₹800',
      text: 'Aaj bikal 5 tay electrician fan lagabe, 800 taka charge, wire alada.',
    },
    {
      label: 'Mechanic · ₹1,200',
      text: 'Friday mechanic bike servicing korbe, 1200 taka thik hoyeche, oil extra.',
    },
  ],
  'en-IN': [
    {
      label: 'Plumber · ₹500',
      text: 'Plumber coming tomorrow at 10 AM for bathroom tap repair, 500 rupees labour, parts extra.',
    },
    {
      label: 'AC Service · ₹650',
      text: 'Suresh AC technician on Friday 4 PM for split AC servicing, 650 rupees, gas refill extra if needed.',
    },
    {
      label: 'Carpenter · ₹900',
      text: 'Carpenter today 2 PM for main door lock repair for Anjali, 900 rupees, payment via UPI after work.',
    },
  ],
};

export const VOICE_SEARCH_EXAMPLES: Record<LanguageCode, string[]> = {
  'hi-IN': [
    'Kal plumber ke saath kya decide hua tha?',
    'Mere electrician ka agreement dikhao.',
    'Kitne agreements pending hain?',
    'Rahul ke saath kitne rupaye decide hue the?',
  ],
  'bn-IN': [
    'Kal plumber er sathe ki thik hoyechilo?',
    'Amar electrician er agreement dekhao.',
    'Koto gulo agreement pending ache?',
    'Mechanic er koto taka thik hoyechilo?',
  ],
  'en-IN': [
    'What was agreed with the plumber?',
    'Show my electrician agreement.',
    'How many agreements are pending?',
    'How much was agreed for bike servicing?',
  ],
};

export interface LocalizedStrings {
  tagline: string;
  greeting: string;
  greetingSub: string;
  speakBtn: string;
  listeningLabel: string;
  stopListeningBtn: string;
  typeInsteadBtn: string;
  totalSavedLabel: string;
  pendingLabel: string;
  recentHeading: string;
  searchAgreementsBtn: string;
  confirmationQuestion: string;
  missingPricePrompt: string;
  missingDatePrompt: string;
  missingServicePrompt: string;
  unclearSpeechPrompt: string;
  mixedLanguageHint: string;
  noMatchVoiceAnswer: string;
  multipleMatchesPrefix: (count: number) => string;
  pendingCountAnswer: (count: number) => string;
}

export const UI_COPY: Record<LanguageCode, LocalizedStrings> = {
  'hi-IN': {
    tagline: 'Baat clear. Agreement clear.',
    greeting: 'Namaste! Aaj kya decide hua?',
    greetingSub: 'Boliye ya likhiye — BAATPAKKI aapki baat ko saaf agreement mein badal dega.',
    speakBtn: 'Speak your agreement',
    listeningLabel: 'Sun raha hoon... ab boliye',
    stopListeningBtn: 'Listening rokein',
    typeInsteadBtn: 'Type agreement manually',
    totalSavedLabel: 'Total Saved',
    pendingLabel: 'Pending Confirmations',
    recentHeading: 'Recently Created Agreements',
    searchAgreementsBtn: 'Search Agreements',
    confirmationQuestion: 'Kya ye details sahi hain?',
    missingPricePrompt: 'Mujhe rakam samajh nahi aayi. Kripya price dobara bolein ya neeche likhein.',
    missingDatePrompt: 'Appointment ki tareekh (date) saaf nahi hai. Kripya date chunein.',
    missingServicePrompt: 'Kaam (service) ka vivaran clear nahi hai. Kripya service likhein.',
    unclearSpeechPrompt: 'Awaaz saaf nahi sunayi di. Shant jagah se dobara bolein ya type karein.',
    mixedLanguageHint: 'Agar Hindi-English mix recognize nahi hua, toh language badlein ya details edit karein.',
    noMatchVoiceAnswer: 'Is sawal se milta-julta koi saved agreement nahi mila.',
    multipleMatchesPrefix: (count) =>
      `Isse milte hue ${count} agreements mile hain. Aap kiske baare mein pooch rahe hain?`,
    pendingCountAnswer: (count) =>
      count === 0
        ? 'Abhi koi bhi agreement pending nahi hai. Sab confirmed hain.'
        : `Abhi ${count} ${count === 1 ? 'agreement' : 'agreements'} confirmation ke liye pending hain.`,
  },
  'bn-IN': {
    tagline: 'Baat clear. Agreement clear.',
    greeting: 'Nomoshkar! Aaj ki thik holo?',
    greetingSub: 'Mukh-e bolun ba likhun — BAATPAKKI apnar kotha porishkar agreement-e sajie debe.',
    speakBtn: 'Speak your agreement',
    listeningLabel: 'Shunchi... ekhon bolun',
    stopListeningBtn: 'Shona bondho korun',
    typeInsteadBtn: 'Type agreement manually',
    totalSavedLabel: 'Total Saved',
    pendingLabel: 'Pending Confirmations',
    recentHeading: 'Recently Created Agreements',
    searchAgreementsBtn: 'Search Agreements',
    confirmationQuestion: 'Ei details gulo ki thik ache?',
    missingPricePrompt: 'Taka-r poriman bujhte parini. Doya kore daam abar bolun ba type korun.',
    missingDatePrompt: 'Tarikh (date) porishkar noy. Doya kore tarikh select korun.',
    missingServicePrompt: 'Kaj-er biboron porishkar noy. Doya kore kaj likhun.',
    unclearSpeechPrompt: 'Kotha porishkar shona jayni. Abar bolun ba niche type korun.',
    mixedLanguageHint: 'Mixed bhasha recognize na hole upore theke language change korun ba type korun.',
    noMatchVoiceAnswer: 'Ei proshner sathe kono saved agreement khuje paoa jayni.',
    multipleMatchesPrefix: (count) =>
      `Ekhaney ${count}-ti agreement mileche. Apni konta dekhte chan?`,
    pendingCountAnswer: (count) =>
      count === 0
        ? 'Ekhon kono agreement pending nei. Sob confirmed ache.'
        : `Ekhon ${count}-ti agreement confirmation er jonno pending ache.`,
  },
  'en-IN': {
    tagline: 'Baat clear. Agreement clear.',
    greeting: 'Namaste! Aaj kya decide hua?',
    greetingSub: 'Speak naturally or type — BAATPAKKI turns verbal promises into clear, verifiable records.',
    speakBtn: 'Speak your agreement',
    listeningLabel: 'Listening now... speak clearly',
    stopListeningBtn: 'Stop listening',
    typeInsteadBtn: 'Type agreement manually',
    totalSavedLabel: 'Total Saved',
    pendingLabel: 'Pending Confirmations',
    recentHeading: 'Recently Created Agreements',
    searchAgreementsBtn: 'Search Agreements',
    confirmationQuestion: 'Are these details correct?',
    missingPricePrompt: "I couldn't understand the amount. Please repeat the price or enter it below.",
    missingDatePrompt: 'Appointment date was not mentioned clearly. Please select or confirm the date.',
    missingServicePrompt: 'Service details could not be identified clearly. Please enter the service description.',
    unclearSpeechPrompt: 'Speech was unclear or noisy. Please try again or type the details.',
    mixedLanguageHint: 'If mixed-language speech missed words, switch the voice language above or edit manually.',
    noMatchVoiceAnswer: 'No saved agreements matched your question.',
    multipleMatchesPrefix: (count) =>
      `I found ${count} matching agreements. Which one do you mean?`,
    pendingCountAnswer: (count) =>
      count === 0
        ? 'You have zero pending agreements. All agreements are confirmed.'
        : `You have ${count} pending ${count === 1 ? 'agreement' : 'agreements'} awaiting confirmation.`,
  },
};
