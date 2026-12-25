import Phaser from 'phaser';
import { getFlag, loadSave, setFlag } from '../save';
import { STORY_STEPS, nextStoryGoal } from '../story';
import { addFunken, dailiesUnlocked, funken, isPending, markTold, spendFunken, spotById, todaysReview } from '../learn/review';
import { PROJECTS, type BuildProject } from '../puzzles/BuildPuzzle';
import { TILE, WorldScene } from './WorldScene';
import { FONT, smooth } from '../ui/theme';
import type { DialogLine } from '../ui/dialog';
import type { Cell } from './pathfind';
import { Terrain, vertexGrid, type TilesetData } from './terrain';

// Eichstadt, das Heimatdorf. Meisterin Elle schickt die Spielfigur in die Mine.
// Im Westen liegt die Ruine der Alten (Nebenaufgabe: römische Zahlen, Zweiersystem).

const COLS = 34;
const ROWS = 20;
const GRASS = 1;
const DIRT = 0;

/** Elles Antworten bei der Abgabe der einzelnen Etappen (Schlüssel = `StoryStep.reported`). */
const THANKS: Record<string, DialogLine[]> = {
  elle_splitter: [
    { speaker: 'Meisterin Elle', text: 'Das ist er! Ein Splitter des Urmaßes der Zahl. Sieh nur, wie die Farben ins Dorf zurückkehren.' },
    { speaker: 'Meisterin Elle', text: 'Jedes Urmaß ist in zwei Hälften zerbrochen. Die andere Hälfte schläft tief unten in den Stollen. Dorthin gehen wir später, wenn du mehr gelernt hast.' },
    { speaker: 'Meisterin Elle', text: 'Und hörst du das? Unten auf dem Markt ruft wieder jemand. Mira ist zurück, und Bürgermeister Rudolf auch!' },
    { speaker: 'Meisterin Elle', text: 'Brom schreibt, das große Rechenwerk tief im Stollen steht still. Fahr mit dem Aufzug hinunter und hilf Grete, es wieder in Gang zu bringen.' },
    { speaker: 'Meisterin Elle', text: 'Ruh dich aus, Lehrling. Deine Reise hat gerade erst begonnen.' },
  ],
  elle_deep: [
    { speaker: 'Meisterin Elle', text: 'Das Rechenwerk läuft wieder? Brom hat mir schon einen Brief geschickt. Zwölf Seiten, alles doppelt nachgezählt.' },
    { speaker: 'Meisterin Elle', text: 'Und unter dem Tor schläft ein Wächter aus Zahlen, die sich nicht teilen lassen? Das ist Vagors Werk. Dorthin gehen wir im nächsten Schuljahr.' },
    { speaker: 'Meisterin Elle', text: 'Die nächste Spur führt nach Süden, zum Spiegeltempel. Dort ruht das Urmaß der Form.' },
  ],
  elle_form: [
    { speaker: 'Meisterin Elle', text: 'Der Splitter der Form! Zwei von zehn Splittern sind geborgen.' },
    { speaker: 'Meisterin Elle', text: 'Du siehst mich so seltsam an. Hat Lumen dir etwas in ihren Spiegeln gezeigt?' },
    { speaker: 'Meisterin Elle', text: 'Die Große Brücke. Ja, Vagor und ich waren einmal Freunde. Mehr will ich dazu jetzt nicht sagen.' },
    { speaker: 'Meisterin Elle', text: 'Im Norden liegt das Riesental. Dort hütet eine Riesin das Urmaß der Größe.' },
  ],
  elle_size: [
    { speaker: 'Meisterin Elle', text: 'Der Splitter der Größe! Drei von zehn.' },
    { speaker: 'Meisterin Elle', text: 'Vagor hat wieder mit dir gesprochen? Hanna hat recht, er klingt traurig. Er war nicht immer so.' },
    { speaker: 'Meisterin Elle', text: 'Flora, die Alchemistin, ist zurückgekommen. Hoffentlich explodiert diesmal nichts.' },
    { speaker: 'Meisterin Elle', text: 'Hinter dem Fluss im Riesental steht die Würfelfestung. Dort ruht das Urmaß des Raums.' },
  ],
  elle_space: [
    { speaker: 'Meisterin Elle', text: 'Der Splitter des Raums! Vier von zehn. Das ganze erste Jahr hast du gemeistert.' },
    { speaker: 'Meisterin Elle', text: 'Hörst du den Hammer? Harald, der Schmied, ist wieder da. Jetzt ist Eichstadt fast wie früher.' },
    { speaker: 'Meisterin Elle', text: 'Und was ist das? Ein Grundriss von Quadro … Die Zitadelle steht dort, wo die Brücke war.' },
    { speaker: 'Meisterin Elle', text: 'Setz dich, Lehrling. Es ist Zeit, dass du die Wahrheit erfährst.' },
    { speaker: 'Meisterin Elle', text: 'Vagor und ich haben die Große Brücke zusammen geplant. Er hat gerechnet, und ich sollte die Probe machen.' },
    { speaker: 'Meisterin Elle', text: 'Ich habe ihm vertraut und die Probe weggelassen. Bei der Einweihung brach die Brücke. Alle fielen in den Fluss, und das ganze Land lachte über Vagor.' },
    { speaker: 'Meisterin Elle', text: 'Seitdem gehe ich am Stock. Und seitdem glaubt Vagor, die Urmaße hätten ihn belogen.' },
    { speaker: 'Meisterin Elle', text: 'Aber die Wahrheit ist: Ich hätte den Fehler finden können. Ich habe es nur nicht versucht.' },
    { speaker: 'Meisterin Elle', text: 'Das fünfte Urmaß, der Teil, liegt weiter weg, und von jedem fehlt noch die zweite Hälfte. Die Wege dorthin öffnen sich im nächsten Schuljahr. Dann finden wir heraus, was an der Brücke wirklich geschah.' },
    { speaker: 'Meisterin Elle', text: 'Bis dahin kriecht der Nebel immer wieder ein Stück zurück. Pünktchen fliegt jeden Morgen über das Land und sagt dir, wo er liegt und wer Hilfe braucht.' },
  ],
};

/**
 * Dorfbewohner, die vor dem Nebel geflohen sind. Jeder abgegebene Splitter bringt einen zurück,
 * mit einem eigenen Ort im Dorf. So sieht man bei jeder Rückkehr, was man erreicht hat.
 */
interface Villager {
  key: string;
  /** zurück, sobald dieser Splitter bei Elle abgegeben ist */
  after: string;
  cell: Cell;
  facing: 'south' | 'east' | 'north' | 'west';
  stand: Cell;
  prop?: { key: string; x: number; y: number; block: [number, number, number, number] };
  /** Haus der Figur, erscheint mit ihr (Fußpunkt und gesperrte Zellen) */
  house?: { key: string; x: number; y: number; block: [number, number, number, number] };
  first: DialogLine[];
  again: DialogLine[];
  /** Aufgabe, die die Figur stellt (Markt, Umfrage); danach jederzeit zum Üben */
  quest?: { puzzle: string; flag: string; intro: DialogLine[]; done: DialogLine[]; rounds?: number };
}

const VILLAGERS: Villager[] = [
  {
    key: 'mira',
    after: 'elle_splitter',
    cell: { x: 7, y: 16 },
    facing: 'east',
    stand: { x: 7, y: 15 },
    prop: { key: 'market-stall', x: 9.4, y: 18.2, block: [8, 16, 10, 17] },
    house: { key: 'house-cottage', x: 32, y: 12, block: [30, 8, 33, 11] },
    first: [
      { speaker: 'Händlerin Mira', text: 'Du bist also Elles Lehrling! Ich bin Mira. Als der Nebel kam, bin ich zu meiner Schwester geflohen.' },
      { speaker: 'Händlerin Mira', text: 'Im Nebel stimmten nicht einmal meine Preise. Jetzt kann ich wieder rechnen und verkaufen.' },
    ],
    again: [{ speaker: 'Händlerin Mira', text: 'Äpfel, Brot, Rüben! Alles genau abgewogen. Hilfst du mir wieder an der Kasse?' }],
    quest: {
      puzzle: 'MarketPuzzle',
      flag: 'market_done',
      intro: [{ speaker: 'Händlerin Mira', text: 'Hilfst du mir am Stand? Die Leute wollen wissen, ob ihr Geld reicht, und ich brauche jemanden fürs Wechselgeld.' }],
      done: [{ speaker: 'Händlerin Mira', text: 'Du rechnest ja schneller als meine Waage! Komm wieder, wann du willst.' }],
    },
  },
  {
    key: 'rudolf',
    after: 'elle_splitter',
    cell: { x: 16, y: 8 },
    facing: 'west',
    stand: { x: 16, y: 9 },
    house: { key: 'house-townhall', x: 15.5, y: 7, block: [13, 3, 17, 6] },
    first: [
      { speaker: 'Bürgermeister Rudolf', text: 'Ah, der Lehrling! Rudolf, Bürgermeister von Eichstadt. Endlich bin ich wieder zu Hause.' },
      { speaker: 'Bürgermeister Rudolf', text: 'Hast du die Plakate gesehen? „Seit es Maße gibt: 100 Prozent mehr Streit!“ Woher will Vagor das wissen?' },
      { speaker: 'Bürgermeister Rudolf', text: 'Irgendwann zählen wir nach. Mit echten Zahlen, nicht mit ungefähren.' },
      { speaker: 'Bürgermeister Rudolf', text: 'Und wir bauen Eichstadt wieder auf! Wo Pflöcke und ein Seil stehen, ist ein Bauplatz. Bezahlt wird mit Lichtfunken.' },
    ],
    again: [{ speaker: 'Bürgermeister Rudolf', text: 'Glaub nicht alles, was auf einem Plakat steht. Frag immer: Woher kommt die Zahl? Machen wir noch eine Umfrage?' }],
    quest: {
      puzzle: 'SurveyPuzzle',
      flag: 'survey_done',
      rounds: 2,
      intro: [{ speaker: 'Bürgermeister Rudolf', text: 'Ich will wissen, was die Leute wirklich wollen. Mit einer echten Umfrage, nicht mit Vagors Fantasiezahlen. Hilfst du mir beim Zählen?' }],
      done: [{ speaker: 'Bürgermeister Rudolf', text: 'Das ist eine ehrliche Umfrage! Ich hänge sie gleich neben Vagors Plakate. Mal sehen, wem die Leute glauben.' }],
    },
  },
  {
    key: 'flora',
    after: 'elle_size',
    cell: { x: 22, y: 10 },
    facing: 'south',
    stand: { x: 22, y: 11 },
    prop: { key: 'alchemy-table', x: 24, y: 11, block: [23, 10, 24, 10] },
    house: { key: 'house-alchemist', x: 22, y: 10, block: [20, 6, 23, 9] },
    first: [
      { speaker: 'Alchemistin Flora', text: 'Hallo! Ich bin Flora, die Alchemistin. Im Nebel wurden meine Rezepte zu: ein bisschen hiervon, ein bisschen davon.' },
      { speaker: 'Alchemistin Flora', text: 'Da ist mir ein Trank explodiert! Jetzt nehme ich wieder genau 250 Gramm, nicht ungefähr eine Handvoll.' },
    ],
    again: [{ speaker: 'Alchemistin Flora', text: 'Ein Rezept ist Mathe, die man trinken kann. Solange die Mengen stimmen.' }],
  },
  {
    key: 'harald',
    after: 'elle_space',
    cell: { x: 25, y: 18 },
    facing: 'west',
    stand: { x: 24, y: 18 },
    prop: { key: 'anvil', x: 26.6, y: 19, block: [26, 18, 26, 18] },
    house: { key: 'house-forge', x: 27.6, y: 18, block: [26, 14, 29, 17] },
    first: [
      { speaker: 'Schmied Harald', text: 'Tag! Harald, der Schmied. Ohne Länge, Breite und Höhe kann ich keine Hufeisen schmieden.' },
      { speaker: 'Schmied Harald', text: 'Jetzt, wo das Urmaß des Raums zurück ist, stimmt wieder jedes Maß. Danke, Lehrling!' },
    ],
    again: [{ speaker: 'Schmied Harald', text: 'Zweimal messen, einmal schmieden. So macht man das.' }],
  },
];

/** Lichtfunken für das geöffnete Tor der Alten */
const RUIN_REWARD = 5;

/** Nebelwesen im Dorf und was aus ihnen wird, wenn man sie erlöst */
const WISPS: { cell: Cell; count: number; becomes: string; freed: DialogLine[]; greet: DialogLine[] }[] = [
  {
    cell: { x: 17, y: 13 },
    count: 2,
    becomes: 'sheep',
    freed: [{ speaker: 'Eule Pünktchen', text: 'Sieh nur! Aus dem Nebelwesen ist ein Schaf geworden. Es hatte nur sein Maß verloren.' }],
    greet: [{ speaker: 'Eule Pünktchen', text: 'Das Schaf grast zufrieden. Seit es sein Maß wiederhat, ist es nie mehr grau geworden.' }],
  },
  {
    cell: { x: 22, y: 12 },
    count: 3,
    becomes: 'fox',
    freed: [{ speaker: 'Eule Pünktchen', text: 'Ein Fuchs! Er hatte vergessen, wie groß er ist. Jetzt weiß er es wieder.' }],
    greet: [{ speaker: 'Eule Pünktchen', text: 'Der Fuchs blinzelt dich an. Er weiß jetzt genau, wie groß er ist, und ist mächtig stolz darauf.' }],
  },
  {
    cell: { x: 26, y: 8 },
    count: 3,
    becomes: 'lantern',
    freed: [{ speaker: 'Eule Pünktchen', text: 'Eine Laterne! Sie leuchtet wieder genau so hell, wie sie soll.' }],
    greet: [{ speaker: 'Eule Pünktchen', text: 'Die Laterne leuchtet warm und gleichmäßig. Kein Flackern mehr.' }],
  },
];

/** Wegweiser an der Kreuzung: nur die Namen, Pfeil in die Richtung */
const SIGNPOST: { label: string; dx: number; dy: number }[] = [
  { label: 'Mine', dx: 1, dy: 0 },
  { label: 'Riesental', dx: 0, dy: -1 },
  { label: 'Tempel', dx: 0, dy: 1 },
  { label: 'Ruine', dx: -1, dy: 0 },
];

export class VillageScene extends WorldScene {
  private ruinStars: Record<string, Phaser.GameObjects.Text> = {};
  private board?: Phaser.GameObjects.Image;
  private oldOak?: Phaser.GameObjects.Image;
  private flowersAdded = false;
  private plotsPlaced = new Set<string>();
  private wisps: { index: number; cell: Cell; count: number; sprite: Phaser.GameObjects.Image; calmUntil: number }[] = [];

  constructor() {
    super('Village');
  }

  /** Das Dorf wird mit jedem abgegebenen Splitter farbiger. */
  protected fogDensity(): number {
    const back = STORY_STEPS.filter((r) => getFlag(r.reported)).length;
    return 0.8 * (1 - back / STORY_STEPS.length);
  }

  preload(): void {
    for (const k of ['village', 'village-water', 'village-flowers', 'village-cobble']) {
      this.load.image(`tiles-${k}`, `assets/tiles/${k}.png`);
      this.load.json(`tiles-${k}-data`, `assets/tiles/${k}.json`);
    }
    this.load.image('house-elle', 'assets/objects/house-elle.png');
    this.load.image('tree-oak', 'assets/objects/tree-oak.png');
    this.load.image('mine-entrance', 'assets/objects/mine-entrance.png');
    this.load.spritesheet('npc-elle', 'assets/npcs/elle.png', { frameWidth: 68, frameHeight: 68 });
    this.load.image('ruin', 'assets/objects/ruin.png');
    this.load.image('stele', 'assets/objects/stele.png');
    this.load.image('rune-stones', 'assets/objects/rune-stones.png');
    this.load.image('nebelwesen', 'assets/objects/nebelwesen.png');
    this.load.image('temple-gate', 'assets/objects/temple-gate.png');
    this.load.image('giant-mushroom', 'assets/objects/giant-mushroom.png');
    for (const k of ['market-stall', 'notice-board', 'anvil', 'alchemy-table', 'fox', 'lantern', 'sheep', 'map-table', 'mine-crates', 'house-townhall', 'house-alchemist', 'house-forge', 'house-cottage', 'tree-birch', 'tree-pine', 'tree-apple', 'tree-autumn', 'fountain', 'deco-garden']) {
      this.load.image(k, `assets/objects/${k}.png`);
    }
    for (const v of VILLAGERS) this.load.spritesheet(`npc-${v.key}`, `assets/npcs/${v.key}.png`, { frameWidth: 68, frameHeight: 68 });
  }

  protected buildWorld(entry?: string): Cell {
    this.oldOak = undefined;
    this.flowersAdded = false;
    this.plotsPlaced.clear();
    // Wiese mit Wegen: vom Haus nach Süden, dann nach Osten, dann hoch zur Mine
    const v = vertexGrid(COLS, ROWS, GRASS, [
      [7, 7, 9, 13, DIRT],
      [7, 12, 31, 14, DIRT],
      [25, 4, 27, 13, DIRT],
      [1, 12, 7, 14, DIRT],
      [15, 14, 17, 20, DIRT],
      [18, 0, 20, 12, DIRT],
    ]);
    this.blockUpper = false;
    this.terrain = new Terrain(this, 'tiles-village', this.cache.json.get('tiles-village-data') as TilesetData, v);
    this.buildGround();

    // Haus von Meisterin Elle: die Spitze des Sockels steht mittig auf dem Weg nach Süden
    this.placeObject('house-elle', 7.75, 7);
    this.block(6, 3, 9, 6);

    // Mineneingang oben rechts
    const mine = this.placeObject('mine-entrance', 26, 4);
    this.block(23, 0, COLS - 1, 2);
    this.block(23, 3, 24, 3);
    this.block(28, 3, 29, 3);
    this.addExit(25, 3, 27, 3, () => this.enterMine());
    this.addInteractable({ target: mine, stand: { x: 26, y: 4 }, onInteract: () => this.enterMine(), marker: () => (getFlag('elle_intro') && (!getFlag('mine_outer_done') || !getFlag('deep_done')) ? '!' : null) });

    // Bäume am Rand und verstreut, verschiedene Arten
    const trees: [number, number, string][] = [
      [3, 9, 'tree-oak'], [11, 5, 'tree-birch'], [14, 9, 'tree-autumn'], [29, 9, 'tree-autumn'],
      [16, 0, 'tree-pine'], [24, 16, 'tree-apple'], [31, 16, 'tree-autumn'], [32, 3, 'tree-pine'], [30, 6, 'tree-oak'],
    ];
    for (const [x, y, key] of trees) {
      this.placeObject(key, x + 0.5, y + 1);
      this.block(x, y, x, y);
    }
    // Die alte Eiche oben links fällt Harald für das Vorratslager (Bauplatz ab dem Ende von Klasse 5)
    if (!getFlag('elle_space')) {
      this.oldOak = this.placeObject('tree-oak', 2.5, 4);
      this.block(2, 3, 2, 3);
    }

    // Brunnen auf dem Marktplatz
    this.placeObject('fountain', 12.5, 18);
    this.block(12, 16, 12, 17);

    this.buildRuin();
    this.spawnWisps();
    this.spawnReturningWisp();
    this.buildPlots();
    this.buildBoard();
    this.buildSignpost();
    this.buildVillagers();
    this.addPage('page_village', 10, 3);

    // Elles Kartentisch vor dem Haus (Koordinaten, Klasse 5 Frühjahr)
    const table = this.placeObject('map-table', 5.5, 9, 0.8);
    this.block(5, 8, 5, 8);
    this.addInteractable({ target: table, stand: { x: 5, y: 9 }, onInteract: () => this.mapTable(), review: 'MapTablePuzzle', marker: () => (getFlag('temple_done') && !getFlag('map_done') ? '!' : null) });

    // Eule Pünktchen sitzt auf Elles Dach
    const owl = this.placeObject('owl', 6.95, 3.4, 0.55).setDepth(8 * TILE);
    this.tweens.add({ targets: owl, angle: { from: -4, to: 4 }, duration: 1600, yoyo: true, repeat: -1, ease: 'sine.inout' });
    this.addInteractable({
      target: owl,
      stand: { x: 7, y: 7 },
      onInteract: () => this.talkToOwl(),
      marker: () => {
        if (!getFlag('met_owl')) return '!';
        const r = todaysReview();
        // nur solange es noch etwas zu erzählen gibt
        return r.spots.some((id) => !(r.turnedIn ?? []).includes(id)) && !r.told ? 'daily' : this.giverMarker('Eule Pünktchen');
      },
    });
    this.buildTempleWay();
    this.buildValleyWay();

    // Meisterin Elle vor ihrem Haus
    const elle = this.addNpc('npc-elle', { x: 9, y: 8 }, 'south');
    this.addInteractable({ target: elle, giver: 'Meisterin Elle', stand: { x: 9, y: 9 }, onInteract: () => { this.faceToPlayer(elle); this.talkToElle(); }, marker: () => this.elleMarker() });

    this.updateGoal();
    if (!getFlag('elle_intro')) {
      // bis Elle spricht, stillhalten (sonst öffnet ein schneller Tastendruck das Gespräch doppelt)
      this.setFrozen(true);
      this.time.delayedCall(700, () => this.talkToElle());
    }

    if (entry === 'mine') return { x: 26, y: 5 };
    if (entry === 'temple') return { x: 16, y: 16 };
    if (entry === 'valley') return { x: 19, y: 2 };
    const place = loadSave().place;
    if (!entry && place?.scene === 'Village') return { x: place.x, y: place.y };
    return { x: 8, y: 10 };
  }

  /**
   * Mehr als Wiese und Weg: Teich oben, Pflaster auf dem Marktplatz und, sobald der erste Splitter
   * die Farben zurückbringt, Blumenwiesen. Alles Auflagen über dem Grundgelände (siehe terrain.ts).
   */
  private buildGround(): void {
    const data = (k: string) => this.cache.json.get(`tiles-${k}-data`) as TilesetData;
    // Teich: unteres Gelände ist Wasser, oberes die Wiese
    new Terrain(this, 'tiles-village-water', data('village-water'), vertexGrid(COLS, ROWS, GRASS, [[11, 0, 15, 3, DIRT]]), { depth: -999, skip: GRASS });
    this.block(11, 0, 14, 2);
    // Marktplatz: unteres Gelände Wiese, oberes Pflaster
    new Terrain(this, 'tiles-village-cobble', data('village-cobble'), vertexGrid(COLS, ROWS, 0, [[6, 15, 14, 19, 1]]), { depth: -998, skip: 0 });
    if (getFlag('elle_splitter')) this.addFlowers();
  }

  private addFlowers(): void {
    if (this.flowersAdded) return;
    this.flowersAdded = true;
    const data = this.cache.json.get('tiles-village-flowers-data') as TilesetData;
    const patches: [number, number, number, number, number][] = [
      [14, 9, 17, 11, 1], [22, 14, 25, 16, 1], [4, 0, 7, 2, 1], [8, 0, 9, 3, 1], [22, 17, 25, 20, 1], [30, 14, 34, 17, 1],
    ];
    new Terrain(this, 'tiles-village-flowers', data, vertexGrid(COLS, ROWS, 0, patches), { depth: -997, skip: 0 });
  }

  // ---------- Weg ins Riesental (Norden) ----------

  private buildValleyWay(): void {
    const marker = this.placeObject('giant-mushroom', 21.6, 2, 0.45);
    this.block(21, 1, 21, 1);
    if (getFlag('temple_done')) {
      this.addExit(18, 0, 19, 0, () => this.goTo('Valley', 'village'));
      this.addInteractable({ target: marker, stand: { x: 20, y: 1 }, onInteract: () => this.goTo('Valley', 'village'), marker: () => (!getFlag('valley_done') || !getFlag('fort_done') ? '!' : null) });
      return;
    }
    this.block(18, 0, 19, 1);
    const fog: Phaser.GameObjects.Ellipse[] = [];
    for (let i = 0; i < 7; i++) {
      const e = this.add
        .ellipse((18 + Math.random() * 2) * TILE, (Math.random() * 2.5) * TILE, 90 + Math.random() * 40, 40 + Math.random() * 20, 0xc9d4de, 0.55)
        .setDepth(3 * TILE);
      this.tweens.add({ targets: e, x: e.x + 12, alpha: 0.35, duration: 1800 + i * 150, yoyo: true, repeat: -1, ease: 'sine.inout' });
      fog.push(e);
    }
    this.addInteractable({ target: fog[0], stand: { x: 19, y: 3 }, onInteract: () => this.foggedValley() });
  }

  private foggedValley(): void {
    this.say([
      { speaker: 'Meisterin Elle', text: 'Dieser Weg führt ins Riesental. Noch liegt dort zu dichter Nebel.' },
      { speaker: 'Meisterin Elle', text: 'Mit jedem Splitter weicht der Nebel ein Stück. Hol zuerst den Splitter aus dem Spiegeltempel.' },
    ]);
  }

  // ---------- Weg zum Spiegeltempel (Süden) ----------

  private buildTempleWay(): void {
    const gate = this.placeObject('temple-gate', 16, 20.3, 0.7);
    this.block(14, 17, 14, 19);
    this.block(17, 17, 18, 19);
    const open = getFlag('deep_done');
    if (open) {
      this.addExit(15, 19, 16, 19, () => this.goTo('Temple', 'village'));
      this.addInteractable({ target: gate, stand: { x: 15, y: 18 }, onInteract: () => this.goTo('Temple', 'village'), marker: () => (!getFlag('temple_done') ? '!' : null) });
      return;
    }
    // Dichter Nebel versperrt den Weg, bis das Rechenwerk wieder läuft
    this.block(15, 16, 16, 19);
    const fog: Phaser.GameObjects.Ellipse[] = [];
    for (let i = 0; i < 9; i++) {
      const e = this.add
        .ellipse((15 + Math.random() * 2) * TILE, (15.5 + Math.random() * 4) * TILE, 90 + Math.random() * 50, 40 + Math.random() * 20, 0xc9d4de, 0.55)
        .setDepth(19 * TILE);
      this.tweens.add({ targets: e, x: e.x + 12, alpha: 0.35, duration: 1800 + i * 150, yoyo: true, repeat: -1, ease: 'sine.inout' });
      fog.push(e);
    }
    this.addInteractable({ target: fog[0], stand: { x: 16, y: 15 }, onInteract: () => this.foggedWay() });
    this.addInteractable({ target: gate, stand: { x: 16, y: 15 }, onInteract: () => this.foggedWay() });
  }

  private foggedWay(): void {
    this.say([
      { speaker: 'Meisterin Elle', text: 'Der Nebel ist hier noch zu dicht. Dieser Weg führt zum Spiegeltempel.' },
      { speaker: 'Meisterin Elle', text: 'Er weicht erst, wenn das große Rechenwerk tief im Stollen wieder läuft.' },
    ]);
  }

  // ---------- Nebelwesen (Kopfrechnen) ----------

  private spawnWisps(): void {
    this.wisps = [];
    WISPS.forEach((w, index) => {
      const { x, y } = w.cell;
      if (getFlag(`wisp_freed_${index}`)) {
        this.placeFreed(index);
        return;
      }
      const sprite = this.add.image((x + 0.5) * TILE, (y + 0.4) * TILE, 'nebelwesen').setAlpha(0.85).setDepth((y + 1) * TILE);
      this.tweens.add({ targets: sprite, y: sprite.y - 5, duration: 1400, yoyo: true, repeat: -1, ease: 'sine.inout' });
      const wisp = { index, cell: { x, y }, count: w.count, sprite, calmUntil: 0 };
      this.wisps.push(wisp);
      this.addInteractable({ target: sprite, stand: { x: x - 1, y }, onInteract: () => this.fightWisp(wisp) });
    });
  }

  /** Das erlöste Wesen bleibt im Dorf; antippen = ein freundlicher Satz, kein Kampf mehr */
  private placeFreed(index: number, appear = false): void {
    const w = WISPS[index];
    // kein Hindernis: Tiere und Laterne stehen am Wegrand, man geht an ihnen vorbei
    const img = this.placeObject(w.becomes, w.cell.x + 0.5, w.cell.y + 1, w.becomes === 'lantern' ? 0.75 : 0.7);
    if (appear) {
      const full = img.scaleX;
      img.setAlpha(0).setScale(0.2);
      this.tweens.add({ targets: img, alpha: 1, scale: full, duration: 900, ease: 'back.out' });
    }
    this.addInteractable({
      target: img,
      stand: { x: w.cell.x - 1, y: w.cell.y },
      onInteract: () => this.say(w.greet),
    });
  }

  protected onEnterCell(c: Cell): void {
    if (!getFlag('elle_intro')) return;
    const w = this.wisps.find(
      (it) => it.sprite.active && this.time.now > it.calmUntil && Math.abs(it.cell.x - c.x) <= 1 && Math.abs(it.cell.y - c.y) <= 1,
    );
    if (w) this.fightWisp(w);
  }

  private fightWisp(w: (typeof this.wisps)[number]): void {
    if (!w.sprite.active) return;
    this.startPuzzle('FogBattleScene', (won) => {
      if (won) {
        // Erlöst: Das Nebelwesen bekommt seine Gestalt zurück und bleibt im Dorf
        this.tweens.killTweensOf(w.sprite);
        this.removeInteractable(w.sprite);
        // sofort aus der Liste, damit das verblassende Wesen keinen neuen Kampf auslöst
        this.wisps = this.wisps.filter((it) => it !== w);
        this.cameras.main.flash(400, 240, 240, 220);
        this.tweens.add({ targets: w.sprite, alpha: 0, scale: 1.8, duration: 700, onComplete: () => w.sprite.destroy() });
        // Hat dieser Sieg schon die Tagesaufgabe erledigt, löst sich auch der zurückgekrochene Nebelfetzen auf
        const back = this.wisps.find((it) => it.index < 0);
        if (back && !isPending('Village:FogBattleScene')) {
          this.tweens.killTweensOf(back.sprite);
          this.removeInteractable(back.sprite);
          this.wisps = this.wisps.filter((it) => it !== back);
          this.tweens.add({ targets: back.sprite, alpha: 0, duration: 700, onComplete: () => back.sprite.destroy() });
        }
        if (w.index < 0) {
          this.whenFree(900, () => this.say([{ speaker: 'Eule Pünktchen', text: 'Weg ist er! Es war nur ein Nebelfetzen, der zurückgekrochen war. Sein Licht ist jetzt bei dir.' }]));
          return;
        }
        setFlag(`wisp_freed_${w.index}`);
        this.placeFreed(w.index, true);
        this.whenFree(900, () => this.say(WISPS[w.index].freed));
      } else {
        w.calmUntil = this.time.now + 4000;
      }
    }, w.count);
  }

  // ---------- Dorfleben ----------

  /** Wer schon zurück ist, steht an seinem Platz. */
  private buildVillagers(): void {
    for (const v of VILLAGERS) {
      if (v.prop) {
        this.placeObject(v.prop.key, v.prop.x, v.prop.y);
        const [x0, y0, x1, y1] = v.prop.block;
        this.block(x0, y0, x1, y1);
      }
      if (!getFlag(v.after)) continue;
      this.spawnVillager(v);
    }
  }

  private spawnVillager(v: Villager, appear = false): void {
    if (v.house) {
      const house = this.placeObject(v.house.key, v.house.x, v.house.y);
      const [x0, y0, x1, y1] = v.house.block;
      this.block(x0, y0, x1, y1);
      if (appear) {
        house.setAlpha(0);
        this.tweens.add({ targets: house, alpha: 1, duration: 1200 });
      }
    }
    const npc = this.addNpc(`npc-${v.key}`, v.cell, v.facing);
    if (appear) {
      npc.setAlpha(0);
      this.tweens.add({ targets: npc, alpha: 1, duration: 1200 });
    }
    const q = v.quest;
    const startQuest = () => {
      if (!q) return;
      this.startPuzzle(q.puzzle, (solved) => {
        if (!solved || getFlag(q.flag)) return;
        setFlag(q.flag);
        if (q.flag === 'survey_done') this.drawSurveyPoster();
        this.say(q.done);
      }, q.rounds ?? 3);
    };
    this.addInteractable({
      target: npc,
      stand: v.stand,
      review: q?.puzzle,
      giver: v.first[0].speaker,
      startReview: q ? startQuest : undefined,
      marker: () => (!getFlag(`met_${v.key}`) || (q && !getFlag(q.flag)) ? '!' : null),
      onInteract: () => {
        this.faceToPlayer(npc);
        const met = `met_${v.key}`;
        const lines = getFlag(met) ? v.again : [...v.first, ...(q ? q.intro : [])];
        this.say(lines, () => {
          setFlag(met);
          startQuest();
        });
      },
    });
  }

  /** Anschlagbrett mit Vagors Plakaten (gefälschte Statistiken, aufgedeckt erst in Klasse 6) */
  private buildBoard(): void {
    const board = this.placeObject('notice-board', 12.6, 7.9, 0.8);
    this.block(12, 7, 12, 7);
    const g = this.add.graphics().setDepth(board.depth + 1);
    const posters: [number, number, number][] = [
      [-18, -38, 0xe8dcc0],
      [-2, -42, 0xd8c8f0],
      [13, -36, 0xf0d0c0],
    ];
    for (const [dx, dy, color] of posters) {
      g.fillStyle(color, 1).fillRect(board.x + dx - 6, board.y + dy - 8, 12, 15);
      g.fillStyle(0x4a2a6a, 1).fillRect(board.x + dx - 4, board.y + dy - 5, 8, 2).fillRect(board.x + dx - 4, board.y + dy - 1, 6, 1).fillRect(board.x + dx - 4, board.y + dy + 2, 7, 1);
    }
    this.board = board;
    if (getFlag('survey_done')) this.drawSurveyPoster();
    this.addInteractable({
      target: board,
      stand: { x: 12, y: 8 },
      onInteract: () =>
        this.say([
          { speaker: 'Plakat', text: 'Seit es Maße gibt: 100 Prozent mehr Streit! Gezeichnet, Vagor.' },
          { speaker: 'Plakat', text: 'Neun von zehn Nebelwesen sind zufrieden!' },
          { speaker: 'Plakat', text: 'Wer misst, der irrt. Wer nicht misst, irrt nie.' },
          { speaker: 'Eule Pünktchen', text: 'Hm. Wer hat die Nebelwesen denn gefragt? Und wer hat den Streit gezählt? Das prüfen wir irgendwann nach.' },
        ]),
    });
  }

  /** Rudolfs ehrliche Umfrage hängt neben Vagors Plakaten: ein kleines Säulendiagramm */
  private drawSurveyPoster(): void {
    const b = this.board;
    if (!b) return;
    const g = this.add.graphics().setDepth(b.depth + 2);
    const x = b.x + 12;
    const y = b.y - 30;
    g.fillStyle(0xf4f0e0, 1).fillRect(x - 8, y - 14, 17, 18);
    [5, 9, 3, 7].forEach((h, i) => g.fillStyle(0x3a7ab0, 1).fillRect(x - 6 + i * 4, y + 2 - h, 3, h));
  }

  /** Wegweiser an der Kreuzung: im Nebel nur ungefähr, nach dem Splitter genau */
  private buildSignpost(): void {
    const cx = 10.5 * TILE;
    const base = 11 * TILE;
    const c = this.add.container(cx, base).setDepth(base + 4);
    const g = this.add.graphics();
    g.fillStyle(0x4a3018, 1).fillRect(-2, -58, 4, 58);
    c.add(g);
    SIGNPOST.forEach((s, i) => {
      const y = -52 + i * 12;
      const dir = s.dx || 1;
      const t = smooth(this.add.text(0, y, s.label, { fontFamily: FONT, fontSize: '8px', color: '#2a1a0c', resolution: 4 }).setOrigin(0.5));
      // Pfeil so lang wie der Name, nicht länger
      const w = Math.ceil(t.width) + 8;
      const x0 = dir > 0 ? 2 : -w - 2;
      t.setX(x0 + w / 2);
      const arrow = this.add.graphics();
      arrow.fillStyle(0x2a1a0c, 1).fillRect(x0 - 1, y - 6, w + 2, 12);
      arrow.fillStyle(0xc9a15a, 1).fillRect(x0, y - 5, w, 10);
      arrow.fillStyle(0xc9a15a, 1).fillTriangle(dir > 0 ? x0 + w : x0, y - 5, dir > 0 ? x0 + w + 6 : x0 - 6, y, dir > 0 ? x0 + w : x0, y + 5);
      c.add([arrow, t]);
    });
    this.block(10, 10, 10, 10);
    (c as unknown as { getBounds: () => Phaser.Geom.Rectangle }).getBounds = () => new Phaser.Geom.Rectangle(cx - 50, base - 64, 100, 64);
    this.addInteractable({
      target: c as unknown as Phaser.GameObjects.Image,
      stand: { x: 10, y: 11 },
      onInteract: () =>
        this.say([{ speaker: 'Wegweiser', text: 'Nach Osten zur Mine, nach Norden ins Riesental, nach Süden zum Tempel, nach Westen zur Ruine.' }]),
    });
  }

  private mapTable(): void {
    if (!getFlag('temple_done')) {
      this.say([{ speaker: 'Meisterin Elle', text: 'Mein Kartentisch. Wenn du im Spiegeltempel die Sternenkarte gelesen hast, zeichnen wir zusammen eine Karte von Eichstadt.' }]);
      return;
    }
    const first = !getFlag('map_done');
    this.say(
      first
        ? [{ speaker: 'Meisterin Elle', text: 'Mein Kartentisch! Eine gute Karte zeichnet man selbst. Trag ein, wo die Orte von Eichstadt liegen.' }]
        : [{ speaker: 'Meisterin Elle', text: 'Noch ein paar Orte eintragen? Eine Karte wird nie ganz fertig.' }],
      () =>
        this.startPuzzle('MapTablePuzzle', (solved) => {
          if (!solved || getFlag('map_done')) return;
          setFlag('map_done');
          this.say([{ speaker: 'Meisterin Elle', text: 'Eine saubere Karte! Wer seine Welt vermisst, verirrt sich nicht im Nebel.' }]);
        }),
    );
  }

  private talkToOwl(): void {
    if (!getFlag('met_owl')) {
      this.say(
        [
          { speaker: 'Eule Pünktchen', text: 'Huhu! Ich bin Pünktchen, Meisterin Elles Eule. Mir entgeht kein Komma.' },
          { speaker: 'Eule Pünktchen', text: 'Wenn du bei einem Rätsel nicht weiterkommst, tipp auf „Hinweis“. Dann flattere ich herbei.' },
        ],
        () => setFlag('met_owl'),
      );
      return;
    }
    const review = todaysReview();
    const open = review.spots.filter((id) => !review.turnedIn.includes(id)).map((id) => spotById(id)!);
    if (open.length && !review.told) {
      // Tagesüberblick: Wer braucht heute Hilfe, und wo liegt der Nebel?
      const who = open.map((sp) => (sp.giver && sp.giver !== 'Eule Pünktchen' ? `${sp.giver.split(' ').pop()} ${sp.place}` : `der Nebel ${sp.place}`));
      const list = who.length === 1 ? who[0] : `${who.slice(0, -1).join(', ')} und ${who[who.length - 1]}`;
      const lines: DialogLine[] = [
        { speaker: 'Eule Pünktchen', text: 'Huhu! Ich bin heute früh über das Land geflogen. Der Nebel kriecht zurück, an Orte, an denen du schon warst.' },
        { speaker: 'Eule Pünktchen', text: `Heute brauchen dich: ${list}.` },
      ];
      if (!getFlag('owl_review_explained')) {
        lines.push(
          { speaker: 'Eule Pünktchen', text: 'Wer Hilfe braucht, hat ein blaues Ausrufezeichen. Wo der Nebel liegt, schwebt ein Wellenzeichen, das heißt ungefähr.' },
          { speaker: 'Eule Pünktchen', text: 'Löse die Aufgabe dort und geh zurück, wenn ein blaues Fragezeichen erscheint. Dafür gibt es Lichtfunken, und Bürgermeister Rudolf weiß, was man damit bauen kann.' },
          { speaker: 'Eule Pünktchen', text: 'Jeden Tag hat jemand anderes eine Bitte. Was du lange nicht geübt hast, holt sich der Nebel zuerst.' },
        );
      }
      this.say(lines, () => {
        setFlag('owl_review_explained');
        markTold();
        this.updateGoal();
      });
      return;
    }
    // Eigene Bitten der Eule (Nebelfetzen im Dorf, Ruine der Alten)
    if (this.dailyTalk('Eule Pünktchen')) return;
    this.say(
      review.spots.length && !open.length
        ? [{ speaker: 'Eule Pünktchen', text: 'Heute ist alles erledigt. Morgen fliege ich wieder los und schaue, wer Hilfe braucht.' }]
        : [{ speaker: 'Eule Pünktchen', text: 'Huhu! Ich passe von hier oben auf dich auf.' }],
    );
  }

  // ---------- Nebel kriecht zurück: ein Nebelwesen im Dorf (Kopfrechnen) ----------

  private spawnReturningWisp(): void {
    if (!isPending('Village:FogBattleScene') || this.wisps.some((w) => w.index < 0)) return;
    const cell = { x: 12, y: 13 };
    const sprite = this.add.image((cell.x + 0.5) * TILE, (cell.y + 0.4) * TILE, 'nebelwesen').setAlpha(0.85).setDepth((cell.y + 1) * TILE);
    this.tweens.add({ targets: sprite, y: sprite.y - 5, duration: 1400, yoyo: true, repeat: -1, ease: 'sine.inout' });
    const wisp = { index: -1, cell, count: 3, sprite, calmUntil: 0 };
    this.wisps.push(wisp);
    this.addInteractable({ target: sprite, stand: { x: cell.x - 1, y: cell.y }, review: 'FogBattleScene', onInteract: () => this.fightWisp(wisp) });
  }

  // ---------- Eichstadt ausbauen: Bauplätze ----------

  /** Wo jedes Bauprojekt entsteht und wie es aussieht, wenn es fertig ist */
  private plotOf(id: string): { area: [number, number, number, number]; stand: Cell; build: (appear: boolean) => void } {
    const pop = (img: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics, appear: boolean, delay = 0) => {
      if (!appear) return;
      // gezeichnete Flächen liegen bei (0|0) mit festen Koordinaten: nur einblenden, nicht skalieren
      if (img instanceof Phaser.GameObjects.Graphics) {
        img.setAlpha(0);
        this.tweens.add({ targets: img, alpha: 1, duration: 700, delay });
        return;
      }
      const sx = img.scaleX;
      img.setAlpha(0).setScale(sx * 0.2);
      this.tweens.add({ targets: img, alpha: 1, scale: sx, duration: 700, delay, ease: 'back.out' });
    };
    switch (id) {
      case 'beet':
        return {
          area: [0, 5, 2, 7],
          stand: { x: 1, y: 8 },
          build: (appear) => {
            const soil = this.add.graphics().setDepth(5 * TILE);
            soil.fillStyle(0x5a3a1e, 1).fillRoundedRect(4, 5 * TILE + 6, 3 * TILE - 8, 3 * TILE - 10, 8);
            pop(soil, appear);
            const kinds = ['deco-flowers-poppy', 'deco-flowers-daisy', 'deco-flowers-cornflower', 'deco-flowers-wild'];
            let k = 0;
            for (let y = 5; y <= 7; y++) for (let x = 0; x <= 2; x++) pop(this.placeObject(kinds[(x + y) % 4], x + 0.5, y + 0.95, 0.9), appear, 100 + 60 * k++);
          },
        };
      case 'garten':
        return {
          area: [18, 16, 21, 18],
          stand: { x: 19, y: 15 },
          build: (appear) => pop(this.placeObject('deco-garden', 20, 19, 1.8), appear),
        };
      case 'laternen':
        return {
          area: [11, 11, 13, 11],
          stand: { x: 12, y: 12 },
          build: (appear) => {
            // auf beiden Seiten des Wegs gleich, wie im Spiegel
            const spots: [number, number][] = [[11, 11], [13, 11], [21, 11], [23, 11], [11, 15], [13, 15], [21, 15], [23, 15]];
            spots.forEach(([x, y], i) => {
              pop(this.placeObject('lantern', x + 0.5, y + 1, 0.55), appear, i * 120);
            });
          },
        };
      case 'obstwiese':
        return {
          area: [28, 4, 29, 11],
          stand: { x: 27, y: 7 },
          build: (appear) => {
            ([[28, 5], [28, 7], [28, 11]] as [number, number][]).forEach(([x, y], i) => {
              pop(this.placeObject('tree-apple', x + 0.5, y + 1, 0.6), appear, i * 200);
              this.block(x, y, x, y);
            });
          },
        };
      default:
        return {
          area: [1, 1, 3, 3],
          stand: { x: 2, y: 4 },
          build: (appear) => {
            const g = this.add.graphics().setDepth(1 * TILE);
            g.fillStyle(0x8a6a3a, 0.85).fillRoundedRect(1 * TILE + 2, 1 * TILE + 8, 3 * TILE - 4, 3 * TILE - 10, 8);
            pop(g, appear);
            const items: [string, number, number, number][] = [
              ['deco-hay-bale', 1.5, 2, 0.9],
              ['deco-hay-bale', 2.5, 2, 0.9],
              ['mine-crates', 3.5, 2.2, 0.55],
              ['deco-barrel', 1.5, 3.9, 0.9],
              ['deco-barrel', 2.5, 3.9, 0.9],
              ['mine-crates', 3.5, 3.9, 0.55],
            ];
            items.forEach(([key, x, y, sc], i) => pop(this.placeObject(key, x, y, sc), appear, i * 120));
          },
        };
    }
  }

  private buildPlots(): void {
    for (const p of PROJECTS) {
      if (!getFlag(p.after) || this.plotsPlaced.has(p.id)) continue;
      this.plotsPlaced.add(p.id);
      const plot = this.plotOf(p.id);
      const [x0, y0, x1, y1] = plot.area;
      if (getFlag(`built_${p.id}`)) {
        plot.build(false);
        if (p.id !== 'laternen' && p.id !== 'obstwiese') this.block(x0, y0, x1, y1);
        continue;
      }
      // Bauplatz: Pflöcke und ein Seil
      const g = this.add.graphics().setDepth(y0 * TILE);
      const L = x0 * TILE + 6;
      const T = y0 * TILE + 6;
      const R = (x1 + 1) * TILE - 6;
      const B = (y1 + 1) * TILE - 6;
      g.lineStyle(1.5, 0xe8d8a8, 0.9).strokeRect(L, T, R - L, B - T);
      g.fillStyle(0x6b4520, 1);
      for (const [px, py] of [[L, T], [R, T], [L, B], [R, B]]) g.fillRect(px - 2, py - 8, 4, 12);
      const zone = this.add.rectangle((L + R) / 2, (T + B) / 2, R - L, B - T, 0xffffff, 0.001).setDepth(y0 * TILE);
      this.addInteractable({
        target: zone,
        stand: plot.stand,
        onInteract: () => this.atPlot(p, g, zone),
        marker: () => (funken() >= p.cost ? '!' : null),
      });
    }
  }

  private atPlot(p: BuildProject, stakes: Phaser.GameObjects.Graphics, zone: Phaser.GameObjects.Rectangle): void {
    const have = funken();
    const intro: DialogLine[] = [
      { speaker: 'Bürgermeister Rudolf', text: p.pitch },
      { speaker: 'Bürgermeister Rudolf', text: `Das kostet ${p.cost} Lichtfunken. Du hast ${have}.` },
    ];
    if (have < p.cost) {
      this.say([
        ...intro,
        dailiesUnlocked()
          ? { speaker: 'Bürgermeister Rudolf', text: 'Lichtfunken bleiben übrig, wenn du Nebel vertreibst. Pünktchen auf Elles Dach weiß, wo er heute liegt.' }
          : { speaker: 'Bürgermeister Rudolf', text: 'Lichtfunken bleiben übrig, wenn du Nebel vertreibst. Jede Station, die du löst, gibt einen.' },
      ]);
      return;
    }
    this.say([...intro, { speaker: 'Bürgermeister Rudolf', text: 'Erst rechnen, dann bauen. So wird es genau und nicht ungefähr!' }], () =>
      this.startPuzzle(
        'BuildPuzzle',
        (solved) => {
          if (!solved || !spendFunken(p.cost)) return;
          setFlag(`built_${p.id}`);
          this.removeInteractable(zone);
          zone.destroy();
          stakes.destroy();
          const plot = this.plotOf(p.id);
          plot.build(true);
          const [x0, y0, x1, y1] = plot.area;
          if (p.id !== 'laternen' && p.id !== 'obstwiese') this.block(x0, y0, x1, y1);
          this.hud().setFunken(funken());
          this.cameras.main.flash(400, 255, 240, 200);
          this.whenFree(1200, () =>
            this.say([{ speaker: 'Bürgermeister Rudolf', text: `${p.name} ist fertig! Eichstadt wird jeden Tag ein bisschen schöner.` }]),
          );
        },
        p.tasks.length,
        { project: p.id },
      ),
    );
  }

  // ---------- Ruine der Alten ----------

  private buildRuin(): void {
    // Das Tor der Alten südlich am Ende des Westwegs
    const ruin = this.placeObject('ruin', 3.5, 19.4);
    this.block(1, 16, 5, 18);
    // vor dem Tor stehen (von Süden), nicht dahinter
    this.addInteractable({ target: ruin, stand: { x: 3, y: 19 }, onInteract: () => this.ruinGate(), marker: () => (getFlag('ruin_roman') && getFlag('ruin_binary') && !getFlag('ruin_open') ? '!' : null) });

    // Steintafel und Runensteine nördlich am Weg davor
    const stele = this.placeObject('stele', 1.5, 12, 0.9);
    this.block(1, 11, 1, 11);
    this.ruinStars.ruin_roman = this.addStar('ruin_roman', 1.5 * TILE, 9.6 * TILE);
    this.addInteractable({ target: stele, stand: { x: 2, y: 12 }, onInteract: () => this.ruinStation('RomanPuzzle', 'ruin_roman'), review: 'RomanPuzzle', marker: () => (getFlag('elle_intro') && !getFlag('ruin_roman') ? '!' : null) });

    const stones = this.placeObject('rune-stones', 4.6, 11.9, 0.7);
    this.ruinStars.ruin_binary = this.addStar('ruin_binary', 4.6 * TILE, 10.4 * TILE);
    this.addInteractable({ target: stones, stand: { x: 4, y: 12 }, onInteract: () => this.ruinStation('BinaryPuzzle', 'ruin_binary'), review: 'BinaryPuzzle', marker: () => (getFlag('elle_intro') && !getFlag('ruin_binary') ? '!' : null) });
  }

  private ruinStation(puzzle: string, flag: string): void {
    this.startPuzzle(puzzle, (solved) => {
      if (!solved) return;
      setFlag(flag);
      this.ruinStars[flag]?.setVisible(true);
    });
  }

  private ruinGate(): void {
    const done = getFlag('ruin_roman') && getFlag('ruin_binary');
    if (!done) {
      this.say([
        { speaker: 'Inschrift', text: 'Ein Tor, versiegelt mit Zeichen der Alten. Davor eine Steintafel und eine Reihe Runensteine.' },
        { speaker: 'Inschrift', text: 'Löse die Rätsel der Tafel und der Steine, dann öffnet sich das Siegel.' },
      ]);
      return;
    }
    if (getFlag('ruin_open')) {
      // Seite beim ersten Mal verpasst (Spiel direkt danach verlassen): jetzt nachholen
      if (!getFlag('page_ruin')) {
        this.findPage('page_ruin');
        return;
      }
      this.say([{ speaker: 'Stimme der Alten', text: 'Hüte, was du gelernt hast, Wanderer.' }]);
      return;
    }
    this.cameras.main.flash(500, 150, 210, 255);
    this.say(
      [
        { speaker: 'Stimme der Alten', text: 'Wanderer. Du hast gelesen, wie wir einst zählten.' },
        { speaker: 'Stimme der Alten', text: 'Mit Zeichen, die überall gleich viel galten. Mit Steinen, die wir immer zu zweit bündelten.' },
        { speaker: 'Stimme der Alten', text: 'Dann schmiedeten wir das Urmaß der Zahl: zehn Ziffern, und jede Stelle zehnmal so viel wert wie ihre rechte Nachbarin.' },
        { speaker: 'Stimme der Alten', text: 'Vagor war der Einzige, der unsere Zeichen noch lesen konnte. Er hat sie gelesen und trotzdem zerbrochen, was allen gehörte.' },
        { speaker: 'Stimme der Alten', text: 'Das Siegel ist gebrochen. Nimm, was er hier zurückgelassen hat.' },
      ],
      () => {
        // Lohn: Lichtfunken und eine Messbuch-Seite, die Vagor hinter dem Siegel versteckt hat
        setFlag('ruin_open');
        addFunken(RUIN_REWARD);
        this.hud().gainFunken(RUIN_REWARD, funken(), 'Das Tor der Alten ist offen!');
        this.whenFree(900, () => this.findPage('page_ruin'));
      },
    );
  }

  private talkToElle(): void {
    if (!getFlag('elle_intro')) {
      this.say(
        [
          { speaker: 'Meisterin Elle', text: 'Da bist du ja. Heute Nacht ist der Nebel wieder näher gekommen.' },
          { speaker: 'Meisterin Elle', text: 'Vagor hat die fünf Urmaße zerbrochen. Seitdem verliert alles sein Maß: Wege, Brücken, sogar die Zahlen.' },
          { speaker: 'Meisterin Elle', text: 'Der erste Splitter, das Urmaß der Zahl, liegt bei den Zwergen in den Stellenstollen.' },
          { speaker: 'Meisterin Elle', text: 'Folge dem Weg nach Osten zur Mine. Vorarbeiter Brom braucht Hilfe. Hilf ihm, dann hilft er dir.' },
        ],
        () => {
          setFlag('elle_intro');
          this.updateGoal();
        },
      );
      return;
    }
    // Splitter abgeben, falls einer im Gepäck ist
    const carried = STORY_STEPS.find((r) => getFlag(r.done) && !getFlag(r.reported));
    if (carried) {
      setFlag(carried.reported);
      this.clearFog();
      for (const v of VILLAGERS) if (v.after === carried.reported) this.spawnVillager(v, true);
      if (carried.reported === 'elle_splitter') this.addFlowers();
      if (carried.reported === 'elle_space' && this.oldOak) {
        this.oldOak.destroy();
        this.oldOak = undefined;
        this.unblock(2, 3, 2, 3);
      }
      this.buildPlots();
      if (carried.reported === 'elle_space') {
        this.spawnReturningWisp();
        this.drawReviewFog();
      }
      this.say(THANKS[carried.reported], () => this.updateGoal());
      return;
    }
    const open = STORY_STEPS.find((r) => !getFlag(r.done) && (!r.after || getFlag(r.after)));
    const ruinHint = getFlag('ruin_open')
      ? []
      : [{ speaker: 'Meisterin Elle', text: 'Und wenn du Zeit hast: Im Westen steht die Ruine der Alten. Ihre Zeichen hat seit Jahren niemand mehr gelesen.' }];
    if (open) {
      this.say([{ speaker: 'Meisterin Elle', text: open.elleReminder }, ...ruinHint]);
      return;
    }
    this.say([{ speaker: 'Meisterin Elle', text: 'Überall, wo du schon warst, kannst du jederzeit weiter üben.' }, ...ruinHint]);
  }

  private elleMarker(): '!' | '?' | null {
    if (!getFlag('elle_intro')) return '!';
    return STORY_STEPS.some((r) => getFlag(r.done) && !getFlag(r.reported)) ? '?' : null;
  }

  private updateGoal(): void {
    this.setGoal(nextStoryGoal(loadSave().flags));
  }

  private enterMine(): void {
    if (!getFlag('elle_intro')) {
      this.say([{ speaker: 'Meisterin Elle', text: 'Warte! Komm erst zu mir, bevor du losziehst.' }]);
      return;
    }
    this.goTo('Mine', 'village');
  }
}

