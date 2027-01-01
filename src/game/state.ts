import type { ExerciseId } from '../counter/types';

/** Jede Maschine gehört zu einer Übung und stellt einen Werkstoff her. Beide Liegestütz-Arten teilen sich eine. */
export type MachineId = 'squat' | 'jumpingJack' | 'pushup' | 'plank';
export const MACHINE_IDS: readonly MachineId[] = ['squat', 'jumpingJack', 'pushup', 'plank'];
export const machineOf = (exercise: ExerciseId): MachineId => (exercise === 'kneePushup' ? 'pushup' : exercise);

export type ProjectId = 'tractor' | 'locomotive' | 'crane' | 'ship' | 'plane' | 'rocket' | 'fireTruck' | 'bus' | 'submarine' | 'helicopter' | 'airship' | 'station';
export const PROJECT_IDS: readonly ProjectId[] = [
  'tractor', 'locomotive', 'crane', 'ship', 'plane', 'rocket', 'fireTruck', 'bus', 'submarine', 'helicopter', 'airship', 'station',
];

/** Besondere Gebäude, die es nur als Dank für Aufträge gibt, in dieser Reihenfolge. */
export type GiftId = 'playground' | 'fountain' | 'stage' | 'pool' | 'balloon' | 'statue' | 'carousel' | 'zoo' | 'icerink' | 'lighthouse';
export const GIFT_IDS: readonly GiftId[] = ['playground', 'fountain', 'stage', 'pool', 'balloon', 'statue', 'carousel', 'zoo', 'icerink', 'lighthouse'];
export type Gifts = Record<GiftId, number>;
export const noGifts = (): Gifts => Object.fromEntries(GIFT_IDS.map((id) => [id, 0])) as Gifts;
export const isGift = (id: BuildingId): id is GiftId => (GIFT_IDS as readonly BuildingId[]).includes(id);

/** Auftrag eines Bewohners. */
export interface Quest {
  /** Laufende Nummer. Bestimmt auch, wer den Auftrag gibt. */
  serial: number;
  /** Liegestütze zählen auch auf den Knien. */
  exercise: MachineId;
  /** total: insgesamt, set: am Stück, steam: mit vollem Schwung. */
  kind: 'total' | 'set' | 'steam';
  goal: number;
  done: number;
  gift: GiftId | null;
  /** Tag, an dem er erledigt wurde. */
  finishedOn: string | null;
}

/** Schaden an einem Gebäude. Repariert wird mit einer bestimmten Übung. */
export interface Damage { lot: number; exercise: MachineId; goal: number; done: number }
/** Erhalt der Stadt. */
export interface Care {
  /** Bis zu diesem Tag ist alles abgerechnet. null: Die Stadt wurde noch nie versorgt. */
  day: string | null;
  /** Ladung der Stadtbatterie in Trainingspunkten. */
  power: number;
  /** Gelagerte Nahrung, gerechnet wie Strom. */
  food: number;
  /** Angesammelter Verschleiß. Bei 1 geht etwas kaputt. */
  wear: number;
  damages: Damage[];
  serial: number;
  repaired: number;
}
export const newCare = (): Care => ({ day: null, power: 0, food: 0, wear: 0, damages: [], serial: 0, repaired: 0 });

/** Fahrten, bei denen eine Übung das Fahrzeug durch die Stadt bewegt. */
export type RideId = 'tractor' | 'train' | 'ship' | 'rocket';
export const RIDE_IDS: readonly RideId[] = ['tractor', 'train', 'ship', 'rocket'];
export const noRides = (): Record<RideId, number> => ({ tractor: 0, train: 0, ship: 0, rocket: 0 });

export type BuildingId = 'house' | 'park' | 'cafe' | 'farm' | 'market' | 'tower' | 'wheel' | 'stadium' | 'observatory'
  | 'firehouse' | 'storage' | 'school' | 'hospital' | 'castle' | 'dome' | GiftId;
/** Gebäude, die Bausteine kosten. */
export const BUILDING_IDS: readonly BuildingId[] = [
  'house', 'park', 'cafe', 'farm', 'market', 'tower', 'wheel', 'stadium', 'observatory',
  'firehouse', 'storage', 'school', 'hospital', 'castle', 'dome',
];
/** Ein bebautes Grundstück. */
export interface Lot { type: BuildingId; level: number }

export type Counts = Record<ExerciseId, number>;
export type Materials = Record<MachineId, number>;
export const noCounts = (): Counts => ({ squat: 0, jumpingJack: 0, kneePushup: 0, pushup: 0, plank: 0 });
export const noMaterials = (): Materials => ({ squat: 0, jumpingJack: 0, pushup: 0, plank: 0 });

/** Was von einem Tag für die Statistik bleibt, zusätzlich zu den Wiederholungen. */
export interface DayLog { /** Längste Serie am Stück. */ best: Counts; /** Längste Serie tiefer Kniebeugen. */ deep: number; residents: number }

export interface GameState {
  version: 3;
  /** Währung für den Ausbau der Maschinen. Entsteht nur durch Training. */
  energy: number;
  levels: Materials;
  /** Zahl fertiger Bauprojekte. Bestimmt auch, welches gerade gebaut wird. */
  projectsDone: number;
  /** Schon verbaute Teile des laufenden Projekts. */
  built: Materials;
  /** Wiederholungen je Kalendertag, beim Plank Sekunden. */
  days: Record<string, Counts>;
  /** Davon tiefe Kniebeugen je Kalendertag. Sie stecken auch in days. */
  deep: Record<string, number>;
  /** Längste Serie tiefer Kniebeugen. */
  deepRecord: number;
  /** Tagesziel je Woche, nach ihrem Montag. */
  goals: Record<string, number>;
  /** Gibt es erst seit der Statistik, ältere Tage fehlen. */
  log: Record<string, DayLog>;
  /** Längste Serie am Stück je Übung. */
  records: Counts;
  achievements: string[];
  /** Vollständig geschaffte geführte Trainings. */
  workouts: number;
  /** Wiederholungen mit fast vollem Schwung. */
  fullSteam: number;
  /** Liegestütze auf den Knien statt auf den Füßen. */
  kneePushups: boolean;
  /** Letzter Tag mit Tagesziel, der den nächsten Tag zum Ruhetag macht. */
  lastGoalDay: string | null;
  stars: number;
  /** Montag der Woche, für die es zuletzt einen Stern gab. */
  lastStarWeek: string | null;
  /** Bebaute Grundstücke nach Nummer. Die verbauten Bausteine ergeben sich daraus. */
  city: Record<number, Lot>;
  quests: Quest[];
  questSerial: number;
  questsDone: number;
  /** Bausteine aus Aufträgen und Fahrten, zusätzlich zu denen aus Trainingspunkten. */
  questBricks: number;
  /** Alle je erhaltenen Geschenke, auch die schon aufgestellten. */
  gifts: Gifts;
  care: Care;
  /** Geschaffte Fahrten und der Tag, an dem es zuletzt Bausteine dafür gab. */
  rides: { done: Record<RideId, number>; lastDay: string | null };
}

export const newGame = (): GameState => ({
  version: 3,
  energy: 0,
  levels: noMaterials(),
  projectsDone: 0,
  built: noMaterials(),
  days: {},
  deep: {},
  deepRecord: 0,
  goals: {},
  log: {},
  records: noCounts(),
  achievements: [],
  workouts: 0,
  fullSteam: 0,
  kneePushups: true,
  lastGoalDay: null,
  stars: 0,
  lastStarWeek: null,
  city: {},
  quests: [],
  questSerial: 0,
  questsDone: 0,
  questBricks: 0,
  gifts: noGifts(),
  care: newCare(),
  rides: { done: noRides(), lastDay: null },
});
