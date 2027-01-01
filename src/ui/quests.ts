import type { ExerciseId } from '../counter/types';
import { QUEST_SLOTS, questBricks } from '../game/quests';
import { machineOf } from '../game/state';
import type { Quest } from '../game/state';
import { MATERIAL_COLOR } from './scene/canvas';
import { BUILDING_TEXT, amountText, brickText, exerciseName } from './texts';

/** Auftraggeber: Name, Anliegen und Aussehen. */
interface Giver { name: string; wish: string; skin: string; hair: string; shirt: string; look: 'long' | 'short' | 'cap' | 'bun' }

const GIVERS: readonly Giver[] = [
  { name: 'Oma Hilde', wish: 'Mein Gartenzaun braucht neue Latten. Packst du mit an?', skin: '#f0c9a4', hair: '#dfe3e8', shirt: '#a78bf0', look: 'bun' },
  { name: 'Bäcker Ali', wish: 'Der Teig knetet sich nicht von allein!', skin: '#d9a47a', hair: '#f4f5f7', shirt: '#f4f5f7', look: 'cap' },
  { name: 'Postbotin Jana', wish: 'Die Pakete stapeln sich bis zur Decke.', skin: '#f0c49a', hair: '#8a4a2c', shirt: '#ffb224', look: 'long' },
  { name: 'Hausmeister Kurt', wish: 'Der Aufzug steht. Jemand muss kurbeln.', skin: '#e8b48c', hair: '#3f84dd', shirt: '#56779c', look: 'cap' },
  { name: 'Lehrerin Aylin', wish: 'Meine Klasse will sehen, wie man das richtig macht.', skin: '#e0ae82', hair: '#2b2420', shirt: '#2f9f8f', look: 'long' },
  { name: 'Gärtner Tom', wish: 'Die Bäume im Park haben Durst.', skin: '#f0c49a', hair: '#c9803a', shirt: '#4f9d4a', look: 'short' },
  { name: 'Ärztin Lena', wish: 'Ein gutes Vorbild hilft mehr als jedes Rezept.', skin: '#8f5f3f', hair: '#1f1a18', shirt: '#e9edf2', look: 'bun' },
  { name: 'Feuerwehrmann Max', wish: 'Der Schlauchturm braucht Schwung.', skin: '#e8b48c', hair: '#e0574b', shirt: '#3a4552', look: 'cap' },
  { name: 'Friseurin Samira', wish: 'Ohne Strom kein Föhn. Hilfst du mir aus?', skin: '#c98f66', hair: '#7b3fa0', shirt: '#ff8ab0', look: 'long' },
  { name: 'Busfahrer Piotr', wish: 'Mein Bus springt nicht an. Wir müssen schieben!', skin: '#f0c9a4', hair: '#33527a', shirt: '#5aa2f5', look: 'cap' },
  { name: 'Köchin Mai', wish: 'Zwanzig Gäste, und der Herd ist kalt.', skin: '#efc79b', hair: '#f4f5f7', shirt: '#f4f5f7', look: 'cap' },
  { name: 'Opa Heinz', wish: 'Früher habe ich das vor dem Frühstück gemacht. Zeig mal!', skin: '#f0c9a4', hair: '#dfe3e8', shirt: '#8a5a34', look: 'short' },
  { name: 'Musikerin Zoe', wish: 'Gib mir den Takt vor, dann schreibe ich ein Lied!', skin: '#8f5f3f', hair: '#2f9f8f', shirt: '#ffb224', look: 'bun' },
  { name: 'Mechaniker Deniz', wish: 'Die Hebebühne klemmt. Jetzt hilft nur Muskelkraft.', skin: '#d9a47a', hair: '#2b2420', shirt: '#3f84dd', look: 'short' },
  { name: 'Bibliothekarin Ruth', wish: 'Die Bücher sind schwer, und das Regal ist hoch.', skin: '#e8b48c', hair: '#b9853f', shirt: '#4f9d4a', look: 'bun' },
  { name: 'Fischer Hannes', wish: 'Das Netz ist voll! Allein ziehe ich das nie an Land.', skin: '#e8b48c', hair: '#ffb224', shirt: '#2f6fc0', look: 'cap' },
];

const GIFT_GIVERS: Record<NonNullable<Quest['gift']>, Giver> = {
  playground: { name: 'Mia', wish: 'Wir Kinder wünschen uns einen Spielplatz!', skin: '#f0c49a', hair: '#e0a02c', shirt: '#ff8ab0', look: 'long' },
  fountain: { name: 'Marktfrau Rosa', wish: 'Auf unserem Platz fehlt ein Brunnen.', skin: '#d9a47a', hair: '#5a3424', shirt: '#e0574b', look: 'bun' },
  stage: { name: 'Kapellmeister Otto', wish: 'Wir proben seit Jahren in der Garage. Eine Bühne wäre ein Traum!', skin: '#f0c9a4', hair: '#8d949c', shirt: '#2d353f', look: 'short' },
  pool: { name: 'Bademeister Jo', wish: 'Ein Freibad, das wäre was!', skin: '#b57d54', hair: '#2b2420', shirt: '#5aa2f5', look: 'short' },
  balloon: { name: 'Ballonfahrer Emil', wish: 'Von oben ist deine Stadt bestimmt noch schöner.', skin: '#e8b48c', hair: '#8a5a34', shirt: '#c98b4a', look: 'cap' },
  carousel: { name: 'Schausteller Rico', wish: 'Mein Karussell sucht ein Zuhause. Und jemanden, der es anschiebt!', skin: '#d9a47a', hair: '#2b2420', shirt: '#e0574b', look: 'short' },
  zoo: { name: 'Tierpflegerin Nala', wish: 'Der Elefant braucht mehr Platz. Und Gesellschaft beim Turnen.', skin: '#8f5f3f', hair: '#1f1a18', shirt: '#4f9d4a', look: 'long' },
  icerink: { name: 'Eisläuferin Svea', wish: 'Eine Eisbahn mitten in der Stadt, das wäre ein Traum!', skin: '#f0c9a4', hair: '#e9cf6a', shirt: '#8fe3ff', look: 'bun' },
  lighthouse: { name: 'Kapitänin Frauke', wish: 'Unsere Schiffe brauchen ein Licht, das sie nach Hause bringt.', skin: '#e8b48c', hair: '#33445c', shirt: '#f4f5f7', look: 'cap' },
  statue: { name: 'Bürgermeisterin Inge', wish: 'So viel Fleiß verdient ein Denkmal!', skin: '#f0c9a4', hair: '#b9853f', shirt: '#33527a', look: 'bun' },
};
export const giverOf = (quest: Quest): Giver => (quest.gift ? GIFT_GIVERS[quest.gift] : GIVERS[quest.serial % GIVERS.length]!);

/** Zum Beispiel "12 Kniebeugen am Stück". */
export const taskText = (quest: Quest): string =>
  amountText(quest.exercise, quest.goal)
  + { total: '', set: ' am Stück', steam: ' mit Volldampf' }[quest.kind]
  + (quest.exercise === 'pushup' ? ' (auch auf den Knien)' : '');
export const rewardText = (quest: Quest): string =>
  quest.gift ? `${BUILDING_TEXT[quest.gift].levels[0]} als Geschenk` : `+${brickText(questBricks(quest))}`;

/** Fortschritt des Auftrags, der zur laufenden Übung passt, für die Anzeige im Training. */
export function liveQuestText(quests: readonly Quest[], exercise: ExerciseId, set: number): string {
  const quest = quests.find((q) => q.finishedOn === null && q.exercise === machineOf(exercise));
  if (!quest) return '';
  // Am Stück zählt die laufende Serie, nicht der beste Versuch.
  const done = quest.kind === 'set' ? Math.min(set, quest.goal) : quest.done;
  return `Auftrag ${done} / ${quest.goal}${{ total: '', set: ' am Stück', steam: ' mit Volldampf' }[quest.kind]}`;
}

/** Kurzliste vor dem Training. */
export function openQuestsText(quests: readonly Quest[]): string {
  const open = quests.filter((q) => q.finishedOn === null);
  return open.length === 0 ? '' : `Offene Aufträge: ${open.map((q) => amountText(q.exercise, q.goal - (q.kind === 'set' ? 0 : q.done))
    + { total: '', set: ' am Stück', steam: ' mit Volldampf' }[q.kind]).join(', ')}`;
}

function portrait({ skin, hair, shirt, look }: Giver): string {
  const styles: Record<Giver['look'], string> = {
    short: `<path d="M17 24q0-13 13-13t13 13q-5-6-13-6t-13 6z" fill="${hair}"/>`,
    long: `<path d="M16 25q-1-15 14-15t14 15q-5-8-14-8t-14 8z" fill="${hair}"/>`,
    bun: `<circle cx="30" cy="9" r="5" fill="${hair}"/><path d="M17 24q0-12 13-12t13 12q-5-6-13-6t-13 6z" fill="${hair}"/>`,
    cap: `<path d="M17 21q0-11 13-11t13 11z" fill="${hair}"/><path d="M28 21h20q-3 3-9 3h-11z" fill="${hair}" opacity=".75"/>`,
  };
  return `<svg viewBox="-1 -1 62 62" aria-hidden="true"><circle cx="30" cy="30" r="30" fill="#39495a"/>
    ${look === 'long' ? `<path d="M16 24h28v20q-14 6-28 0z" fill="${hair}"/>` : ''}
    <path d="M9 56q2-15 21-15t21 15a30 30 0 0 1-42 0z" fill="${shirt}"/><rect x="26" y="35" width="8" height="9" fill="${skin}"/>
    <circle cx="30" cy="27" r="12" fill="${skin}"/>${styles[look]}
    <circle cx="25.5" cy="28" r="1.5" fill="#2b2420"/><circle cx="34.5" cy="28" r="1.5" fill="#2b2420"/>
    <path d="M25.5 32.5q4.5 4 9 0" fill="none" stroke="#2b2420" stroke-width="1.5" stroke-linecap="round"/></svg>`;
}

/** Karte eines Auftrags, auf der Startseite und in der Stadt gleich. */
export function questCard(quest: Quest, onSwap: () => void): HTMLElement {
  const giver = giverOf(quest);
  const finished = quest.finishedOn !== null;
  const card = document.createElement('article');
  card.className = finished ? 'quest finished' : 'quest';
  card.innerHTML = `${portrait(giver)}<div><div class="head"><b class="who"></b></div><p class="wish"></p><strong class="task"></strong>
    <span class="gate"><span class="bar"><i></i></span><span class="done"></span></span><span class="reward-line"></span></div>`;
  const set = (name: string, value: string) => {
    card.querySelector(name)!.textContent = value;
  };
  set('.who', giver.name);
  set('.wish', finished ? 'Vielen Dank, du bist spitze!' : `„${giver.wish}“`);
  set('.task', taskText(quest));
  set('.done', finished ? 'Geschafft' : quest.kind === 'set' ? `Bester Versuch ${quest.done} / ${quest.goal}` : `${quest.done} / ${quest.goal}`);
  set('.reward-line', finished ? `${rewardText(quest)} erhalten. Morgen kommt ein neuer Auftrag.` : `Dafür gibt es: ${rewardText(quest)}`);
  const bar = card.querySelector<HTMLElement>('i')!;
  bar.style.width = `${(quest.done / quest.goal) * 100}%`;
  bar.style.background = MATERIAL_COLOR[quest.exercise];
  if (!finished) {
    const swap = document.createElement('button');
    swap.type = 'button';
    swap.className = 'swap';
    swap.textContent = 'Tauschen';
    swap.setAttribute('aria-label', `Auftrag von ${giver.name} gegen eine andere Übung als ${exerciseName(quest.exercise)} tauschen`);
    // Angefangenes nicht aus Versehen wegwerfen.
    swap.addEventListener('click', () => {
      if (quest.done === 0 || confirm('Der Fortschritt dieses Auftrags geht dabei verloren. Trotzdem tauschen?')) onSwap();
    });
    card.querySelector('.head')!.append(swap);
  }
  return card;
}

/** Auftragsliste der Startseite. Baut nur neu auf, wenn sich etwas geändert hat. */
export class QuestBoard {
  private key = '';
  constructor(private readonly root: HTMLElement, private readonly onSwap: (slot: number) => void) {}

  render(quests: readonly Quest[]): void {
    const key = JSON.stringify(quests);
    if (key === this.key) return;
    this.key = key;
    this.root.replaceChildren(...quests.slice(0, QUEST_SLOTS).map((quest, slot) => questCard(quest, () => this.onSwap(slot))));
  }
}
