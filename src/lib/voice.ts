/** The browser's own speech tools. Chrome and Safari can listen; Firefox can only speak. */
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
}
const Recognizer = () => {
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
export const canListen = () => Boolean(Recognizer());
export const canSpeak = () => 'speechSynthesis' in window;

const english = () => (/^en\b/i.test(navigator.language) ? navigator.language : 'en-GB');

/** Resolves when the words have been said, or straight away if the browser can't. */
export function say(text: string, rate = 1): { done: Promise<void>; stop: () => void } {
  if (!canSpeak()) return { done: Promise.resolve(), stop: () => {} };
  const voice = speechSynthesis.getVoices().filter((v) => /^en\b/i.test(v.lang));
  const line = new SpeechSynthesisUtterance(text);
  line.lang = english();
  line.rate = rate;
  const best = voice.find((v) => v.lang === line.lang && /natural|neural|enhanced|google/i.test(v.name)) ?? voice.find((v) => v.lang === line.lang) ?? voice[0];
  if (best) line.voice = best;
  let finish = () => {};
  const done = new Promise<void>((resolve) => {
    // Some browsers never report the end, so the interview mustn't wait on it for ever.
    const limit = window.setTimeout(resolve, 3000 + text.split(' ').length * 650);
    finish = () => {
      window.clearTimeout(limit);
      resolve();
    };
    line.onend = finish;
    line.onerror = finish;
  });
  speechSynthesis.cancel();
  speechSynthesis.speak(line);
  return {
    done,
    stop: () => {
      speechSynthesis.cancel();
      finish();
    },
  };
}

/**
 * Writes down what is said until stopped. Browsers stop listening after a pause, so this starts them again.
 * `onText` gets everything heard so far.
 */
export function listen(onText: (text: string) => void, onProblem: (message: string) => void): () => void {
  const Listener = Recognizer();
  if (!Listener) return () => {};
  let on = true;
  let heard = '';
  let quickEnds = 0;
  let began = 0;
  const r = new Listener();
  r.lang = english();
  // Chrome on Android repeats earlier words in its continuous mode.
  r.continuous = !/android/i.test(navigator.userAgent);
  r.interimResults = true;
  let settled = '';
  r.onresult = (e) => {
    if (!on) return;
    settled = '';
    let guess = '';
    for (let i = 0; i < e.results.length; i++) {
      if (e.results[i].isFinal) settled += ` ${e.results[i][0].transcript}`;
      else guess += ` ${e.results[i][0].transcript}`;
    }
    onText(`${heard}${settled}${guess}`.replace(/\s+/g, ' ').trim());
  };
  const fail = (message: string) => {
    if (!on) return;
    on = false;
    onProblem(message);
  };
  r.onerror = ({ error }) => {
    if (error === 'not-allowed' || error === 'service-not-allowed') fail('The microphone is blocked. Allow it in your browser’s settings, or type your answer.');
    else if (error === 'audio-capture') fail('No microphone was found. You can type your answer.');
    else if (error === 'network' || error === 'language-not-supported') fail('Your browser’s speech service isn’t available right now. You can type your answer.');
  };
  const start = () => {
    began = Date.now();
    try {
      r.start();
    } catch {
      fail('Your browser couldn’t start listening. You can type your answer.');
    }
  };
  r.onend = () => {
    heard += settled;
    settled = '';
    if (!on) return;
    quickEnds = Date.now() - began < 400 ? quickEnds + 1 : 0;
    if (quickEnds > 4) fail('Your browser keeps stopping the microphone. You can type your answer.');
    else start();
  };
  start();
  return () => {
    on = false;
    r.abort();
  };
}
