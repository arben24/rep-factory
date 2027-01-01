import type { CalibrationIssue } from '../counter/calibration';
import { EXERCISE_IDS } from '../counter/types';
import type { CounterStatus, ExerciseId, RejectReason, TrackingProblem } from '../counter/types';
import { CONFIG } from '../config';
import { openBlocks } from '../game/city';
import { projectAt } from '../game/game';
import type { NextTier } from '../game/game';
import type { BuildingId, MachineId, ProjectId, RideId } from '../game/state';

export const CALIBRATION_TEXT: Record<CalibrationIssue, string> = {
  'no-person': 'Stell dich ins Bild',
  'head-hidden': 'Kopf nicht im Bild',
  'feet-hidden': 'Füße nicht gut zu sehen',
  'too-close': 'Etwas weiter weg',
  'too-far': 'Etwas näher heran',
  'not-standing': 'Stell dich aufrecht hin',
};

export const REJECT_TEXT: Record<RejectReason, string> = {
  shallow: 'Etwas tiefer',
  'too-fast': 'Langsamer',
  'too-slow': 'Zu lange Pause, nicht gezählt',
  moved: 'Füße am Platz lassen',
  'arms-low': 'Arme höher',
  asymmetric: 'Beide Beine gleichmäßig beugen',
};

export const PROBLEM_TEXT: Record<TrackingProblem, string> = {
  'no-person': 'Ich sehe dich nicht',
  'legs-hidden': 'Beine nicht gut zu sehen',
};

export const PHASE_TEXT: Record<CounterStatus['phase'], string> = {
  unknown: '–',
  up: 'oben',
  down: 'unten',
};

const NAMES: Record<ExerciseId, readonly [one: string, many: string]> = {
  squat: ['Kniebeuge', 'Kniebeugen'],
  jumpingJack: ['Hampelmann', 'Hampelmänner'],
  kneePushup: ['Liegestütz auf den Knien', 'Liegestütze auf den Knien'],
  pushup: ['Liegestütz', 'Liegestütze'],
  plank: ['Sekunde Plank', 'Sekunden Plank'],
};
/** Zum Beispiel "1 Kniebeuge" oder "30 Sekunden Plank". */
export const amountText = (exercise: ExerciseId, amount: number): string =>
  `${amount} ${NAMES[exercise][amount === 1 ? 0 : 1]}`;
export const exerciseName = (exercise: ExerciseId): string => NAMES[exercise][1];

export const countText = (counts: Record<ExerciseId, number>): string =>
  EXERCISE_IDS.filter((id) => counts[id] > 0).map((id) => amountText(id, counts[id])).join(', ');

/** Was jede Maschine herstellt und wie sie nach jedem Umbau heißt. */
export const MATERIAL_TEXT: Record<MachineId, { name: string; per: string; machines: readonly string[] }> = {
  squat: { name: 'Bleche', per: 'Kniebeuge', machines: ['Handpresse', 'Stanzpresse', 'Hydraulikpresse', 'Pressenstraße', 'Titanpresse'] },
  jumpingJack: { name: 'Stahl', per: 'Hampelmann', machines: ['Blasebalg', 'Schmelzofen', 'Hochofen', 'Stahlwerk', 'Sonnenofen'] },
  pushup: { name: 'Träger', per: 'Liegestütz', machines: ['Hammer', 'Schmiedehammer', 'Dampfhammer', 'Hydraulikhammer', 'Titanhammer'] },
  plank: { name: 'Strom', per: 'Sekunde Plank', machines: ['Kurbelgenerator', 'Dynamo', 'Turbine', 'Kraftwerk', 'Fusionsreaktor'] },
};
export const machineName = (id: MachineId, tier: number): string => MATERIAL_TEXT[id].machines[tier]!;
export const tierText = (id: MachineId, next: NextTier): string =>
  `${amountText(id, next.set)} am Stück${next.knees ? ' (auch Knie)' : ''}`;

/** Was eine Fahrt statt Bauteilen bringt. */
export const cargoName = (ride: RideId): string => (ride === 'rocket' ? 'Treibstoff' : 'Nahrung');

const PROJECT_TEXT: Record<ProjectId, string> = {
  tractor: 'Traktor', locomotive: 'Lokomotive', crane: 'Kran', ship: 'Frachtschiff', plane: 'Flugzeug', rocket: 'Rakete',
  fireTruck: 'Feuerwehrauto', bus: 'Stadtbus', submarine: 'U-Boot', helicopter: 'Hubschrauber', airship: 'Zeppelin', station: 'Raumstation',
};
export function projectName(index: number): string {
  const { id, round } = projectAt(index);
  return PROJECT_TEXT[id] + (round > 0 ? ` ${round + 1}` : '');
}

/** Was jedes fertige Fahrzeug in der Stadt tut. */
const PROJECT_JOB: Record<ProjectId, string> = {
  tractor: 'bestellt die Felder', locomotive: 'zieht den Zug um die Stadt', crane: 'baut am Stadtrand',
  ship: 'bringt Fracht in den Hafen', plane: 'fliegt den Flughafen an', rocket: 'startet, wenn dein Tagesziel steht',
  fireTruck: 'fährt mit Blaulicht durch die Stadt', bus: 'fährt die Bewohner durch die Straßen', submarine: 'taucht vor der Küste auf und ab',
  helicopter: 'kreist über den Dächern', airship: 'schwebt über die Insel', station: 'zieht hoch über der Stadt vorbei',
};
export const projectJob = (index: number): string => PROJECT_JOB[projectAt(index).id];

/** Fahrten: next steht vor dem nächsten Haltepunkt, reached beschreibt, was dort passiert. */
export const RIDE_TEXT: Record<RideId, { name: string; text: string; next: string; stops: readonly string[]; reached: string; done: string }> = {
  tractor: { name: 'Traktor fahren', text: 'Jede Kniebeuge erntet Nahrung für die Stadt', next: 'Ernte:',
    stops: ['Weizenfeld', 'Kleefeld', 'Maisfeld', 'Rübenfeld'], reached: 'Ganz abgeerntet', done: 'Alle Felder geerntet!' },
  train: { name: 'Zug fahren', text: 'Hampelmänner bringen Nahrung in jeden Bahnhof', next: 'Nächster Halt:',
    stops: ['Nordbahnhof', 'Ostbahnhof', 'Südbahnhof', 'Westbahnhof'], reached: 'Nahrung ausgeladen, alle eingestiegen', done: 'Einmal rund um die Stadt!' },
  ship: { name: 'Schiff steuern', text: 'Halte den Plank und bring Nahrung in den Hafen', next: 'Kurs auf:',
    stops: ['Rote Boje', 'Grüne Boje', 'Gelbe Boje', 'Hafen'], reached: 'Passiert, weiter auf Kurs', done: 'Die Fracht ist im Hafen!' },
  rocket: { name: 'Rakete starten', text: 'Liegestütze pumpen Treibstoff, Forschung bringt mehr Energie', next: 'Füllt:',
    stops: ['Tank 1', 'Tank 2', 'Tank 3', 'Tank 4'], reached: 'Bis oben voll', done: 'Die Rakete hebt ab!' },
};

export const BUILDING_TEXT: Record<BuildingId, { levels: readonly string[] }> = {
  house: { levels: ['Wohnhaus', 'Reihenhaus', 'Mietshaus'] },
  park: { levels: ['Kleiner Park', 'Teichpark', 'Stadtpark'] },
  cafe: { levels: ['Café', 'Bistro', 'Restaurant'] },
  farm: { levels: ['Bauernhof', 'Gutshof', 'Windradhof'] },
  market: { levels: ['Markthalle', 'Große Markthalle', 'Uhrturmhalle'] },
  tower: { levels: ['Hochhaus', 'Wohnturm', 'Wolkenkratzer'] },
  wheel: { levels: ['Riesenrad', 'Großes Riesenrad', 'Panoramarad'] },
  stadium: { levels: ['Sportplatz', 'Stadion', 'Arena'] },
  observatory: { levels: ['Sternwarte', 'Große Sternwarte', 'Raumzentrum'] },
  firehouse: { levels: ['Feuerwache', 'Große Feuerwache', 'Hauptfeuerwache'] },
  storage: { levels: ['Stromspeicher', 'Großspeicher', 'Speicherkraftwerk'] },
  school: { levels: ['Dorfschule', 'Gesamtschule', 'Campus'] },
  hospital: { levels: ['Arztpraxis', 'Krankenhaus', 'Klinikum'] },
  castle: { levels: ['Burgturm', 'Burg', 'Schloss'] },
  dome: { levels: ['Glaskuppel', 'Kuppelhaus', 'Kuppelstadt'] },
  playground: { levels: ['Spielplatz'] },
  fountain: { levels: ['Brunnen'] },
  stage: { levels: ['Konzertbühne'] },
  pool: { levels: ['Freibad'] },
  balloon: { levels: ['Ballonplatz'] },
  statue: { levels: ['Denkmal'] },
  carousel: { levels: ['Karussell'] },
  zoo: { levels: ['Zoo'] },
  icerink: { levels: ['Eisbahn'] },
  lighthouse: { levels: ['Leuchtturm'] },
};
const RANKS = ['Siedlung', 'Dorf', 'Kleinstadt', 'Stadt', 'Großstadt', 'Metropole'] as const;
export const rankName = (rank: number): string => RANKS[rank]!;
export const brickText = (count: number): string => `${count.toLocaleString('de-DE')} ${count === 1 ? 'Baustein' : 'Bausteine'}`;

/** Was die Stadt bekommt, sobald dieses Projekt fertig ist. */
export function projectReward(index: number): string {
  const fresh = (Object.keys(BUILDING_TEXT) as BuildingId[]).find((id) => CONFIG.game.city.buildings[id].projects === index + 1);
  const land = openBlocks(index + 1).length > openBlocks(index).length;
  return [land && 'neues Land', fresh && BUILDING_TEXT[fresh].levels[0]!].filter(Boolean).join(' und ');
}
