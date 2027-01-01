import { CONFIG } from '../config';
import type { ExerciseId } from '../counter/types';
import { residents } from './city';
import { pointsOfDay } from './points';
import type { GameState } from './state';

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
const goalDays = (s: GameState) =>
  Object.values(s.days).filter((day) => pointsOfDay(day) >= CONFIG.game.dailyGoal).length;

type Row = [id: string, name: string, text: string, target: number];
const make = (group: Achievement['group'], value: Achievement['value'], rows: Row[]): Achievement[] =>
  rows.map(([id, name, text, target]) => ({ id, name, text, group, target, value }));

export const ACHIEVEMENTS: readonly Achievement[] = [
  ...make('legs', record('squat'), [
    ['squat-set-5', 'Erste Umdrehung', '5 Kniebeugen am Stück', 5],
    ['squat-set-10', 'Runder Lauf', '10 Kniebeugen am Stück', 10],
    ['squat-set-20', 'Starke Federn', '20 Kniebeugen am Stück', 20],
    ['squat-set-40', 'Dauerläufer', '40 Kniebeugen am Stück', 40],
  ]),
  ...make('legs', total('squat'), [
    ['squat-total-100', 'Hundert gebeugt', '100 Kniebeugen insgesamt', 100],
    ['squat-total-1000', 'Beine aus Stahl', '1.000 Kniebeugen insgesamt', 1000],
  ]),
  ...make('jump', record('jumpingJack'), [
    ['jack-set-20', 'Springfeder', '20 Hampelmänner am Stück', 20],
    ['jack-set-50', 'Dampfkessel', '50 Hampelmänner am Stück', 50],
    ['jack-set-100', 'Unter Hochdruck', '100 Hampelmänner am Stück', 100],
  ]),
  ...make('jump', total('jumpingJack'), [['jack-total-1000', 'Tausend Sprünge', '1.000 Hampelmänner insgesamt', 1000]]),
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
  ...make('arms', total('kneePushup', 'pushup'), [['push-total-250', 'Druckarbeiter', '250 Liegestütze insgesamt', 250]]),
  ...make('core', record('plank'), [
    ['plank-15', 'Stützpfeiler', '15 Sekunden Plank', 15],
    ['plank-30', 'Stahlträger', '30 Sekunden Plank', 30],
    ['plank-60', 'Brückenbau', '60 Sekunden Plank', 60],
    ['plank-120', 'Unerschütterlich', '2 Minuten Plank', 120],
  ]),
  ...make('habit', goalDays, [
    ['goal-1', 'Erste Schicht', 'Ein Tagesziel geschafft', 1],
    ['goal-10', 'Stammbelegschaft', '10 Tagesziele geschafft', 10],
    ['goal-50', 'Werksmeister', '50 Tagesziele geschafft', 50],
  ]),
  ...make('habit', (s) => s.stars, [
    ['star-1', 'Gute Woche', 'Ein Wochenziel geschafft', 1],
    ['star-4', 'Guter Monat', '4 Wochenziele geschafft', 4],
    ['star-12', 'Gutes Quartal', '12 Wochenziele geschafft', 12],
  ]),
  ...make('habit', (s) => s.workouts, [
    ['workout-1', 'Nach Plan', 'Ein geführtes Training geschafft', 1],
    ['workout-15', 'Eingespielt', '15 geführte Trainings geschafft', 15],
  ]),
  ...make('factory', (s) => s.projectsDone, [
    ['project-1', 'Es fährt!', 'Das erste Bauprojekt fertiggestellt', 1],
    ['project-3', 'Baumeister', '3 Bauprojekte fertiggestellt', 3],
    ['project-6', 'Abgehoben', 'Die Rakete fertiggestellt', 6],
    ['project-12', 'Serienfertigung', '12 Bauprojekte fertiggestellt', 12],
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
  ]),
  ...make('city', (s) => s.care.repaired, [
    ['repair-1', 'Schnelle Hilfe', 'Den ersten Schaden repariert', 1],
    ['repair-25', 'Stadtwerke', '25 Schäden repariert', 25],
    ['repair-100', 'Unverzichtbar', '100 Schäden repariert', 100],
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
