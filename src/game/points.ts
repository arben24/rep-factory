import { CONFIG } from '../config';
import { EXERCISE_IDS } from '../counter/types';
import type { Counts } from './state';

/** Trainingspunkte eines Tages. Sie hängen nur von echten Wiederholungen ab, nicht von Maschinen oder Boni. */
export const pointsOfDay = (day: Counts | undefined): number =>
  day ? EXERCISE_IDS.reduce((sum, id) => sum + day[id] * CONFIG.game.exercises[id].points, 0) : 0;
