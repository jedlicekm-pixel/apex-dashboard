"use client";

/**
 * Thin wrapper around the browser SpeechRecognition API tuned for Czech.
 * Works in Chrome and Edge (out of the box). Safari supports it but uses
 * Apple's dictation. Firefox does not implement it — caller falls back to
 * text-only input.
 */

export interface VoiceController {
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export interface VoiceHandlers {
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (err: string) => void;
}

export function isVoiceSupported(): boolean {
  if (typeof window === "undefined") return false;
  return !!(
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition
  );
}

export function createVoice(handlers: VoiceHandlers): VoiceController | null {
  if (!isVoiceSupported()) return null;
  const SR: any =
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition;

  const rec = new SR();
  rec.lang = "cs-CZ";
  rec.continuous = false;
  rec.interimResults = true;
  rec.maxAlternatives = 1;

  let finalBuf = "";

  rec.onstart = () => {
    finalBuf = "";
    handlers.onStart?.();
  };

  rec.onresult = (e: any) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalBuf += r[0].transcript + " ";
      else interim += r[0].transcript;
    }
    if (interim) handlers.onInterim?.(interim.trim());
  };

  rec.onerror = (e: any) => {
    handlers.onError?.(String(e.error || "unknown"));
  };

  rec.onend = () => {
    const text = finalBuf.trim();
    if (text) handlers.onFinal(text);
    handlers.onEnd?.();
  };

  return {
    start: () => {
      try {
        rec.start();
      } catch (e) {
        handlers.onError?.(String(e));
      }
    },
    stop: () => {
      try {
        rec.stop();
      } catch {
        /* noop */
      }
    },
    abort: () => {
      try {
        rec.abort();
      } catch {
        /* noop */
      }
    },
  };
}
