import type { ExerciseId } from '../counter/types';
import { dayKey, weekDays } from './calendar';
import { residents } from './city';
import { goalOn, goalReachedOn, pointsOn } from './points';
import { noCounts } from './state';
import type { Counts, DayLog, GameState } from './state';

/** Zeitraum und wie fein er aufgeteilt ist: Tage, Wochen oder Monate. */
export type StatsRange = 'weeks' | 'halfYear' | 'all';
export const STATS_RANGES: readonly StatsRange[] = ['weeks', 'halfYear', 'all'];
const DAYS = 28;
const WEEKS = 26;
const MIN_MONTHS = 6;
const MAX_MONTHS = 60;

export interface Bucket {
  /** Erster und letzter Tag. */
  from: string;
  to: string;
  counts: Counts;
  /** Davon tiefe Kniebeugen. */
  deep: number;
  points: number;
  /** Tage mit mindestens einer Wiederholung. */
  trained: number;
  goals: number;
  /** Tagesziel am ersten Tag des Abschnitts. */
  goal: number;
  /** Längste Serie am Stück, 0 wenn nichts mitgezeichnet wurde. */
  best: Counts;
  bestDeep: number;
  /** Letzter bekannter Stand, null vor Beginn der Aufzeichnung. */
  residents: number | null;
}

const entryOf = (s: GameState, day: string): DayLog => (s.log[day] ??= { best: noCounts(), deep: 0, residents: residents(s) });
/** Merkt sich die beste Serie des Tages. */
export function logSet(s: GameState, exercise: ExerciseId, day: string, set: number, deepSet: number): void {
  const entry = entryOf(s, day);
  entry.best[exercise] = Math.max(entry.best[exercise], set);
  entry.deep = Math.max(entry.deep, deepSet);
}
/** Merkt sich die Einwohnerzahl nach dem Bauen. */
export function logCity(s: GameState, now: number): void {
  entryOf(s, dayKey(now)).residents = residents(s);
}

const at = (day: string): number => new Date(`${day}T12:00:00`).getTime();

function spans(s: GameState, range: StatsRange, now: number): Array<[from: string, to: string]> {
  const today = dayKey(now);
  if (range === 'weeks') return Array.from({ length: DAYS }, (_, i) => dayKey(now, i - DAYS + 1)).map((day) => [day, day]);
  if (range === 'halfYear') {
    const monday = at(weekDays(now)[0]!);
    return Array.from({ length: WEEKS }, (_, i) => (i - WEEKS + 1) * 7).map((offset) => [dayKey(monday, offset), dayKey(monday, offset + 6)]);
  }
  const first = Object.keys(s.days).sort()[0] ?? today;
  const [year, month] = today.split('-').map(Number) as [number, number];
  const [firstYear, firstMonth] = first.split('-').map(Number) as [number, number];
  const count = Math.min(MAX_MONTHS, Math.max(MIN_MONTHS, (year - firstYear) * 12 + month - firstMonth + 1));
  return Array.from({ length: count }, (_, i) => {
    const offset = i - count + 1;
    return [dayKey(new Date(year, month - 1 + offset, 1, 12).getTime()), dayKey(new Date(year, month + offset, 0, 12).getTime())];
  });
}

/** Training und Fortschritt, aufgeteilt in gleich lange Abschnitte bis heute. */
export function statsBuckets(s: GameState, range: StatsRange, now: number): Bucket[] {
  const logged = Object.keys(s.log).sort();
  return spans(s, range, now).map(([from, to]) => {
    const bucket: Bucket = { from, to, counts: noCounts(), deep: 0, points: 0, trained: 0, goals: 0, goal: goalOn(s, from), best: noCounts(), bestDeep: 0, residents: null };
    for (const [day, counts] of Object.entries(s.days)) {
      if (day < from || day > to) continue;
      const points = pointsOn(s, day);
      for (const id of Object.keys(bucket.counts) as ExerciseId[]) bucket.counts[id] += counts[id];
      bucket.deep += s.deep[day] ?? 0;
      bucket.points += points;
      if (points > 0) bucket.trained += 1;
      if (goalReachedOn(s, day)) bucket.goals += 1;
    }
    for (const day of logged) {
      if (day > to) break;
      const { best, deep, residents: count } = s.log[day]!;
      bucket.residents = count;
      if (day < from) continue;
      bucket.bestDeep = Math.max(bucket.bestDeep, deep);
      for (const id of Object.keys(best) as ExerciseId[]) bucket.best[id] = Math.max(bucket.best[id], best[id]);
    }
    return bucket;
  });
}
