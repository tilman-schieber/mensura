import Phaser from 'phaser';
import { FONT, smooth } from '../ui/theme';

// Schriftliches Rechnen wie im Heft: Jede Ziffer, jeder Übertrag und jeder Zwischenschritt
// wird direkt in die Rechnung geschrieben, Kästchen für Kästchen. Nichts muss im Kopf
// behalten werden. Die Eingabe kommt ziffernweise (Tasten 0–9 im Rätsel).

export interface WrittenCallbacks {
  /** Falsche Ziffer: Erklärung für die Eule */
  wrong: (msg: string) => void;
  /** Kurze Anleitung zum aktuellen Kästchen */
  prompt: (msg: string) => void;
  /** Alles ausgefüllt */
  done: () => void;
}

const INK = '#2a1a0c';
const PENCIL = '#a0522d';
const FOCUS = '#c0392b';
const EMPTY = '#8a6a3a';
const PAPER = 0xe9dcbc;

const lsb = (n: number) => String(n).split('').reverse().map(Number);

function label(scene: Phaser.Scene, x: number, y: number, s: string, size: number, color: string): Phaser.GameObjects.Text {
  return smooth(scene.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, resolution: 2 }).setOrigin(0.5));
}

// ---------------------------------------------------------------------------
// Schriftliche Multiplikation

interface MulEntry {
  kind: 'digit' | 'carry';
  /** Zeile: 0 … Anzahl Ziffern von b − 1 sind Teilprodukte, danach die Summe */
  row: number;
  /** Spalte von rechts (0 = Einer) */
  col: number;
  value: number;
  ask: string;
  help: string;
  /** Spalte von a und b, die gerade gerechnet werden (für die Markierung) */
  aCol?: number;
  bCol?: number;
}

/**
 * a · b schriftlich: für jede Ziffer von b (von links) eine Zeile, Ziffer für Ziffer von rechts,
 * Überträge klein notiert; bei mehreren Zeilen danach schriftlich addieren.
 */
export class WrittenMultiply {
  private entries: MulEntry[] = [];
  private idx = 0;
  private written = new Map<string, number>();
  private nRows: number;
  private readonly CW = 40;

  constructor(
    private scene: Phaser.Scene,
    private layer: Phaser.GameObjects.Container,
    private a: number,
    private b: number,
    private cb: WrittenCallbacks,
    /** x der Einerspalte */
    private rx = 560,
    private y0 = 140,
  ) {
    const A = lsb(a);
    const B = lsb(b);
    this.nRows = B.length;
    // Teilprodukte, mit der höchsten Ziffer von b beginnend (wie in der Schule)
    let row = 0;
    for (let p = B.length - 1; p >= 0; p--, row++) {
      const m = B[p];
      const name = B.length > 1 ? `Zeile ${row + 1}: mal ${m}. ` : '';
      let c = 0;
      for (let i = 0; i < A.length; i++) {
        const total = A[i] * m + c;
        const plus = c ? ` + ${c} (Übertrag)` : '';
        this.entries.push({
          kind: 'digit', row, col: i + p, value: total % 10, aCol: i, bCol: p,
          ask: `${name}Rechne ${A[i]} · ${m}${c ? ' + Übertrag' : ''}. Welche Ziffer kommt ins Kästchen?`,
          help: `${A[i]} · ${m}${plus} = ${total}. Ins Kästchen kommt nur die Einerziffer.`,
        });
        c = Math.floor(total / 10);
        if (!c) continue;
        if (i < A.length - 1) {
          this.entries.push({
            kind: 'carry', row, col: i + 1 + p, value: c, aCol: i, bCol: p,
            ask: 'Notier den Übertrag klein über der nächsten Stelle.',
            help: `${A[i]} · ${m}${plus} = ${total}. Die ${c} Zehner merkst du dir als Übertrag.`,
          });
        } else {
          this.entries.push({
            kind: 'digit', row, col: i + 1 + p, value: c, aCol: i, bCol: p,
            ask: `Vorne gibt es nichts mehr zu rechnen. Schreib die ${c} gleich mit hin.`,
            help: `${A[i]} · ${m}${plus} = ${total}. Die ${c} kommt vorne in die Zeile.`,
          });
        }
      }
    }
    // Teilprodukte zusammenzählen
    if (B.length > 1) {
      const sumRow = B.length;
      const partial = (r: number, col: number): number | null => {
        const p = B.length - 1 - r;
        const v = a * B[p];
        const k = col - p;
        return k >= 0 && k < String(v).length ? lsb(v)[k] : null;
      };
      const top = Math.max(...Array.from({ length: B.length }, (_, r) => String(a * B[B.length - 1 - r]).length + (B.length - 1 - r) - 1));
      let c = 0;
      for (let col = 0; col <= top; col++) {
        const ds = Array.from({ length: B.length }, (_, r) => partial(r, col)).filter((d): d is number => d !== null);
        const total = ds.reduce((s, d) => s + d, 0) + c;
        const parts = ds.join(' + ') + (c ? ` + ${c} (Übertrag)` : '');
        this.entries.push({
          kind: 'digit', row: sumRow, col, value: total % 10,
          ask: `Jetzt zusammenzählen, Spalte für Spalte von rechts.${c ? ' Denk an den Übertrag.' : ''}`,
          help: `${parts} = ${total}. Ins Kästchen kommt nur die Einerziffer.`,
        });
        c = Math.floor(total / 10);
        if (!c) continue;
        this.entries.push({
          kind: col < top ? 'carry' : 'digit', row: sumRow, col: col + 1, value: c,
          ask: col < top ? 'Notier den Übertrag klein über der nächsten Spalte.' : `Schreib die ${c} vorne mit hin.`,
          help: `${parts} = ${total}. Die ${c} wandert eine Spalte nach links.`,
        });
      }
    }
    this.draw();
    this.cb.prompt(this.entries[0].ask);
  }

  get finished(): boolean {
    return this.idx >= this.entries.length;
  }

  /** Erster Hinweis zum aktuellen Kästchen */
  get currentHelp(): string {
    return this.entries[Math.min(this.idx, this.entries.length - 1)].help;
  }

  digit(d: number): void {
    if (this.finished) return;
    const e = this.entries[this.idx];
    if (d !== e.value) {
      this.cb.wrong(e.help);
      return;
    }
    this.written.set(`${e.kind}:${e.row}:${e.col}`, d);
    this.idx += 1;
    this.draw();
    if (this.finished) this.cb.done();
    else this.cb.prompt(this.entries[this.idx].ask);
  }

  private rowY(r: number): number {
    // Kopfzeile, dann je Zeile Platz für die kleinen Überträge darüber
    const sumGap = r === this.nRows && this.nRows > 1 ? 14 : 0;
    return this.y0 + 60 + r * 50 + sumGap;
  }

  private x(col: number): number {
    return this.rx - col * this.CW;
  }

  private draw(): void {
    const s = this.scene;
    const L = this.layer;
    L.removeAll(true);
    const A = lsb(this.a);
    const B = lsb(this.b);
    const cur = this.finished ? null : this.entries[this.idx];
    const leftCol = A.length + B.length;
    const left = this.x(leftCol) - this.CW / 2 - 14;
    const right = this.rx + this.CW / 2 + 14;
    const lastRow = this.nRows > 1 ? this.nRows : this.nRows - 1;
    const bottom = this.rowY(lastRow) + 28;

    const g = s.add.graphics();
    L.add(g);
    g.fillStyle(PAPER, 1).fillRoundedRect(left, this.y0 - 28, right - left, bottom - this.y0 + 28, 8);
    // Kästchenpapier
    g.lineStyle(1, 0xc9b88f, 0.6);
    for (let col = 0; col <= leftCol + 1; col++) g.lineBetween(this.x(col) + this.CW / 2, this.y0 - 24, this.x(col) + this.CW / 2, bottom - 4);
    // aktive Spalte
    if (cur) g.fillStyle(0xd9b25f, 0.35).fillRect(this.x(cur.col) - this.CW / 2 + 2, this.y0 + 34, this.CW - 4, bottom - this.y0 - 38);

    // Kopfzeile: a · b
    const yTop = this.y0;
    A.forEach((d, i) => L.add(label(s, this.x(B.length + 1 + i), yTop, String(d), 30, cur?.aCol === i ? FOCUS : INK)));
    L.add(label(s, this.x(B.length), yTop, '·', 30, INK));
    B.forEach((d, p) => L.add(label(s, this.x(p), yTop, String(d), 30, cur?.bCol === p ? FOCUS : INK)));
    g.lineStyle(2, 0x2a1a0c, 1).lineBetween(left + 8, yTop + 26, right - 8, yTop + 26);
    if (this.nRows > 1) {
      const ly = this.rowY(this.nRows) - 34;
      g.lineBetween(left + 8, ly, right - 8, ly);
      L.add(label(s, left + 16, this.rowY(this.nRows - 1), '+', 24, INK));
    }

    // Eingetragenes und das aktive Kästchen
    const show = (kind: 'digit' | 'carry', row: number, col: number, v: number | undefined, active: boolean) => {
      const x = this.x(col);
      const y = kind === 'digit' ? this.rowY(row) : this.rowY(row) - 21;
      if (active) {
        const w = kind === 'digit' ? 30 : 18;
        const h = kind === 'digit' ? 34 : 18;
        const ox = kind === 'digit' ? 0 : -8;
        g.lineStyle(2, 0xc0392b, 1).strokeRoundedRect(x + ox - w / 2, y - h / 2, w, h, 4);
        L.add(label(s, x + ox, y, '?', kind === 'digit' ? 26 : 14, EMPTY));
      } else if (v !== undefined) {
        L.add(label(s, kind === 'digit' ? x : x - 8, y, String(v), kind === 'digit' ? 30 : 15, kind === 'digit' ? INK : PENCIL));
      }
    };
    for (const e of this.entries) {
      const v = this.written.get(`${e.kind}:${e.row}:${e.col}`);
      show(e.kind, e.row, e.col, v, e === cur);
    }
  }
}

// ---------------------------------------------------------------------------
// Schriftliche Division

interface DivStep {
  /** Index der letzten Ziffer des Dividenden, die in diesem Schritt dabei ist */
  end: number;
  part: number;
  q: number;
  prod: number;
  rest: number;
}

interface DivEntry {
  kind: 'q' | 'prod' | 'rest';
  step: number;
  /** Ziffer von rechts innerhalb der Zahl (bei q immer 0) */
  k: number;
  value: number;
  ask: string;
  help: string;
}

/**
 * dividend : divisor schriftlich: Wie oft passt der Teiler hinein? Mal nehmen, darunter
 * schreiben, abziehen, nächste Ziffer herunterholen. Jede Zahl wird ziffernweise
 * eingetragen (Produkt und Rest von rechts nach links).
 */
export class WrittenDivide {
  private steps: DivStep[] = [];
  private entries: DivEntry[] = [];
  private idx = 0;
  private readonly CW = 34;
  private readonly R = 29;
  private ds: number[];

  constructor(
    private scene: Phaser.Scene,
    private layer: Phaser.GameObjects.Container,
    dividend: number,
    private divisor: number,
    private cb: WrittenCallbacks,
    private lx = 290,
    private y0 = 136,
  ) {
    const ds = (this.ds = String(dividend).split('').map(Number));
    const d = divisor;
    let end = 0;
    let part = ds[0];
    while (part < d && end < ds.length - 1) part = part * 10 + ds[++end];
    for (;;) {
      const q = Math.floor(part / d);
      const step = { end, part, q, prod: q * d, rest: part - q * d };
      this.steps.push(step);
      if (end === ds.length - 1) break;
      end += 1;
      part = step.rest * 10 + ds[end];
    }
    this.steps.forEach((st, t) => {
      const fits = `Wie oft passt ${d} in ${st.part}?`;
      this.entries.push({
        kind: 'q', step: t, k: 0, value: st.q,
        ask: t === 0 ? `${fits} Schreib die Zahl hinter das Gleichheitszeichen.` : fits,
        help: '',
      });
      lsb(st.prod).forEach((v, k) => this.entries.push({
        kind: 'prod', step: t, k, value: v,
        ask: `Rechne ${st.q} · ${d} und schreib es unter ${st.part}, von rechts.`,
        help: `${st.q} · ${d} = ${st.prod}. Schreib die Ziffern von rechts nach links.`,
      }));
      lsb(st.rest).forEach((v, k) => this.entries.push({
        kind: 'rest', step: t, k, value: v,
        ask: `Zieh ab: ${st.part} − ${st.prod}, von rechts.`,
        help: `${st.part} − ${st.prod} = ${st.rest}. Schreib die Ziffern von rechts nach links.`,
      }));
    });
    this.draw();
    this.cb.prompt(this.entries[0].ask);
  }

  get finished(): boolean {
    return this.idx >= this.entries.length;
  }

  get currentHelp(): string {
    const e = this.entries[Math.min(this.idx, this.entries.length - 1)];
    if (e.kind !== 'q') return e.help;
    const st = this.steps[e.step];
    return `Probier: ${st.q} · ${this.divisor} = ${st.prod}, und ${(st.q + 1)} · ${this.divisor} = ${(st.q + 1) * this.divisor}.`;
  }

  digit(v: number): void {
    if (this.finished) return;
    const e = this.entries[this.idx];
    if (v !== e.value) {
      if (e.kind === 'q') {
        const st = this.steps[e.step];
        const p = v * this.divisor;
        this.cb.wrong(
          p > st.part
            ? `${v} · ${this.divisor} = ${p}. Das ist mehr als ${st.part}, also passt ${this.divisor} nicht so oft hinein.`
            : `${v} · ${this.divisor} = ${p}. Dann bleiben ${st.part - p} übrig. Da passt ${this.divisor} noch mindestens einmal hinein.`,
        );
      } else this.cb.wrong(e.help);
      return;
    }
    this.idx += 1;
    this.draw();
    if (this.finished) this.cb.done();
    else this.cb.prompt(this.entries[this.idx].ask);
  }

  private x(col: number): number {
    return this.lx + col * this.CW;
  }

  /** Wie viele Ziffern dieser Zahl schon eingetragen sind */
  private filled(kind: DivEntry['kind'], step: number): number {
    let n = 0;
    for (let i = 0; i < this.idx; i++) if (this.entries[i].kind === kind && this.entries[i].step === step) n++;
    return n;
  }

  private draw(): void {
    const s = this.scene;
    const L = this.layer;
    L.removeAll(true);
    const n = this.ds.length;
    const dv = String(this.divisor).split('').map(Number);
    const qCol0 = n + 1 + dv.length + 1;
    const cols = qCol0 + this.steps.length;
    const cur = this.finished ? null : this.entries[this.idx];
    const left = this.x(0) - this.CW / 2 - 26;
    const right = this.x(cols - 1) + this.CW / 2 + 14;
    const bottom = this.y0 + this.steps.length * 2 * this.R + 22;

    const g = s.add.graphics();
    L.add(g);
    g.fillStyle(PAPER, 1).fillRoundedRect(left, this.y0 - 26, right - left, bottom - this.y0 + 26, 8);
    g.lineStyle(1, 0xc9b88f, 0.6);
    for (let c = 0; c <= cols; c++) g.lineBetween(this.x(c) - this.CW / 2, this.y0 - 22, this.x(c) - this.CW / 2, bottom - 4);

    // Kopfzeile: Dividend : Divisor = Ergebnis
    const curStep = cur ? this.steps[cur.step] : null;
    const firstEnd = this.steps[0].end;
    this.ds.forEach((d, i) => {
      // Beim ersten Schritt die Ziffern markieren, die zusammen den ersten Teil bilden
      const hot = cur?.step === 0 && cur.kind === 'q' && i <= firstEnd;
      L.add(label(s, this.x(i), this.y0, String(d), 28, hot ? FOCUS : INK));
    });
    L.add(label(s, this.x(n), this.y0, ':', 28, INK));
    dv.forEach((d, i) => L.add(label(s, this.x(n + 1 + i), this.y0, String(d), 28, cur?.kind === 'q' ? FOCUS : INK)));
    L.add(label(s, this.x(n + 1 + dv.length), this.y0, '=', 28, INK));

    const box = (x: number, y: number) => {
      g.lineStyle(2, 0xc0392b, 1).strokeRoundedRect(x - 14, y - 15, 28, 30, 4);
      L.add(label(s, x, y, '?', 24, EMPTY));
    };

    this.steps.forEach((st, t) => {
      // Ergebnisziffer
      const qx = this.x(qCol0 + t);
      if (this.filled('q', t)) L.add(label(s, qx, this.y0, String(st.q), 28, INK));
      else if (cur?.kind === 'q' && cur.step === t) box(qx, this.y0);

      const yP = this.y0 + (2 * t + 1) * this.R;
      const yR = this.y0 + (2 * t + 2) * this.R;
      const partLen = String(st.part).length;
      const startCol = st.end - partLen + 1;
      const fp = this.filled('prod', t);
      const prodDigits = lsb(st.prod);
      if (fp || (cur?.kind === 'prod' && cur.step === t)) {
        L.add(label(s, this.x(startCol) - this.CW * 0.6, yP, '−', 24, INK));
      }
      prodDigits.forEach((d, k) => {
        const x = this.x(st.end - k);
        if (k < fp) L.add(label(s, x, yP, String(d), 28, INK));
        else if (cur?.kind === 'prod' && cur.step === t && cur.k === k) box(x, yP);
      });
      const fr = this.filled('rest', t);
      if (fp === prodDigits.length) g.lineStyle(2, 0x2a1a0c, 1).lineBetween(this.x(startCol) - this.CW / 2 + 3, yP + 15, this.x(st.end) + this.CW / 2 - 3, yP + 15);
      const restDigits = lsb(st.rest);
      const restDone = fr === restDigits.length;
      const next = this.steps[t + 1];
      restDigits.forEach((d, k) => {
        const x = this.x(st.end - k);
        // eine 0 vor der heruntergeholten Ziffer zählt nicht mehr mit
        const faded = restDone && next && st.rest === 0;
        if (k < fr) L.add(label(s, x, yR, String(d), 28, faded ? '#b8a57a' : INK));
        else if (cur?.kind === 'rest' && cur.step === t && cur.k === k) box(x, yR);
      });
      // Nächste Ziffer herunterholen (passiert von selbst, sobald der Rest dasteht)
      if (restDone && next) {
        const x = this.x(next.end);
        g.lineStyle(1.5, 0x8a6a3a, 0.8).lineBetween(x, this.y0 + 16, x, yR - 16);
        g.fillStyle(0x8a6a3a, 0.8).fillTriangle(x - 4, yR - 20, x + 4, yR - 20, x, yR - 14);
        L.add(label(s, x, yR, String(this.ds[next.end]), 28, curStep === next && cur?.kind === 'q' ? FOCUS : INK));
      }
    });
    // Zeile mit dem Teil, der gerade dran ist, leicht hinterlegen
    if (cur && cur.step > 0) {
      const st = this.steps[cur.step];
      const y = this.y0 + 2 * cur.step * this.R;
      const startCol = st.end - String(st.part).length + 1;
      g.fillStyle(0xd9b25f, 0.35).fillRect(this.x(startCol) - this.CW / 2 + 2, y - 14, this.x(st.end) - this.x(startCol) + this.CW - 4, 28);
    }
  }
}
