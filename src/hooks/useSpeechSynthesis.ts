import { useCallback, useEffect, useState } from 'react';
import type { LanguageCode } from '../types/agreement';

export interface UseSpeechSynthesisReturn {
  isSupported: boolean;
  isSpeaking: boolean;
  lastSpokenText: string;
  speak: (text: string, language: LanguageCode, onDone?: () => void) => void;
  stop: () => void;
}

export function useSpeechSynthesis(): UseSpeechSynthesisReturn {
  const isSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [lastSpokenText, setLastSpokenText] = useState('');

  const stop = useCallback(() => {
    if (!isSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    setIsSpeaking(false);
  }, [isSupported]);

  useEffect(() => {
    return () => {
      if (isSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [isSupported]);

  const speak = useCallback(
    (text: string, language: LanguageCode, onDone?: () => void) => {
      const trimmed = text.trim();
      setLastSpokenText(trimmed);

      if (!isSupported || !trimmed) {
        setIsSpeaking(false);
        onDone?.();
        return;
      }

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(trimmed);
        utterance.lang = language;
        utterance.rate = 0.96;
        utterance.pitch = 1.0;

        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
          const langPrefix = language.split('-')[0].toLowerCase();
          const exactVoice = voices.find(
            (v) => v.lang.toLowerCase() === language.toLowerCase()
          );
          const prefixVoice = voices.find((v) =>
            v.lang.toLowerCase().startsWith(langPrefix)
          );
          const indianEnglishFallback = voices.find((v) =>
            v.lang.toLowerCase().includes('in')
          );
          utterance.voice = exactVoice || prefixVoice || indianEnglishFallback || null;
        }

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => {
          setIsSpeaking(false);
          onDone?.();
        };
        utterance.onerror = () => {
          setIsSpeaking(false);
          onDone?.();
        };

        setIsSpeaking(true);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
        onDone?.();
      }
    },
    [isSupported]
  );

  return {
    isSupported,
    isSpeaking,
    lastSpokenText,
    speak,
    stop,
  };
}
