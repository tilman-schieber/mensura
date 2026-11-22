import Phaser from 'phaser';
import { formatNumber, randInt } from '../learn/numbers';
import { getLevel, pickByLevel } from '../learn/progress';
import type { SkillId } from '../learn/skills';
import { COLORS, GAME_WIDTH, button, text } from '../ui/theme';
import { PuzzleScene } from './PuzzleScene';
import { WrittenMultiply } from './written';

// Rätsel „Die Frachtwaage“ (schriftlich multiplizieren, Z12).
// Kisten mit Erz werden gewogen: a Kilogramm pro Kiste, b Kisten. Bei zweistelligem b
// rechnet man wie in der Schule Zeile für Zeile: erst a mal die Zehnerziffer (eine Stelle
// nach links gerückt), dann a mal die Einerziffer, dann beide Zeilen zusammenzählen.
// Alles wird Kästchen für Kästchen ins Heft geschrieben, auch die Überträge (written.ts).

interface Task {
  a: number;
  b: number;
}

function makeTask(level: number): Task {
  // keine glatten Zehner (40 · 7, 23 · 30): Dann gäbe es nichts zu rechnen
  for (;;) {
    const t = rawTask(level);
    if (t.a % 10 !== 0 && t.b % 10 !== 0) return t;
  }
}

function rawTask(level: number): Task {
  const tier = pickByLevel(level, [0, 1, 2, 3]);
  if (tier === 0) return { a: randInt(12, 98), b: randInt(3, 9) };
  if (tier === 1) return { a: randInt(123, 987), b: randInt(3, 9) };
  if (tier === 2) return { a: randInt(21, 98), b: randInt(12, 49) };
  return { a: randInt(123, 789), b: randInt(13, 68) };
}

export class MultiplyPuzzle extends PuzzleScene {
  protected title = 'Die Frachtwaage';
  protected skills: SkillId[] = ['Z12'];

  private calc!: WrittenMultiply;
  private prompt!: Phaser.GameObjects.Text;

  constructor() {
    super('MultiplyPuzzle');
  }

  protected buildRound(): void {
    const t = makeTask(getLevel('Z12'));
    const r = this.round;
    r.add(text(this, GAME_WIDTH / 2, 88, `Jede Kiste wiegt ${t.a} kg. Auf der Waage stehen ${t.b} Kisten. Rechne ${t.a} · ${t.b} schriftlich.`, 20, COLORS.text));
    this.prompt = text(this, GAME_WIDTH / 2, 372, '', 18, COLORS.muted);
    r.add(this.prompt);
    const layer = this.add.container(0, 0);
    r.add(layer);
    // Ziffern 0–9: jede Ziffer und jeder Übertrag kommt in ein Kästchen der Rechnung
    for (let d = 0; d <= 9; d++) r.add(button(this, 219 + d * 58, 420, String(d), () => this.calc.digit(d), { width: 52, height: 52, size: 26 }));

    this.calc = new WrittenMultiply(this, layer, t.a, t.b, {
      prompt: (m) => {
        this.prompt.setText(m);
        this.showOwl('');
      },
      wrong: (m) => this.wrong(m),
      done: () => {
        this.prompt.setText('');
        this.solved(`${t.b} Kisten zu ${t.a} kg wiegen ${formatNumber(t.a * t.b)} kg. Die Waage steht still.`);
      },
    }, GAME_WIDTH / 2 + 110);

    this.hints = [
      t.b < 10
        ? 'Rechne von rechts nach links: jede Ziffer mal die Zahl. Den Übertrag notierst du klein über der nächsten Stelle und zählst ihn dort dazu.'
        : 'Bei einer zweistelligen Zahl gibt es zwei Zeilen: erst mal die Zehnerziffer (die Zeile endet unter ihr), dann mal die Einerziffer. Zum Schluss zusammenzählen.',
      `Überschlag: etwa ${formatNumber(Math.round(t.a / 10) * 10)} · ${t.b} ≈ ${formatNumber(Math.round(t.a / 10) * 10 * t.b)}. So groß ungefähr muss das Ergebnis sein.`,
      '',
    ];
  }

  protected onHint(level: number): void {
    // Letzte Hinweisstufe: genau das aktuelle Kästchen erklären
    if (level === 2) this.showOwl(this.calc.currentHelp);
  }
}
