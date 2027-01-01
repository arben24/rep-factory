import './style.css';
import { CONFIG } from './config';
import { build, demolish, extend } from './game/city';
import { passDays, swapRepair } from './game/care';
import { refreshQuests, swapQuest } from './game/quests';
import { addRep, buyUpgrade, finishWorkout, snapshot, tierOf } from './game/game';
import { collectAchievements } from './game/achievements';
import type { Achievement } from './game/achievements';
import { dayKey } from './game/calendar';
import type { GameSnapshot } from './game/game';
import { loadGame, parseSave, saveGame, serialize } from './game/save';
import { newGame } from './game/state';
import { MACHINE_IDS, RIDE_IDS, machineOf, noMaterials } from './game/state';
import type { Damage, GameState, MachineId, Quest, RideId } from './game/state';
import { RIDES, RideRun, finishRide, rideFoodDays, rideGoal, rideOpen, rideProject } from './game/ride';
import { dailyWorkout, planWeek, workoutMinutes } from './game/week';
import { WORKOUTS, WorkoutRun, planSteps, rescueWorkout } from './game/workout';
import type { WorkoutPlan, WorkoutStep } from './game/workout';
import { sounds, startTraining, stopTraining } from './training';
import type { TrainingHost } from './training';
import { downloadJson } from './ui/download';
import { CityScene } from './ui/city/cityScene';
import { CityView, bonusText, hourNow } from './ui/city/cityView';
import { FactoryView } from './ui/factoryView';
import { formatNumber } from './ui/format';
import { prepare } from './ui/scene/canvas';
import { complete, drawProject } from './ui/scene/projects';
import { MATERIAL_TEXT, RIDE_TEXT, amountText, brickText, countText, machineName, projectName, rankName } from './ui/texts';
import { CareBoard, buildingName, damageName, foodText, openRepairsText, powerText } from './ui/care';
import { QuestBoard, giverOf, openQuestsText, rewardText } from './ui/quests';
import { IntroView, introPending } from './ui/intro/introView';
import { StatsView, previewChart } from './ui/stats';
import { renderWeek } from './ui/week';
import { logCity } from './game/stats';
import { renderTrophies } from './ui/trophies';
import { voice } from './ui/voice';
import { installModel, openMicrophone } from './speech/recognizer';
import { voiceControl } from './speech/voiceControl';
import { reminders } from './reminders/reminders';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const message = el('message');
const importFile = el<HTMLInputElement>('import-file');
const planDialog = el<HTMLDialogElement>('plan-dialog');
const trophyDialog = el<HTMLDialogElement>('trophy-dialog');
const summaryDialog = el<HTMLDialogElement>('summary-dialog');

/** Beim allerersten Besuch läuft der Einstiegsfilm. Muss vor dem ersten Speichern feststehen. */
const firstVisit = introPending.check(localStorage, localStorage.getItem('repfactory-save') !== null);
const loaded = loadGame(localStorage);
let state: GameState = loaded.state;
let training = false;
let inCity = false;
let inIntro = false;
/** Was die laufende Einheit gebracht hat, für die Zusammenfassung. */
let session = newSession();

function newSession() {
  return {
    energy: 0, bonus: 0, deep: 0, deepOpened: false, bricks: 0, food: 0, fuel: 0, charged: false, parts: noMaterials(), projects: [] as number[], rebuilt: [] as MachineId[],
    quests: [] as Quest[], repaired: [] as Damage[], rides: [] as Array<{ id: RideId; bricks: number }>, achievements: [] as Achievement[], records: new Map<string, string>(),
  };
}

const view = new FactoryView(el('status'), el('project'), el('machines'), el('gallery'), (id) => {
  const bought = buyUpgrade(state, id);
  if (bought) {
    sounds.start().then(() => sounds.buy(), () => {});
    save();
  }
  render();
  return bought;
});

// --- Stadt

const cityScene = new CityScene();
/** Führt eine Änderung an der Stadt aus und meldet neue Erfolge. */
function changeCity(change: () => boolean): boolean {
  if (!change()) return false;
  sounds.start().then(() => sounds.buy(), () => {});
  const fresh = collectAchievements(state);
  logCity(state, Date.now());
  save();
  render();
  if (fresh.length > 0) announce(fresh);
  return true;
}
const cityView = new CityView(el('city'), cityScene, {
  build: (lot, id) => changeCity(() => build(state, lot, id)),
  extend: (lot) => changeCity(() => extend(state, lot)),
  demolish: (lot) => changeCity(() => demolish(state, lot)),
  swapQuest: swap,
  swapRepair: changeRepair,
});
const careBoard = new CareBoard(el('care'), changeRepair);
function changeRepair(lot: number): boolean {
  if (!swapRepair(state, lot)) return false;
  save();
  render();
  return true;
}
const questBoard = new QuestBoard(el('quests'), swap);
function swap(slot: number): boolean {
  if (!swapQuest(state, slot)) return false;
  save();
  render();
  return true;
}

function showCity(on: boolean): void {
  inCity = on;
  el('game').hidden = on;
  el('city').hidden = !on;
  if (on) {
    cityView.open();
    say('');
  }
  render();
}
function openCity(): void {
  showCity(true);
  history.pushState('city', '');
}

const townCanvas = el<HTMLCanvasElement>('town-canvas');
let lastTown = 0;
/** Lebendige Vorschau der Stadt auf der Startseite, nur solange sie zu sehen ist. */
function drawTown(now: number): void {
  if (now - lastTown < 30) return;
  const dt = Math.min(0.1, (now - lastTown) / 1000);
  lastTown = now;
  const box = townCanvas.getBoundingClientRect();
  if (box.bottom < 0 || box.top > innerHeight) return;
  const view = prepare(townCanvas);
  if (view) cityScene.draw(view.ctx, view.w, view.h, dt, cityScene.fit(view.w, view.h), hourNow());
}

// --- Einführung

/** Nach dem Film gleich die Trainingsauswahl öffnen? */
let trainAfterIntro = false;
const intro = new IntroView(el('intro'), (train) => {
  trainAfterIntro = train;
  history.back();
});
function openIntro(): void {
  inIntro = true;
  el('game').hidden = true;
  el('intro').hidden = false;
  intro.open();
  if (location.hash === '#intro') history.replaceState(null, '', location.pathname + location.search);
  history.pushState('intro', '');
}
function closeIntro(): void {
  inIntro = false;
  intro.close();
  introPending.done(localStorage);
  el('intro').hidden = true;
  el('game').hidden = false;
  window.scrollTo(0, 0);
  render();
  if (trainAfterIntro) openPlans();
  trainAfterIntro = false;
}

const host: TrainingHost = {
  snapshot: () => snapshot(state, Date.now()),
  rep(exercise, amount, set, tempo, ride, deepSet) {
    const result = addRep(state, exercise, Date.now(), amount, set, tempo, ride, deepSet);
    if (result.deep) session.deep += amount;
    session.deepOpened ||= result.deepOpened;
    if (result.cargo?.ride === 'rocket') session.fuel += result.cargo.amount;
    else if (result.cargo) session.food += result.cargo.amount;
    else session.charged = true;
    session.energy += result.energy;
    session.bricks += result.bricks;
    session.quests.push(...result.quests);
    session.repaired.push(...result.care.repaired);
    session.parts[machineOf(exercise)] += result.parts;
    if (result.rebuilt) session.rebuilt.push(result.rebuilt);
    if (result.projectDone !== null) session.projects.push(result.projectDone);
    session.achievements.push(...result.achievements);
    if (result.record && set >= 3) session.records.set(exercise, `${amountText(exercise, set)} am Stück`);
    save();
    return result;
  },
  workoutDone() {
    const result = finishWorkout(state, session.energy);
    session.bonus += result.bonus;
    session.achievements.push(...result.achievements);
    save();
  },
  rideDone(id) {
    const { bricks, achievements } = finishRide(state, id, Date.now());
    session.bricks += bricks;
    session.rides.push({ id, bricks });
    session.achievements.push(...achievements);
    save();
    return bricks;
  },
  finish: () => el('finish-button').click(),
};

function save(): void {
  try {
    saveGame(localStorage, state);
  } catch (error) {
    console.error(error);
    say('Speichern nicht möglich. Sichere deinen Stand über „Exportieren“.', true);
  }
}

function say(text: string, bad = false): void {
  message.textContent = text;
  message.classList.toggle('bad', bad);
}

function announce(achievements: Achievement[]): void {
  if (achievements.length > 3) say(`${achievements.length} Erfolge geschafft`);
  else if (achievements.length > 0) say(`Erfolg geschafft: ${achievements.map((a) => a.name).join(', ')}`);
}

function render(): void {
  const newDay = passDays(state, Date.now());
  const newWeek = planWeek(state, Date.now());
  if (refreshQuests(state, Date.now()) || newDay || newWeek) save();
  const s = snapshot(state, Date.now());
  view.render(s);
  careBoard.render(s.city);
  questBoard.render(s.quests);
  renderWeek(el('week-view'), el('week-deep'), s);
  renderToday(s);
  renderProgress(s);
  const callers = s.quests.flatMap((q, slot) => (q.finishedOn === null ? [{ slot, exercise: q.exercise }] : []));
  cityScene.update(s.city, s.points >= s.dailyGoal, callers);
  if (inCity) cityView.render(s);
  el('town-title').textContent = `Deine Stadt: ${rankName(s.city.rank)}`;
  el('town-text').textContent = [
    s.city.residents > 0 ? `${formatNumber(s.city.residents)} Bewohner, ${bonusText(s.city)} mehr pro Wiederholung` : 'Hier wohnt noch niemand',
    s.city.bricks > 0 ? `${brickText(s.city.bricks)} zum Bauen` : '',
    Object.values(s.city.gifts).some((n) => n > 0) ? 'Ein Geschenk wartet auf seinen Platz' : '',
  ].filter(Boolean).join('. ');
  el('city-button').classList.toggle('primary', s.city.bricks > 0);
  el('trophy-count').textContent = String(state.achievements.length);
}

/** Mit einem Tippen zum passenden Training, aber nur an Trainingstagen. */
function renderToday(s: GameSnapshot): void {
  const button = el<HTMLButtonElement>('today-button');
  const choice = s.week.days.find((d) => d.today)?.state === 'planned' ? dailyWorkout(state, Date.now()) : null;
  button.hidden = choice === null;
  if (!choice) return;
  fillPlan(button, choice);
  button.onclick = () => void begin(choice);
}

// --- Statistik

const statsDialog = el<HTMLDialogElement>('stats-dialog');
const statsView = new StatsView(el('stats-view'));
el('stats-button').addEventListener('click', () => {
  statsDialog.showModal();
  statsView.render(state, Date.now());
});
let progressKey = '';
/** Vorschau auf der Startseite. Gezeichnet wird nur, wenn sie zu sehen ist und sich etwas geändert hat. */
function renderProgress(s: GameSnapshot): void {
  const box = el('progress-chart');
  const width = Math.floor(box.clientWidth);
  const key = JSON.stringify([width, dayKey(Date.now()), s.points, s.dailyGoal]);
  if (width === 0 || key === progressKey) return;
  progressKey = key;
  el('progress-text').textContent = `Diese Woche: ${s.weekGoals} von ${s.weeklyGoal} Tageszielen geschafft. Die gestrichelte Linie ist das Tagesziel.`;
  box.replaceChildren(previewChart(state, Date.now(), width));
}
let lastWidth = innerWidth;
addEventListener('resize', () => {
  // Die Adressleiste ändert nur die Höhe. Neu zeichnen würde eine offene Ablesung schließen.
  if (innerWidth === lastWidth) return;
  lastWidth = innerWidth;
  if (!training && !inCity && !inIntro) render();
  if (statsDialog.open) statsView.render(state, Date.now());
});

// --- Training auswählen und starten

interface Choice { plan: WorkoutPlan; steps: WorkoutStep[] }
function fillPlan(button: HTMLElement, { plan, steps }: Choice): void {
  button.querySelector('b')!.textContent = plan.name;
  button.querySelector('.about')!.textContent = plan.id === 'today' ? `${plan.text}, etwa\u00a0${workoutMinutes(steps)}\u00a0Minuten` : plan.text;
  const round = steps.slice(0, steps.length / plan.rounds);
  button.querySelector('.steps')!.textContent =
    `${plan.rounds > 1 ? `${plan.rounds} Runden: ` : ''}${round.map((s) => amountText(s.exercise, s.amount).replace(' ', '\u00a0')).join(', ')}`;
}

function renderPlans(): void {
  el('plan-care').textContent = openRepairsText(state.care.damages);
  el('plan-quests').textContent = openQuestsText(state.quests);
  el<HTMLInputElement>(state.kneePushups ? 'variant-knees' : 'variant-full').checked = true;
  renderRides();
  const rescue = rescueWorkout(state);
  const today = dailyWorkout(state, Date.now());
  const choices: Choice[] = WORKOUTS.map((plan) => ({ plan, steps: planSteps(plan, state.records, state.kneePushups) }));
  el('plans').replaceChildren(
    ...[...(today ? [today] : []), ...(rescue ? [rescue] : []), ...choices].map((choice) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = choice === today ? 'plan today' : choice === rescue ? 'plan rescue' : 'plan';
      button.innerHTML = '<b></b><span class="about"></span><span class="steps"></span>';
      fillPlan(button, choice);
      button.addEventListener('click', () => void begin(choice));
      return button;
    }),
  );
}

const foodDaysText = (days: number | null): string => (days === null ? '' : `Nahrung für ${days === 1 ? 'einen Tag' : `${days} Tage`}`);

/** Fahrten mit den eigenen Fahrzeugen. Was noch nicht gebaut ist, steht als Ausblick da. */
function renderRides(): void {
  el('rides').replaceChildren(
    ...RIDE_IDS.map((id) => {
      const button = document.createElement('button');
      const open = rideOpen(state, id);
      button.type = 'button';
      button.disabled = !open;
      button.innerHTML = '<canvas aria-hidden="true"></canvas><b></b><span class="about"></span><span class="steps"></span>';
      button.querySelector('b')!.textContent = RIDE_TEXT[id].name;
      button.querySelector('.about')!.textContent = open ? RIDE_TEXT[id].text : `Kommt mit: ${projectName(rideProject(id))}`;
      button.querySelector('.steps')!.textContent = open ? [`etwa ${amountText(RIDES[id].exercise, rideGoal(state, id))}`, foodDaysText(rideFoodDays(state, id))].filter(Boolean).join(', ') : '';
      button.addEventListener('click', () => {
        const exercise = RIDES[id].exercise === 'pushup' && state.kneePushups ? 'kneePushup' : RIDES[id].exercise;
        void begin(null, new RideRun(id, exercise, rideGoal(state, id)));
      });
      requestAnimationFrame(() => {
        const view = prepare(button.querySelector('canvas')!);
        if (view) drawProject(view.ctx, RIDES[id].project, view.w / 2 - view.h * 0.8, view.h - 2, view.h * 1.6, complete);
      });
      return button;
    }),
  );
}

async function begin(choice: Choice | null, ride: RideRun | null = null): Promise<void> {
  planDialog.close();
  const button = el<HTMLButtonElement>('train-button');
  button.disabled = true;
  session = newSession();
  const workout = choice ? new WorkoutRun(choice.plan, choice.steps) : null;
  try {
    if (await startTraining({ host, workout, ride, kneePushups: state.kneePushups }, say)) {
      say('');
      showTraining(true);
      history.pushState('training', '');
    }
  } catch (error) {
    say(error instanceof Error ? error.message : String(error), true);
  } finally {
    button.disabled = false;
  }
}

function showTraining(on: boolean): void {
  training = on;
  el('game').hidden = on;
  el('training').hidden = !on;
}

function endTraining(): void {
  if (!training) return;
  const counts = stopTraining();
  showTraining(false);
  save();
  render();
  if (Object.values(counts).some((n) => n > 0)) showSummary(countText(counts));
}

function showSummary(counts: string): void {
  const rows: Array<[string, string]> = [[counts, `+${formatNumber(session.energy)} Energie`]];
  if (session.deep > 0) rows.push([`Davon ${session.deep} tief`, 'zählen 1,5\u2011fach']);
  if (session.deepOpened) rows.push(['Tiefe Kniebeugen', 'Freigeschaltet']);
  const parts = MACHINE_IDS.filter((id) => session.parts[id] > 0).map((id) => `${formatNumber(session.parts[id])} ${MATERIAL_TEXT[id].name}`);
  if (parts.length > 0) rows.push(['Hergestellt', parts.join(', ')]);
  if (session.bricks > 0) rows.push(['Für deine Stadt', brickText(session.bricks)]);
  if (session.bonus > 0) rows.push(['Training vollständig geschafft', `+${formatNumber(session.bonus)} Energie`]);
  const { power, food, lots } = snapshot(state, Date.now()).city;
  if (session.food > 0) rows.push([`${formatNumber(Math.round(session.food))} Nahrung geladen`, food.need > 0 ? foodText(food) : 'Geerntet']);
  if (session.fuel > 0) rows.push(['Treibstoff getankt', formatNumber(Math.round(session.fuel))]);
  if (session.charged && power.need > 0) rows.push(['Stadtbatterie geladen', powerText(power)]);
  for (const damage of session.repaired) rows.push([`${buildingName(lots, damage.lot)}: ${damageName(damage)}`, 'Repariert']);
  for (const { id, bricks } of session.rides) rows.push([RIDE_TEXT[id].done, bricks > 0 ? `+${brickText(bricks)}` : 'Geschafft']);
  for (const quest of session.quests) rows.push([`Auftrag von ${giverOf(quest).name}`, rewardText(quest)]);
  for (const index of session.projects) rows.push([projectName(index), 'Ab in die Stadt']);
  for (const id of new Set(session.rebuilt)) rows.push([machineName(id, tierOf(state, id)), 'Umgebaut']);
  for (const record of session.records.values()) rows.push([record, 'Neuer Rekord']);
  for (const a of session.achievements) rows.push([a.name, 'Erfolg']);
  el('summary').replaceChildren(
    ...rows.map(([what, value]) => {
      const item = document.createElement('li');
      const left = document.createElement('span');
      const right = document.createElement('b');
      left.textContent = what;
      right.textContent = value;
      item.append(left, right);
      return item;
    }),
  );
  el('summary-city').hidden = session.bricks === 0 && !session.quests.some((q) => q.gift);
  summaryDialog.showModal();
}

function openPlans(): void {
  renderPlans();
  planDialog.showModal();
}
el('train-button').addEventListener('click', openPlans);
el('intro-button').addEventListener('click', openIntro);
el('free-button').addEventListener('click', () => void begin(null));
for (const [id, knees] of [['variant-knees', true], ['variant-full', false]] as const) {
  el(id).addEventListener('change', () => {
    state.kneePushups = knees;
    save();
    renderPlans();
  });
}
// Auch die Zurück-Taste des Handys beendet das Training.
el('finish-button').addEventListener('click', () => history.back());
window.addEventListener('popstate', () => {
  endTraining();
  if (inCity) showCity(false);
  if (inIntro) closeIntro();
});
el('city-button').addEventListener('click', openCity);
townCanvas.addEventListener('click', openCity);
el('city-back').addEventListener('click', () => history.back());
el('summary-city').addEventListener('click', () => {
  summaryDialog.close();
  openCity();
});
el('diagnose-button').addEventListener('click', () => {
  el('diagnose').hidden = !el('diagnose').hidden;
});

// --- Erfolge und Einstellungen

el('trophy-button').addEventListener('click', () => {
  renderTrophies(el('trophies'), el('trophy-summary'), state);
  trophyDialog.showModal();
});
for (const button of document.querySelectorAll<HTMLButtonElement>('dialog .close')) {
  button.addEventListener('click', () => button.closest('dialog')!.close());
}
const voiceBox = el<HTMLInputElement>('voice');
voiceBox.checked = voice.enabled;
voiceBox.addEventListener('change', () => {
  voice.enabled = voiceBox.checked;
});
const speechBox = el<HTMLInputElement>('speech');
const speechStatus = el('speech-status');
const SPEECH_COMMANDS = 'Im Training hört das Spiel auf „Pause“, „Weiter“, „Wie viele noch?“ und „Training beenden“.';
const SPEECH_HELP = `${SPEECH_COMMANDS} Lädt beim Einschalten einmalig 46 MB, am besten im WLAN.`;
speechBox.checked = voiceControl.enabled;
speechStatus.textContent = SPEECH_HELP;
speechBox.addEventListener('change', async () => {
  voiceControl.enabled = false;
  if (!speechBox.checked) return;
  speechBox.disabled = true;
  try {
    // Erst die Erlaubnis, sonst lädt jemand 46 MB umsonst.
    for (const track of (await openMicrophone()).getTracks()) track.stop();
    await installModel((share) => {
      speechStatus.textContent = `Sprachmodell wird geladen: ${Math.round(share * 100)} %`;
    });
    voiceControl.enabled = true;
    speechStatus.textContent = `Bereit. ${SPEECH_COMMANDS}`;
  } catch (error) {
    speechBox.checked = false;
    speechStatus.textContent = error instanceof Error ? error.message : SPEECH_HELP;
  } finally {
    speechBox.disabled = false;
  }
});

const reminderBox = el<HTMLInputElement>('reminders');
const reminderStatus = el('reminders-status');
const REMINDER_HELP = 'Deine Stadt meldet sich, wenn sie dich braucht: höchstens einmal am Tag und nie an Ruhetagen. Die Uhrzeit bestimmt Chrome.';
async function showReminders(): Promise<void> {
  reminderBox.checked = reminders.enabled;
  reminderStatus.textContent = reminders.enabled ? await reminders.status() : REMINDER_HELP;
}
reminderBox.addEventListener('change', async () => {
  reminderBox.disabled = true;
  try {
    if (reminderBox.checked) await reminders.enable(state);
    else await reminders.disable();
    await showReminders();
  } catch (error) {
    reminderBox.checked = reminders.enabled;
    reminderStatus.textContent = error instanceof Error ? error.message : REMINDER_HELP;
  } finally {
    reminderBox.disabled = false;
  }
});
const planReminders = (): void => void reminders.update(state).catch((error: unknown) => console.warn('Erinnerungen nicht geplant', error));
function reopenReminders(): void {
  reminders.opened().catch((error: unknown) => console.warn('Erinnerungen nicht angemeldet', error)).finally(() => void showReminders());
}

el('export-button').addEventListener('click', () => {
  downloadJson(serialize(state), 'repfactory-spielstand');
});
el('import-button').addEventListener('click', () => importFile.click());
importFile.addEventListener('change', async () => {
  const file = importFile.files?.[0];
  importFile.value = '';
  if (!file) return;
  try {
    const imported = parseSave(await file.text());
    if (!confirm('Der jetzige Spielstand wird durch die Datei ersetzt. Fortfahren?')) return;
    state = imported;
    save();
    say('Spielstand geladen.');
    render();
  } catch (error) {
    say(error instanceof Error ? error.message : String(error), true);
  }
});
el('new-button').addEventListener('click', () => {
  if (!confirm('Wirklich neu beginnen? Der jetzige Spielstand wird gelöscht. Sichere ihn vorher mit „Exportieren“.')) return;
  state = newGame();
  save();
  say('Neues Spiel begonnen.');
  render();
});

// --- Laufender Betrieb

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    save();
    planReminders();
  } else {
    render();
    reopenReminders();
  }
});
// Ein zweiter offener Tab übernimmt den neuesten Stand, statt ihn zu überschreiben.
window.addEventListener('storage', () => {
  if (training) return;
  state = loadGame(localStorage).state;
  render();
});

announce(collectAchievements(state));
render();
if (loaded.broken) say('Der Spielstand war beschädigt. Eine Kopie ist gesichert, das Spiel beginnt neu.', true);
// Nur wegen des Tageswechsels: Ohne Training ändert sich am Spielstand nichts.
setInterval(() => {
  if (training || document.visibilityState !== 'visible') return;
  render();
  planReminders();
}, 30_000);
setInterval(() => {
  if (document.visibilityState === 'visible') save();
}, CONFIG.game.autosaveMs);
const loop = (now: number) => {
  requestAnimationFrame(loop);
  if (training) return;
  if (inIntro) intro.draw(now);
  else if (inCity) cityView.draw(now);
  else {
    view.draw(now);
    drawTown(now);
  }
};
requestAnimationFrame(loop);
// Mit #intro am Ende der Adresse lässt sich die Einführung auch direkt verlinken.
if (firstVisit || location.hash === '#intro') openIntro();

planReminders();
reopenReminders();
void navigator.storage?.persist?.();
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error: unknown) => console.warn('Offline-Modus nicht verfügbar', error));
}
