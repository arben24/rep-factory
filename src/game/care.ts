import { CONFIG } from '../config';
import type { ExerciseId } from '../counter/types';
import { dayKey } from './calendar';
import { citySize, dailyNeed, fed, foodCapacity, foodNeed, powerCapacity, powered, wearCut } from './city';
import { MACHINE_IDS, machineOf } from './state';
import type { Damage, GameState, MachineId, RideId } from './state';

const K = CONFIG.game.care;
/** Mehr Tage werden nicht nachgeholt, das Ergebnis wäre dasselbe. */
const MAX_DAYS = 30;

/** size ist die Summe aller Gebäudestufen. So viele Schäden können höchstens gleichzeitig offen sein. Nach einer langen Pause wartet also kein Berg. */
export const maxDamages = (size: number): number =>
  size < K.damageFrom ? 0 : Math.min(K.maxOpen, 1 + Math.floor(size / K.levelsPerOpen));

/** Verschleiß pro Tag. Bei 1 geht im Schnitt täglich etwas kaputt. */
export const wearPerDay = (size: number): number =>
  size < K.damageFrom ? 0 : Math.min(K.wearMax, K.wearBase + size * K.wearPerLevel);

/** Fester Zufallswert je Schaden, damit Neuladen nichts ändert. */
const pick = (serial: number, count: number): number => ((serial * 6701 + 15_485) % 1009) % count;

/** Umfang nach dem eigenen Rekord, mit Obergrenze. Höhere Stufen brauchen mehr. */
function repairGoal(s: GameState, exercise: MachineId, level: number): number {
  const record = exercise === 'pushup' ? s.records[s.kneePushups ? 'kneePushup' : 'pushup'] : s.records[exercise];
  const [min, max] = K.repair[exercise];
  return Math.ceil(Math.min(max, Math.max(min, record * K.repairShare)) * (1 + (level - 1) * K.levelExtra));
}

function breakSomething(s: GameState): void {
  const { care } = s;
  const intact = Object.keys(s.city).map(Number).filter((lot) => !care.damages.some((d) => d.lot === lot));
  if (intact.length === 0) return;
  const serial = care.serial++;
  const lot = intact[pick(serial, intact.length)]!;
  // Möglichst verschiedene Übungen, damit der Reparaturtag den ganzen Körper fordert.
  const fresh = MACHINE_IDS.filter((id) => !care.damages.some((d) => d.exercise === id));
  const choices = fresh.length > 0 ? fresh : MACHINE_IDS;
  const exercise = choices[pick(serial + 3, choices.length)]!;
  care.damages.push({ lot, exercise, goal: repairGoal(s, exercise, s.city[lot]!.level), done: 0 });
}

/** Holt die vergangenen Kalendertage nach: Strom und Nahrung werden verbraucht, und manches geht kaputt. Es wird nie etwas zerstört. */
export function passDays(s: GameState, now: number): boolean {
  const { care } = s;
  const today = dayKey(now);
  if (care.day === null) {
    care.day = today;
    care.power = powerCapacity(s);
    care.food = foodCapacity(s);
    return true;
  }
  if (care.day >= today) return false;
  let days = 1;
  while (days < MAX_DAYS && dayKey(now, -days) > care.day) days += 1;
  for (let i = 0; i < days; i++) {
    care.power = Math.max(0, care.power - dailyNeed(s));
    care.food = Math.max(0, care.food - foodNeed(s));
    const size = citySize(s);
    care.wear += wearPerDay(size) * (1 - wearCut(s));
    while (care.wear >= 1) {
      care.wear -= 1;
      if (care.damages.length < maxDamages(size)) breakSomething(s);
    }
  }
  care.day = today;
  return true;
}

/** Gleicher Schaden, andere Übung. Der Fortschritt geht dabei verloren. */
export function swapRepair(s: GameState, lot: number): boolean {
  const { damages } = s.care;
  const damage = damages.find((d) => d.lot === lot);
  const building = s.city[lot];
  if (!damage || !building) return false;
  const next = MACHINE_IDS[(MACHINE_IDS.indexOf(damage.exercise) + 1) % MACHINE_IDS.length]!;
  Object.assign(damage, { exercise: next, goal: repairGoal(s, next, building.level), done: 0 });
  return true;
}

export interface CareResult {
  repaired: Damage[];
  /** Mit dieser Wiederholung ging das Licht wieder an. */
  lightsOn: boolean;
}

/** Jede Wiederholung lädt die Stadtbatterie und arbeitet an einem passenden Schaden. weight ist größer als 1, wenn sie mehr zählt. */
export function advanceCare(s: GameState, exercise: ExerciseId, amount: number, weight = 1): CareResult {
  const { care } = s;
  const dark = !powered(s);
  const machine = machineOf(exercise);
  const charge = amount * weight * CONFIG.game.exercises[exercise].points * (machine === 'plank' ? K.plankCharge : 1);
  care.power = Math.max(care.power, Math.min(powerCapacity(s), care.power + charge));
  const repaired: Damage[] = [];
  const damage = care.damages.find((d) => d.exercise === machine);
  if (damage) {
    damage.done = Math.min(damage.goal, damage.done + amount);
    if (damage.done >= damage.goal) {
      care.damages = care.damages.filter((d) => d !== damage);
      care.repaired += 1;
      repaired.push(damage);
    }
  }
  return { repaired, lightsOn: dark && powered(s) };
}

/** Was eine Wiederholung auf einer Fahrt geladen hat. */
export interface Cargo {
  ride: RideId;
  /** Nahrung, bei der Rakete Treibstoff. */
  amount: number;
  /** Der Speicher ist voll, mehr passt nicht hinein. */
  full: boolean;
  /** Mit dieser Lieferung hatten die Bewohner wieder zu essen. */
  relief: boolean;
}

/** Ertrag einer Fahrt je Wiederholung. Schwung zählt so viel wie beim Fahren, die ganze Fahrt bringt also immer gleich viel. */
export function deliver(s: GameState, ride: RideId, exercise: ExerciseId, amount: number, tempo: number, weight = 1): Cargo {
  const points = amount * weight * CONFIG.game.exercises[exercise].points * (1 + tempo * CONFIG.game.rides.tempoBoost);
  const charge = CONFIG.game.food.charge[ride];
  if (charge === 0) return { ride, amount: points, full: false, relief: false };
  const hungry = !fed(s);
  const { care } = s;
  const capacity = foodCapacity(s);
  const full = foodNeed(s) > 0 && care.food >= capacity;
  care.food = Math.max(care.food, Math.min(capacity, care.food + points * charge));
  return { ride, amount: points * charge, full, relief: hungry && fed(s) };
}
