import { CONFIG } from '../config';
import type { ExerciseId } from '../counter/types';
import { dayKey } from './calendar';
import { GIFT_IDS, MACHINE_IDS, machineOf } from './state';
import type { GameState, MachineId, Quest } from './state';

const Q = CONFIG.game.quests;
/** Platz für ein Geschenk. Die beiden anderen Plätze bringen Bausteine. */
const GIFT_SLOT = 0;
export const QUEST_SLOTS = 3;

/** Fester Zufallswert je Auftrag, damit Neuladen nichts ändert. */
const pick = (serial: number, count: number): number => ((serial * 7919 + 104_729) % 1013) % count;
/** Ab 15 auf volle Fünfer, das liest sich besser. */
const even = (n: number): number => (n < 15 ? Math.ceil(n) : Math.ceil(n / 5) * 5);

const giftsEarned = (s: GameState): number => GIFT_IDS.reduce((sum, id) => sum + s.gifts[id], 0);

/** Der eigene Rekord bestimmt den Umfang. Nach oben ist er begrenzt, damit Aufträge nie ausufern. */
function goalOf(s: GameState, exercise: MachineId, kind: Quest['kind'], gift: boolean): number {
  const record = exercise === 'pushup' ? s.records[s.kneePushups ? 'kneePushup' : 'pushup'] : s.records[exercise];
  const within = (share: number, [min, max]: readonly [number, number]) => Math.min(max, Math.max(min, record * share));
  if (kind === 'set') return even(within(Q.setShare, Q.set[exercise]));
  const base = within(Q.baseShare, Q.base[exercise]);
  if (kind === 'steam') return even(base * Q.steamFactor);
  return even(base * (gift ? Math.min(Q.giftFactorMax, Q.giftFactor + giftsEarned(s)) : Q.totalFactor));
}

function create(s: GameState, slot: number, avoid: readonly MachineId[]): Quest {
  const serial = s.questSerial;
  s.questSerial += 1;
  // Jeder Platz bekommt eine andere Übung.
  const choices = MACHINE_IDS.filter((id) => !avoid.includes(id));
  const exercise = choices[pick(serial, choices.length)]!;
  const gift = slot === GIFT_SLOT ? GIFT_IDS[giftsEarned(s) % GIFT_IDS.length]! : null;
  const kind = slot === GIFT_SLOT || slot === 1 ? 'total' : exercise === 'plank' || pick(serial + 1, 2) === 0 ? 'set' : 'steam';
  return { serial, exercise, kind, goal: goalOf(s, exercise, kind, gift !== null), done: 0, gift, finishedOn: null };
}

const open = (s: GameState): Quest[] => s.quests.filter((q) => q.finishedOn === null);
const exercisesExcept = (s: GameState, slot: number): MachineId[] =>
  s.quests.filter((q, i) => i !== slot && q.finishedOn === null).map((q) => q.exercise);

/**
 * Füllt leere Plätze auf. Für einen erledigten Auftrag kommt erst am nächsten Tag ein neuer,
 * damit niemand über sein Tagesziel hinaus weitermacht. Offene Aufträge laufen nie ab.
 */
export function refreshQuests(s: GameState, now: number): boolean {
  const today = dayKey(now);
  let changed = false;
  for (let slot = 0; slot < QUEST_SLOTS; slot++) {
    const quest = s.quests[slot];
    if (quest && (quest.finishedOn === null || quest.finishedOn === today)) continue;
    s.quests[slot] = create(s, slot, exercisesExcept(s, slot));
    changed = true;
  }
  return changed;
}

/** Tauscht einen offenen Auftrag gegen einen mit anderer Übung. Der Fortschritt geht dabei verloren. */
export function swapQuest(s: GameState, slot: number): boolean {
  const quest = s.quests[slot];
  if (!quest || quest.finishedOn !== null) return false;
  s.quests[slot] = create(s, slot, [...exercisesExcept(s, slot), quest.exercise]);
  return true;
}

export const questBricks = (quest: Pick<Quest, 'kind' | 'gift'>): number => (quest.gift ? 0 : Q.bricks[quest.kind]);

/** Schreibt Wiederholungen auf passende Aufträge gut und liefert die eben erledigten. */
export function advanceQuests(s: GameState, exercise: ExerciseId, now: number, amount: number, set: number, tempo: number): Quest[] {
  return open(s).filter((quest) => {
    if (quest.exercise !== machineOf(exercise)) return false;
    if (quest.kind === 'set') quest.done = Math.max(quest.done, set);
    else if (quest.kind === 'total' || tempo >= CONFIG.tempo.fullSteam) quest.done += amount;
    if (quest.done < quest.goal) return false;
    quest.done = quest.goal;
    quest.finishedOn = dayKey(now);
    s.questsDone += 1;
    s.questBricks += questBricks(quest);
    if (quest.gift) s.gifts[quest.gift] += 1;
    return true;
  });
}
