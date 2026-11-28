import type { SaveGame } from './save';

// Überblick über den Spielfortschritt, für Titelbild und Spielstände.

/**
 * Die fünf Urmaße, mit Merker für die geborgene Hälfte (null = noch nicht im Spiel).
 * Zahl, Form, Größe und Raum sind die vier Orte von Klasse 5; Teil (Brüche, Dezimalzahlen,
 * Prozent) kommt in Klasse 6. Zeit gehört zur Größe, Zeichen und Dezimalschreibweise zur Zahl.
 */
export const URMASSE: { name: string; tint: number; flag: string | null }[] = [
  { name: 'Zahl', tint: 0xffffff, flag: 'mine_outer_done' },
  { name: 'Form', tint: 0xbfe6ff, flag: 'temple_done' },
  { name: 'Größe', tint: 0xc8f0a8, flag: 'valley_done' },
  { name: 'Raum', tint: 0xb8c8ff, flag: 'fort_done' },
  { name: 'Teil', tint: 0xf0e08a, flag: null },
];

/** Jedes Urmaß ist in zwei Hälften zerbrochen. */
export const SPLINTER_TOTAL = URMASSE.length * 2;

export interface StoryStep {
  /** öffnet sich, sobald dieser Merker gesetzt ist (der vorige Ort geschafft), null = sofort */
  after: string | null;
  done: string;
  reported: string;
  goGoal: string;
  lockedGoal: string;
  /** Erinnerung von Meisterin Elle, wenn man sie ohne neuen Splitter anspricht (vertonte Zeilen) */
  elleReminder: string;
}

/** Hauptgeschichte von Klasse 5 in Schulreihenfolge (eine Quelle für Elle und alle Weltszenen). */
export const STORY_STEPS: StoryStep[] = [
  {
    after: null,
    done: 'mine_outer_done',
    reported: 'elle_splitter',
    goGoal: 'Geh zur Mine im Osten',
    lockedGoal: '',
    elleReminder: 'Die Mine liegt im Osten. Folge einfach dem Weg.',
  },
  {
    after: 'mine_outer_done',
    done: 'deep_done',
    reported: 'elle_deep',
    goGoal: 'Fahr im Stellenstollen mit dem Aufzug zum Rechenwerk',
    lockedGoal: 'Öffne zuerst den Tresor im Stellenstollen',
    elleReminder: 'Brom schreibt, das große Rechenwerk tief im Stollen steht still. Fahr mit dem Aufzug hinunter und hilf Grete, es wieder in Gang zu bringen.',
  },
  {
    after: 'deep_done',
    done: 'temple_done',
    reported: 'elle_form',
    goGoal: 'Folge dem Weg nach Süden zum Spiegeltempel',
    lockedGoal: 'Bring zuerst das Rechenwerk in Gang',
    elleReminder: 'Die nächste Spur führt nach Süden, zum Spiegeltempel. Dort ruht das Urmaß der Form.',
  },
  {
    after: 'temple_done',
    done: 'valley_done',
    reported: 'elle_size',
    goGoal: 'Folge dem Weg nach Norden ins Riesental',
    lockedGoal: 'Hol zuerst den Splitter aus dem Spiegeltempel',
    elleReminder: 'Im Norden liegt das Riesental. Dort hütet eine Riesin das Urmaß der Größe.',
  },
  {
    after: 'valley_done',
    done: 'fort_done',
    reported: 'elle_space',
    goGoal: 'Fahr im Riesental mit dem Boot zur Würfelfestung',
    lockedGoal: 'Hilf zuerst der Riesin Hanna',
    elleReminder: 'Hinter dem Fluss im Riesental steht die Würfelfestung. Dort ruht das Urmaß des Raums.',
  },
];

/** Das nächste übergeordnete Ziel der Hauptgeschichte (für Eichstadt und als Rückfall in abgeschlossenen Regionen). */
export function nextStoryGoal(flags: Record<string, boolean>): string {
  if (!flags.elle_intro) return 'Sprich mit Meisterin Elle';
  const carried = STORY_STEPS.find((r) => flags[r.done] && !flags[r.reported]);
  if (carried) {
    return carried.done === 'deep_done' ? 'Erzähl Meisterin Elle vom Rechenwerk' : 'Bring den Splitter zu Meisterin Elle';
  }
  const open = STORY_STEPS.find((r) => !flags[r.done] && (!r.after || flags[r.after]));
  if (open) return open.goGoal;
  const locked = STORY_STEPS.find((r) => !flags[r.done]);
  return locked ? locked.lockedGoal : 'Fortsetzung folgt …';
}

export function splinters(save: SaveGame): number {
  return URMASSE.filter((u) => u.flag && save.flags[u.flag]).length;
}

export const PLACE_NAMES: Record<string, string> = {
  Village: 'Eichstadt',
  Mine: 'Stellenstollen',
  MineDeep: 'Rechenwerk',
  Temple: 'Spiegeltempel',
  Valley: 'Riesental',
  Fortress: 'Würfelfestung',
};

export function placeName(save: SaveGame): string {
  return PLACE_NAMES[save.place?.scene ?? 'Village'] ?? 'Eichstadt';
}

export function formatPlaytime(seconds: number): string {
  const min = Math.floor(seconds / 60);
  if (min < 1) return 'gerade begonnen';
  if (min < 60) return `${min} Min.`;
  return `${Math.floor(min / 60)} Std. ${min % 60} Min.`;
}

export function formatSavedAt(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  const today = new Date();
  const time = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return `heute, ${time}`;
  return `${d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric', year: 'numeric' })}, ${time}`;
}
