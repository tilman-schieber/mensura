import Phaser from 'phaser';

// Quader in Schrägansicht (Kavalierperspektive), optional mit Einheitswürfel-Raster.
// a = Breite (nach rechts), b = Tiefe (schräg nach hinten), c = Höhe (nach oben).

export function drawCuboid(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  a: number,
  b: number,
  c: number,
  unit: number,
  grid = true,
  colors = { front: 0xd8a25a, top: 0xf0c984, side: 0xa8743a, line: 0x3a2408 },
  /** oben offen (Kiste ohne Deckel): Man sieht hinein auf Boden und Innenwände */
  open = false,
): void {
  const d = unit * 0.5; // Tiefe pro Einheit (schräg)
  const fx = x;
  const fy = y; // linke untere Ecke der Vorderseite
  const W = a * unit;
  const H = c * unit;
  const D = b * d;
  const V = (px: number, py: number) => new Phaser.Math.Vector2(px, py);
  // Vorderseite
  g.fillStyle(colors.front, 1).fillRect(fx, fy - H, W, H);
  // Oberseite
  const opening = [V(fx, fy - H), V(fx + D, fy - H - D), V(fx + W + D, fy - H - D), V(fx + W, fy - H)];
  if (open) {
    // Innen: Boden (dunkel), linke Innenwand, hintere Innenwand, jeweils auf die Öffnung beschnitten
    g.fillStyle(darken(colors.side, 0.45), 1).fillPoints(opening, true);
    const left = clip(clip(opening, (p) => fx + D - p.x), (p) => fy - (p.x - fx) - p.y);
    const back = clip(clip(opening, (p) => p.x - (fx + D)), (p) => fy - D - p.y);
    if (left.length > 2) g.fillStyle(darken(colors.side, 0.7), 1).fillPoints(left, true);
    if (back.length > 2) g.fillStyle(darken(colors.front, 0.8), 1).fillPoints(back, true);
    g.lineStyle(1.5, colors.line, 0.7);
    if (back.length > 2) g.strokePoints(back, true);
  } else g.fillStyle(colors.top, 1).fillPoints(opening, true);
  // rechte Seite
  g.fillStyle(colors.side, 1).fillPoints([V(fx + W, fy), V(fx + W, fy - H), V(fx + W + D, fy - H - D), V(fx + W + D, fy - D)], true);
  g.lineStyle(1.5, colors.line, grid ? 0.8 : 1);
  if (grid) {
    for (let i = 0; i <= a; i++) {
      g.lineBetween(fx + i * unit, fy, fx + i * unit, fy - H); // Vorderseite senkrecht
      if (!open) g.lineBetween(fx + i * unit, fy - H, fx + i * unit + D, fy - H - D); // Oberseite in die Tiefe
    }
    for (let k = 0; k <= c; k++) {
      g.lineBetween(fx, fy - k * unit, fx + W, fy - k * unit); // Vorderseite waagerecht
      g.lineBetween(fx + W, fy - k * unit, fx + W + D, fy - k * unit - D); // Seite in die Tiefe
    }
    for (let j = 0; j <= b; j++) {
      if (!open) g.lineBetween(fx + j * d, fy - H - j * d, fx + W + j * d, fy - H - j * d); // Oberseite quer
      g.lineBetween(fx + W + j * d, fy - j * d, fx + W + j * d, fy - H - j * d); // Seite senkrecht
    }
  }
  g.lineStyle(2.5, colors.line, 1);
  g.strokeRect(fx, fy - H, W, H);
  g.strokePoints([V(fx, fy - H), V(fx + D, fy - H - D), V(fx + W + D, fy - H - D), V(fx + W, fy - H)], true);
  g.strokePoints([V(fx + W, fy), V(fx + W + D, fy - D), V(fx + W + D, fy - H - D)], false);
}

/** Farbe abdunkeln (f < 1) */
function darken(c: number, f: number): number {
  const r = Math.round(((c >> 16) & 0xff) * f);
  const g = Math.round(((c >> 8) & 0xff) * f);
  const b = Math.round((c & 0xff) * f);
  return (r << 16) | (g << 8) | b;
}

/** Konvexes Vieleck auf die Halbebene inside(p) ≥ 0 beschneiden (Sutherland–Hodgman) */
function clip(poly: Phaser.Math.Vector2[], inside: (p: Phaser.Math.Vector2) => number): Phaser.Math.Vector2[] {
  const out: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = inside(a);
    const db = inside(b);
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db);
      out.push(new Phaser.Math.Vector2(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t));
    }
  }
  return out;
}

/** Beschriftung der drei Kanten: Breite unten, Höhe links, Tiefe an der schrägen Kante rechts unten */
export function cuboidLabels(x: number, y: number, a: number, b: number, c: number, unit: number, suffix: string): { x: number; y: number; s: string }[] {
  const D = b * unit * 0.5;
  return [
    { x: x + (a * unit) / 2, y: y + 20, s: `${a} ${suffix}` },
    { x: x - 30, y: y - (c * unit) / 2, s: `${c} ${suffix}` },
    { x: x + a * unit + D / 2 + 34, y: y - D / 2 + 4, s: `${b} ${suffix}` },
  ];
}
