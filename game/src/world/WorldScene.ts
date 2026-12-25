import Phaser from 'phaser';
import { buildAvatarTexture, type Direction } from '../avatar/avatar';
import { music } from '../audio/music';
import { DECO, DECO_ANIM, DECO_SCALE, SHADOW_KEYS } from './deco';
import { PAGES, pageById } from '../messbuch';
import { getFlag, loadSave, setFlag, writeSave } from '../save';
import { GIVER_HOME, addFunken, askText, clearSpot, funken, giverState, isPending, markAsked, pendingSpots, spotById, todaysReview, turnIn, type ReviewSpot } from '../learn/review';
import { COLORS, FONT, smooth } from '../ui/theme';
import type { HudScene } from '../scenes/HudScene';
import type { DialogLine } from '../ui/dialog';
import type { CheatTopic } from '../puzzles/CheatPuzzle';
import { findPath, nearestWalkable, type Cell } from './pathfind';
import type { Terrain } from './terrain';

export const TILE = 32;

/** Musik je Ort */
const MUSIC: Record<string, string> = { Village: 'village', Mine: 'mine', MineDeep: 'deep', Temple: 'temple', Valley: 'valley', Fortress: 'fortress' };

/** Ein Auftritt von Pi-mal-Daumen in einer Region */
export interface GoblinVisit {
  flag: string;
  topic: CheatTopic;
  intro: DialogLine[];
  caught: DialogLine[];
}

const GOBLIN_AGAIN: DialogLine[] = [
  { speaker: 'Pi-mal-Daumen', text: 'Du schon wieder! Noch eine Runde? Diesmal merkst du es bestimmt nicht.' },
];
const GOBLIN_WON: DialogLine[] = [{ speaker: 'Pi-mal-Daumen', text: 'Hihi! Ungefähr ist doch genau genug!' }];
const GOBLIN_CAUGHT_AGAIN: DialogLine[] = [{ speaker: 'Pi-mal-Daumen', text: 'Schon wieder erwischt. Wie machst du das bloß?' }];
const SPEED = 105; // Weltpixel pro Sekunde
const PLAYER_KEY = 'avatar-player';
const NPC_FRAME: Record<Direction, number> = { south: 0, east: 1, north: 2, west: 3 };

/**
 * Markierung über einem Ding: „!“ = hier gibt es etwas zu tun, „?“ = etwas abgeben, boss = Endgegner,
 * fog = „≈“, hier ist heute der Nebel zurückgekrochen (verteilte Wiederholung, learn/review.ts),
 * daily / dailyDone = blaues „!“ / „?“: Tagesaufgabe annehmen / abgeben (wie Daily Quests)
 */
export type Marker = '!' | '?' | 'boss' | 'fog' | 'daily' | 'dailyDone';

export interface Interactable {
  target: Phaser.GameObjects.GameObject & { getBounds(): Phaser.Geom.Rectangle };
  /** Zelle, von der aus man interagiert */
  stand: Cell;
  onInteract: () => void;
  /** Welche Markierung gerade darüber schweben soll (wird laufend neu abgefragt) */
  marker?: () => Marker | null;
  /**
   * Rätsel dieser Station (z. B. „RailPuzzle“). Liegt heute Nebel darauf (Wiederholung),
   * schweben Schwaden darum und ein „≈“ darüber; lösen vertreibt ihn.
   */
  review?: string;
  /**
   * Sprechername, wenn diese Figur Tagesaufgaben vergibt. Dann übernimmt die Welt
   * Bitte und Abgabe (blaues „!“ und „?“), sonst redet die Figur wie immer.
   */
  giver?: string;
  /**
   * Direktstart des Rätsels, wenn diese Figur gleichzeitig Auftraggeber und Station ist
   * (z. B. Mira am Marktstand, Rudolf bei der Umfrage): verhindert dreifaches Antippen.
   */
  startReview?: () => void;
}

/** Ziele, die nur „nichts mehr zu tun“ bedeuten; dann zeigt das Hud lieber die Tagesaufgaben */
const IDLE_GOAL = /^(Weiter üben|Fortsetzung folgt)/;
/** Lichtfunken für jede gelöste Station */
const STATION_REWARD = 1;

interface Exit {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  onEnter: () => void;
}

/**
 * Grundlage für begehbare Orte: Gelände, Spielfigur, Laufen per Tippen (mit Wegsuche)
 * oder Pfeiltasten, Figuren und Objekte zum Antippen, Ausgänge zu anderen Orten.
 */
export abstract class WorldScene extends Phaser.Scene {
  protected terrain!: Terrain;
  protected player!: Phaser.GameObjects.Sprite;
  /** Wenn true, sind Kacheln mit oberem Gelände (z. B. Felswand) nicht begehbar */
  protected blockUpper = true;

  private blocked = new Set<string>();
  private interactables: Interactable[] = [];
  private exits: Exit[] = [];
  private path: Cell[] = [];
  private pending: Interactable | null = null;
  private facing: Direction = 'south';
  private frozen = false;
  private keys!: Phaser.Types.Input.Keyboard.CursorKeys;
  private lastCell = { x: -1, y: -1 };
  private fog?: Phaser.Filters.ColorMatrix;
  private playerShadow?: Phaser.GameObjects.Ellipse;
  /**
   * schwebende „!“ und „?“ über Figuren und Stationen. Sie liegen in der Hud-Szene (nicht in der
   * Welt), damit der Nebel-Farbfilter sie nicht grau färbt; ihre Lage wird jedes Bild umgerechnet.
   */
  private markers = new Map<Interactable, { text: Phaser.GameObjects.Text; kind: Marker; x: number; y: number }>();
  /** das nächste antippbare Ding leuchtet, dazu ein kleiner Pfeil */
  private near?: { i: Interactable; glow?: Phaser.Filters.Glow; tween?: Phaser.Tweens.Tween };
  private nearArrow?: Phaser.GameObjects.Text;
  /** Nebelschwaden um Stationen, an denen heute Wiederholung dran ist */
  private reviewFog = new Map<string, Phaser.GameObjects.Ellipse[]>();
  private lastGoal = '';

  /** Szene bauen: Gelände, Objekte, Figuren. Gibt die Startposition (Zelle) zurück. */
  protected abstract buildWorld(entry?: string): Cell;

  /**
   * Wie dicht der Nebel des Ungefähren über dem Ort liegt: 1 = grau, 0 = volle Farbe.
   * Regionen werden farbig, sobald ihr Splitter geborgen ist.
   */
  protected fogDensity(): number {
    return 0;
  }

  create(data: { entry?: string } = {}): void {
    this.blocked.clear();
    this.interactables = [];
    this.markers = new Map();
    this.near = undefined;
    this.exits = [];
    this.path = [];
    this.pending = null;
    this.frozen = false;

    if (!this.scene.isActive('Hud')) this.scene.launch('Hud');
    this.scene.bringToTop('Hud');
    const hud = this.hud();
    hud.world = this.scene.key;
    hud.canOpenMenu = () => !this.frozen;

    // Figur-Textur zuerst bauen: Szenen dürfen sie beim Aufbau schon nutzen (z. B. Doppelgänger)
    const look = loadSave().avatar!;
    buildAvatarTexture(this, look, PLAYER_KEY);
    const start = this.buildWorld(data.entry);
    const decoScale = DECO_SCALE[this.scene.key] ?? 1;
    for (const [key, x, y, block, scale] of DECO[this.scene.key] ?? []) {
      const img = this.placeObject(key, x + 0.5, y + 1, (scale ?? 1) * decoScale);
      if (block) this.block(x, y, x, y);
      // über die Brücke läuft man hinweg: sie liegt am Boden, nicht vor der Figur
      if (key === 'bridge') img.setDepth(-500);
      this.animateDeco(img, DECO_ANIM[key]);
    }
    this.ambient();

    this.playerShadow = this.groundShadow(0, 0, 24);
    this.player = this.add.sprite(0, 0, PLAYER_KEY, 'south-0').setOrigin(0.5, 0.78);
    this.placePlayer(start);
    this.rememberPlace();
    // Laufend speichern; die Zeitgeber stehen, solange das Menü offen ist, also zählt nur echte Spielzeit
    this.time.addEvent({ delay: 3000, loop: true, callback: () => this.rememberPlace(3) });
    const saveNow = () => this.rememberPlace();
    this.game.events.on('save-now', saveNow);
    this.events.once('shutdown', () => this.game.events.off('save-now', saveNow));

    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.terrain.cols * TILE, this.terrain.rows * TILE);
    cam.setZoom(2);
    cam.startFollow(this.player, true, 0.15, 0.15);
    cam.setRoundPixels(true);
    cam.fadeIn(300);
    this.fog = undefined;
    this.setFog(this.fogDensity());
    void music.play(MUSIC[this.scene.key] ?? 'village');
    music.setFog(this.musicFog(this.fogDensity()));

    this.nearArrow = undefined;
    this.events.once('shutdown', () => {
      for (const m of this.markers.values()) m.text.destroy();
      this.markers.clear();
      if (this.nearArrow) this.hud().tweens.killTweensOf(this.nearArrow);
      this.nearArrow?.destroy();
    });
    this.reviewFog = new Map();
    this.drawReviewFog();
    hud.setFunken(funken());
    this.refreshMarkers();
    this.time.addEvent({ delay: 400, loop: true, callback: () => this.refreshMarkers() });
    this.time.addEvent({ delay: 150, loop: true, callback: () => this.refreshNear() });

    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onTap(p));
    this.keys = this.input.keyboard!.createCursorKeys();
    this.input.keyboard!.on('keydown-SPACE', () => this.interactNearby());
  }

  // ---------- Aufbau-Helfer für Unterklassen ----------

  protected hud(): HudScene {
    return this.scene.get('Hud') as HudScene;
  }

  protected say(lines: DialogLine[], onDone?: () => void): void {
    this.frozen = true;
    this.path = [];
    this.hud().dialog(lines, () => this.thaw(onDone));
  }

  /**
   * Dumpfe Musik nur, wo man wirklich im Nebel steht: in einer Region vor ihrem Splitter.
   * Eichstadt ist Heimat, dort bleibt die Musik sauber, auch wenn das Dorf noch blass ist.
   */
  private musicFog(density: number): number {
    return this.scene.key === 'Village' ? 0 : density;
  }

  /** Nebel sofort setzen (Szenenaufbau) */
  private setFog(density: number): void {
    if (density <= 0 && !this.fog) return;
    if (!this.fog) {
      this.fog = this.cameras.main.filters.internal.addColorMatrix();
      this.fog.colorMatrix.saturate(-0.85).brightness(0.9, true);
    }
    this.fog.colorMatrix.alpha = density;
  }

  /** Nebel langsam auf eine neue Dichte bringen, z. B. wenn ein Splitter geborgen ist. */
  protected clearFog(density = this.fogDensity(), duration = 2500): void {
    music.setFog(this.musicFog(density), duration / 1000);
    if (!this.fog) return;
    const cm = this.fog.colorMatrix;
    this.tweens.addCounter({ from: cm.alpha, to: density, duration, ease: 'sine.inout', onUpdate: (t) => (cm.alpha = t.getValue() ?? density) });
  }

  /** Vagor spricht aus dem Nebel: Die Welt verdunkelt sich, solange er redet. */
  protected vagorSays(lines: DialogLine[], onDone?: () => void): void {
    const veil = this.add
      .rectangle(0, 0, this.terrain.cols * TILE, this.terrain.rows * TILE, 0x241e3a, 0)
      .setOrigin(0)
      .setDepth(30_000);
    this.cameras.main.shake(500, 0.004);
    this.tweens.add({ targets: veil, fillAlpha: 0.6, duration: 700 });
    music.hush(true);
    this.say(lines, () => {
      music.hush(false);
      this.tweens.add({ targets: veil, fillAlpha: 0, duration: 900, onComplete: () => veil.destroy() });
      onDone?.();
    });
  }

  /** Welt anhalten, z. B. während einer Zwischensequenz (Laufen und Antippen gesperrt). */
  protected setFrozen(frozen: boolean): void {
    this.frozen = frozen;
    this.path = [];
    this.pending = null;
  }

  protected setGoal(message: string): void {
    this.lastGoal = message;
    const r = todaysReview();
    if (r.spots.length && IDLE_GOAL.test(message)) {
      const done = r.turnedIn.length;
      const toHandIn = r.cleared.length - done;
      const here = pendingSpots().filter((s) => s.id.startsWith(`${this.scene.key}:`)).length;
      message =
        done === r.spots.length
          ? `Tagesaufgaben erledigt (${done} von ${done}). Morgen gibt es neue!`
          : toHandIn > 0
            ? `Tagesaufgaben ${done} von ${r.spots.length}: ${this.turnInHint(r.cleared.filter((id) => !r.turnedIn.includes(id)))}`
            : here
              ? `Tagesaufgaben ${done} von ${r.spots.length}: Vertreibe den Nebel (≈) hier`
              : `Tagesaufgaben ${done} von ${r.spots.length}: Wer Hilfe braucht, hat ein blaues !`;
    }
    this.hud().setGoal(message);
  }

  /** Wer wartet auf die Abgabe, und wo steht die Figur? (das blaue ? kann in einer anderen Gegend sein) */
  private turnInHint(ids: string[]): string {
    const givers = [...new Set(ids.map((id) => spotById(id)?.giver).filter((g): g is string => !!g))];
    if (!givers.length) return 'Gib ab, wo ein blaues ? schwebt';
    const who = givers.map((g) => `${g}${GIVER_HOME[g] ? ` ${GIVER_HOME[g]}` : ''}`).join(' und ');
    return `Gib ab bei ${who} (blaues ?)`;
  }

  // ---------- Nebel kriecht zurück (verteilte Wiederholung) ----------

  private spotId(puzzle: string): string {
    return `${this.scene.key}:${puzzle}`;
  }

  /** Graue Schwaden um jede Station, an der heute Nebel liegt */
  protected drawReviewFog(): void {
    for (const i of this.interactables) {
      if (!i.review || !isPending(this.spotId(i.review)) || this.reviewFog.has(i.review)) continue;
      const b = i.target.getBounds();
      const puffs: Phaser.GameObjects.Ellipse[] = [];
      for (let k = 0; k < 6; k++) {
        const e = this.add
          .ellipse(b.centerX + Phaser.Math.Between(-22, 22), b.bottom - Phaser.Math.Between(0, 26), Phaser.Math.Between(34, 60), Phaser.Math.Between(14, 22), 0xc9d4de, 0.5)
          .setDepth(b.bottom + 2);
        this.tweens.add({ targets: e, x: e.x + Phaser.Math.Between(-10, 10), alpha: 0.25, duration: 1500 + k * 170, yoyo: true, repeat: -1, ease: 'sine.inout' });
        puffs.push(e);
      }
      this.reviewFog.set(i.review, puffs);
    }
  }

  /** Der Splitter schwebt über der Figur und verschwindet in der Tasche. */
  protected showSplitter(tint?: number): void {
    void music.sting('fanfare');
    const s = this.add.image(this.player.x, this.player.y - 60, 'splitter').setDepth(20_000).setScale(0.2);
    if (tint !== undefined) s.setTint(tint);
    this.tweens.add({ targets: s, scale: 1, y: s.y - 20, duration: 900, ease: 'back.out' });
    this.tweens.add({ targets: s, alpha: 0, scale: 0.3, y: this.player.y - 20, delay: 3200, duration: 700, onComplete: () => s.destroy() });
  }

  /** Nebel vertrieben: Schwaden lösen sich in Licht auf */
  private dissolveReviewFog(puzzle: string): void {
    const puffs = this.reviewFog.get(puzzle);
    this.reviewFog.delete(puzzle);
    for (const e of puffs ?? []) {
      this.tweens.killTweensOf(e);
      this.tweens.add({ targets: e, alpha: 0, scaleX: 1.8, scaleY: 1.8, y: e.y - 20, duration: 1200, onComplete: () => e.destroy() });
      for (let k = 0; k < 3; k++) {
        const p = this.add.circle(e.x + Phaser.Math.Between(-12, 12), e.y, Phaser.Math.Between(1, 3), 0xfff1b0, 0.95).setDepth(e.depth + 1);
        this.tweens.add({ targets: p, y: p.y - Phaser.Math.Between(25, 60), alpha: 0, duration: Phaser.Math.Between(700, 1300), onComplete: () => p.destroy() });
      }
    }
  }

  /** Nach einem gelösten Rätsel: Lichtfunken, und war hier Nebel, ist er jetzt weg. */
  private rewardPuzzle(puzzle: string): void {
    // Bauen kostet Funken, dafür gibt es keine
    if (puzzle === 'BuildPuzzle') return;
    const id = this.spotId(puzzle);
    if (isPending(id)) {
      addFunken(STATION_REWARD);
      const now = clearSpot(id);
      this.dissolveReviewFog(puzzle);
      const spot = spotById(id);
      const giver = spot?.giver;
      // Ist die Station gleichzeitig der Auftraggeber (Mira, Rudolf), direkt abgeben statt noch einmal antippen
      const selfTurnIn = !!spot && !!giver && this.interactables.some((i) => i.review === puzzle && i.giver === giver);
      if (selfTurnIn && spot && giver) {
        this.hud().setFunken(funken());
        this.setGoal(this.lastGoal);
        this.turnInDialog(giver, spot, STATION_REWARD);
        return;
      }
      const label = giver ? `Nebel vertrieben! Zurück zu ${giver.split(' ').pop()}` : 'Nebel vertrieben!';
      this.hud().gainFunken(STATION_REWARD + now, funken(), label);
      this.setGoal(this.lastGoal);
    } else {
      addFunken(STATION_REWARD);
      this.hud().gainFunken(STATION_REWARD, funken());
    }
  }

  /** Blockiert ein Rechteck von Zellen (inklusive). */
  protected block(x0: number, y0: number, x1: number, y1: number): void {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.blocked.add(`${x},${y}`);
  }

  protected unblock(x0: number, y0: number, x1: number, y1: number): void {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.blocked.delete(`${x},${y}`);
  }

  /** Objektbild mit Fußpunkt auf einer Zellkante; Tiefe nach y sortiert. Stehende Dinge bekommen einen Schatten. */
  protected placeObject(key: string, cellX: number, cellY: number, scale = 1): Phaser.GameObjects.Image {
    const img = this.add.image(cellX * TILE, cellY * TILE, key).setOrigin(0.5, 1).setScale(scale);
    img.setDepth(img.y);
    if (SHADOW_KEYS.has(key)) {
      const shadow = this.groundShadow(img.x, this.footY(img), Math.min(img.displayWidth * 0.6, 64));
      img.once(Phaser.GameObjects.Events.DESTROY, () => shadow.destroy());
    }
    return img;
  }

  /** y der untersten sichtbaren Pixelreihe eines Bildes (Bilder haben oft leeren Rand unten) */
  protected footY(img: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite): number {
    return img.y + (1 - img.originY) * img.displayHeight - baseline(this, img.texture.key, img.frame.name) * img.scaleY;
  }

  /** Weicher Schatten am Boden, knapp unter dem Ding, das ihn wirft */
  protected groundShadow(x: number, y: number, width: number, depth = y - 1): Phaser.GameObjects.Ellipse {
    const e = this.add.ellipse(x, y, width, Math.max(6, width * 0.3), 0x000000, 0.2);
    e.setDepth(depth);
    return e;
  }

  /** Kleine Dauerbewegung für Dekoration */
  private animateDeco(img: Phaser.GameObjects.Image, kind?: 'flicker' | 'peck' | 'breathe' | 'bob'): void {
    if (!kind) return;
    const sx = img.scaleX;
    const sy = img.scaleY;
    switch (kind) {
      case 'flicker':
        this.tweens.add({ targets: img, alpha: { from: 1, to: 0.8 }, scaleY: { from: sy, to: sy * 1.04 }, duration: 140 + Math.random() * 120, yoyo: true, repeat: -1 });
        break;
      case 'peck':
        this.tweens.add({ targets: img, scaleY: { from: sy, to: sy * 0.88 }, duration: 160, yoyo: true, repeat: -1, repeatDelay: 1200 + Math.random() * 2000, ease: 'sine.inout' });
        break;
      case 'breathe':
        this.tweens.add({ targets: img, scaleY: { from: sy, to: sy * 1.03 }, scaleX: { from: sx, to: sx * 0.99 }, duration: 1300, yoyo: true, repeat: -1, ease: 'sine.inout' });
        break;
      case 'bob':
        this.tweens.add({ targets: img, y: img.y - 3, duration: 1200, yoyo: true, repeat: -1, ease: 'sine.inout' });
        break;
    }
  }

  /**
   * Stimmung je Ort: Blätter treiben durchs Dorf, Pollen über das Tal, Staub durch den Stollen,
   * goldene Stäubchen und Lichtbahnen durch den Tempel, Sand durch die Festung.
   */
  private ambient(): void {
    const w = this.terrain.cols * TILE;
    const h = this.terrain.rows * TILE;
    // Jede Textur einzeln prüfen: der Prolog legt nur 'ambient-mote' an
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    if (!this.textures.exists('ambient-mote')) g.fillStyle(0xffffff, 1).fillCircle(2, 2, 2).generateTexture('ambient-mote', 4, 4);
    if (!this.textures.exists('ambient-leaf')) g.clear().fillStyle(0xffffff, 1).fillRect(0, 0, 5, 3).generateTexture('ambient-leaf', 5, 3);
    g.destroy();
    const zone = { type: 'random', source: new Phaser.Geom.Rectangle(0, -20, w, h + 20) } as unknown as Phaser.Types.GameObjects.Particles.ParticleEmitterRandomZoneConfig;
    const base: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig = { emitZone: zone, lifespan: 7000, alpha: { start: 0, end: 0 }, blendMode: 'NORMAL' };
    let cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig | null = null;
    let texture = 'ambient-mote';
    switch (this.scene.key) {
      case 'Village':
        texture = 'ambient-leaf';
        cfg = { ...base, speedX: { min: -12, max: 14 }, speedY: { min: 8, max: 20 }, rotate: { start: 0, end: 360 }, tint: [0x7cc24a, 0xe0a030, 0xc85a2a], alpha: { start: 0.9, end: 0 }, frequency: 500 };
        break;
      case 'Valley':
        cfg = { ...base, speedX: { min: -8, max: 8 }, speedY: { min: -10, max: 4 }, tint: 0xfff3a0, alpha: { start: 0, end: 0.9, ease: 'sine.inout' }, scale: { min: 0.6, max: 1.2 }, frequency: 350 };
        break;
      case 'Mine':
      case 'MineDeep':
        cfg = { ...base, speedX: { min: -4, max: 4 }, speedY: { min: -6, max: 2 }, tint: 0x9fb0c0, alpha: { start: 0, end: 0.35, ease: 'sine.inout' }, scale: { min: 0.5, max: 1 }, frequency: 300 };
        break;
      case 'Temple':
        cfg = { ...base, speedX: { min: -3, max: 3 }, speedY: { min: -8, max: -2 }, tint: 0xffe9a0, alpha: { start: 0, end: 0.8, ease: 'sine.inout' }, scale: { min: 0.5, max: 1 }, frequency: 250 };
        this.lightShafts();
        break;
      case 'Fortress':
        cfg = { ...base, speedX: { min: 6, max: 16 }, speedY: { min: -2, max: 2 }, tint: 0xe0c898, alpha: { start: 0, end: 0.3, ease: 'sine.inout' }, scale: { min: 0.5, max: 1 }, frequency: 400 };
        break;
    }
    if (!cfg) return;
    const emitter = this.add.particles(0, 0, texture, cfg).setDepth(9000);
    emitter.fastForward(6000);
  }

  /** Schräge Lichtbahnen von oben, wie durch hohe Fenster */
  private lightShafts(): void {
    const g = this.add.graphics().setDepth(8990).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5);
    const h = this.terrain.rows * TILE;
    for (const x of [5, 10, 15, 20]) {
      const x0 = x * TILE;
      g.fillGradientStyle(0xfff2c0, 0xfff2c0, 0xfff2c0, 0xfff2c0, 0.16, 0.16, 0, 0);
      g.fillPoints([new Phaser.Math.Vector2(x0, 0), new Phaser.Math.Vector2(x0 + 40, 0), new Phaser.Math.Vector2(x0 + 120, h), new Phaser.Math.Vector2(x0 + 60, h)], true);
    }
    this.tweens.add({ targets: g, alpha: 0.8, duration: 4000, yoyo: true, repeat: -1, ease: 'sine.inout' });
  }

  protected addNpc(key: string, cell: Cell, facing: Direction = 'south'): Phaser.GameObjects.Sprite {
    const s = this.add
      .sprite((cell.x + 0.5) * TILE, (cell.y + 1) * TILE, key, NPC_FRAME[facing])
      .setOrigin(0.5, 0.78);
    s.setDepth(s.y);
    this.groundShadow(s.x, this.footY(s), 22, s.y - 1);
    this.block(cell.x, cell.y, cell.x, cell.y);
    return s;
  }

  /** Schwebender goldener Stern über einer erledigten Station; sichtbar, sobald `flag` gesetzt ist. */
  protected addStar(flag: string, x: number, y: number): Phaser.GameObjects.Text {
    const t = smooth(this.add.text(x, y, '★', { fontFamily: FONT, fontSize: '16px', color: COLORS.goldText, resolution: 4 }).setOrigin(0.5));
    t.setDepth(10_000).setVisible(getFlag(flag));
    this.tweens.add({ targets: t, y: y - 4, duration: 900, yoyo: true, repeat: -1, ease: 'sine.inout' });
    return t;
  }

  protected addInteractable(i: Interactable): void {
    if (i.giver) {
      const giver = i.giver;
      const talk = i.onInteract;
      const marker = i.marker;
      const selfSpot = i.review ? this.spotId(i.review) : undefined;
      const startReview = i.startReview;
      i.onInteract = () => {
        if (i.target instanceof Phaser.GameObjects.Sprite) this.faceToPlayer(i.target);
        // Die Geschichte geht vor: Hat die Figur gerade ein eigenes „!“ oder „?“, redet sie zuerst darüber
        if (marker?.() || !this.dailyTalk(giver, selfSpot, startReview)) talk();
      };
      i.marker = () => marker?.() ?? this.giverMarker(giver);
    }
    this.interactables.push(i);
  }

  // ---------- Tagesaufgaben ----------

  /** Blaues „?“, wenn etwas abzugeben ist, blaues „!“, wenn die Figur heute noch eine Bitte hat */
  protected giverMarker(giver: string): Marker | null {
    const st = giverState(giver);
    return st.turnIn ? 'dailyDone' : st.ask ? 'daily' : null;
  }

  /** Dankesdialog und Abgabe einer Tagesaufgabe (mit optionalem Tagesbonus). */
  private turnInDialog(giver: string, spot: ReviewSpot, extraShown = 0): void {
    this.say([{ speaker: giver, text: spot.thanks ?? 'Danke dir!' }], () => {
      const got = turnIn(spot.id);
      this.hud().gainFunken(got.funken + extraShown, funken(), 'Aufgabe abgegeben!');
      this.setGoal(this.lastGoal);
      if (got.bonus) {
        this.whenFree(1600, () =>
          this.say([
            {
              speaker: 'Eule Pünktchen',
              text:
                got.streak > 1
                  ? `Alle Tagesaufgaben erledigt, schon ${got.streak} Tage hintereinander! Morgen hat jemand Neues eine Bitte.`
                  : 'Alle Tagesaufgaben für heute erledigt! Morgen hat bestimmt jemand Neues eine Bitte.',
            },
          ]),
        );
      }
    });
  }

  /** Bitte aussprechen oder Abgabe annehmen. false = die Figur hat heute nichts dazu zu sagen. */
  protected dailyTalk(giver: string, selfSpot?: string, startReview?: () => void): boolean {
    const st = giverState(giver);
    if (st.turnIn) {
      this.turnInDialog(giver, st.turnIn);
      return true;
    }
    if (st.ask) {
      const spot = st.ask;
      if (selfSpot && spot.id === selfSpot && startReview) {
        this.say([{ speaker: giver, text: askText(spot) }], () => {
          markAsked(spot.id);
          this.setGoal(this.lastGoal);
          startReview();
        });
        return true;
      }
      const here = spot.id.startsWith(`${this.scene.key}:`);
      this.say(
        [
          { speaker: giver, text: askText(spot) },
          { speaker: 'Eule Pünktchen', text: here ? `Wo der Nebel liegt, schwebt ein Wellenzeichen: ${spot.place}.` : `Das ist ${spot.place}. Dort schwebt das Wellenzeichen über dem Nebel.` },
        ],
        () => {
          markAsked(spot.id);
          this.setGoal(this.lastGoal);
        },
      );
      return true;
    }
    return false;
  }

  protected removeInteractable(target: Interactable['target']): void {
    for (const i of this.interactables.filter((it) => it.target === target)) {
      this.markers.get(i)?.text.destroy();
      this.markers.delete(i);
      if (this.near?.i === i) this.clearNear();
    }
    this.interactables = this.interactables.filter((i) => i.target !== target);
  }

  /** Die Hud-Szene startet ein Bild später als die Welt; vorher kann man dort nichts anlegen. */
  private hudReady(): boolean {
    return this.hud().sys.settings.status === Phaser.Scenes.RUNNING;
  }

  /** „!“ und „?“ über allem, was gerade etwas zu bieten hat (wie in Rollenspielen üblich) */
  private refreshMarkers(): void {
    if (!this.hudReady()) return;
    // neuer Tag, während der Ort offen war: Schwaden von gestern weg, die von heute her
    for (const p of [...this.reviewFog.keys()]) if (!isPending(this.spotId(p))) this.dissolveReviewFog(p);
    this.drawReviewFog();
    for (const i of this.interactables) {
      const kind = i.target.active ? (i.marker?.() ?? (i.review && this.reviewFog.has(i.review) ? 'fog' : null)) : null;
      const old = this.markers.get(i);
      if (old && old.kind === kind) continue;
      old?.text.destroy();
      this.markers.delete(i);
      if (!kind) continue;
      const b = i.target.getBounds();
      const t = smooth(
        this.hud().add.text(0, 0, kind === '?' || kind === 'dailyDone' ? '?' : kind === 'fog' ? '≈' : '!', {
          fontFamily: FONT,
          fontSize: kind === 'boss' ? '38px' : '32px',
          fontStyle: 'bold',
          color: kind === 'boss' ? '#ff5a4a' : kind === 'fog' ? '#d6e4f0' : kind === 'daily' || kind === 'dailyDone' ? '#5ec8ff' : '#ffd23f',
          stroke: '#2a1804',
          strokeThickness: 6,
          resolution: 2,
        }),
      )
        .setOrigin(0.5, 1)
        .setDepth(5000)
        .setShadow(0, 2, '#000000', 4, true, true);
      this.markers.set(i, { text: t, kind, x: b.centerX, y: b.top });
    }
  }

  /** Das nächste antippbare Ding in Reichweite leuchtet; ein kleiner Pfeil zeigt es an. */
  private refreshNear(): void {
    if (!this.player || !this.hudReady()) return;
    if (!this.nearArrow) {
      const hud = this.hud();
      this.nearArrow = smooth(
        hud.add.text(0, 0, '▼', { fontFamily: FONT, fontSize: '18px', color: '#fff8d8', stroke: '#2a1804', strokeThickness: 4, resolution: 2 }),
      )
        .setOrigin(0.5, 1)
        .setDepth(5000)
        .setVisible(false);
      hud.tweens.add({ targets: this.nearArrow, alpha: 0.4, duration: 500, yoyo: true, repeat: -1 });
    }
    const here = this.cellOf(this.player.x, this.player.y);
    let best: Interactable | undefined;
    let bestD = 2.3;
    for (const i of this.interactables) {
      if (!i.target.active) continue;
      const d = Math.hypot(i.stand.x - here.x, i.stand.y - here.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best === this.near?.i) {
      if (best) this.placeNearArrow(best);
      return;
    }
    this.clearNear();
    if (!best) return;
    const obj = best.target;
    let glow: Phaser.Filters.Glow | undefined;
    let tween: Phaser.Tweens.Tween | undefined;
    // Leuchten nur bei Bildern und Figuren; Schilder und Flächen bekommen nur den Pfeil
    if (obj instanceof Phaser.GameObjects.Image || obj instanceof Phaser.GameObjects.Sprite) {
      obj.enableFilters();
      glow = obj.filters?.external.addGlow(0xfff2a8, 2, 0, 1, false, 8, 6);
      if (glow) tween = this.tweens.add({ targets: glow, outerStrength: 5, duration: 600, yoyo: true, repeat: -1, ease: 'sine.inout' });
    }
    this.near = { i: best, glow, tween };
    this.placeNearArrow(best);
  }

  private placeNearArrow(i: Interactable): void {
    // Hat das Ding schon ein „!“ oder „?“, reicht das Leuchten
    const b = i.target.getBounds();
    const [x, y] = this.toScreen(b.centerX, b.top);
    this.nearArrow?.setPosition(x, y - 4).setVisible(!this.markers.has(i) && !this.frozen);
  }

  /** Weltkoordinaten → Bildschirm (für Anzeigen in der Hud-Szene) */
  private toScreen(x: number, y: number): [number, number] {
    const cam = this.cameras.main;
    return [(x - cam.worldView.x) * cam.zoom, (y - cam.worldView.y) * cam.zoom];
  }

  /** Markierungen der Kamera folgen lassen, sanft auf und ab */
  private placeMarkers(time: number): void {
    const bob = Math.sin(time / 280) * 4;
    for (const m of this.markers.values()) {
      const [x, y] = this.toScreen(m.x, m.y);
      m.text.setPosition(x, y - 2 + bob).setVisible(!this.frozen);
    }
    if (this.near) this.placeNearArrow(this.near.i);
  }

  private clearNear(): void {
    const n = this.near;
    if (!n) return;
    n.tween?.remove();
    const obj = n.i.target as Phaser.GameObjects.GameObject & { filters?: Phaser.Types.GameObjects.FiltersInternalExternal | null };
    if (n.glow && obj.active) obj.filters?.external.remove(n.glow);
    this.near = undefined;
    this.nearArrow?.setVisible(false);
  }

  /** Bronzeplakette mit dem Ortsnamen an einer Wand (steht nicht im Weg, nicht antippbar) */
  protected addPlaque(cellX: number, cellY: number, name: string): void {
    const x = cellX * TILE;
    const y = cellY * TILE;
    const t = smooth(this.add.text(x, y, name, { fontFamily: FONT, fontSize: '9px', color: '#2a1804', resolution: 4 }).setOrigin(0.5));
    const w = Math.ceil(t.width) + 16;
    const h = 16;
    const g = this.add.graphics();
    g.fillStyle(0x3a2408, 1).fillRoundedRect(x - w / 2 - 1, y - h / 2 - 1, w + 2, h + 2, 3);
    g.fillStyle(0xc8964a, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, 3);
    g.fillStyle(0xe8c078, 1).fillRect(x - w / 2 + 2, y - h / 2 + 1, w - 4, 2);
    for (const dx of [-w / 2 + 4, w / 2 - 4]) g.fillStyle(0x6a4a1a, 1).fillCircle(x + dx, y, 1.5);
    g.setDepth(y);
    t.setDepth(y + 1);
  }

  /** Einfaches Holzschild mit dem Namen des Orts */
  protected addSign(cellX: number, cellY: number, exact: string, onTap?: () => void): Phaser.GameObjects.Container {
    const c = this.add.container(cellX * TILE, cellY * TILE);
    const t = smooth(this.add.text(0, -30, exact, { fontFamily: FONT, fontSize: '10px', color: '#2a1a0c', align: 'center', resolution: 4 }).setOrigin(0.5));
    const w = Math.max(44, t.width + 14);
    const h = t.height + 10;
    const g = this.add.graphics();
    g.fillStyle(0x4a3018, 1).fillRect(-2, -30, 4, 30);
    g.fillStyle(0x2a1a0c, 1).fillRoundedRect(-w / 2 - 1, -30 - h / 2 - 1, w + 2, h + 2, 3);
    g.fillStyle(0xc9a15a, 1).fillRoundedRect(-w / 2, -30 - h / 2, w, h, 3);
    c.add([g, t]).setDepth(cellY * TILE + 8);
    this.block(Math.floor(cellX), Math.floor(cellY) - 1, Math.floor(cellX), Math.floor(cellY) - 1);
    if (onTap) {
      (c as unknown as { getBounds: () => Phaser.Geom.Rectangle }).getBounds = () =>
        new Phaser.Geom.Rectangle(c.x - w / 2, c.y - 30 - h / 2, w, h + 30);
      this.addInteractable({ target: c as Interactable['target'], stand: { x: Math.floor(cellX), y: Math.floor(cellY) }, onInteract: onTap });
    }
    return c;
  }

  /** Versteckte Seite aus Vagors Messbuch; glitzert leise, verschwindet beim Aufheben. */
  protected addPage(id: string, cellX: number, cellY: number): void {
    if (getFlag(id)) return;
    const img = this.placeObject('messbuch-page', cellX + 0.5, cellY + 0.9, 0.8);
    this.tweens.add({ targets: img, alpha: { from: 1, to: 0.55 }, duration: 900, yoyo: true, repeat: -1, ease: 'sine.inout' });
    this.addInteractable({ target: img, stand: { x: cellX, y: cellY }, onInteract: () => this.findPage(id, img) });
  }

  protected findPage(id: string, img?: Phaser.GameObjects.Image, onDone?: () => void): void {
    const page = pageById(id);
    if (!page || getFlag(id)) return;
    if (img) {
      this.removeInteractable(img);
      this.tweens.killTweensOf(img);
      this.tweens.add({ targets: img, y: img.y - 30, alpha: 0, duration: 600, onComplete: () => img.destroy() });
    }
    const first = !PAGES.some((p) => getFlag(p.id));
    setFlag(id);
    this.say(
      [
        { speaker: 'Eule Pünktchen', text: 'Huhu! Eine Seite aus einem alten Messbuch. Da steht Vagors Name drauf!' },
        page.note,
        first
          ? { speaker: 'Eule Pünktchen', text: 'Ich lege sie ins Messbuch. Im Menü kannst du sie in Ruhe lesen. Ob Vagors Rechnung stimmt?' }
          : { speaker: 'Eule Pünktchen', text: 'Noch eine Seite! Ich lege sie zu den anderen ins Messbuch.' },
      ],
      onDone,
    );
  }

  /** Pi-mal-Daumen, Vagors Nebelkobold: behauptet etwas, man erwischt ihn beim Schummeln. */
  protected addGoblin(g: GoblinVisit, cell: Cell, facing: Direction = 'south'): void {
    const sprite = this.addNpc('npc-pimal', cell, facing);
    this.tweens.add({ targets: sprite, y: sprite.y - 3, duration: 500, yoyo: true, repeat: -1, ease: 'sine.inout' });
    const stand = { x: cell.x - 1, y: cell.y };
    this.addInteractable({
      target: sprite,
      stand,
      review: 'CheatPuzzle',
      marker: () => (getFlag(g.flag) ? null : '!'),
      onInteract: () => {
        this.faceToPlayer(sprite);
        const caught = getFlag(g.flag);
        this.say(caught ? GOBLIN_AGAIN : g.intro, () =>
          this.startPuzzle(
            'CheatPuzzle',
            (solved) => {
              if (!solved) {
                this.say(GOBLIN_WON);
                return;
              }
              const first = !getFlag(g.flag);
              setFlag(g.flag);
              this.say(first ? g.caught : GOBLIN_CAUGHT_AGAIN);
            },
            3,
            { topic: g.topic },
          ),
        );
      },
    });
  }

  /** Lässt eine Figur zur Spielfigur schauen. */
  protected faceToPlayer(npc: Phaser.GameObjects.Sprite): void {
    const dx = this.player.x - npc.x;
    const dy = this.player.y - npc.y;
    const dir: Direction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : dy > 0 ? 'south' : 'north';
    npc.setFrame(NPC_FRAME[dir]);
  }

  protected addExit(x0: number, y0: number, x1: number, y1: number, onEnter: () => void): void {
    this.exits.push({ x0, y0, x1, y1, onEnter });
  }

  protected goTo(sceneKey: string, entry: string): void {
    this.frozen = true;
    this.cameras.main.fadeOut(300);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(sceneKey, { entry }));
  }

  /** Friert die Welt ein, startet ein Rätsel und taut danach wieder auf. */
  protected startPuzzle(key: string, onDone: (solved: boolean) => void, rounds = 3, extra: object = {}): void {
    this.frozen = true;
    this.path = [];
    this.scene.launch(key, {
      ...extra,
      rounds,
      onDone: (solved: boolean) =>
        this.thaw(() => {
          if (solved) this.rewardPuzzle(key);
          onDone(solved);
        }),
    });
    this.scene.bringToTop(key);
  }

  /** Welt kurz verzögert wieder freigeben, damit der Tipp, der einen Dialog beendet, nicht zusätzlich die Figur losschickt. */
  private thaw(then?: () => void): void {
    this.time.delayedCall(80, () => {
      this.frozen = false;
      then?.();
    });
  }

  // ---------- Bewegung ----------

  protected walkable = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= this.terrain.cols || y >= this.terrain.rows) return false;
    if (this.blocked.has(`${x},${y}`)) return false;
    return this.blockUpper ? this.terrain.isFloor(x, y) : true;
  };

  private cellOf(x: number, y: number): Cell {
    return { x: Math.floor(x / TILE), y: Math.floor((y - 1) / TILE) };
  }

  private placePlayer(cell: Cell): void {
    this.player.setPosition((cell.x + 0.5) * TILE, (cell.y + 1) * TILE - 4);
  }

  private onTap(p: Phaser.Input.Pointer): void {
    if (this.frozen) return;
    const wx = p.worldX;
    const wy = p.worldY;
    const here = this.cellOf(this.player.x, this.player.y);

    // zerstörte Objekte (besiegte Gegner, aufgehobene Seiten) nicht mehr antippen
    const hit = this.interactables.find((i) => i.target.active && i.target.getBounds().contains(wx, wy));
    if (hit) {
      this.pending = hit;
      if (here.x === hit.stand.x && here.y === hit.stand.y) this.arrive();
      else this.pathTo(hit.stand);
      return;
    }
    this.pending = null;
    const goal = this.cellOf(wx, wy + 1);
    const target = this.walkable(goal.x, goal.y) ? goal : nearestWalkable(this.walkable, goal, here);
    if (target) this.pathTo(target);
  }

  private pathTo(goal: Cell): void {
    const here = this.cellOf(this.player.x, this.player.y);
    const p = findPath(this.walkable, here, goal);
    this.path = p ? p.slice(1) : [];
    if (!p) this.pending = null;
  }

  private arrive(): void {
    const i = this.pending;
    this.pending = null;
    if (!i) return;
    // zur Sache hin drehen
    const b = i.target.getBounds();
    this.face(b.centerX - this.player.x, b.centerY - this.player.y);
    this.player.stop().setFrame(`${this.facing}-0`);
    i.onInteract();
  }

  private interactNearby(): void {
    if (this.frozen) return;
    // dasselbe Ding, das gerade leuchtet; wie beim Antippen erst hingehen
    this.refreshNear();
    const i = this.near?.i;
    if (!i) return;
    const here = this.cellOf(this.player.x, this.player.y);
    this.pending = i;
    if (here.x === i.stand.x && here.y === i.stand.y) {
      this.arrive();
      return;
    }
    this.pathTo(i.stand);
    // kein Weg dorthin (versperrt): dann von hier aus, wenn man direkt daneben steht
    if (!this.path.length && Math.abs(i.stand.x - here.x) <= 1 && Math.abs(i.stand.y - here.y) <= 1) {
      this.pending = i;
      this.arrive();
    }
  }

  /** Etwas mit Verzögerung tun, aber erst, wenn gerade kein Dialog und kein Rätsel offen ist. */
  protected whenFree(delay: number, fn: () => void): void {
    this.time.delayedCall(delay, () => (this.frozen ? this.whenFree(200, fn) : fn()));
  }

  private face(dx: number, dy: number): void {
    this.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : dy > 0 ? 'south' : 'north';
  }

  update(time: number, delta: number): void {
    if (!this.player) return;
    this.placeMarkers(time);
    this.playerShadow?.setPosition(this.player.x, this.footY(this.player)).setDepth(this.player.y - 1).setVisible(this.player.visible && this.player.alpha > 0).setScale(this.player.scaleX);
    const step = (SPEED * delta) / 1000;
    let dx = 0;
    let dy = 0;

    if (!this.frozen) {
      if (this.keys.left.isDown) dx = -1;
      else if (this.keys.right.isDown) dx = 1;
      if (this.keys.up.isDown) dy = -1;
      else if (this.keys.down.isDown) dy = 1;
    }

    if (dx || dy) {
      this.path = [];
      this.pending = null;
      const len = Math.hypot(dx, dy);
      const mx = (dx / len) * step;
      const my = (dy / len) * step;
      this.face(dx, dy);
      // Achsenweise bewegen, damit man an Wänden entlangrutscht
      const nx = this.player.x + mx;
      const cx = this.cellOf(nx + Math.sign(mx) * 8, this.player.y);
      if (this.walkable(cx.x, cx.y)) this.player.x = nx;
      const ny = this.player.y + my;
      const cy = this.cellOf(this.player.x, ny + (my > 0 ? 2 : -6));
      if (this.walkable(cy.x, cy.y)) this.player.y = ny;
      this.animateWalk();
    } else if (this.path.length && !this.frozen) {
      const next = this.path[0];
      const tx = (next.x + 0.5) * TILE;
      const ty = (next.y + 1) * TILE - 4;
      const vx = tx - this.player.x;
      const vy = ty - this.player.y;
      const dist = Math.hypot(vx, vy);
      if (dist <= step) {
        this.player.setPosition(tx, ty);
        this.path.shift();
        if (!this.path.length && this.pending) this.arrive();
      } else {
        this.player.x += (vx / dist) * step;
        this.player.y += (vy / dist) * step;
        this.face(vx, vy);
      }
      this.animateWalk();
    } else {
      this.player.stop();
      this.player.setFrame(`${this.facing}-0`);
    }
    this.player.setDepth(this.player.y);

    // Ausgänge prüfen
    const c = this.cellOf(this.player.x, this.player.y);
    if (c.x !== this.lastCell.x || c.y !== this.lastCell.y) {
      this.lastCell = c;
      const exit = this.exits.find((e) => c.x >= e.x0 && c.x <= e.x1 && c.y >= e.y0 && c.y <= e.y1);
      if (exit && !this.frozen) exit.onEnter();
      else if (!this.frozen) this.onEnterCell(c);
    }
  }

  private animateWalk(): void {
    const anim = `${PLAYER_KEY}-walk-${this.facing}`;
    if (this.player.anims.currentAnim?.key !== anim || !this.player.anims.isPlaying) this.player.play(anim);
  }

  /** Wird aufgerufen, wenn die Figur eine neue Kachel betritt (z. B. für Begegnungen). */
  protected onEnterCell(_cell: Cell): void {}

  /** Aktuelle Kachel der Spielfigur */
  protected playerCell(): Cell {
    return this.cellOf(this.player.x, this.player.y);
  }

  /** Merkt sich den Ort für den nächsten Spielstart und zählt die Spielzeit. */
  protected rememberPlace(seconds = 0): void {
    const save = loadSave();
    const c = this.cellOf(this.player.x, this.player.y);
    save.place = { scene: this.scene.key, x: c.x, y: c.y };
    save.playtime += seconds;
    writeSave(save);
  }
}

/** Leerer Rand unter dem sichtbaren Inhalt eines Frames, in Pixeln (einmal je Frame ausgemessen) */
const BASELINES = new Map<string, number>();
function baseline(scene: Phaser.Scene, key: string, frame: string | number): number {
  const id = `${key}#${frame}`;
  let b = BASELINES.get(id);
  if (b !== undefined) return b;
  b = 0;
  const f = scene.textures.getFrame(key, frame);
  const src = f?.source.image as CanvasImageSource | undefined;
  if (f && src) {
    const c = document.createElement('canvas');
    c.width = f.cutWidth;
    c.height = f.cutHeight;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.drawImage(src, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, f.cutWidth, f.cutHeight);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      scan: for (let y = f.cutHeight - 1; y >= 0; y--) {
        for (let x = 0; x < f.cutWidth; x++) {
          if (d[(y * f.cutWidth + x) * 4 + 3] > 40) {
            b = f.cutHeight - 1 - y;
            break scan;
          }
        }
      }
    }
  }
  BASELINES.set(id, b);
  return b;
}
