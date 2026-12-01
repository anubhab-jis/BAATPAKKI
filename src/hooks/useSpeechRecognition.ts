import { useCallback, useEffect, useRef, useState } from 'react';
import type { LanguageCode } from '../types/agreement';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: ((ev: Event) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: ((ev: Event) => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export type SpeechErrorKind =
  | 'unsupported'
  | 'permission-denied'
  | 'no-speech'
  | 'audio-capture'
  | 'network'
  | 'unknown'
  | null;

export interface UseSpeechRecognitionReturn {
  isSupported: boolean;
  isListening: boolean;
  transcript: string;
  interimTranscript: string;
  errorKind: SpeechErrorKind;
  errorMessage: string | null;
  setTranscript: (value: string) => void;
  clearError: () => void;
  startListening: (options?: {
    append?: boolean;
    onComplete?: (finalText: string) => void;
  }) => void;
  stopListening: () => void;
}

export function useSpeechRecognition(language: LanguageCode): UseSpeechRecognitionReturn {
  const RecognitionCtor = getSpeechRecognitionConstructor();
  const isSupported = Boolean(RecognitionCtor);

  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [errorKind, setErrorKind] = useState<SpeechErrorKind>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const committedTextRef = useRef('');
  const latestFinalRef = useRef('');
  const onCompleteRef = useRef<((text: string) => void) | undefined>(undefined);
  const hadErrorRef = useRef(false);

  const clearError = useCallback(() => {
    setErrorKind(null);
    setErrorMessage(null);
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors when already stopped
      }
    }
    setIsListening(false);
  }, []);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, []);

  const startListening = useCallback(
    (options?: { append?: boolean; onComplete?: (finalText: string) => void }) => {
      const Ctor = getSpeechRecognitionConstructor();
      if (!Ctor) {
        setErrorKind('unsupported');
        setErrorMessage(
          'Voice recognition is not supported in this browser. Please use Chrome on Android or desktop, or enter your agreement by typing below.'
        );
        return;
      }

      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }

      clearError();
      hadErrorRef.current = false;
      onCompleteRef.current = options?.onComplete;

      const baseText = options?.append && transcript.trim() ? `${transcript.trim()} ` : '';
      committedTextRef.current = baseText;
      latestFinalRef.current = baseText;
      if (!options?.append) {
        setTranscript('');
      }
      setInterimTranscript('');

      const recognition = new Ctor();
      recognition.lang = language;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let finalSegment = '';
        let interimSegment = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript || '';
          if (result.isFinal) {
            finalSegment += `${text} `;
          } else {
            interimSegment += text;
          }
        }

        if (finalSegment) {
          committedTextRef.current = `${committedTextRef.current}${finalSegment}`.trimStart();
          latestFinalRef.current = committedTextRef.current.trim();
          setTranscript(committedTextRef.current.trim());
        }
        setInterimTranscript(interimSegment.trim());
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        hadErrorRef.current = true;
        setIsListening(false);
        setInterimTranscript('');

        switch (event.error) {
          case 'not-allowed':
          case 'service-not-allowed':
            setErrorKind('permission-denied');
            setErrorMessage(
              'Microphone access was denied. Allow microphone permission in your browser address bar, or type your agreement below.'
            );
            break;
          case 'no-speech':
            setErrorKind('no-speech');
            setErrorMessage(
              'No clear speech was detected. Please speak closer to the mic in a quieter spot, or type your details.'
            );
            break;
          case 'audio-capture':
            setErrorKind('audio-capture');
            setErrorMessage(
              'No working microphone was detected on this device. Check your mic connection or enter the agreement via text.'
            );
            break;
          case 'network':
            setErrorKind('network');
            setErrorMessage(
              'Speech recognition needs an active connection in this browser. You can switch to text input right away.'
            );
            break;
          case 'aborted':
            // User manually stopped or restarted
            hadErrorRef.current = false;
            break;
          default:
            setErrorKind('unknown');
            setErrorMessage(
              'Speech could not be captured clearly. Try speaking again, switching language, or typing below.'
            );
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimTranscript('');
        const finalText = latestFinalRef.current.trim();
        if (!hadErrorRef.current && finalText && onCompleteRef.current) {
          onCompleteRef.current(finalText);
        } else if (!hadErrorRef.current && !finalText && !errorKind) {
          setErrorKind('no-speech');
          setErrorMessage(
            'Nothing was captured. Tap the microphone and speak clearly, or enter the agreement using text.'
          );
        }
      };

      recognitionRef.current = recognition;

      try {
        recognition.start();
      } catch {
        setIsListening(false);
        setErrorKind('unknown');
        setErrorMessage(
          'Could not start microphone recognition. Please check permissions or use text entry.'
        );
      }
    },
    [clearError, errorKind, language, transcript]
  );

  return {
    isSupported,
    isListening,
    transcript,
    interimTranscript,
    errorKind,
    errorMessage,
    setTranscript,
    clearError,
    startListening,
    stopListening,
  };
}
