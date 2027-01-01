/** Kleine Diagramme als SVG. Farben und Maße passen zum dunklen Hintergrund der Dialoge. */
const NS = 'http://www.w3.org/2000/svg';
export const INK = { text: '#f4f5f7', muted: '#a9b2bf', grid: '#39414d', surface: '#1f242c' } as const;

export function node<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>, text?: string): SVGElementTagNameMap[K] {
  const view = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) view.setAttribute(name, String(value));
  if (text !== undefined) view.textContent = text;
  return view;
}

/** Runde Obergrenze und Schrittweite für etwa drei Linien. */
export function scaleFor(max: number): { top: number; step: number } {
  const raw = Math.max(1, max) / 3;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((n) => n * unit).find((n) => n >= raw && Number.isInteger(n)) ?? Math.ceil(raw));
  return { top: step * Math.max(1, Math.ceil(max / step)), step };
}

export interface Point {
  /** Beschriftung unter der Achse, leer wenn dort kein Platz wäre. */
  tick: string;
  /** Überschrift der Ablesung. */
  title: string;
  /** Werte von unten nach oben. null heißt: nichts aufgezeichnet. */
  values: ReadonlyArray<number | null>;
  /** Zeilen der Ablesung. */
  rows: ReadonlyArray<{ color?: string; value: string; name: string }>;
}
export interface ChartOptions {
  kind: 'bars' | 'line';
  colors: readonly string[];
  points: readonly Point[];
  label: string;
  width: number;
  height: number;
  /** Gestrichelte Ziellinie, ein Wert je Punkt. Ihr Name steht in der Legende, auf den Säulen wäre er nicht lesbar. */
  goal?: readonly number[];
  /** Ohne Ablesung, nur als Vorschau. */
  preview?: boolean;
}

const number = (n: number): string => n.toLocaleString('de-DE', { maximumFractionDigits: 0 });

/** Säule mit runden oberen Ecken, unten gerade. */
function column(x: number, y: number, w: number, h: number, round: boolean): string {
  const r = round ? Math.min(4, w / 2, h) : 0;
  return `M${x} ${y + h}V${y + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${y + h}Z`;
}

export function chart({ kind, colors, points, label, width, height, goal, preview = false }: ChartOptions): HTMLElement {
  const root = document.createElement('div');
  root.className = 'chart';
  const sums = points.map((p) => p.values.reduce<number>((sum, v) => sum + (v ?? 0), 0));
  const { top, step } = scaleFor(Math.max(...sums, ...(goal ?? [])));
  const left = Math.max(...[0, top].map((n) => number(n).length)) * 7 + 9;
  const box = { x: left, y: 10, w: width - left - 6, h: height - 32 };
  const slot = box.w / points.length;
  const at = (value: number): number => box.y + box.h * (1 - value / top);
  const middle = (i: number): number => box.x + slot * (i + 0.5);
  const svg = node('svg', { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': label });
  for (let v = 0; v <= top; v += step) {
    svg.append(node('line', { x1: box.x, x2: box.x + box.w, y1: at(v), y2: at(v), stroke: INK.grid, 'stroke-width': 1 }));
    svg.append(node('text', { x: box.x - 6, y: at(v) + 4, 'text-anchor': 'end', class: 'tick' }, number(v)));
  }
  // Von heute aus rückwärts. Was nicht mehr passt, entfällt.
  let free = Infinity;
  for (let i = points.length - 1; i >= 0; i--) {
    const { tick } = points[i]!;
    const space = tick.length * 6.5;
    const edge = middle(i) - space / 2 < box.x ? 'start' : middle(i) + space / 2 > box.x + box.w ? 'end' : 'middle';
    const end = edge === 'start' ? box.x + space : edge === 'end' ? box.x + box.w : middle(i) + space / 2;
    if (!tick || end > free) continue;
    free = end - space - 8;
    svg.append(node('text', { x: edge === 'start' ? box.x : edge === 'end' ? box.x + box.w : middle(i), y: height - 5, 'text-anchor': edge, class: 'tick' }, tick));
  }

  const marks: SVGElement[][] = points.map(() => []);
  if (kind === 'bars') {
    const wide = Math.min(24, Math.max(2, slot - 2));
    points.forEach(({ values }, i) => {
      let base = 0;
      const last = values.findLastIndex((v) => (v ?? 0) > 0);
      values.forEach((v, k) => {
        if (!v) return;
        const [low, high] = [at(base), at(base + v)];
        base += v;
        // Zwischen zwei Farben bleiben zwei Pixel frei.
        const h = Math.max(1, low - high - (k === last ? 0 : 2));
        const mark = node('path', { d: column(middle(i) - wide / 2, low - h, wide, h, k === last), fill: colors[k]! });
        marks[i]!.push(mark);
        svg.append(mark);
      });
    });
  } else {
    const known = points.flatMap(({ values }, i) => (values[0] === null || values[0] === undefined ? [] : [[middle(i), at(values[0]), i] as const]));
    const path = known.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');
    svg.append(node('path', { d: path, fill: 'none', stroke: colors[0]!, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    // Viele Punkte dicht an dicht wären Rauschen, dann genügt der letzte.
    for (const [x, y, i] of slot < 14 && known.length > 1 ? known.slice(-1) : known) {
      const mark = node('circle', { cx: x, cy: y, r: 4, fill: colors[0]!, stroke: INK.surface, 'stroke-width': 2 });
      marks[i]!.push(mark);
      svg.append(mark);
    }
  }
  if (goal) svg.append(node('path', {
    d: goal.map((value, i) => (i > 0 && value === goal[i - 1] ? '' : `${i ? `H${box.x + slot * i}V` : `M${box.x} `}${at(value)}`)).join('') + `H${box.x + box.w}`, fill: 'none', stroke: '#c6cfda', 'stroke-width': 1.5, 'stroke-dasharray': '6 4',
  }));
  root.append(svg);
  if (!preview) addReadout(root, svg, points, marks, { middle, slot, left: box.x, top: box.y, bottom: box.y + box.h, width, line: kind === 'line' });
  return root;
}

interface Frame { middle: (i: number) => number; slot: number; left: number; top: number; bottom: number; width: number; line: boolean }

/** Ablesen mit Finger, Maus oder Pfeiltasten. */
function addReadout(root: HTMLElement, svg: SVGSVGElement, points: readonly Point[], marks: SVGElement[][], f: Frame): void {
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.hidden = true;
  tip.setAttribute('role', 'status');
  const hair = node('line', { y1: f.top, y2: f.bottom, stroke: INK.muted, 'stroke-width': 1, visibility: 'hidden' });
  svg.prepend(hair);
  root.append(tip);
  let current = -1;
  const show = (index: number): void => {
    const i = Math.min(points.length - 1, Math.max(0, index));
    if (i === current) return;
    marks[current]?.forEach((m) => m.classList.remove('lit'));
    current = i;
    marks[i]!.forEach((m) => m.classList.add('lit'));
    const x = f.middle(i);
    hair.setAttribute('x1', String(x));
    hair.setAttribute('x2', String(x));
    hair.setAttribute('visibility', 'visible');
    const title = document.createElement('span');
    title.textContent = points[i]!.title;
    tip.replaceChildren(title, ...points[i]!.rows.map(({ color, value, name }) => {
      const row = document.createElement('div');
      const key = document.createElement('i');
      const strong = document.createElement('b');
      if (color) key.style.background = color;
      strong.textContent = value;
      row.append(key, strong, ` ${name}`);
      return row;
    }));
    tip.hidden = false;
    const half = tip.offsetWidth / 2;
    // Ist über dem Diagramm kein Platz, steht die Ablesung darin, auf der anderen Seite.
    const scroller = root.closest('dialog');
    const room = svg.getBoundingClientRect().top - (scroller?.getBoundingClientRect().top ?? 0) + 16;
    const inside = room < tip.offsetHeight;
    tip.classList.toggle('inside', inside);
    const wanted = inside ? (x > f.width / 2 ? f.left + half : f.width - half) : x;
    tip.style.left = `${Math.min(f.width - half, Math.max(half, wanted))}px`;
  };
  const hide = (): void => {
    marks[current]?.forEach((m) => m.classList.remove('lit'));
    current = -1;
    tip.hidden = true;
    hair.setAttribute('visibility', 'hidden');
  };
  const point = (event: PointerEvent): void => show(Math.floor((event.clientX - svg.getBoundingClientRect().left - f.left) / f.slot));
  svg.addEventListener('pointerdown', point);
  svg.addEventListener('pointermove', point);
  // Mit dem Finger bleibt die Ablesung stehen, bis man woanders hintippt.
  svg.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') hide(); });
  svg.addEventListener('blur', hide);
  svg.setAttribute('tabindex', '0');
  svg.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (event.key === 'Escape' && current >= 0) {
      event.preventDefault();
      hide();
    } else if (step !== 0) {
      event.preventDefault();
      show(current < 0 ? points.length - 1 : current + step);
    }
  });
}
