// Kleiner Abspieler für mitgelieferte Sprachaufnahmen (Web Audio).
// Immer nur eine Aufnahme gleichzeitig: Eine neue beendet die vorige.

import { loadPrefs } from '../save';

let ctx: AudioContext | null = null;
const cache = new Map<string, Promise<AudioBuffer>>();
let current: AudioBufferSourceNode | null = null;
let gain: GainNode | null = null;
/** zählt mit jedem Stopp hoch: Eine Aufnahme, die noch lädt, startet danach nicht mehr */
let generation = 0;

/** Gemeinsamer AudioContext für Sprache und Musik */
export function context(): AudioContext {
  ctx ??= new AudioContext();
  return ctx;
}

// Im Hintergrund-Tab pausiert das Spiel; dann schweigen auch Musik und Stimmen
document.addEventListener('visibilitychange', () => {
  if (!ctx || new URLSearchParams(location.search).has('test')) return;
  if (document.hidden) void ctx.suspend();
  else void ctx.resume();
});

export function loadClip(url: string): Promise<AudioBuffer> {
  let p = cache.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`${url}: ${r.status}`);
        return r.arrayBuffer();
      })
      .then((data) => context().decodeAudioData(data));
    cache.set(url, p);
    p.catch(() => cache.delete(url));
  }
  return p;
}

export function stopClip(): void {
  generation += 1;
  try {
    current?.stop();
  } catch {
    // schon beendet
  }
  current = null;
}

/** Spielt eine Aufnahme ab. Wirft, wenn sie nicht geladen werden kann (für Rückfall auf Browser-Stimme). */
export async function playClip(url: string): Promise<void> {
  stopClip();
  const mine = generation;
  const ac = context();
  if (ac.state === 'suspended') await ac.resume();
  const buf = await loadClip(url);
  // inzwischen gestoppt oder eine neuere Zeile dran
  if (mine !== generation) return;
  const src = ac.createBufferSource();
  src.buffer = buf;
  if (!gain) {
    gain = ac.createGain();
    gain.connect(ac.destination);
  }
  gain.gain.value = loadPrefs().volume;
  src.connect(gain);
  src.start();
  current = src;
}
