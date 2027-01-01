import { CONFIG } from './config';
import { ExerciseTracker } from './counter/tracker';
import type { ExerciseId } from './counter/types';
import type { RepResult } from './game/game';
import { AutoModel } from './pose/autoModel';
import { openCamera } from './pose/camera';
import { createMediaPipeDetector } from './pose/mediapipe';
import { PoseRecorder } from './pose/recording';
import type { ModelVariant, PoseDetector, PoseFrame } from './pose/types';
import { downloadJson } from './ui/download';
import { formatNumber } from './ui/format';
import { FpsMeter } from './ui/fpsMeter';
import { drawSkeleton } from './ui/skeleton';
import { Sounds } from './ui/sounds';
import { CALIBRATION_TEXT, EXERCISE_TEXT, PHASE_TEXT, PROBLEM_TEXT, REJECT_TEXT } from './ui/texts';
import { keepScreenAwake } from './ui/wakeLock';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = el<HTMLVideoElement>('video');
const overlay = el<HTMLCanvasElement>('overlay');
const countView = el('count');
const exerciseView = el('exercise');
const gainView = el('gain');
const hintView = el('hint');
const modelSelect = el<HTMLSelectElement>('model-select');
const recordButton = el<HTMLButtonElement>('record-button');
const saveDialog = el<HTMLDialogElement>('save-dialog');

const sounds = new Sounds();
const tracker = new ExerciseTracker();
const meter = new FpsMeter();

let detector: PoseDetector | null = null;
let autoModel: AutoModel | null = null;
let recorder: PoseRecorder | null = null;
let notice: { text: string; bad: boolean; until: number } | null = null;
let hadProblem = false;
let lastStatsAt = 0;
let current: ExerciseId = 'squat';
let onRep: ((exercise: ExerciseId) => RepResult) | null = null;
let stopAwake: (() => void) | null = null;
let stream: MediaStream | null = null;
/** Zählt Starts hoch, damit ein abgebrochener Start nicht später noch die Kamera öffnet. */
let run = 0;

function setText(view: HTMLElement, text: string): void {
  if (view.textContent !== text) view.textContent = text;
}

function showNotice(text: string, bad: boolean): void {
  notice = { text, bad, until: performance.now() + CONFIG.ui.noticeMs };
}

async function loadModel(variant: ModelVariant, auto: boolean): Promise<void> {
  modelSelect.disabled = true;
  const old = detector;
  detector = null;
  old?.close();
  try {
    detector = await createMediaPipeDetector(variant);
    autoModel = auto && variant === 'full' ? new AutoModel() : null;
    meter.reset();
    setText(el('model'), detector.label);
  } finally {
    modelSelect.disabled = false;
  }
}

function switchModel(variant: ModelVariant, auto: boolean): void {
  loadModel(variant, auto).catch((error: unknown) => {
    console.error(error);
    showNotice('Modell konnte nicht geladen werden', true);
  });
}

function processFrame(frame: PoseFrame): void {
  recorder?.add(frame);
  const event = tracker.update(frame);
  if (event?.type === 'ready') {
    sounds.ready();
    showNotice('Bereit, leg los!', false);
  } else if (event?.type === 'rep') {
    current = event.exercise;
    celebrate(event.count, onRep?.(event.exercise));
  } else if (event?.type === 'rejected') {
    // Beim Umherlaufen bleibt es still, sonst piept es ständig.
    if (event.reason !== 'moved') sounds.rejected();
    showNotice(REJECT_TEXT[event.reason], true);
  }
  const hasProblem = tracker.problem !== null;
  if (hasProblem && !hadProblem) sounds.lost();
  hadProblem = hasProblem;
  renderCount();
  renderHint(frame.t);
}

function celebrate(count: number, result: RepResult | undefined): void {
  if (result?.goalReached) sounds.goal();
  else sounds.rep(current, count);
  notice = null;
  if (result?.starEarned) showNotice('Wochenziel geschafft, ein Stern für dich!', false);
  else if (result?.goalReached) showNotice('Tagesziel geschafft!', false);
  if (result) setText(gainView, `+${formatNumber(result.gain)} Energie`);
  countView.classList.remove('bump');
  void countView.offsetWidth; // startet die Animation neu
  countView.classList.add('bump');
}

function renderCount(): void {
  setText(countView, String(tracker.counts[current]));
  setText(exerciseView, EXERCISE_TEXT[current]);
}

function renderHint(now: number): void {
  if (notice && now > notice.until) notice = null;
  const { problem, calibration } = tracker;
  let text = '';
  let bad = false;
  if (!calibration.done) {
    text = calibration.issue ? CALIBRATION_TEXT[calibration.issue] : 'Gut so, kurz still stehen';
  } else if (problem) {
    text = PROBLEM_TEXT[problem];
    bad = true;
  } else if (notice) {
    ({ text, bad } = notice);
  }
  setText(hintView, text);
  hintView.classList.toggle('bad', bad);
}

function renderStats(now: number): void {
  if (now - lastStatsAt < 250) return;
  lastStatsAt = now;
  const m = meter.read();
  const { angle, phase } = tracker.squat.status;
  setText(el('fps'), m ? m.fps.toFixed(0) : '–');
  el('fps').classList.toggle('bad', m !== null && m.fps < 15);
  setText(el('camera-fps'), m ? m.cameraFps.toFixed(0) : '–');
  setText(el('inference'), m ? `${m.inferenceMs.toFixed(0)} ms` : '–');
  setText(el('angle'), angle === null ? '–' : `${angle.toFixed(0)}°`);
  setText(el('phase'), PHASE_TEXT[phase]);
  if (recorder) setText(recordButton, `Stopp (${Math.round(recorder.durationMs / 1000)} s)`);
}

function onVideoFrame(_now: number, metadata: VideoFrameCallbackMetadata): void {
  if (!stream) return;
  video.requestVideoFrameCallback(onVideoFrame);
  if (!detector || video.videoWidth === 0) return;
  const t = performance.now();
  let frame: PoseFrame;
  try {
    frame = detector.detect(video, t);
  } catch (error) {
    // Kommt z. B. ohne WebGL vor und würde sich sonst bei jedem Bild wiederholen.
    console.error(error);
    detector = null;
    setText(hintView, 'Die Erkennung läuft auf diesem Gerät nicht. Ist in Chrome die Grafikbeschleunigung aktiv?');
    hintView.classList.add('bad');
    return;
  }
  const inferenceMs = performance.now() - t;
  meter.add({ t, cameraFrames: metadata.presentedFrames, inferenceMs });
  drawSkeleton(overlay, video, frame);
  processFrame(frame);
  renderStats(t);
  if (autoModel?.add(t, inferenceMs)) {
    showNotice('Wechsle auf das schnellere Modell', false);
    switchModel('lite', false);
  }
}

function resetCounts(): void {
  tracker.reset();
  hadProblem = false;
  notice = null;
  setText(gainView, '');
  renderCount();
}

/** Öffnet die Kamera und lädt beim ersten Mal das Modell. */
export async function startTraining(
  rep: (exercise: ExerciseId) => RepResult,
  status: (text: string) => void,
): Promise<boolean> {
  const id = ++run;
  await sounds.unlock();
  status('Kamera wird geöffnet …');
  const opened = await openCamera(video);
  const cancelled = () => {
    if (id === run) return false;
    for (const track of opened.getTracks()) track.stop();
    return true;
  };
  if (cancelled()) return false;
  try {
    if (!detector) {
      status('Erkennung wird geladen, beim ersten Mal rund 25 MB …');
      await loadModel('full', true);
    }
  } catch (error) {
    for (const track of opened.getTracks()) track.stop();
    console.error(error);
    throw new Error('Die Erkennung konnte nicht geladen werden. Prüfe die Internetverbindung.');
  }
  if (cancelled()) return false;
  stream = opened;
  onRep = rep;
  meter.reset();
  resetCounts();
  stopAwake = keepScreenAwake();
  video.requestVideoFrameCallback(onVideoFrame);
  return true;
}

/** Gibt die Wiederholungen der Einheit zurück. */
export function stopTraining(): Record<ExerciseId, number> {
  run += 1;
  if (recorder) toggleRecording();
  for (const track of stream?.getTracks() ?? []) track.stop();
  stream = null;
  video.srcObject = null;
  stopAwake?.();
  stopAwake = null;
  onRep = null;
  return tracker.counts;
}

function toggleRecording(): void {
  if (!recorder) {
    resetCounts();
    recorder = new PoseRecorder();
    recordButton.classList.add('active');
    return;
  }
  const finished = recorder;
  const model = detector?.label ?? 'unbekannt';
  const counted = tracker.counts;
  recorder = null;
  recordButton.classList.remove('active');
  setText(recordButton, 'Aufnehmen');
  setText(el('save-counted'), `${counted.squat} Kniebeugen, ${counted.jumpingJack} Hampelmänner`);
  const exercise = el<HTMLSelectElement>('save-exercise');
  exercise.value = counted.jumpingJack > counted.squat ? 'jumpingJack' : 'squat';
  const actual = el<HTMLInputElement>('save-actual');
  actual.value = '';
  saveDialog.returnValue = '';
  saveDialog.showModal();
  saveDialog.addEventListener('close', () => {
    if (saveDialog.returnValue !== 'save') return;
    const recording = finished.finish({
      source: 'RepFactory',
      model,
      exercise: exercise.value,
      expectedReps: actual.value === '' ? null : Number(actual.value),
    });
    downloadJson(JSON.stringify(recording), 'repfactory-aufnahme');
  }, { once: true });
}

el('reset-button').addEventListener('click', resetCounts);
recordButton.addEventListener('click', toggleRecording);
modelSelect.addEventListener('change', () => {
  const choice = modelSelect.value;
  switchModel(choice === 'lite' ? 'lite' : 'full', choice === 'auto');
});
