export interface VoiceSearchResult {
  text: string;
  cancelled?: boolean;
  error?: string;
}

export interface VoiceSearchSession {
  cancel: () => void;
  done: Promise<VoiceSearchResult>;
}

type SpeechRecCtor = new () => {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: any) => void) | null;
  onerror: ((ev: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
  stop: () => void;
};

function getWebSpeechCtor(): SpeechRecCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function mapSpeechError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission denied.';
    case 'audio-capture':
      return 'No microphone was found.';
    case 'no-speech':
      return 'No speech detected. Try again.';
    case 'network':
      return 'Voice recognition needs an internet connection.';
    default:
      return 'Could not recognize speech. Try again.';
  }
}

export function startVoiceSearch(opts?: {
  onInterim?: (text: string) => void;
}): VoiceSearchSession {
  let cancelled = false;

  if (window.electronAPI?.startVoiceSearch) {
    const done = window.electronAPI
      .startVoiceSearch()
      .then(res => {
        if (cancelled) return { text: '', cancelled: true };
        return {
          text: String(res?.text || '').trim(),
          cancelled: !!res?.cancelled,
          error: res?.error,
        };
      })
      .catch((e: any) => ({
        text: '',
        error: String(e?.message || 'Voice search failed.'),
      }));
    return {
      cancel: () => {
        cancelled = true;
        void window.electronAPI?.cancelVoiceSearch?.().catch(() => {});
      },
      done,
    };
  }

  const Ctor = getWebSpeechCtor();
  if (!Ctor) {
    return {
      cancel: () => {},
      done: Promise.resolve({
        text: '',
        error: 'Voice search is not supported in this browser.',
      }),
    };
  }

  let rec: InstanceType<SpeechRecCtor> | null = null;
  let settled = false;
  let latestText = '';
  let finish!: (res: VoiceSearchResult) => void;

  const done = new Promise<VoiceSearchResult>(resolve => {
    finish = (res: VoiceSearchResult) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };
  });

  try {
    rec = new Ctor();
    rec.lang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.continuous = false;

    rec.onresult = (ev: any) => {
      let combined = '';
      for (let i = 0; i < ev.results.length; i += 1) {
        const piece = ev.results[i]?.[0]?.transcript;
        if (piece) combined += piece;
      }
      latestText = combined.trim();
      if (latestText) opts?.onInterim?.(latestText);
    };

    rec.onerror = (ev: any) => {
      const code = String(ev?.error || '');
      if (cancelled || code === 'aborted') {
        finish({ text: '', cancelled: true });
        return;
      }
      finish({ text: '', error: mapSpeechError(code) });
    };

    rec.onend = () => {
      if (cancelled) {
        finish({ text: '', cancelled: true });
        return;
      }
      if (latestText) {
        finish({ text: latestText });
      } else {
        finish({ text: '', cancelled: true });
      }
    };

    rec.start();
  } catch (e: any) {
    finish({ text: '', error: String(e?.message || 'Could not start voice search.') });
  }

  return {
    cancel: () => {
      cancelled = true;
      try {
        rec?.abort();
      } catch {}
      finish({ text: '', cancelled: true });
    },
    done,
  };
}
