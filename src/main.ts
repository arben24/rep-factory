import './style.css';
import { CONFIG } from './config';
import type { ExerciseId } from './counter/types';
import { addRep, advance, buyUpgrade, snapshot } from './game/game';
import type { RepResult } from './game/game';
import { loadGame, parseSave, saveGame, serialize } from './game/save';
import { newGame } from './game/state';
import type { GameState } from './game/state';
import { startTraining, stopTraining } from './training';
import { downloadJson } from './ui/download';
import { formatDuration, formatNumber } from './ui/format';
import { GameView } from './ui/gameView';
import { countText } from './ui/texts';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const trainButton = el<HTMLButtonElement>('train-button');
const message = el('message');
const importFile = el<HTMLInputElement>('import-file');

const loaded = loadGame(localStorage, Date.now());
let state: GameState = loaded.state;
let training = false;
let sessionGain = 0;

const view = new GameView(el('status'), el('shop'), (id) => {
  if (buyUpgrade(state, id, Date.now())) save();
  render();
});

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

function render(): void {
  const now = Date.now();
  const s = snapshot(state, now);
  view.render(s);
  el('hud-energy').textContent = formatNumber(s.energy);
  el('hud-goal').textContent = `Tagesziel ${s.points} / ${s.dailyGoal}`;
}

/** Holt die Produktion nach und meldet längere Abwesenheit. */
function catchUp(): void {
  const result = advance(state, Date.now());
  if (result.elapsedMs >= CONFIG.game.welcomeBackMs && result.gain > 0) {
    const full = result.storageFull ? ' Das Lager ist voll.' : '';
    say(`Willkommen zurück! In ${formatDuration(result.elapsedMs)} kamen ${formatNumber(result.gain)} Energie dazu.${full}`);
  }
  render();
}

function onRep(exercise: ExerciseId): RepResult {
  const result = addRep(state, exercise, Date.now());
  sessionGain += result.gain;
  save();
  return result;
}

function showTraining(on: boolean): void {
  training = on;
  el('game').hidden = on;
  el('training').hidden = !on;
}

trainButton.addEventListener('click', async () => {
  trainButton.disabled = true;
  sessionGain = 0;
  try {
    if (await startTraining(onRep, say)) {
      say('');
      showTraining(true);
      history.pushState('training', '');
    }
  } catch (error) {
    say(error instanceof Error ? error.message : String(error), true);
  } finally {
    trainButton.disabled = false;
  }
});

function endTraining(): void {
  if (!training) return;
  const counts = stopTraining();
  showTraining(false);
  save();
  render();
  window.scrollTo(0, 0);
  if (counts.squat + counts.jumpingJack > 0) {
    say(`Gut gemacht! ${countText(counts)}: +${formatNumber(sessionGain)} Energie.`);
  }
}
// Auch die Zurück-Taste des Handys beendet das Training.
el('finish-button').addEventListener('click', () => history.back());
window.addEventListener('popstate', endTraining);

el('diagnose-button').addEventListener('click', () => {
  el('diagnose').hidden = !el('diagnose').hidden;
});

el('export-button').addEventListener('click', () => {
  advance(state, Date.now());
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
    advance(state, Date.now());
    save();
    say('Spielstand geladen.');
    render();
  } catch (error) {
    say(error instanceof Error ? error.message : String(error), true);
  }
});
el('new-button').addEventListener('click', () => {
  if (!confirm('Wirklich neu beginnen? Der jetzige Spielstand wird gelöscht. Sichere ihn vorher mit „Exportieren“.')) return;
  state = newGame(Date.now());
  save();
  say('Neues Spiel begonnen.');
  render();
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    advance(state, Date.now());
    save();
  } else catchUp();
});
// Ein zweiter offener Tab übernimmt den neuesten Stand, statt ihn zu überschreiben.
window.addEventListener('storage', () => {
  if (!training) state = loadGame(localStorage, Date.now()).state;
});

catchUp();
if (loaded.broken) say('Der Spielstand war beschädigt. Eine Kopie ist gesichert, das Spiel beginnt neu.', true);
setInterval(() => {
  if (document.visibilityState !== 'visible') return;
  advance(state, Date.now());
  render();
}, 200);
setInterval(() => {
  if (document.visibilityState === 'visible') save();
}, CONFIG.game.autosaveMs);

void navigator.storage?.persist?.();
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error: unknown) => console.warn('Offline-Modus nicht verfügbar', error));
}
