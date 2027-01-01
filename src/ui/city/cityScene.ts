import { CITY_SIZE, blockCell, blockOf, lotAt, lotCell } from '../../game/city';
import type { CitySnapshot } from '../../game/city';
import type { MachineId } from '../../game/state';
import { MATERIAL_COLOR } from '../scene/canvas';
import type { Ctx } from '../scene/canvas';
import { buildingHeight, drawBuilding } from './buildings';
import { person, tree } from './kit';
import { drawSky } from './sky';
import { drawDamage, drawWrench } from './damage';
import { AREAS, MAX_PADS, cart, drawAirport, drawFields, drawPads, drawPlane, drawQuay, drawRails, drawRocket, drawSite, fleetItems, fleetOf, harvestedBy } from './fleet';
import type { Drive, Item } from './fleet';
import { Iso, hash } from './iso';
import type { Point } from './iso';
import { Traffic } from './traffic';

/** Kartenausschnitt: Mitte in Feldern und Größe eines Feldes in Pixeln. */
export interface Camera { x: number; y: number; scale: number }

const ISLAND = { from: -7.2, to: CITY_SIZE + 7.2, round: 6 } as const;
const PAINT = ['#e0574b', '#5aa2f5', '#ffb224', '#f4f5f7', '#6ad08f', '#a78bf0', '#3a4552'] as const;
const SPARKS = ['#ffb224', '#6ff0c2', '#5aa2f5', '#ff7a8a', '#f4f5f7'] as const;
const GROW_S = 0.9;
/** So dunkel wirkt die Stadt bei Stromausfall mindestens, auch am Tag. */
const BLACKOUT = 0.5;

/** Bewohner mit einem offenen Auftrag. slot ist der Platz in der Auftragsliste. */
export interface Caller { slot: number; exercise: MachineId }

/** 0 am Tag, 1 in der Nacht, mit Dämmerung. hour darf Bruchteile haben. */
export const nightAt = (hour: number): number =>
  hour < 5 || hour >= 21 ? 1 : hour < 7 ? (7 - hour) / 2 : hour < 18 ? 0 : (hour - 18) / 3;

/** Die Stadt auf ihrer Insel, mit allem, was sich darin bewegt. */
export class CityScene {
  private readonly traffic = new Traffic();
  /** Selbst gefahrenes Fahrzeug, null beim bloßen Zuschauen. */
  drive: Drive | null = null;
  private g: Iso | null = null;
  private city: CitySnapshot | null = null;
  private fleet = fleetOf(0);
  private festive = false;
  /** Bäume und Gebäude ändern sich nur beim Bauen. */
  private still: Array<Item & { x: number; y: number }> = [];
  private readonly growing = new Map<number, number>();
  private time = 0;
  private callers: Caller[] = [];
  /** Zuletzt gezeichnete Sprechblasen, zum Antippen. */
  private bubbles: Array<{ slot: number; x: number; y: number; r: number }> = [];
  /** Marken über beschädigten Gebäuden, ebenfalls zum Antippen. */
  private wrenches: Array<{ lot: number; x: number; y: number; r: number }> = [];
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** festive: Heute ist das Tagesziel geschafft, dann gibt es Feuerwerk und Raketenstarts. */
  update(city: CitySnapshot, festive: boolean, callers: Caller[]): void {
    this.festive = festive;
    this.callers = callers;
    const same = this.city && JSON.stringify(this.city) === JSON.stringify(city);
    this.city = city;
    if (same) return;
    this.fleet = fleetOf(city.projectsDone);
    this.traffic.update(city.blocks, Math.min(26, 3 + Math.floor(Math.sqrt(city.residents) / 3)), Math.min(44, Math.ceil(city.residents / 9)));
    this.still = this.stillItems(city);
  }

  /** Lässt ein eben gebautes Haus aus dem Boden wachsen. */
  grow(lot: number): void {
    if (!this.calm) this.growing.set(lot, 0);
  }

  private stillItems(city: CitySnapshot): typeof this.still {
    const items: typeof this.still = [];
    const open = new Set(city.blocks);
    const plant = (x: number, y: number, size: number, seed: number) =>
      items.push({ x, y, depth: x + y, draw: (g) => tree(g, x, y, size, seed) });
    for (let block = 0; block < 25; block++) {
      if (open.has(block)) continue;
      const corner = blockCell(block);
      for (let i = 0; i < 7; i++) {
        const seed = block * 20 + i;
        plant(corner.x + 1.3 + hash(seed) * 1.5, corner.y + 1.3 + hash(seed + 500) * 1.5, 0.6 + hash(seed + 900) * 0.4, seed);
      }
    }
    const busy = (Object.keys(AREAS) as Array<keyof typeof AREAS>).filter((id) => this.fleet[id] > 0).map((id) => AREAS[id]);
    const inside = (x: number, y: number, [x0, y0, x1, y1]: readonly [number, number, number, number]) => x > x0 - 0.3 && x < x1 + 0.3 && y > y0 - 0.3 && y < y1 + 0.3;
    for (let i = 0; i < 170; i++) {
      const [x, y] = [-6.4 + hash(i + 2000) * (CITY_SIZE + 12.8), -6.4 + hash(i + 3000) * (CITY_SIZE + 12.8)];
      if (inside(x, y, AREAS.locomotive) || busy.some((area) => inside(x, y, area)) || !onIsland(x, y)) continue;
      plant(x, y, 0.6 + hash(i) * 0.45, i + 4000);
    }
    for (const [key, lot] of Object.entries(city.lots)) {
      const index = Number(key);
      if (!open.has(blockOf(index))) continue;
      const { x, y } = lotCell(index);
      const damage = city.damages.find((d) => d.lot === index);
      items.push({
        x: x + 0.5, y: y + 0.5, depth: x + y + 1,
        draw: (g, t) => {
          const age = this.growing.get(index);
          const k = age === undefined ? 1 : age / GROW_S;
          // Kurz über das Ziel hinaus wachsen, das wirkt lebendig.
          g.rise = k >= 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
          drawBuilding(g, lot.type, lot.level, x, y, index * 13 + 5, t);
          g.rise = 1;
          if (damage) drawDamage(g, damage, x, y, buildingHeight(lot.type, lot.level), t);
        },
      });
    }
    return items;
  }

  /** Ausschnitt, der alle erschlossenen Blöcke zeigt. */
  fit(w: number, h: number): Camera {
    const cells = (this.city?.blocks ?? [0]).map(blockCell);
    // Auf dem Bildschirm zählt x - y nach rechts und x + y nach unten. Ein Block mit Straßen ist 4 Felder lang.
    const across = cells.map((c) => c.x - c.y);
    const down = cells.map((c) => c.x + c.y);
    const [left, right] = [Math.min(...across) - 4, Math.max(...across) + 4];
    const [top, bottom] = [Math.min(...down), Math.max(...down) + 8];
    const [a, d] = [(left + right) / 2, (top + bottom) / 2];
    return { x: (d + a) / 2, y: (d - a) / 2, scale: Math.min(w / (right - left + 0.5), h / ((bottom - top) / 2 + 2)) };
  }

  private place(ctx: Ctx, w: number, h: number, camera: Camera): Iso {
    const g = (this.g ??= new Iso(ctx));
    g.ctx = ctx;
    g.scale = camera.scale;
    g.ox = w / 2 - (camera.x - camera.y) * camera.scale;
    g.oy = h / 2 - ((camera.x + camera.y) / 2) * camera.scale;
    return g;
  }

  /** Kartenpunkt unter einer Bildschirmposition. */
  groundAt(px: number, py: number): Point {
    return this.g?.ground(px, py) ?? [0, 0];
  }

  /** Getroffenes Grundstück, auch über die Schadensmarke. Hohe Häuser verdecken, was hinter ihnen liegt. */
  lotUnder(px: number, py: number): number | null {
    const city = this.city;
    if (!city) return null;
    const wrench = this.wrenches.find((b) => Math.hypot(px - b.x, py - b.y) < Math.max(18, b.r * 1.2));
    if (wrench) return wrench.lot;
    const [x, y] = this.groundAt(px, py);
    for (let k = 4; k >= 0; k -= 0.25) {
      const lot = lotAt(x + k, y + k);
      if (lot === null || !city.blocks.includes(blockOf(lot))) continue;
      const building = city.lots[lot];
      if (k === 0 || (building && buildingHeight(building.type, building.level) >= k)) return lot;
    }
    return null;
  }

  /** Auftrag, dessen Sprechblase hier liegt. */
  callerUnder(px: number, py: number): number | null {
    return this.bubbles.find((b) => Math.hypot(px - b.x, py - b.y) < Math.max(18, b.r * 1.2))?.slot ?? null;
  }

  draw(ctx: Ctx, w: number, h: number, dt: number, camera: Camera, hour: number, selected: number | null = null, marks = false): void {
    const { city } = this;
    if (!city) return;
    const step = this.calm ? 0 : dt;
    this.time += step;
    this.traffic.step(step);
    for (const [lot, age] of this.growing) {
      if (age + dt >= GROW_S) this.growing.delete(lot);
      else this.growing.set(lot, age + dt);
    }
    const t = this.time + 40;
    const g = this.place(ctx, w, h, camera);
    g.power = city.power.on;
    g.setNight(Math.max(Math.round(nightAt(hour) * 20) / 20, g.power ? 0 : BLACKOUT));

    this.drawSea(g, w, h, t);
    this.drawIsland(g);
    const { fleet } = this;
    if (fleet.plane > 0) drawAirport(g);
    if (fleet.rocket > 0) drawPads(g);
    if (fleet.tractor > 0) drawFields(g, harvestedBy(this.drive));
    if (fleet.crane > 0) drawSite(g);
    if (fleet.ship > 0) drawQuay(g);
    if (fleet.locomotive > 0) drawRails(g);
    this.drawStreets(g, city);
    if (marks) this.drawFreeLots(g, city, t);
    if (selected !== null) this.drawSelection(g, selected, t);

    const visible = (x: number, y: number) => {
      const [sx, sy] = [g.sx(x, y), g.sy(x, y)];
      return sx > -g.scale * 2 && sx < w + g.scale * 2 && sy > -g.scale && sy < h + g.scale * 5;
    };
    const items: Item[] = this.still.filter((i) => visible(i.x, i.y));
    // Die ersten Autos auf der Straße sind Feuerwehr und Busse.
    const trucks = Math.min(fleet.fireTruck, 2);
    const buses = Math.min(fleet.bus, 3);
    let cars = 0;
    for (const m of this.traffic.movers) {
      const order = m.kind === 'car' ? cars++ : Infinity;
      if (!visible(m.x, m.y)) continue;
      const dx = m.to[0] - m.from[0];
      const color = PAINT[m.seed % PAINT.length]!;
      items.push({
        depth: m.x + m.y,
        draw: () => {
          if (m.kind === 'person') return person(g, m.x, m.y, color, Math.abs(Math.sin(t * 7 + m.seed)) * 0.015);
          if (order < trucks) {
            cart(g, m.x, m.y, dx, 0.56, 0.24, 0.05, 0.27, '#e0463a', '#f4f5f7');
            cart(g, m.x, m.y, dx, 0.5, 0.07, 0.28, 0.32, '#c9d2d9');
            g.lamp(m.x, m.y, 0.37, 0.06, Math.sin(t * 9 + m.seed) > 0 ? '#5ab4ff' : '#2f5f8f');
          } else if (order < trucks + buses) {
            cart(g, m.x, m.y, dx, 0.58, 0.24, 0.05, 0.2, '#2f9f8f');
            cart(g, m.x, m.y, dx, 0.57, 0.23, 0.2, 0.28, g.lightsOn ? '#f0cf7a' : '#bfeaf5');
            cart(g, m.x, m.y, dx, 0.58, 0.24, 0.28, 0.36, '#2f9f8f');
            cart(g, m.x, m.y, dx, 0.57, 0.23, 0.36, 0.43, g.lightsOn ? '#f0cf7a' : '#bfeaf5');
            cart(g, m.x, m.y, dx, 0.58, 0.24, 0.43, 0.46, '#2f9f8f', '#f4f5f7');
          } else {
            cart(g, m.x, m.y, dx, 0.44, 0.22, 0.04, 0.16, color);
            cart(g, m.x, m.y, dx, 0.24, 0.19, 0.16, 0.25, '#5d7f9c', color);
          }
          if (g.dark) {
            const [fx, fy] = [dx * 0.25, (m.to[1] - m.from[1]) * 0.25];
            g.lamp(m.x + fx, m.y + fy, 0.1, 0.05, '#fff3b8');
            g.lamp(m.x - fx, m.y - fy, 0.1, 0.035, '#ff5a4a');
          }
        },
      });
    }
    items.push(...fleetItems(fleet, t, this.drive));
    items.sort((a, b) => a.depth - b.depth);
    for (const item of items) item.draw(g, t);

    for (let n = 0; n < Math.min(fleet.rocket, MAX_PADS); n++) drawRocket(g, t, n, this.festive && !this.calm, n === 0 && this.drive?.id === 'rocket' ? this.drive.lift : null);
    const planes = Math.min(fleet.plane, 3);
    for (let n = 0; n < planes; n++) drawPlane(g, t, n, planes);
    drawSky(g, fleet, t);
    // Beim Bauen stören die Sprechblasen nur.
    if (selected === null) {
      this.drawWrenches(g, city, t);
      this.drawCallers(g, city, t);
    } else this.bubbles = this.wrenches = [];
    if (this.festive && !this.calm) this.drawFireworks(ctx, w, h, t);
  }

  /** Zeichnet die selbst gestartete Rakete noch einmal über allem, zum Beispiel im Weltraum. */
  drawDriven(t: number): void {
    if (this.g && this.drive?.id === 'rocket') drawRocket(this.g, t, 0, false, this.drive.lift);
  }

  private drawSea(g: Iso, w: number, h: number, t: number): void {
    const { ctx } = g;
    ctx.fillStyle = g.tone('#3f93c4');
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = g.tone('#6fb8de');
    ctx.lineWidth = Math.max(1, g.scale * 0.06);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const [x, y] = [-16 + hash(i) * (CITY_SIZE + 32), -16 + hash(i + 70) * (CITY_SIZE + 32)];
      const sx = g.sx(x, y) + Math.sin(t * 0.6 + i) * g.scale * 0.3;
      const sy = g.sy(x, y);
      if (sx < -20 || sx > w + 20 || sy < 0 || sy > h) continue;
      const half = g.scale * (0.25 + hash(i + 5) * 0.3);
      ctx.moveTo(sx - half, sy);
      ctx.quadraticCurveTo(sx, sy - g.scale * 0.12, sx + half, sy);
    }
    ctx.stroke();
  }

  private drawIsland(g: Iso): void {
    for (const [grow, drop, color, light] of [[0.9, -0.45, '#8fd0e0', 1], [0.35, -0.35, '#c9a870', 0.8], [0.35, -0.12, '#ecd9a4', 1], [-0.35, 0, '#86c564', 1]] as const)
      g.face(outline(grow).map(([x, y]) => [x, y, drop] as const), color, light);
  }

  private drawStreets(g: Iso, city: CitySnapshot): void {
    const corners = city.blocks.map(blockCell);
    for (const { x, y } of corners) g.flat(x, y, x + 4, y + 4, '#59626d');
    for (const { x, y } of corners) {
      g.flat(x + 0.84, y + 0.84, x + 3.16, y + 3.16, '#cfd3d6');
      g.flat(x + 1, y + 1, x + 3, y + 3, '#a9c98a');
    }
    const { ctx } = g;
    ctx.setLineDash([g.scale * 0.28, g.scale * 0.28]);
    for (const [a, b] of this.traffic.segments) {
      const [x0, y0, x1, y1] = [a[0] * 3 + 0.5, a[1] * 3 + 0.5, b[0] * 3 + 0.5, b[1] * 3 + 0.5];
      const [dx, dy] = [Math.sign(x1 - x0) * 0.6, Math.sign(y1 - y0) * 0.6];
      g.stroke([[x0 + dx, y0 + dy], [x1 - dx, y1 - dy]], 0.05, g.tone('#f0e6c8'));
    }
    ctx.setLineDash([]);
  }

  private drawFreeLots(g: Iso, city: CitySnapshot, t: number): void {
    const glow = 0.55 + Math.sin(t * 3) * 0.25;
    for (const block of city.blocks) {
      for (let lot = block * 4; lot < block * 4 + 4; lot++) {
        if (city.lots[lot]) continue;
        const { x, y } = lotCell(lot);
        g.ctx.globalAlpha = glow;
        g.stroke([[x + 0.1, y + 0.1], [x + 0.9, y + 0.1], [x + 0.9, y + 0.9], [x + 0.1, y + 0.9], [x + 0.1, y + 0.1]], 0.05, '#ffffff');
        // Quer zu den Feldern, damit es auf dem Bildschirm ein aufrechtes Plus ist.
        g.stroke([[x + 0.39, y + 0.61], [x + 0.61, y + 0.39]], 0.07, '#ffffff');
        g.stroke([[x + 0.3, y + 0.3], [x + 0.7, y + 0.7]], 0.07, '#ffffff');
      }
    }
    g.ctx.globalAlpha = 1;
  }

  private drawSelection(g: Iso, lot: number, t: number): void {
    const { x, y } = lotCell(lot);
    const o = 0.02 + Math.sin(t * 5) * 0.03;
    g.stroke([[x - o, y - o], [x + 1 + o, y - o], [x + 1 + o, y + 1 + o], [x - o, y + 1 + o], [x - o, y - o]], 0.13, '#ffb224');
  }

  /** Wer einen Auftrag hat, steht winkend am Gehweg und ruft nach dir. */
  private drawCallers(g: Iso, city: CitySnapshot, t: number): void {
    const { ctx } = g;
    this.bubbles = this.callers.map(({ slot, exercise }) => {
      const corner = blockCell(city.blocks[slot + 1]!);
      const [x, y] = [corner.x + 3.08, corner.y + 3.08];
      person(g, x, y, MATERIAL_COLOR[exercise]);
      g.stroke([[x, y, 0.14], [x + 0.08, y - 0.08, 0.24 + Math.sin(t * 7 + slot) * 0.03]], 0.03, g.tone('#f0c49a'));
      const r = Math.min(16, Math.max(9, g.scale * 0.36));
      const [sx, sy] = [g.sx(x, y), g.sy(x, y, 0.3) - r * 1.5 - Math.abs(Math.sin(t * 2.5 + slot)) * r * 0.25];
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.moveTo(sx - r * 0.35, sy + r * 0.85);
      ctx.lineTo(sx, sy + r * 1.45);
      ctx.lineTo(sx + r * 0.35, sy + r * 0.85);
      ctx.fill();
      ctx.fillStyle = '#d9503f';
      ctx.beginPath();
      ctx.roundRect(sx - r * 0.13, sy - r * 0.6, r * 0.26, r * 0.72, r * 0.1);
      ctx.arc(sx, sy + r * 0.42, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      return { slot, x: sx, y: sy, r };
    });
  }

  private drawWrenches(g: Iso, city: CitySnapshot, t: number): void {
    this.wrenches = city.damages.map(({ lot }) => {
      const { x, y } = lotCell(lot);
      const { type, level } = city.lots[lot]!;
      const r = Math.min(16, Math.max(9, g.scale * 0.36));
      const [sx, sy] = [g.sx(x + 0.5, y + 0.5), g.sy(x + 0.5, y + 0.5, buildingHeight(type, level)) - r * 1.6 - Math.abs(Math.sin(t * 2 + lot)) * r * 0.25];
      drawWrench(g.ctx, sx, sy, r);
      return { lot, x: sx, y: sy, r };
    });
  }

  private drawFireworks(ctx: Ctx, w: number, h: number, t: number): void {
    for (let i = 0; i < 3; i++) {
      const s = (t + i * 1.1) / 3.3;
      const [round, k] = [Math.floor(s) * 3 + i, s % 1];
      const [x, y] = [w * (0.15 + hash(round) * 0.7), h * (0.06 + hash(round + 40) * 0.2)];
      const color = SPARKS[round % SPARKS.length]!;
      const size = Math.min(w, h) * (0.1 + hash(round + 80) * 0.08);
      ctx.fillStyle = color;
      if (k < 0.3) {
        ctx.fillRect(x - 1, h * 0.5 + (y - h * 0.5) * (k / 0.3), 2.5, 7);
        continue;
      }
      const p = (k - 0.3) / 0.7;
      const reach = size * (1 - (1 - p) ** 3);
      ctx.globalAlpha = 1 - p * p;
      for (let n = 0; n < 22; n++) {
        const a = (n * Math.PI * 2) / 11;
        const far = reach * (n < 11 ? 1 : 0.55);
        ctx.beginPath();
        ctx.arc(x + Math.cos(a + (n < 11 ? 0 : 0.3)) * far, y + Math.sin(a + (n < 11 ? 0 : 0.3)) * far + p * p * size * 0.4, 2.2 * (1 - p * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
}

/** Abgerundeter Umriss der Insel. */
function outline(grow: number): Point[] {
  const [a, b, r] = [ISLAND.from - grow, ISLAND.to + grow, ISLAND.round];
  const points: Point[] = [];
  for (const [cx, cy, start] of [[b - r, a + r, -0.5], [b - r, b - r, 0], [a + r, b - r, 0.5], [a + r, a + r, 1]] as const)
    for (let i = 0; i <= 6; i++) {
      const angle = Math.PI * (start + i / 12);
      points.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
    }
  return points;
}
/** Liegt der Punkt auf dem Gras, mit etwas Abstand zum Strand? */
function onIsland(x: number, y: number): boolean {
  const half = (ISLAND.to - ISLAND.from) / 2 - 0.9;
  const middle = (ISLAND.to + ISLAND.from) / 2;
  const [dx, dy] = [Math.abs(x - middle), Math.abs(y - middle)];
  const r = ISLAND.round;
  return dx < half && dy < half && Math.hypot(Math.max(0, dx - half + r), Math.max(0, dy - half + r)) < r;
}
