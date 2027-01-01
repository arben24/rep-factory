import { CONFIG } from '../../config';

export type ChapterId = 'story' | 'motor' | 'camera' | 'exercises' | 'tempo' | 'projects' | 'upgrades' | 'city' | 'care' | 'quests' | 'rest';

export interface Chapter {
  id: ChapterId;
  title: string;
  /** Untertitel im Film, wird auf Wunsch auch vorgelesen. */
  caption: string;
  /** Einzelheiten, wenn das Thema angetippt wird. */
  details: readonly string[];
  seconds: number;
}

const { game, tempo } = CONFIG;
const squatsPerBrick = game.city.pointsPerBrick / game.exercises.squat.points;
const seconds = (ms: number) => (ms / 1000).toLocaleString('de-DE');

export const CHAPTERS: readonly Chapter[] = [
  {
    id: 'story', seconds: 13, title: 'Eine Insel wartet auf dich',
    caption: 'Hier stand einmal eine große Stadt. Dann ging das Licht aus, und die Fabrik blieb stehen. Jetzt übernimmst du. Mit deiner Kraft kommt das Licht zurück, und Haus für Haus entsteht eine neue Stadt.',
    details: [
      'Die Fabrik ist noch da, aber niemand treibt die Maschinen an. Das machst du, mit echten Übungen.',
      'Aus deinem Training entstehen Fahrzeuge, Häuser und Parks.',
      'Aus einer kleinen Siedlung wird mit der Zeit eine Metropole.',
      'Die Bewohner verlassen sich auf dich. Sie brauchen Strom, und manchmal geht etwas kaputt.',
    ],
  },
  {
    id: 'motor', seconds: 8.5, title: 'Du bist der Motor',
    caption: 'Mach eine Übung vor dem Handy, und die Fabrik läuft. Jede Kniebeuge drückt die Presse herunter. Ohne dich steht alles still.',
    details: [
      'Die Kamera sieht deine Bewegung, und die Spielfigur macht sie mit.',
      'Jede saubere Wiederholung stellt ein Teil her und bringt Energie.',
      'Von allein passiert nichts. Nur dein Training bringt dich voran.',
    ],
  },
  {
    id: 'camera', seconds: 11, title: 'Handy hinstellen',
    caption: 'Stell das Handy auf Hüfthöhe und geh etwa 2 Meter zurück. Es erkennt und zählt deine Übungen. Das Kamerabild bleibt auf dem Handy.',
    details: [
      'Stell dich zu Beginn einmal aufrecht ganz ins Bild, von Kopf bis Fuß.',
      'Kniebeugen etwas schräg zur Kamera, Hampelmänner von vorn.',
      'Für Liegestütze und Plank das Handy tiefer stellen und seitlich davor liegen.',
      'Welche Übung du machst, erkennt das Spiel selbst.',
      'Es wird kein Bild gespeichert oder verschickt.',
    ],
  },
  {
    id: 'exercises', seconds: 13.6, title: 'Die vier Übungen',
    caption: 'Kniebeugen, Hampelmänner, Liegestütze und Plank: Jede Übung treibt ihre eigene Maschine an und liefert ein anderes Material.',
    details: [
      'Kniebeugen treiben die Presse an: Bleche.',
      'Hampelmänner pumpen den Blasebalg: Stahl.',
      'Liegestütze heben den Hammer: Träger. Auf den Knien zählt auch.',
      'Plank dreht den Generator: Strom.',
      'Du kannst frei trainieren oder einen fertigen Trainingsplan wählen.',
    ],
  },
  {
    id: 'tempo', seconds: 9, title: 'Finde deinen Rhythmus',
    caption: 'Bleib gleichmäßig in Bewegung, dann kommt das Schwungrad auf Touren. Das bringt bis zu doppelt so viel.',
    details: [
      `Ideal sind etwa ${seconds(tempo.targetMs.squat)} Sekunden pro Kniebeuge oder Liegestütz und gut 1 Sekunde pro Hampelmann.`,
      'Noch schneller bringt nichts extra. Lieber sauber als hastig.',
      'In einer Pause wird das Schwungrad langsamer. Es kommt aber schnell wieder in Fahrt.',
    ],
  },
  {
    id: 'projects', seconds: 10, title: 'Baue Fahrzeuge',
    caption: 'Deine Teile fliegen direkt ins Bauprojekt. Sind alle vier Materialien beisammen, ist der Traktor fertig. Danach warten größere Fahrzeuge.',
    details: [
      'Zwölf Fahrzeuge warten: erst Lokomotive, Kran und Flugzeug, später auch U-Boot, Zeppelin und Raumstation.',
      'Die vier Balken zeigen, welches Material noch fehlt. So weißt du, welche Übung als Nächstes hilft.',
      'Jedes fertige Fahrzeug zieht in deine Stadt.',
      'Traktor, Zug, Schiff und Rakete kannst du selbst bewegen: Jede Wiederholung bringt sie voran und Nahrung in die Stadt.',
    ],
  },
  {
    id: 'upgrades', seconds: 9.5, title: 'Werde stärker',
    caption: 'Mit Energie baust du deine Maschinen aus. Und schaffst du viele Wiederholungen am Stück, wird daraus eine ganz neue Maschine.',
    details: [
      'Ausbauen: Auf der Startseite bei einer Maschine auf „Ausbauen“ tippen. Sie liefert dann mehr pro Wiederholung.',
      `Umbauen: Das geht nur mit Leistung, zum Beispiel ${game.machines.squat.tiers[0]} Kniebeugen am Stück.`,
      'Erfolge und Rekorde machen dich dauerhaft stärker.',
    ],
  },
  {
    id: 'city', seconds: 12, title: 'Baue deine Stadt',
    caption: 'Training bringt Bausteine. Damit baust du Häuser, Parks und mehr. Deine Fahrzeuge sind dort unterwegs und erschließen neues Land.',
    details: [
      `${squatsPerBrick} Kniebeugen ergeben einen Baustein, andere Übungen zählen entsprechend.`,
      'Tippe auf ein freies Grundstück und such dir ein Gebäude aus. Später kannst du es ausbauen.',
      'Bewohner machen jede Wiederholung wertvoller. Parks und Cafés bringen mehr Bewohner in den Block.',
      'Abreißen gibt alle Bausteine zurück. Du kannst also nichts falsch machen.',
    ],
  },
  {
    id: 'care', seconds: 12, title: 'Halte die Stadt am Laufen',
    caption: 'Deine Stadt verbraucht jeden Tag Strom, und manchmal geht etwas kaputt. Dein Training lädt die Batterie und repariert Häuser. Je größer die Stadt, desto mehr braucht sie dich.',
    details: [
      'Jede Übung an den Maschinen lädt die Stadtbatterie, Plank am schnellsten.',
      `Voll reicht sie ${game.care.batteryDays} Tage. Danach geht das Licht aus, bis du wieder trainierst.`,
      `Nahrung erntest du mit dem Traktor. Ein voller Speicher reicht ${game.food.storeDays} Tage.`,
      'Der Schraubenschlüssel zeigt einen Schaden. Tippe darauf und sieh nach, welche Übung ihn behebt.',
      'Ohne Strom helfen die Bewohner nur halb so viel mit, und beschädigte Gebäude gar nicht.',
      'Zerstört wird nie etwas, auch nicht nach einer langen Pause.',
    ],
  },
  {
    id: 'quests', seconds: 10, title: 'Hilf deinen Bewohnern',
    caption: 'Wer eine Sprechblase hat, hat einen Auftrag für dich. Als Dank gibt es Bausteine oder Geschenke, zum Beispiel einen Spielplatz.',
    details: [
      'Bis zu drei Aufträge warten auf der Startseite und in der Stadt.',
      'Der Umfang richtet sich nach deinen eigenen Rekorden.',
      'Aufträge laufen nie ab, und du kannst sie gegen eine andere Übung tauschen.',
      'Ist einer erledigt, kommt am nächsten Tag ein neuer.',
    ],
  },
  {
    id: 'rest', seconds: 9.5, title: 'Pausen gehören dazu',
    caption: 'Drei Tagesziele pro Woche bringen einen Stern. Ruhetage sind eingeplant, und die volle Stadtbatterie hilft dir dabei.',
    details: [
      `Das Tagesziel sind am Anfang ${game.dailyGoal} Punkte, zum Beispiel ${game.dailyGoal / game.exercises.squat.points} Kniebeugen oder gemischt. Das sind etwa 10 Minuten.`,
      `Der Wochenplan passt es an: nach ${game.weeklyGoal} Tageszielen etwas mehr, nach einer Pause weniger.`,
      'Ist es erreicht, sinkt der Bonus. Mehr ist erlaubt, aber nicht nötig.',
      `Jeder Stern bringt dauerhaft ${game.starBonus * 100} % mehr aus jeder Wiederholung.`,
      'Hör auf deinen Körper. Bei Schmerzen machst du eine Pause.',
    ],
  },
];

export const FILM_SECONDS = CHAPTERS.reduce((sum, c) => sum + c.seconds, 0);
