import './style.css';
import { CONFIG } from './config';
import { Calibration } from './counter/calibration';
import { SquatCounter } from './counter/squat';
import { AutoModel } from './pose/autoModel';
import { openCamera } from './pose/camera';
import { createMediaPipeDetector } from './pose/mediapipe';
import { PoseRecorder } from './pose/recording';
import type { ModelVariant, PoseDetector, PoseFrame } from './pose/types';
import { FpsMeter } from './ui/fpsMeter';
import { drawSkeleton } from './ui/skeleton';
import { Sounds } from './ui/sounds';
import { CALIBRATION_TEXT, PHASE_TEXT, PROBLEM_TEXT, REJECT_TEXT } from './ui/texts';
import { keepScreenAwake } from './ui/wakeLock';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = el<HTMLVideoElement>('video');
const overlay = el<HTMLCanvasElement>('overlay');
const startButton = el<HTMLButtonElement>('start-button');
const startStatus = el('start-status');
const countView = el('count');
const hintView = el('hint');
const modelSelect = el<HTMLSelectElement>('model-select');
const recordButton = el<HTMLButtonElement>('record-button');
const saveDialog = el<HTMLDialogElement>('save-dialog');

const sounds = new Sounds();
const calibration = new Calibration();
const counter = new SquatCounter();
const meter = new FpsMeter();

let detector: PoseDetector | null = null;
let autoModel: AutoModel | null = null;
let recorder: PoseRecorder | null = null;
let notice: { text: string; bad: boolean; until: number } | null = null;
let hadProblem = false;
let lastStatsAt = 0;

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

  if (!calibration.done) {
    if (calibration.update(frame)) {
      sounds.ready();
      showNotice('Bereit, leg los!', false);
    }
  } else {
    const event = counter.update(frame);
    if (event?.type === 'rep') {
      sounds.rep(event.count);
      notice = null;
      countView.classList.remove('bump');
      void countView.offsetWidth; // startet die Animation neu
      countView.classList.add('bump');
    } else if (event?.type === 'rejected') {
      // Beim Umherlaufen bleibt es still, sonst piept es ständig.
      if (event.reason !== 'moved') sounds.rejected();
      showNotice(REJECT_TEXT[event.reason], true);
    }
    const hasProblem = counter.status.problem !== null;
    if (hasProblem && !hadProblem) sounds.lost();
    hadProblem = hasProblem;
  }
  setText(countView, String(counter.status.count));
  renderHint(frame.t);
}

function renderHint(now: number): void {
  if (notice && now > notice.until) notice = null;
  const problem = counter.status.problem;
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
  const { angle, phase } = counter.status;
  setText(el('fps'), m ? m.fps.toFixed(0) : '–');
  el('fps').classList.toggle('bad', m !== null && m.fps < 15);
  setText(el('camera-fps'), m ? m.cameraFps.toFixed(0) : '–');
  setText(el('inference'), m ? `${m.inferenceMs.toFixed(0)} ms` : '–');
  setText(el('angle'), angle === null ? '–' : `${angle.toFixed(0)}°`);
  setText(el('phase'), PHASE_TEXT[phase]);
  if (recorder) setText(recordButton, `Stopp (${Math.round(recorder.durationMs / 1000)} s)`);
}

function onVideoFrame(_now: number, metadata: VideoFrameCallbackMetadata): void {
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

function resetAll(): void {
  counter.reset();
  calibration.reset();
  hadProblem = false;
  notice = null;
  setText(countView, '0');
}

async function start(): Promise<void> {
  startButton.disabled = true;
  startStatus.classList.remove('bad');
  try {
    await sounds.unlock();
    setText(startStatus, 'Kamera wird geöffnet …');
    await openCamera(video);
    setText(startStatus, 'Erkennung wird geladen, beim ersten Mal rund 25 MB …');
    await loadModel('full', true);
    keepScreenAwake();
    el('start').hidden = true;
    el('hud').hidden = false;
    el('panel').hidden = false;
    video.requestVideoFrameCallback(onVideoFrame);
  } catch (error) {
    console.error(error);
    setText(startStatus, error instanceof Error ? error.message : String(error));
    startStatus.classList.add('bad');
    startButton.disabled = false;
  }
}

function toggleRecording(): void {
  if (!recorder) {
    resetAll();
    recorder = new PoseRecorder();
    recordButton.classList.add('active');
    return;
  }
  const finished = recorder;
  const model = detector?.label ?? 'unbekannt';
  const counted = counter.status.count;
  recorder = null;
  recordButton.classList.remove('active');
  setText(recordButton, 'Aufnehmen');
  setText(el('save-counted'), String(counted));
  const actual = el<HTMLInputElement>('save-actual');
  actual.value = '';
  saveDialog.returnValue = '';
  saveDialog.showModal();
  saveDialog.addEventListener('close', () => {
    if (saveDialog.returnValue !== 'save') return;
    const recording = finished.finish({
      source: 'RepFactory-Testseite',
      model,
      exercise: 'squat',
      expectedReps: actual.value === '' ? null : Number(actual.value),
    });
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([JSON.stringify(recording)], { type: 'application/json' }));
    link.href = url;
    link.download = `repfactory-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }, { once: true });
}

startButton.addEventListener('click', () => void start());
el('reset-button').addEventListener('click', resetAll);
recordButton.addEventListener('click', toggleRecording);
modelSelect.addEventListener('change', () => {
  const choice = modelSelect.value;
  switchModel(choice === 'lite' ? 'lite' : 'full', choice === 'auto');
});
