import './style.css';
import { CONFIG } from './config';
import { addRep, buyUpgrade, finishWorkout, snapshot, tierOf } from './game/game';
import { collectAchievements } from './game/achievements';
import type { Achievement } from './game/achievements';
import { loadGame, parseSave, saveGame, serialize } from './game/save';
import { newGame } from './game/state';
import { MACHINE_IDS, machineOf, noMaterials } from './game/state';
import type { GameState, MachineId } from './game/state';
import { WORKOUTS, WorkoutRun, planSteps } from './game/workout';
import type { WorkoutPlan } from './game/workout';
import { sounds, startTraining, stopTraining } from './training';
import type { TrainingHost } from './training';
import { downloadJson } from './ui/download';
import { FactoryView } from './ui/factoryView';
import { formatNumber } from './ui/format';
import { MATERIAL_TEXT, amountText, countText, machineName, projectName } from './ui/texts';
import { renderTrophies } from './ui/trophies';
import { voice } from './ui/voice';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const message = el('message');
const importFile = el<HTMLInputElement>('import-file');
const planDialog = el<HTMLDialogElement>('plan-dialog');
const trophyDialog = el<HTMLDialogElement>('trophy-dialog');
const summaryDialog = el<HTMLDialogElement>('summary-dialog');

const loaded = loadGame(localStorage);
let state: GameState = loaded.state;
let training = false;
/** Was die laufende Einheit gebracht hat, für die Zusammenfassung. */
let session = newSession();

function newSession() {
  return {
    energy: 0, bonus: 0, parts: noMaterials(), projects: [] as number[], rebuilt: [] as MachineId[],
    achievements: [] as Achievement[], records: new Map<string, string>(),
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

const host: TrainingHost = {
  snapshot: () => snapshot(state, Date.now()),
  rep(exercise, amount, set, tempo) {
    const result = addRep(state, exercise, Date.now(), amount, set, tempo);
    session.energy += result.energy;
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
  view.render(snapshot(state, Date.now()));
  el('trophy-count').textContent = String(state.achievements.length);
}

// --- Training auswählen und starten

function renderPlans(): void {
  el<HTMLInputElement>(state.kneePushups ? 'variant-knees' : 'variant-full').checked = true;
  el('plans').replaceChildren(
    ...WORKOUTS.map((plan) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'plan';
      button.innerHTML = '<b></b><span class="about"></span><span class="steps"></span>';
      button.querySelector('b')!.textContent = plan.name;
      button.querySelector('.about')!.textContent = plan.text;
      const round = planSteps(plan, state.records, state.kneePushups).slice(0, plan.steps.length);
      button.querySelector('.steps')!.textContent =
        `${plan.rounds} Runden: ${round.map((s) => amountText(s.exercise, s.amount)).join(', ')}`;
      button.addEventListener('click', () => void begin(plan));
      return button;
    }),
  );
}

async function begin(plan: WorkoutPlan | null): Promise<void> {
  planDialog.close();
  const button = el<HTMLButtonElement>('train-button');
  button.disabled = true;
  session = newSession();
  const workout = plan ? new WorkoutRun(plan, planSteps(plan, state.records, state.kneePushups)) : null;
  try {
    if (await startTraining({ host, workout, kneePushups: state.kneePushups }, say)) {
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
  const parts = MACHINE_IDS.filter((id) => session.parts[id] > 0).map((id) => `${formatNumber(session.parts[id])} ${MATERIAL_TEXT[id].name}`);
  rows.push(['Hergestellt', parts.join(', ')]);
  if (session.bonus > 0) rows.push(['Training vollständig geschafft', `+${formatNumber(session.bonus)} Energie`]);
  for (const index of session.projects) rows.push([projectName(index), 'Fertig gebaut']);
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
  summaryDialog.showModal();
}

el('train-button').addEventListener('click', () => {
  renderPlans();
  planDialog.showModal();
});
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
window.addEventListener('popstate', endTraining);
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
  if (document.visibilityState === 'hidden') save();
  else render();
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
  if (!training && document.visibilityState === 'visible') render();
}, 30_000);
setInterval(() => {
  if (document.visibilityState === 'visible') save();
}, CONFIG.game.autosaveMs);
const loop = (now: number) => {
  requestAnimationFrame(loop);
  if (!training) view.draw(now);
};
requestAnimationFrame(loop);

void navigator.storage?.persist?.();
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error: unknown) => console.warn('Offline-Modus nicht verfügbar', error));
}
