import { BLOCKS } from '../../game/city';

/** Kreuzungen liegen auf einem Gitter, die Mitte einer Kreuzung ist das Feld 3 * i. */
type Node = readonly [i: number, j: number];
const centre = (i: number): number => i * 3 + 0.5;

export interface Mover {
  kind: 'car' | 'person';
  from: Node;
  to: Node;
  /** Fortschritt von Kreuzung zu Kreuzung, 0 bis 1. */
  k: number;
  speed: number;
  seed: number;
  /** Gezeichnete Position. Sie folgt weich, damit Kurven rund werden. */
  x: number;
  y: number;
}

/** Abstand zur Straßenmitte: Autos fahren rechts, Fußgänger gehen auf dem Gehweg. */
const LANE = { car: 0.2, person: 0.44 };
const MIN_GAP = 0.3;

/** Autos und Fußgänger auf den Straßen der erschlossenen Blöcke. */
export class Traffic {
  movers: Mover[] = [];
  private roads = new Map<string, Node[]>();
  private key = '';

  constructor(private readonly random: () => number = Math.random) {}

  /** Passt Straßennetz und Anzahl an die Stadt an. */
  update(blocks: readonly number[], cars: number, people: number): void {
    const key = blocks.join();
    if (key !== this.key) {
      this.key = key;
      this.roads = new Map();
      const connect = (a: Node, b: Node) => {
        for (const [p, q] of [[a, b], [b, a]] as const) {
          const list = this.roads.get(p.join()) ?? [];
          if (!list.some((n) => n[0] === q[0] && n[1] === q[1])) list.push(q);
          this.roads.set(p.join(), list);
        }
      };
      for (const block of blocks) {
        const [i, j] = [block % BLOCKS, Math.floor(block / BLOCKS)];
        connect([i, j], [i + 1, j]);
        connect([i, j + 1], [i + 1, j + 1]);
        connect([i, j], [i, j + 1]);
        connect([i + 1, j], [i + 1, j + 1]);
      }
      this.movers = this.movers.filter((m) => this.roads.get(m.from.join())?.some((n) => n[0] === m.to[0] && n[1] === m.to[1]));
    }
    for (const [kind, wanted] of [['car', cars], ['person', people]] as const) {
      const now = this.movers.filter((m) => m.kind === kind);
      for (let i = now.length; i < wanted; i++) this.spawn(kind);
      if (now.length > wanted) this.movers = this.movers.filter((m) => m.kind !== kind || now.indexOf(m) < wanted);
    }
  }

  /** Alle Straßenstücke, jedes einmal. */
  get segments(): Array<readonly [Node, Node]> {
    return [...this.roads].flatMap(([from, list]) => {
      const a = from.split(',').map(Number) as unknown as Node;
      return list.filter((b) => b[0] > a[0] || b[1] > a[1]).map((b) => [a, b] as const);
    });
  }

  private spawn(kind: Mover['kind']): void {
    const nodes = [...this.roads.keys()];
    if (nodes.length === 0) return;
    const from = nodes[Math.floor(this.random() * nodes.length)]!.split(',').map(Number) as unknown as Node;
    const exits = this.roads.get(from.join())!;
    const mover: Mover = {
      kind, from, to: exits[Math.floor(this.random() * exits.length)]!, k: this.random(), seed: Math.floor(this.random() * 1000),
      speed: kind === 'car' ? 1 + this.random() * 0.5 : 0.18 + this.random() * 0.14, x: 0, y: 0,
    };
    [mover.x, mover.y] = this.target(mover);
    this.movers.push(mover);
  }

  private target(m: Mover): [number, number] {
    const [dx, dy] = [m.to[0] - m.from[0], m.to[1] - m.from[1]];
    const lane = LANE[m.kind];
    return [centre(m.from[0]) + dx * m.k * 3 - dy * lane, centre(m.from[1]) + dy * m.k * 3 + dx * lane];
  }

  step(dt: number): void {
    for (const m of this.movers) {
      const ahead = m.kind === 'car' && this.movers.some((o) =>
        o !== m && o.kind === 'car' && o.to[0] === m.to[0] && o.to[1] === m.to[1] && o.from[0] === m.from[0] && o.from[1] === m.from[1]
        && (o.k > m.k || (o.k === m.k && o.seed > m.seed)) && (o.k - m.k) * 3 < MIN_GAP * 2);
      if (!ahead) m.k += (m.speed * dt) / 3;
      while (m.k >= 1) {
        m.k -= 1;
        const exits = this.roads.get(m.to.join())!;
        // Wenden nur, wenn es nicht anders geht.
        const onward = exits.filter((n) => n[0] !== m.from[0] || n[1] !== m.from[1]);
        const choices = onward.length > 0 ? onward : exits;
        const next = choices[Math.floor(this.random() * choices.length)]!;
        m.from = m.to;
        m.to = next;
      }
      const [x, y] = this.target(m);
      const follow = 1 - Math.exp(-dt / (m.kind === 'car' ? 0.12 : 0.5));
      m.x += (x - m.x) * follow;
      m.y += (y - m.y) * follow;
    }
  }
}
