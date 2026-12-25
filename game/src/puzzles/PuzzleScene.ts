import Phaser from 'phaser';
import { recordAttempt } from '../learn/progress';
import type { SkillId } from '../learn/skills';
import { COLORS, FONT, GAME_HEIGHT, GAME_WIDTH, button, smooth, text } from '../ui/theme';

export interface PuzzleData {
  /** Wird gerufen, wenn alle Aufgaben der Station gelöst sind (oder abgebrochen wurde). */
  onDone?: (solved: boolean) => void;
  /** Wie viele Aufgaben hintereinander */
  rounds?: number;
}

/**
 * Grundgerüst für alle Rätsel: Rahmen, Titel, Hinweis-Leiter (Eule), Abbrechen,
 * mehrere Runden und das Eintragen in den Lernfortschritt.
 *
 * Unterklassen bauen in `buildRound()` eine Aufgabe auf (alles in `this.round`,
 * das zwischen den Runden geleert wird) und melden das Ergebnis mit `solved()`
 * oder `wrong()`.
 */
export abstract class PuzzleScene extends Phaser.Scene {
  protected abstract title: string;
  protected abstract skills: SkillId[];

  protected round!: Phaser.GameObjects.Container;
  protected hints: string[] = [];
  protected hintsUsed = 0;
  /** Breite der Hinweis-Sprechblase; schmaler, wenn unten rechts etwas steht */
  protected hintWidth = 520;

  private data_: PuzzleData = {};
  private roundIndex = 0;
  private rounds = 3;
  private roundLabel!: Phaser.GameObjects.Text;
  private owlText!: Phaser.GameObjects.Text;
  private owl!: Phaser.GameObjects.Image;
  private owlBubble!: Phaser.GameObjects.Graphics;
  private busy = false;
  private closed = false;

  init(data: PuzzleData): void {
    this.data_ = data;
    this.rounds = data.rounds ?? 3;
    this.roundIndex = 0;
    this.closed = false;
  }

  create(): void {
    // Abgedunkelter Hintergrund, fängt alle Klicks auf die Welt dahinter ab
    this.add
      .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x05080b, 0.82)
      .setOrigin(0)
      .setInteractive();
    const g = this.add.graphics();
    g.fillStyle(COLORS.panel, 1).fillRoundedRect(20, 16, GAME_WIDTH - 40, GAME_HEIGHT - 32, 14);
    g.lineStyle(3, COLORS.gold, 1).strokeRoundedRect(20, 16, GAME_WIDTH - 40, GAME_HEIGHT - 32, 14);

    text(this, GAME_WIDTH / 2, 44, this.title, 26, COLORS.goldText);
    this.roundLabel = text(this, GAME_WIDTH - 110, 44, '', 18, COLORS.muted);
    // Schließt man während des Jubels nach der letzten Aufgabe, gilt die Station als gelöst
    const leave = () => this.close(this.busy && this.roundIndex + 1 >= this.rounds);
    button(this, 70, 44, 'X', leave, { width: 48, height: 44, size: 22 });
    this.input.keyboard?.on('keydown-ESC', leave);

    // Hinweis-Eule unten links
    button(this, 104, GAME_HEIGHT - 56, 'Hinweis', () => this.nextHint(), { width: 140, height: 48, size: 20 });
    this.owlBubble = this.add.graphics().setDepth(4);
    // Eule Pünktchen bringt die Hinweise
    this.owl = this.add.image(214, GAME_HEIGHT - 60, 'owl').setScale(0.9).setDepth(6).setVisible(false);
    this.owlText = smooth(this.add
      .text(246, GAME_HEIGHT - 72, '', {
        fontFamily: FONT,
        fontSize: '19px',
        color: COLORS.text,
        wordWrap: { width: this.hintWidth },
        resolution: 2,
      })
      .setDepth(5));

    this.round = this.add.container(0, 0);
    this.startRound();
  }

  private startRound(): void {
    this.round.removeAll(true);
    this.hints = [];
    this.hintsUsed = 0;
    this.busy = false;
    this.showOwl('');
    this.roundLabel.setText(`Aufgabe ${this.roundIndex + 1} von ${this.rounds}`);
    this.buildRound();
  }

  protected abstract buildRound(): void;

  private nextHint(): void {
    if (this.hints.length === 0) return;
    const i = Math.min(this.hintsUsed, this.hints.length - 1);
    this.hintsUsed = Math.max(this.hintsUsed, i + 1);
    this.showOwl(this.hints[i]);
    this.onHint(i);
  }

  /** Unterklassen können bei einer Hinweisstufe zusätzlich etwas einblenden. */
  protected onHint(_level: number): void {}

  protected showOwl(message: string): void {
    // Lange Hinweise: erst kleinere Schrift, dann wächst die Sprechblase nach oben statt aus dem Rahmen
    this.owlText.setFontSize(19).setText(message);
    if (this.owlText.height > 60) this.owlText.setFontSize(17);
    this.owlText.setY(Math.min(GAME_HEIGHT - 72, GAME_HEIGHT - 28 - this.owlText.height));
    this.owlBubble.clear();
    this.owl.setVisible(!!message);
    if (!message) return;
    this.tweens.add({ targets: this.owl, y: { from: GAME_HEIGHT - 50, to: GAME_HEIGHT - 60 }, duration: 250, ease: 'back.out' });
    const b = this.owlText.getBounds();
    this.owlBubble
      .fillStyle(0x0b1117, 0.95)
      .fillRoundedRect(b.x - 10, b.y - 8, b.width + 20, b.height + 16, 8)
      .lineStyle(2, COLORS.panelEdge, 1)
      .strokeRoundedRect(b.x - 10, b.y - 8, b.width + 20, b.height + 16, 8);
  }

  /** Richtige Lösung: eintragen, kurz feiern, nächste Runde. */
  protected solved(message = 'Richtig!'): void {
    if (this.busy) return;
    this.busy = true;
    recordAttempt(this.skills, true, this.hintsUsed);
    this.showOwl(message);
    this.cameras.main.flash(250, 217, 178, 95);
    this.time.delayedCall(1400, () => {
      this.roundIndex += 1;
      if (this.roundIndex >= this.rounds) this.close(true);
      else this.startRound();
    });
  }

  /** Falsche Lösung: eintragen, erklären, weiterprobieren lassen. */
  protected wrong(message: string): void {
    // nach der richtigen Lösung zählt bis zur nächsten Aufgabe nichts mehr
    if (this.busy) return;
    recordAttempt(this.skills, false, this.hintsUsed);
    this.showOwl(message);
    this.cameras.main.shake(180, 0.004);
  }

  private close(solved: boolean): void {
    if (this.closed) return;
    this.closed = true;
    const onDone = this.data_.onDone;
    this.scene.stop();
    onDone?.(solved);
  }
}
