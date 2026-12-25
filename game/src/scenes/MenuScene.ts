import Phaser from 'phaser';
import { getLevel, getStat, isDue, now, recordAttempt } from '../learn/progress';
import { DAY_BONUS, GIVER_HOME, SPOT_REWARD, dailiesUnlocked, funken, spotById, todaysReview } from '../learn/review';
import { PAGES, type MessbuchPage } from '../messbuch';
import { SKILLS, type SkillId } from '../learn/skills';
import { activeSlot, getFlag, loadSave, setFlag } from '../save';
import { PLACE_NAMES, SPLINTER_TOTAL, URMASSE, formatPlaytime, splinters } from '../story';
import { FONT, smooth } from '../ui/theme';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, button, text } from '../ui/theme';
import { goToTitle } from './flow';
import type { HudScene } from './HudScene';

type Page = 'ueberblick' | 'lernstand' | 'messbuch' | 'aufgaben';

/** Linke Spalte: Knöpfe. Rechte Seite: Reiter mit Seiten. */
const COL_X = 140;
const PAGE_X = 275;
const PAGE_Y = 96;
const PAGE_W = GAME_WIDTH - PAGE_X - 60;

/**
 * Menü über der Welt (Esc oder „Menü“ oben rechts). Die Welt ist solange pausiert.
 *
 * Links stehen nur Handlungen: weiterspielen, Spielstände, Figur, Einstellungen, Titelbild.
 * Rechts liegen die Seiten zum Nachschauen, als Reiter: Übersicht (wo stehe ich, was ist mein
 * Ziel), Lernstand, Messbuch (sobald eine Seite gefunden ist) und Tagesaufgaben (sobald es
 * welche gibt, also nach der Geschichte von Klasse 5). Beim ersten Durchspielen bleibt das
 * Menü so klein.
 */
export class MenuScene extends Phaser.Scene {
  private worldKey = '';
  private page!: Phaser.GameObjects.Container;
  private tabs!: Phaser.GameObjects.Container;
  private current: Page = 'ueberblick';

  constructor() {
    super('Menu');
  }

  init(data: { world: string }): void {
    this.worldKey = data.world;
  }

  create(): void {
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x05080b, 0.85).setOrigin(0).setInteractive();
    const g = this.add.graphics();
    g.fillStyle(COLORS.panel, 1).fillRoundedRect(30, 24, GAME_WIDTH - 60, GAME_HEIGHT - 48, 14);
    g.lineStyle(3, COLORS.gold, 1).strokeRoundedRect(30, 24, GAME_WIDTH - 60, GAME_HEIGHT - 48, 14);
    // Trennlinie zwischen Knöpfen und Seiten
    g.lineStyle(1, COLORS.panelEdge, 1).lineBetween(PAGE_X - 24, 60, PAGE_X - 24, GAME_HEIGHT - 50);

    // Weiterspielen ist das Wichtigste: groß und allein oben
    button(this, COL_X, 72, 'Weiterspielen', () => this.close(), { width: 210, height: 52, size: 21 });

    const small = { width: 210, height: 40, size: 17 };
    const items: [string, () => void][] = [
      ['Spielstände', () => this.overlay('Slots', { mode: 'load', from: 'Menu' })],
      ['Figur ändern', () => this.editAvatar()],
      ['Einstellungen', () => this.overlay('Settings', { from: 'Menu' })],
      ['Zum Titelbild', () => {
        this.game.events.emit('save-now');
        goToTitle(this);
      }],
    ];
    const bottom = GAME_HEIGHT - 70;
    items.forEach(([label, action], i) => button(this, COL_X, bottom - (items.length - 1 - i) * 46, label, action, small));

    this.tabs = this.add.container(0, 0);
    this.page = this.add.container(0, 0);
    this.show('ueberblick');

    this.input.keyboard?.on('keydown-ESC', () => {
      // Esc gehört dem obersten Fenster
      if (!this.scene.isActive('Slots') && !this.scene.isActive('Settings')) this.close();
    });
  }

  /** Spielstände oder Einstellungen über dem Menü öffnen */
  private overlay(key: string, data: object): void {
    this.scene.launch(key, data);
    this.scene.bringToTop(key);
  }

  /** Welche Reiter es gerade gibt: nur, was schon eine Rolle spielt */
  private pages(): [Page, string][] {
    const list: [Page, string][] = [['ueberblick', 'Übersicht'], ['lernstand', 'Lernstand']];
    if (PAGES.some((pg) => getFlag(pg.id))) list.push(['messbuch', 'Messbuch']);
    if (dailiesUnlocked()) list.push(['aufgaben', 'Tagesaufgaben']);
    return list;
  }

  private show(page: Page): void {
    this.current = page;
    this.drawTabs();
    this.page.removeAll(true);
    if (page === 'ueberblick') this.overview(PAGE_X, PAGE_Y);
    else if (page === 'lernstand') this.learningReport(PAGE_X, PAGE_Y);
    else if (page === 'aufgaben') this.dailies(PAGE_X, PAGE_Y);
    else this.messbuch(PAGE_X, PAGE_Y);
  }

  /** Reiter oben rechts; der aktive ist golden und unterstrichen */
  private drawTabs(): void {
    this.tabs.removeAll(true);
    let x = PAGE_X;
    for (const [id, label] of this.pages()) {
      const active = id === this.current;
      const t = smooth(this.add.text(x, 50, label, { fontFamily: FONT, fontSize: '19px', color: active ? COLORS.goldText : COLORS.muted, resolution: 2 }).setOrigin(0, 0.5));
      if (!active) {
        t.setInteractive({ useHandCursor: true }).on('pointerup', () => this.show(id));
        t.on('pointerover', () => t.setColor(COLORS.text)).on('pointerout', () => t.setColor(COLORS.muted));
      } else {
        const line = this.add.graphics();
        line.lineStyle(2, COLORS.gold, 1).lineBetween(x, 64, x + t.width, 64);
        this.tabs.add(line);
      }
      this.tabs.add(t);
      x += t.width + 36;
    }
  }

  // ---------- Übersicht ----------

  /** Wo stehe ich: Ziel, Urmaße, Lichtfunken, Spielzeit, und was es sonst schon gibt */
  private overview(x: number, y: number): void {
    const p = this.page;
    const save = loadSave();
    const hud = this.scene.get('Hud') as HudScene | null;
    const place = PLACE_NAMES[this.worldKey] ?? '';

    p.add(text(this, x, y, `${save.avatar?.name ?? 'Lehrling'} in ${place}`, 24, COLORS.text).setOrigin(0, 0.5));
    p.add(text(this, x, y + 26, `Platz ${activeSlot() ?? '–'} · gespielt ${formatPlaytime(save.playtime)}`, 14, COLORS.muted).setOrigin(0, 0.5));

    // Ziel, groß und mit Rahmen, damit man es nach einer Pause sofort wiederfindet
    const goal = hud?.goalText ?? '';
    const box = this.add.graphics();
    box.fillStyle(0x0b1117, 1).fillRoundedRect(x, y + 50, PAGE_W, 64, 8);
    p.add(box);
    p.add(text(this, x + 16, y + 68, 'Dein Ziel', 14, COLORS.muted).setOrigin(0, 0.5));
    p.add(text(this, x + 16, y + 92, goal || 'Schau dich um!', 19, COLORS.goldText).setOrigin(0, 0.5).setWordWrapWidth(PAGE_W - 32));

    // Die fünf Urmaße: Zahl, Form, Größe, Raum, Teil
    const uy = y + 150;
    p.add(text(this, x, uy, `Splitter der Urmaße: ${splinters(save)} von ${SPLINTER_TOTAL}`, 17, COLORS.text).setOrigin(0, 0.5));
    URMASSE.forEach((u, i) => {
      const cx = x + 40 + i * 118;
      const cy = uy + 46;
      const found = !!(u.flag && save.flags[u.flag]);
      const icon = this.add.image(cx, cy, 'splitter').setScale(found ? 0.9 : 0.75).setAlpha(found ? 1 : 0.3);
      if (found) icon.setTint(u.tint);
      else icon.setTint(0x5d6b76);
      p.add(icon);
      p.add(text(this, cx, cy + 30, u.name, 14, found ? COLORS.goldText : COLORS.muted));
    });

    // Lichtfunken und, sobald es sie gibt, Messbuch und Tagesaufgaben in einer Zeile
    const ly = uy + 112;
    const bits: string[] = [`✦ ${funken()} Lichtfunken`];
    const pagesFound = PAGES.filter((pg) => getFlag(pg.id)).length;
    if (pagesFound) bits.push(`Messbuch: ${pagesFound} von ${PAGES.length} Seiten`);
    if (dailiesUnlocked()) {
      const r = todaysReview();
      bits.push(`Tagesaufgaben: ${r.turnedIn.length} von ${r.spots.length} erledigt`);
    }
    p.add(text(this, x, ly, bits.join('   ·   '), 16, '#fff1b0').setOrigin(0, 0.5));
    const hint = getFlag('elle_splitter')
      ? 'Mit Lichtfunken baut Bürgermeister Rudolf Eichstadt aus.'
      : 'Jede gelöste Station gibt einen Lichtfunken. Wozu sie gut sind, erfährst du in Eichstadt.';
    p.add(text(this, x, ly + 26, hint, 14, COLORS.muted).setOrigin(0, 0.5));
  }

  // ---------- Lernstand ----------

  /**
   * Lernstand: pro Skill ein Balken (0–5 Kristalle) und wie oft richtig. Wann ein Skill
   * wieder dran ist, steht erst dabei, wenn es Tagesaufgaben gibt. Blättern, wenn es mehr als
   * eine Seite ist.
   */
  private learningReport(x: number, y: number, pageNo = 0): void {
    const p = this.page;
    const PER_PAGE = 6;
    p.add(text(this, x, y, 'Was du schon kannst', 22, COLORS.goldText).setOrigin(0, 0.5));
    const ids = (Object.keys(SKILLS) as SkillId[]).filter((id) => getStat(id).attempts > 0);
    if (!ids.length) {
      p.add(text(this, x, y + 50, 'Noch nichts geübt. Auf ins Abenteuer!', 17, COLORS.muted).setOrigin(0, 0.5));
      return;
    }
    const pages = Math.ceil(ids.length / PER_PAGE);
    const shown = ids.slice(pageNo * PER_PAGE, (pageNo + 1) * PER_PAGE);
    const t = now();
    const withDue = dailiesUnlocked();
    shown.forEach((id, i) => {
      const s = getStat(id);
      const row = y + 44 + i * 56;
      p.add(text(this, x, row, SKILLS[id].name, 17, COLORS.text).setOrigin(0, 0.5));
      const seg = 5;
      const filled = Math.round(getLevel(id) * seg);
      const g = this.add.graphics();
      for (let k = 0; k < seg; k++) {
        g.fillStyle(k < filled ? 0xe0a93a : 0x2a3844, 1).fillRoundedRect(x + k * 30, row + 13, 24, 12, 4);
      }
      p.add(g);
      const days = Math.ceil((s.due - t) / 86_400_000);
      const when = isDue(id) ? '≈ heute wieder dran' : days <= 1 ? 'morgen wieder dran' : `wieder dran in ${days} Tagen`;
      const hints = s.hints ? ` · ${s.hints}× Hinweis` : '';
      const line = `${s.correct} von ${s.attempts} richtig${hints}${withDue ? ` · ${when}` : ''}`;
      p.add(text(this, x + 170, row + 19, line, 14, withDue && isDue(id) ? '#d6e4f0' : COLORS.muted).setOrigin(0, 0.5));
    });
    if (pages > 1) {
      const by = GAME_HEIGHT - 62;
      p.add(text(this, x + 330, by, `Seite ${pageNo + 1} von ${pages}`, 15, COLORS.muted));
      if (pageNo > 0) p.add(button(this, x + 200, by, '◀', () => this.reportPage(pageNo - 1), { width: 60, height: 40, size: 18 }));
      if (pageNo < pages - 1) p.add(button(this, x + 460, by, '▶', () => this.reportPage(pageNo + 1), { width: 60, height: 40, size: 18 }));
    }
  }

  private reportPage(n: number): void {
    this.page.removeAll(true);
    this.learningReport(PAGE_X, PAGE_Y, n);
  }

  // ---------- Tagesaufgaben ----------

  /** Tagesaufgaben: wer heute um Hilfe bittet, was erledigt und abgegeben ist */
  private dailies(x: number, y: number): void {
    const p = this.page;
    const r = todaysReview();
    p.add(text(this, x, y, 'Tagesaufgaben', 22, COLORS.goldText).setOrigin(0, 0.5));
    p.add(text(this, GAME_WIDTH - 70, y, `✦ ${funken()} Lichtfunken`, 17, '#fff1b0').setOrigin(1, 0.5));
    if (!r.spots.length) {
      p.add(
        text(this, x, y + 50, 'Heute bittet niemand um Hilfe. Pünktchen auf Elles Dach schaut morgen wieder nach.', 17, COLORS.muted)
          .setOrigin(0, 0.5)
          .setWordWrapWidth(PAGE_W),
      );
      return;
    }
    r.spots.forEach((id, i) => {
      const s = spotById(id)!;
      const row = y + 50 + i * 62;
      const state = r.turnedIn.includes(id) ? '✓ abgegeben' : r.cleared.includes(id) ? '? zurück zur Figur' : '≈ Nebel liegt noch';
      const color = r.turnedIn.includes(id) ? COLORS.goldText : r.cleared.includes(id) ? '#5ec8ff' : '#d6e4f0';
      p.add(text(this, x, row, s.giver ? `${s.giver}${GIVER_HOME[s.giver] ? ` (${GIVER_HOME[s.giver]})` : ''}` : 'Pi-mal-Daumen', 18, COLORS.text).setOrigin(0, 0.5));
      p.add(text(this, x, row + 24, `Nebel ${s.place}`, 15, COLORS.muted).setOrigin(0, 0.5));
      p.add(text(this, GAME_WIDTH - 70, row + 10, state, 16, color).setOrigin(1, 0.5));
    });
    const by = y + 60 + r.spots.length * 62;
    p.add(
      text(this, x, by, `Pro Aufgabe ${SPOT_REWARD} Lichtfunken, für alle zusammen ${DAY_BONUS} extra. Morgen gibt es neue.`, 15, COLORS.muted)
        .setOrigin(0, 0.5)
        .setWordWrapWidth(PAGE_W),
    );
    if (r.streak > 1) p.add(text(this, x, by + 30, `${r.streak} Tage hintereinander alles erledigt!`, 16, COLORS.goldText).setOrigin(0, 0.5));
  }

  // ---------- Messbuch ----------

  /** Vagors Messbuch: gefundene Seiten lesen und die Rechnungen prüfen */
  private messbuch(x: number, y: number): void {
    const p = this.page;
    p.add(text(this, x, y, 'Vagors Messbuch', 22, COLORS.goldText).setOrigin(0, 0.5));
    const found = PAGES.filter((pg) => getFlag(pg.id));
    p.add(
      text(this, x, y + 28, `${found.length} von ${PAGES.length} Seiten gefunden. Sie liegen gut versteckt, an jedem Ort eine.`, 14, COLORS.muted).setOrigin(0, 0.5),
    );
    PAGES.forEach((pg, i) => {
      const row = y + 70 + i * 50;
      if (!getFlag(pg.id)) {
        p.add(text(this, x + 10, row, `Seite ${i + 1}: ???  (${pg.place})`, 17, '#5d6b76').setOrigin(0, 0.5));
        return;
      }
      const checked = getFlag(`${pg.id}_checked`);
      p.add(button(this, x + 190, row, `Seite ${i + 1}: ${pg.title}`, () => this.readPage(pg), { width: 380, height: 42, size: 17 }));
      if (checked) p.add(text(this, x + 400, row, '✓ geprüft', 16, COLORS.goldText).setOrigin(0, 0.5));
    });
  }

  private readPage(pg: MessbuchPage): void {
    const p = this.page;
    p.removeAll(true);
    const x = PAGE_X;
    const g = this.add.graphics();
    g.fillStyle(0xe9dcbc, 1).fillRoundedRect(x, 84, 600, 330, 8);
    g.lineStyle(2, 0x8a6a3a, 1).strokeRoundedRect(x, 84, 600, 330, 8);
    p.add(g);
    const ink = '#3a2a18';
    p.add(text(this, x + 300, 110, pg.title, 22, ink));
    const checked = getFlag(`${pg.id}_checked`);
    const feedback = text(this, x + 300, 340, checked ? pg.explain : 'Stimmt die Rechnung? Tipp auf eine falsche Zeile oder auf „Alles richtig“.', 15, ink);
    feedback.setWordWrapWidth(560).setAlign('center');
    const check = (choice: number | null) => {
      const right = choice === pg.error;
      // eine schon geprüfte Seite zählt nicht noch einmal für den Lernstand
      if (!getFlag(`${pg.id}_checked`)) recordAttempt(['PLAUS'], right);
      if (right) setFlag(`${pg.id}_checked`);
      feedback.setText(right ? `Richtig! ${pg.explain}` : choice === null ? 'Schau noch einmal genau hin. Rechne jede Zeile selbst nach.' : 'Diese Zeile stimmt. Rechne sie nach!');
    };
    pg.lines.forEach((line, i) => {
      const t = smooth(this.add.text(x + 300, 160 + i * 44, line, { fontFamily: FONT, fontSize: '21px', color: ink, resolution: 2 }).setOrigin(0.5));
      t.setInteractive({ useHandCursor: true }).on('pointerup', () => check(i));
      p.add(t);
    });
    p.add(
      smooth(
        this.add
          .text(x + 300, 300, `„${pg.note.text}“  (Vagor)`, { fontFamily: FONT, fontSize: '15px', fontStyle: 'italic', color: '#6a4a2a', align: 'center', wordWrap: { width: 560 }, resolution: 2 })
          .setOrigin(0.5),
      ),
    );
    p.add(feedback);
    p.add(button(this, x + 120, 455, 'Alles richtig', () => check(null), { width: 200, height: 46, size: 18 }));
    p.add(button(this, x + 480, 455, 'Zurück', () => this.show('messbuch'), { width: 160, height: 46, size: 18 }));
  }

  private close(): void {
    this.scene.stop();
    this.scene.resume(this.worldKey);
  }

  private editAvatar(): void {
    this.game.events.emit('save-now');
    this.scene.stop('Hud');
    this.scene.stop(this.worldKey);
    // start() beendet dieses Menü selbst
    this.scene.start('Avatar', { returnTo: this.worldKey });
  }
}
