import type { ExerciseId } from '../counter/types';
import { residents } from './city';
import { goalOn, goalReachedOn } from './points';
import { BUILDING_IDS, GIFT_IDS, RIDE_IDS } from './state';
import type { BuildingId, GameState } from './state';

export interface Achievement {
  id: string;
  name: string;
  text: string;
  /** Symbol auf der Medaille. */
  group: 'legs' | 'jump' | 'arms' | 'core' | 'habit' | 'factory' | 'city';
  target: number;
  value: (s: GameState) => number;
}

const record = (...ids: ExerciseId[]) => (s: GameState) => Math.max(...ids.map((id) => s.records[id]));
const total = (...ids: ExerciseId[]) => (s: GameState) =>
  Object.values(s.days).reduce((sum, day) => sum + ids.reduce((n, id) => n + day[id], 0), 0);
const goalDays = (s: GameState) => Object.keys(s.days).filter((day) => goalReachedOn(s, day)).length;
const highestGoal = (s: GameState) => Math.max(0, ...Object.keys(s.days).filter((day) => goalReachedOn(s, day)).map((day) => goalOn(s, day)));

/** Wie viele dieser Gebäudearten in der Stadt stehen. */
const kinds = (ids: readonly BuildingId[]) => (s: GameState) => ids.filter((id) => Object.values(s.city).some((lot) => lot.type === id)).length;

type Row = [id: string, name: string, text: string, target: number];
const make = (group: Achievement['group'], value: Achievement['value'], rows: Row[]): Achievement[] =>
  rows.map(([id, name, text, target]) => ({ id, name, text, group, target, value }));

export const ACHIEVEMENTS: readonly Achievement[] = [
  ...make('legs', record('squat'), [
    ['squat-set-5', 'Erste Umdrehung', '5 Kniebeugen am Stück', 5],
    ['squat-set-10', 'Runder Lauf', '10 Kniebeugen am Stück', 10],
    ['squat-set-20', 'Starke Federn', '20 Kniebeugen am Stück', 20],
    ['squat-set-40', 'Dauerläufer', '40 Kniebeugen am Stück', 40],
    ['squat-set-60', 'Unermüdlich', '60 Kniebeugen am Stück', 60],
  ]),
  ...make('legs', total('squat'), [
    ['squat-total-100', 'Hundert gebeugt', '100 Kniebeugen insgesamt', 100],
    ['squat-total-1000', 'Beine aus Stahl', '1.000 Kniebeugen insgesamt', 1000],
    ['squat-total-5000', 'Schwere Maschine', '5.000 Kniebeugen insgesamt', 5000],
  ]),
  ...make('legs', (s) => s.deepRecord, [
    ['deep-set-5', 'Tiefgang', '5 tiefe Kniebeugen am Stück', 5],
    ['deep-set-15', 'Tiefbau', '15 tiefe Kniebeugen am Stück', 15],
    ['deep-set-30', 'Fundament', '30 tiefe Kniebeugen am Stück', 30],
  ]),
  ...make('legs', (s) => Object.values(s.deep).reduce((sum, n) => sum + n, 0), [
    ['deep-total-500', 'Bergwerk', '500 tiefe Kniebeugen insgesamt', 500],
  ]),
  ...make('jump', record('jumpingJack'), [
    ['jack-set-20', 'Springfeder', '20 Hampelmänner am Stück', 20],
    ['jack-set-50', 'Dampfkessel', '50 Hampelmänner am Stück', 50],
    ['jack-set-100', 'Unter Hochdruck', '100 Hampelmänner am Stück', 100],
  ]),
  ...make('jump', total('jumpingJack'), [
    ['jack-total-1000', 'Tausend Sprünge', '1.000 Hampelmänner insgesamt', 1000],
    ['jack-total-5000', 'Schwerelos', '5.000 Hampelmänner insgesamt', 5000],
  ]),
  ...make('arms', record('kneePushup', 'pushup'), [
    ['push-any-1', 'Erster Druck', 'Dein erster Liegestütz, auch auf den Knien', 1],
    ['push-any-5', 'Handarbeit', '5 Liegestütze am Stück, auch auf den Knien', 5],
  ]),
  ...make('arms', record('pushup'), [
    ['push-1', 'Runter von den Knien', 'Ein normaler Liegestütz', 1],
    ['push-5', 'Hebelkraft', '5 normale Liegestütze am Stück', 5],
    ['push-10', 'Hochofen-Reife', '10 normale Liegestütze am Stück', 10],
    ['push-20', 'Hydraulik', '20 normale Liegestütze am Stück', 20],
  ]),
  ...make('arms', total('kneePushup', 'pushup'), [
    ['push-total-250', 'Druckarbeiter', '250 Liegestütze insgesamt', 250],
    ['push-total-1000', 'Arme wie Kräne', '1.000 Liegestütze insgesamt', 1000],
  ]),
  ...make('core', record('plank'), [
    ['plank-15', 'Stützpfeiler', '15 Sekunden Plank', 15],
    ['plank-30', 'Stahlträger', '30 Sekunden Plank', 30],
    ['plank-60', 'Brückenbau', '60 Sekunden Plank', 60],
    ['plank-120', 'Unerschütterlich', '2 Minuten Plank', 120],
  ]),
  ...make('core', total('plank'), [
    ['plank-total-600', 'Zehn Minuten Strom', '10 Minuten Plank insgesamt', 600],
    ['plank-total-3600', 'Eine Stunde Spannung', '60 Minuten Plank insgesamt', 3600],
  ]),
  ...make('habit', goalDays, [
    ['goal-1', 'Erste Schicht', 'Ein Tagesziel geschafft', 1],
    ['goal-10', 'Stammbelegschaft', '10 Tagesziele geschafft', 10],
    ['goal-50', 'Werksmeister', '50 Tagesziele geschafft', 50],
    ['goal-100', 'Fabrikdirektion', '100 Tagesziele geschafft', 100],
  ]),
  ...make('habit', highestGoal, [
    ['plan-120', 'Mitgewachsen', 'Ein Tagesziel mit 120 Punkten geschafft', 120],
    ['plan-150', 'Ausgebaut', 'Ein Tagesziel mit 150 Punkten geschafft', 150],
    ['plan-180', 'Volle Leistung', 'Ein Tagesziel mit 180 Punkten geschafft', 180],
  ]),
  ...make('habit', (s) => s.stars, [
    ['star-1', 'Gute Woche', 'Ein Wochenziel geschafft', 1],
    ['star-4', 'Guter Monat', '4 Wochenziele geschafft', 4],
    ['star-12', 'Gutes Quartal', '12 Wochenziele geschafft', 12],
    ['star-26', 'Halbes Jahr', '26 Wochenziele geschafft', 26],
  ]),
  ...make('habit', (s) => s.workouts, [
    ['workout-1', 'Nach Plan', 'Ein geführtes Training geschafft', 1],
    ['workout-15', 'Eingespielt', '15 geführte Trainings geschafft', 15],
    ['workout-50', 'Schichtleitung', '50 geführte Trainings geschafft', 50],
  ]),
  ...make('factory', (s) => s.projectsDone, [
    ['project-1', 'Es fährt!', 'Das erste Bauprojekt fertiggestellt', 1],
    ['project-3', 'Baumeister', '3 Bauprojekte fertiggestellt', 3],
    ['project-6', 'Abgehoben', 'Die Rakete fertiggestellt', 6],
    ['project-9', 'Abgetaucht', 'Das U-Boot fertiggestellt', 9],
    ['project-12', 'Serienfertigung', 'Die Raumstation fertiggestellt', 12],
    ['project-18', 'Zweite Auflage', '18 Bauprojekte fertiggestellt', 18],
  ]),
  ...make('factory', (s) => s.fullSteam, [
    ['steam-20', 'Volldampf', '20 Wiederholungen mit vollem Schwung', 20],
    ['steam-500', 'Uhrwerk', '500 Wiederholungen mit vollem Schwung', 500],
  ]),
  ...make('city', (s) => Object.keys(s.city).length, [['city-first', 'Grundstein', 'Das erste Gebäude deiner Stadt', 1]]),
  ...make('city', (s) => s.questsDone, [
    ['quest-1', 'Gute Nachbarschaft', 'Den ersten Auftrag erledigt', 1],
    ['quest-10', 'Auf dich ist Verlass', '10 Aufträge erledigt', 10],
    ['quest-50', 'Ehrenbürger', '50 Aufträge erledigt', 50],
    ['quest-150', 'Herz der Stadt', '150 Aufträge erledigt', 150],
  ]),
  ...make('factory', (s) => RIDE_IDS.reduce((sum, id) => sum + s.rides.done[id], 0), [
    ['ride-1', 'Einsteigen bitte!', 'Die erste Fahrt mit eigener Kraft', 1],
    ['ride-10', 'Fahrplan', '10 Fahrten geschafft', 10],
    ['ride-50', 'Dauerkarte', '50 Fahrten geschafft', 50],
  ]),
  ...make('factory', (s) => RIDE_IDS.filter((id) => s.rides.done[id] > 0).length, [
    ['ride-all', 'Alles gefahren', 'Mit allen vier Fahrzeugen gefahren', RIDE_IDS.length],
  ]),
  ...make('city', kinds(BUILDING_IDS), [
    ['kinds-5', 'Gute Mischung', '5 verschiedene Gebäudearten in der Stadt', 5],
    ['kinds-10', 'Alles da', '10 verschiedene Gebäudearten in der Stadt', 10],
    ['kinds-15', 'Komplettes Stadtbild', `Alle ${BUILDING_IDS.length} Gebäudearten in der Stadt`, BUILDING_IDS.length],
  ]),
  ...make('city', kinds(GIFT_IDS), [
    ['gifts-3', 'Schöne Geschenke', '3 verschiedene Geschenke aufgestellt', 3],
    ['gifts-10', 'Geschenkesammlung', `Alle ${GIFT_IDS.length} Geschenke aufgestellt`, GIFT_IDS.length],
  ]),
  ...make('city', (s) => s.care.repaired, [
    ['repair-1', 'Schnelle Hilfe', 'Den ersten Schaden repariert', 1],
    ['repair-25', 'Stadtwerke', '25 Schäden repariert', 25],
    ['repair-100', 'Unverzichtbar', '100 Schäden repariert', 100],
    ['repair-250', 'Bei jedem Wetter', '250 Schäden repariert', 250],
  ]),
  ...make('city', residents, [
    ['city-village', 'Dorfplatz', '50 Bewohner in deiner Stadt', 50],
    ['city-small', 'Stadtrecht', '300 Bewohner in deiner Stadt', 300],
    ['city-town', 'Bürgermeister', '1.500 Bewohner in deiner Stadt', 1500],
    ['city-big', 'Großstadtlichter', '6.000 Bewohner in deiner Stadt', 6000],
    ['city-metropolis', 'Metropole', '20.000 Bewohner in deiner Stadt', 20_000],
  ]),
];

/** Trägt neue Erfolge ein und gibt sie zurück. Einmal erreichte Erfolge bleiben immer erhalten. */
export function collectAchievements(s: GameState): Achievement[] {
  const fresh = ACHIEVEMENTS.filter((a) => !s.achievements.includes(a.id) && a.value(s) >= a.target);
  s.achievements.push(...fresh.map((a) => a.id));
  return fresh;
}
