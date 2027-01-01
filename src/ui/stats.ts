import { CONFIG } from '../config';
import { DEEP_EXTRA } from '../game/points';
import { EXERCISE_IDS } from '../counter/types';
import type { ExerciseId } from '../counter/types';
import { STATS_RANGES, statsBuckets } from '../game/stats';
import type { Bucket, StatsRange } from '../game/stats';
import { machineOf } from '../game/state';
import type { GameState, MachineId } from '../game/state';
import { chart } from './charts';
import type { Point } from './charts';
import { formatNumber } from './format';
import { amountText, exerciseName } from './texts';

/** Auf Unterscheidbarkeit geprüft, auch bei Farbfehlsichtigkeit. Die Reihenfolge gehört zur Prüfung. */
const ORDER: readonly MachineId[] = ['squat', 'jumpingJack', 'plank', 'pushup'];
const COLORS: Record<MachineId, string> = { squat: '#4a90e8', jumpingJack: '#e0622c', plank: '#1fa87a', pushup: '#cf8f00' };
const CITY_COLOR = COLORS.squat;
const RANGE_TEXT: Record<StatsRange, { name: string; per: string; before: string }> = {
  weeks: { name: '4 Wochen', per: 'pro Tag', before: 'zu den 4 Wochen davor' },
  halfYear: { name: '6 Monate', per: 'pro Woche', before: '' },
  all: { name: 'Gesamt', per: 'pro Monat', before: '' },
};

const date = (day: string, options: Intl.DateTimeFormatOptions): string => new Date(`${day}T12:00:00`).toLocaleDateString('de-DE', options);
function titleOf({ from, to }: Bucket, range: StatsRange): string {
  if (range === 'all') return date(from, { month: 'long', year: 'numeric' });
  if (range === 'weeks') return date(from, { weekday: 'short', day: 'numeric', month: 'long' });
  return `${date(from, { day: 'numeric', month: 'short' })} bis ${date(to, { day: 'numeric', month: 'short' })}`;
}
/** Höchstens count Beschriftungen, von heute aus rückwärts. */
function tickOf(buckets: readonly Bucket[], i: number, range: StatsRange, count: number): string {
  // Nur zwei Beschriftungen: weit auseinander, sonst stoßen sie in den kleinen Diagrammen zusammen.
  const every = count === 2 ? Math.max(1, Math.round(buckets.length * 0.75)) : range === 'weeks' ? Math.ceil(28 / count / 7) * 7 : Math.ceil(buckets.length / count);
  if ((buckets.length - 1 - i) % every !== 0) return '';
  return date(buckets[i]!.from, range === 'all' ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' });
}

const points = (b: Bucket, machine: MachineId): number =>
  EXERCISE_IDS.filter((id) => machineOf(id) === machine).reduce((sum, id) => sum + b.counts[id] * CONFIG.game.exercises[id].points, machine === 'squat' ? b.deep * DEEP_EXTRA : 0);
const text = (n: number): string => n.toLocaleString('de-DE', { maximumFractionDigits: 0 });

function trainingPoints(buckets: readonly Bucket[], range: StatsRange, ticks: number): Point[] {
  return buckets.map((b, i) => ({
    tick: tickOf(buckets, i, range, ticks), title: titleOf(b, range), values: ORDER.map((id) => points(b, id)),
    rows: b.points === 0 ? [{ value: 'Ruhe', name: '' }] : [
      { value: text(b.points), name: 'Punkte' },
      ...EXERCISE_IDS.filter((id) => b.counts[id] > 0).map((id) => ({
        color: COLORS[machineOf(id)], value: text(b.counts[id]),
        name: amountText(id, b.counts[id]).replace(/^\d+ /, '') + (id === 'squat' && b.deep > 0 ? `, ${text(b.deep)} tief` : ''),
      })),
    ],
  }));
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', content = ''): HTMLElementTagNameMap[K] => {
  const view = document.createElement(tag);
  view.className = className;
  view.textContent = content;
  return view;
};
const nameOf = (id: ExerciseId): string => (id === 'plank' ? 'Plank' : id === 'kneePushup' ? 'Knie-Liegestütze' : exerciseName(id));

/** Vorschau für die Startseite. */
export function previewChart(s: GameState, now: number, width: number): HTMLElement {
  const buckets = statsBuckets(s, 'weeks', now);
  return chart({
    kind: 'bars', colors: ORDER.map((id) => COLORS[id]), points: trainingPoints(buckets, 'weeks', 4), width, height: 120, goal: buckets.map((b) => b.goal), preview: true,
    label: `Trainingspunkte der letzten 4 Wochen: ${text(buckets.reduce((n, b) => n + b.points, 0))}`,
  });
}

function tiles(s: GameState, buckets: readonly Bucket[], range: StatsRange, now: number): HTMLElement {
  const sum = (list: readonly Bucket[], key: 'points' | 'trained' | 'goals'): number => list.reduce((n, b) => n + b[key], 0);
  const root = make('div', 'tiles');
  for (const [key, name] of [['trained', 'Trainingstage'], ['points', 'Punkte'], ['goals', 'Tagesziele']] as const) {
    const tile = make('div');
    tile.append(make('span', '', name), make('b', '', formatNumber(sum(buckets, key))));
    root.append(tile);
  }
  if (range === 'weeks') {
    const before = sum(statsBuckets(s, range, now - 28 * 86_400_000), 'points');
    const change = before > 0 ? Math.round((sum(buckets, 'points') / before - 1) * 100) : null;
    if (change !== null) root.append(make('p', '', `${change > 0 ? '+' : change < 0 ? '−' : '±'}${Math.abs(change)} % Punkte im Vergleich ${RANGE_TEXT.weeks.before}`));
  }
  return root;
}

function legend(goal: number | null): HTMLElement {
  const root = make('ul', 'legend');
  for (const id of ORDER) {
    const item = make('li');
    const key = make('i');
    key.style.background = COLORS[id];
    item.append(key, nameOf(id));
    root.append(item);
  }
  if (goal !== null) {
    const item = make('li');
    item.append(make('i', 'dashed'), `Tagesziel, jetzt ${goal}`);
    root.append(item);
  }
  return root;
}

function table(buckets: readonly Bucket[], range: StatsRange): HTMLElement {
  const root = make('details');
  root.append(make('summary', '', 'Als Tabelle'));
  const scroll = make('div', 'scroll');
  const view = make('table');
  const used = EXERCISE_IDS.filter((id) => buckets.some((b) => b.counts[id] > 0));
  const deep = buckets.some((b) => b.deep > 0);
  const head = make('tr');
  for (const name of ['Zeitraum', 'Punkte', ...used.flatMap((id) => [exerciseName(id), ...(id === 'squat' && deep ? ['davon tief'] : []), 'am Stück']), 'Bewohner']) head.append(make('th', '', name));
  view.append(head);
  for (const b of [...buckets].reverse()) {
    if (b.points === 0) continue;
    const row = make('tr');
    const best = (id: ExerciseId): string => (b.best[id] > 0 ? text(b.best[id]) : '–');
    for (const cell of [titleOf(b, range), text(b.points), ...used.flatMap((id) => [text(b.counts[id]), ...(id === 'squat' && deep ? [text(b.deep)] : []), best(id)]), b.residents === null ? '–' : text(b.residents)]) row.append(make('td', '', cell));
    view.append(row);
  }
  scroll.append(view);
  root.append(scroll);
  return root;
}

/** Statistik mit gemeinsamem Zeitraum für alle Diagramme. */
export class StatsView {
  private range: StatsRange = 'weeks';
  constructor(private readonly root: HTMLElement) {}

  render(s: GameState, now: number): void {
    const { range } = this;
    const buckets = statsBuckets(s, range, now);
    const filter = make('div', 'ranges');
    filter.setAttribute('role', 'group');
    filter.setAttribute('aria-label', 'Zeitraum');
    for (const id of STATS_RANGES) {
      const button = make('button', '', RANGE_TEXT[id].name);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(id === range));
      button.addEventListener('click', () => {
        this.range = id;
        this.render(s, now);
        this.root.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
      });
      filter.append(button);
    }
    const content = make('div');
    this.root.replaceChildren(filter, content);
    const width = Math.floor(content.clientWidth);
    content.append(tiles(s, buckets, range, now));

    content.append(make('h3', '', `Trainingspunkte ${RANGE_TEXT[range].per}`), legend(range === 'weeks' ? buckets.at(-1)!.goal : null), chart({
      kind: 'bars', colors: ORDER.map((id) => COLORS[id]), points: trainingPoints(buckets, range, width > 500 ? 8 : 4), width, height: 210,
      ...(range === 'weeks' ? { goal: buckets.map((b) => b.goal) } : {}), label: `Trainingspunkte ${RANGE_TEXT[range].per}, nach Übungen gestapelt. Alle Werte stehen in der Tabelle.`,
    }));

    content.append(make('h3', '', 'Beste Serie am Stück'));
    const used = EXERCISE_IDS.filter((id) => buckets.some((b) => b.best[id] > 0));
    if (used.length === 0) content.append(make('p', 'empty', 'Deine besten Serien werden ab jetzt an jedem Trainingstag mitgezeichnet. Nach dem nächsten Training siehst du hier den ersten Punkt.'));
    const grid = make('div', 'panels');
    content.append(grid);
    const columns = width > 500 ? 3 : 2;
    const small = Math.floor((width - (columns - 1) * 12) / columns);
    const panels = used.flatMap((id) => [
      { name: nameOf(id), id, record: s.records[id], best: (b: Bucket) => b.best[id] },
      ...(id === 'squat' && buckets.some((b) => b.bestDeep > 0) ? [{ name: 'Tiefe Kniebeugen', id, record: s.deepRecord, best: (b: Bucket) => b.bestDeep }] : []),
    ]);
    for (const { name, id, record, best } of panels) {
      const panel = make('section');
      const unit = id === 'plank' ? ' s' : '';
      panel.append(make('h4', '', name), make('span', '', `Rekord ${text(record)}${unit}`), chart({
        kind: 'line', colors: [COLORS[machineOf(id)]], width: small, height: 120, label: `Beste Serie: ${name}. Rekord: ${text(record)}${unit}.`,
        points: buckets.map((b, i) => ({
          tick: tickOf(buckets, i, range, 2), title: titleOf(b, range), values: [best(b) || null],
          rows: [best(b) > 0 ? { value: text(best(b)), name: id === 'plank' ? 'Sekunden' : 'am Stück' } : { value: '–', name: '' }],
        })),
      }));
      grid.append(panel);
    }

    if (buckets.some((b) => (b.residents ?? 0) > 0)) {
      content.append(make('h3', '', 'Bewohner deiner Stadt'), chart({
        kind: 'line', colors: [CITY_COLOR], width, height: 150, label: `Bewohner deiner Stadt, zuletzt ${text(buckets.at(-1)!.residents!)}.`,
        points: buckets.map((b, i) => ({
          tick: tickOf(buckets, i, range, width > 500 ? 8 : 4), title: titleOf(b, range), values: [b.residents],
          rows: [b.residents === null ? { value: '–', name: 'noch nicht aufgezeichnet' } : { value: text(b.residents), name: 'Bewohner' }],
        })),
      }));
    }
    content.append(table(buckets, range));
  }
}
