import Phaser from 'phaser';
import { formatNumber, randInt } from '../learn/numbers';
import { getLevel, pickByLevel, recordAttempt } from '../learn/progress';
import type { SkillId } from '../learn/skills';
import { COLORS, GAME_WIDTH, button, text } from '../ui/theme';
import { PuzzleScene } from './PuzzleScene';
import { WrittenDivide, WrittenMultiply } from './written';

// Rätsel „Die Beute teilen“ (schriftlich dividieren, Z12, und Probe mit der Umkehraufgabe, Z21).
// Goldstücke werden gerecht auf Zwerge verteilt. Erst schriftlich teilen, Schritt für Schritt
// wie im Heft (written.ts), dann die Probe als schriftliche Multiplikation:
// Ergebnis mal Anzahl der Zwerge muss wieder die ganze Beute ergeben. Die Teilung geht
// immer auf (Divisionen mit Rest kommen später).

interface Task {
  dividend: number;
  divisor: number;
}

function makeTask(level: number): Task {
  const tier = pickByLevel(level, [0, 1, 2, 3]);
  const [dMin, dMax, qMin, qMax] =
    tier === 0 ? [2, 5, 11, 49] : tier === 1 ? [3, 9, 21, 199] : tier === 2 ? [4, 9, 102, 999] : [11, 25, 12, 99];
  let divisor = randInt(dMin, dMax);
  while (divisor % 10 === 0) divisor = randInt(dMin, dMax);
  // kein glattes Zehner-Ergebnis (1 610 : 23 = 70) und keine Teilung durch 10
  let q = randInt(qMin, qMax);
  while (q % 10 === 0) q = randInt(qMin, qMax);
  return { dividend: divisor * q, divisor };
}

export class DividePuzzle extends PuzzleScene {
  protected title = 'Die Beute teilen';
  protected skills: SkillId[] = ['Z12'];

  private task!: Task;
  private prompt!: Phaser.GameObjects.Text;
  private layer!: Phaser.GameObjects.Container;
  private calc!: WrittenDivide | WrittenMultiply;

  constructor() {
    super('DividePuzzle');
  }

  protected buildRound(): void {
    const t = (this.task = makeTask(getLevel('Z12')));
    this.skills = ['Z12'];
    const r = this.round;
    r.add(this.add.image(120, 250, 'treasure').setScale(1.6));
    r.add(text(this, GAME_WIDTH / 2, 88, `${formatNumber(t.dividend)} Goldstücke für ${t.divisor} Zwerge, alle bekommen gleich viel. Teile schriftlich.`, 20, COLORS.text));
    this.prompt = text(this, GAME_WIDTH / 2, 364, '', 18, COLORS.muted);
    r.add(this.prompt);
    this.layer = this.add.container(0, 0);
    r.add(this.layer);
    for (let d = 0; d <= 9; d++) r.add(button(this, 219 + d * 58, 408, String(d), () => this.calc.digit(d), { width: 52, height: 52, size: 26 }));

    const q = t.dividend / t.divisor;
    this.calc = new WrittenDivide(this, this.layer, t.dividend, t.divisor, {
      prompt: (m) => this.say(m),
      wrong: (m) => this.wrong(m),
      done: () => {
        // Die Teilung zählt für Z12, danach die Probe als schriftliche Multiplikation (Z21)
        recordAttempt(['Z12'], true, this.hintsUsed);
        this.skills = ['Z21'];
        this.hintsUsed = 0;
        this.showOwl(`Jeder bekommt ${formatNumber(q)}. Jetzt die Probe: ${formatNumber(q)} · ${t.divisor} muss wieder ${formatNumber(t.dividend)} ergeben.`);
        this.hints = [
          'Bei der Probe rechnest du rückwärts: Ergebnis mal Anzahl der Zwerge.',
          'Stimmt die Teilung, kommt genau die ganze Beute wieder heraus.',
          '',
        ];
        this.time.delayedCall(1600, () => this.startProbe(q));
      },
    }, 300);

    this.hints = [
      'Teile Stelle für Stelle von links: Wie oft passt die Zahl der Zwerge hinein? Mal nehmen, darunter schreiben, abziehen, nächste Ziffer herunterholen.',
      `Ist die erste Ziffer kleiner als ${t.divisor}, nimm die nächste Ziffer dazu.`,
      '',
    ];
  }

  private say(m: string): void {
    this.prompt.setText(m);
    this.showOwl('');
  }

  private startProbe(q: number): void {
    const t = this.task;
    this.calc = new WrittenMultiply(this, this.layer, q, t.divisor, {
      prompt: (m) => this.say(m),
      wrong: (m) => this.wrong(m),
      done: () => {
        this.prompt.setText('');
        this.solved(`Probe bestanden: ${formatNumber(q)} · ${t.divisor} = ${formatNumber(t.dividend)}. Jeder Zwerg bekommt ${formatNumber(q)} Goldstücke.`);
      },
    }, GAME_WIDTH / 2 + 110);
  }

  protected onHint(level: number): void {
    if (level === 2) this.showOwl(this.calc.currentHelp);
  }
}
