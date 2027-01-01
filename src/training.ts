import { CONFIG } from './config';
import { ExerciseTracker } from './counter/tracker';
import type { TrackerEvent } from './counter/tracker';
import type { ExerciseId } from './counter/types';
import { TempoMeter } from './counter/tempo';
import { nextGoalText, remainingText } from './ui/progressText';
import type { GameSnapshot, RepResult } from './game/game';
import { machineOf } from './game/state';
import type { Counts, RideId } from './game/state';
import type { RideRun } from './game/ride';
import type { WorkoutRun } from './game/workout';
import { VoiceSession, voiceControl } from './speech/voiceControl';
import type { VoiceEvent } from './speech/commands';
import { AutoModel } from './pose/autoModel';
import { openCamera } from './pose/camera';
import { createMediaPipeDetector } from './pose/mediapipe';
import { PoseRecorder } from './pose/recording';
import type { ModelVariant, PoseDetector, PoseFrame } from './pose/types';
import { downloadJson } from './ui/download';
import { strengthOf } from './ui/factoryView';
import { formatNumber } from './ui/format';
import { FpsMeter } from './ui/fpsMeter';
import { prepare } from './ui/scene/canvas';
import { Hall } from './ui/scene/hall';
import type { Stage } from './ui/scene/hall';
import { RideScene } from './ui/scene/rideScene';
import { MATERIAL_TEXT, RIDE_TEXT, cargoName } from './ui/texts';
import { WorkerPose } from './ui/scene/worker';
import { drawSkeleton } from './ui/skeleton';
import { Sounds } from './ui/sounds';
import { CALIBRATION_TEXT, PHASE_TEXT, PROBLEM_TEXT, REJECT_TEXT, amountText, brickText, countText, exerciseName, machineName, projectName } from './ui/texts';
import { buildingName, damageName, foodText, liveRepairText } from './ui/care';
import { giverOf, liveQuestText, rewardText } from './ui/quests';
import { voice } from './ui/voice';
import { keepScreenAwake } from './ui/wakeLock';

/** Verbindung zum Spiel. Das Training kennt die Spielregeln selbst nicht. */
export interface TrainingHost {
  rep(exercise: ExerciseId, amount: number, set: number, tempo: number, ride: RideId | null, deepSet: number): RepResult;
  workoutDone(): void;
  /** Liefert die Bausteine für die Fahrt. */
  rideDone(id: RideId): number;
  /** Beendet das Training auf Zuruf. */
  finish(): void;
  snapshot(): GameSnapshot;
}

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = el<HTMLVideoElement>('video');
const overlay = el<HTMLCanvasElement>('overlay');
const sceneCanvas = el<HTMLCanvasElement>('scene');
const countView = el('count');
const hintView = el('hint');
const banner = el('banner');
const modelSelect = el<HTMLSelectElement>('model-select');
const recordButton = el<HTMLButtonElement>('record-button');
const saveDialog = el<HTMLDialogElement>('save-dialog');

export const sounds = new Sounds();
const tracker = new ExerciseTracker();
const meter = new FpsMeter();
const tempo = new TempoMeter();
const hall = new Hall(() => sounds.stamp());
const rideScene = new RideScene();
let stage: Stage = hall;
const worker = new WorkerPose();

let detector: PoseDetector | null = null;
let autoModel: AutoModel | null = null;
let recorder: PoseRecorder | null = null;
let notice: { text: string; bad: boolean; until: number } | null = null;
let banners: Array<{ title: string; text: string }> = [];
let bannerUntil = 0;
const PROBLEM_DELAY_MS = 1500;
let problemSince: number | null = null;
let problemShown = false;
let lastStatsAt = 0;
let lastDraw = 0;
let lastRest = 0;
let current: ExerciseId = 'squat';
let lastSet = 0;
/** Tiefe Kniebeugen in Folge, 0 nach einer halbtiefen. */
let lastDeep = 0;
let wasDeep = false;
/** Ein neuer Rekord wird nur einmal pro Serie gefeiert. */
let recordCelebrated = false;
let host: TrainingHost | null = null;
let workout: WorkoutRun | null = null;
let ride: RideRun | null = null;
let speech: VoiceSession | null = null;
/** Seit wann das Training auf Zuruf ruht. Solange zählt nichts, und die Uhr im geführten Training steht. */
let pausedAt: number | null = null;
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
  worker.update(frame);
  if (pausedAt !== null) {
    renderHud(pausedAt);
    return;
  }
  tracker.expect(workout?.step?.exercise ?? (ride && !ride.finished ? ride.exercise : null));
  handle(tracker.update(frame), frame.t);

  // Erst nach einem Moment melden: Beim Hinlegen sind die Beine kurz schlecht zu sehen.
  if (!tracker.problem) {
    problemSince = null;
    problemShown = false;
  } else {
    problemSince ??= frame.t;
    if (!problemShown && frame.t - problemSince > PROBLEM_DELAY_MS) {
      problemShown = true;
      sounds.lost();
    }
  }

  const deep = tracker.squat.depth.reached && !tracker.onFloor && host?.snapshot().deep.open === true;
  if (deep && !wasDeep) sounds.deep();
  wasDeep = deep;

  if (workout?.tick(frame.t)) announceStep();
  renderHud(frame.t);
}

function handle(event: TrackerEvent | null, t: number): void {
  if (!event) return;
  if (event.type === 'ready') {
    sounds.ready();
    if (workout) announceStep();
    else {
      const text = ride ? `Los: ${ride.exercise === 'plank' ? 'Plank' : exerciseName(ride.exercise)}!` : 'Bereit, leg los!';
      showNotice(text, false);
      voice.say(text);
    }
    return;
  }
  if (event.type === 'rejected') {
    // Beim Umherlaufen bleibt es still, sonst piept es ständig.
    if (event.reason !== 'moved') sounds.rejected();
    showNotice(REJECT_TEXT[event.reason], true);
    return;
  }
  if (!host) return;
  current = event.exercise;
  lastSet = event.set;
  if (event.set === event.amount) recordCelebrated = false;
  const previousRecord = host.snapshot().records[event.exercise];
  const momentum = tempo.add(event.exercise, event.set, t);
  const result = host.rep(event.exercise, event.amount, event.set, momentum, ride?.id ?? null, event.deepSet);
  lastDeep = result.deep ? event.deepSet : 0;
  celebrate(event, result, previousRecord);
  advanceWorkout(event, t);
  advanceRide(event, momentum, result.deep ? CONFIG.game.deep.factor : 1);
}

function celebrate(event: Extract<TrackerEvent, { type: 'rep' }>, result: RepResult, previousRecord: number): void {
  notice = null;
  const isPlank = event.exercise === 'plank';
  const milestone = event.set % 10 === 0;
  // Beim Plank fliegt alle fünf Sekunden eine volle Batterie ins Projekt.
  const { cargo } = result;
  const parts = (cargo?.amount ?? result.parts) * (isPlank ? 5 / event.amount : 1);
  const text = cargo?.full ? 'Speicher voll' : `+${formatNumber(parts)} ${cargo ? cargoName(cargo.ride) : MATERIAL_TEXT[machineOf(event.exercise)].name}`;
  if (!isPlank || event.set % 5 === 0) stage.rep(event.exercise, result.deep ? `Tief! ${text}` : text, milestone || result.deep);
  if (result.bricks > 0) stage.note(`+${brickText(result.bricks)}`);
  countView.classList.remove('bump');
  void countView.offsetWidth; // startet die Animation neu
  countView.classList.add('bump');

  let loud: 'unlock' | 'goal' | 'record' | null = null;
  // Die ersten Wiederholungen überhaupt sind noch kein Rekord, den man feiern müsste.
  if (result.record && !recordCelebrated && previousRecord >= (isPlank ? 10 : 3)) {
    recordCelebrated = true;
    loud = 'record';
    banners.push({ title: 'Neuer Rekord!', text: `Mehr als ${amountText(event.exercise, previousRecord)} am Stück` });
  }
  for (const a of result.achievements) {
    loud = 'goal';
    banners.push({ title: a.name, text: a.text });
  }
  if (result.goalReached) {
    loud = 'goal';
    banners.push({ title: 'Tagesziel geschafft!', text: 'Morgen ist Ruhetag. Den hast du dir verdient' });
  }
  if (result.starEarned) banners.push({ title: 'Wochenziel geschafft!', text: 'Ein Stern: dauerhaft mehr aus jeder Wiederholung' });
  if (result.rebuilt) {
    loud = 'unlock';
    const machine = host!.snapshot().machines.find((m) => m.id === result.rebuilt)!;
    const title = `${machineName(machine.id, machine.tier)}!`;
    banners.unshift({ title, text: `Umgebaut: ab jetzt ${Math.round((CONFIG.game.tierFactor - 1) * 100)} % mehr pro Wiederholung` });
    voice.say(`Umgebaut zur neuen Maschine: ${machineName(machine.id, machine.tier)}`);
  }
  for (const quest of result.quests) {
    loud = 'unlock';
    banners.unshift({ title: 'Auftrag erledigt!', text: `${giverOf(quest).name} sagt danke: ${rewardText(quest)}` });
    voice.say(`Auftrag erledigt. ${giverOf(quest).name} sagt danke!`);
  }
  for (const damage of result.care.repaired) {
    loud = 'unlock';
    const building = buildingName(host!.snapshot().city.lots, damage.lot);
    banners.unshift({ title: 'Repariert!', text: `${building}: ${damageName(damage)} behoben` });
    voice.say(`Repariert: ${building}`);
  }
  if (result.care.lightsOn) {
    loud = 'unlock';
    banners.unshift({ title: 'Das Licht ist wieder an!', text: 'Deine Stadt hat wieder Strom. Lade die Batterie weiter auf' });
    voice.say('Das Licht ist wieder an!');
  }
  if (cargo?.relief) {
    loud = 'unlock';
    banners.unshift({ title: 'Endlich wieder Essen!', text: 'Deine Bewohner sind satt und helfen wieder voll mit' });
    voice.say('Deine Bewohner sind wieder satt!');
  }
  if (result.deepOpened) {
    loud = 'unlock';
    banners.unshift({ title: 'Tiefe Kniebeugen!', text: 'Oberschenkel waagerecht zählt ab jetzt anderthalbfach. Nur ohne Schmerzen' });
    voice.say('Tiefe Kniebeugen freigeschaltet. Geh tiefer, aber nur ohne Schmerzen.');
  }
  if (result.projectDone !== null) {
    loud = 'unlock';
    const name = projectName(result.projectDone);
    stage.projectDone(result.projectDone);
    banners.unshift({ title: `${name} fertig!`, text: `Ab in deine Stadt! Als Nächstes: ${projectName(result.projectDone + 1)}` });
    voice.say(`${name} fertig!`);
  }
  if (loud) {
    stage.confetti();
    sounds[loud]();
  } else sounds.rep(event.exercise, event.set, result.deep);
}

function advanceWorkout(event: Extract<TrackerEvent, { type: 'rep' }>, t: number): void {
  const progress = workout?.add(event.exercise, event.amount, t);
  if (!workout || !progress || progress === 'progress') return;
  if (progress === 'finished') {
    stage.confetti();
    sounds.unlock();
    voice.say('Training geschafft. Stark gemacht!');
    banners.push({ title: 'Training geschafft!', text: 'Tippe auf „Fertig“ und hol dir die Belohnung' });
    host?.workoutDone();
    return;
  }
  sounds.goal();
  const next = workout.step!;
  voice.say(`Geschafft. ${Math.round((workout.restUntil! - t) / 1000)} Sekunden Pause. Danach ${amountText(next.exercise, next.amount)}.`);
}

function advanceRide(event: Extract<TrackerEvent, { type: 'rep' }>, momentum: number, weight: number): void {
  const stop = ride?.add(event.exercise, event.amount * weight, momentum) ?? null;
  if (!ride || stop === null) return;
  const text = RIDE_TEXT[ride.id];
  // Die Fahrt kommt vor Rekorden und Aufträgen, sonst stünde der Halt erst da, wenn er längst vorbei ist.
  if (!ride.finished) {
    sounds.whistle();
    voice.say(text.stops[stop]!);
    banners.unshift({ title: text.stops[stop]!, text: text.reached });
    return;
  }
  const bricks = host?.rideDone(ride.id) ?? 0;
  stage.confetti();
  sounds.unlock();
  voice.say(text.done);
  bannerUntil = 0;
  banners.unshift({ title: text.done, text: bricks > 0 ? `Dafür gibt es ${brickText(bricks)} für deine Stadt` : 'Stark gefahren! Bausteine gibt es wieder morgen' });
}

function announceStep(): void {
  const step = workout?.step;
  if (!step) return;
  sounds.ready();
  voice.say(`Los geht's. ${amountText(step.exercise, step.amount)}.`);
  showNotice(`Los: ${amountText(step.exercise, step.amount)}`, false);
}

function renderHud(now: number): void {
  const s = host?.snapshot();
  if (!s) return;
  setText(el('hud-energy'), formatNumber(s.energy));
  setText(el('hud-goal'), `Tagesziel ${Math.floor(s.points)} / ${s.dailyGoal}`);

  const step = workout?.step ?? null;
  const resting = workout?.restUntil ?? null;
  el('skip-button').hidden = resting === null;
  if (workout && resting !== null && step) {
    const seconds = Math.max(0, Math.ceil((resting - now) / 1000));
    if (seconds !== lastRest && seconds > 0 && seconds <= 3) sounds.tick();
    lastRest = seconds;
    setText(countView, String(seconds));
    setText(el('exercise'), 'Pause');
    setText(el('target'), `Danach ${amountText(step.exercise, step.amount)}`);
  } else if (workout && step) {
    setText(countView, `${workout.done}/${step.amount}`);
    setText(el('exercise'), exerciseName(step.exercise));
    setText(el('target'), `Runde ${step.round} von ${workout.plan.rounds}`);
  } else {
    setText(countView, String(lastSet));
    setText(el('exercise'), lastSet > 0 ? exerciseName(current) + (current === 'plank' ? '' : ' am Stück') + (current === 'squat' && lastDeep > 0 ? `, ${lastDeep}\u00a0tief` : '') : '');
    setText(el('target'), ride ? (ride.finished ? 'Am Ziel!' : `noch ${ride.left} bis ans Ziel`) : lastSet > 0 ? nextGoalText(s, current, lastSet) : '');
  }
  const running = workout ? (resting === null ? step?.exercise : undefined) : lastSet > 0 ? current : undefined;
  setText(el('quest'), running ? [ride ? (s.city.food.need > 0 && ride.id !== 'rocket' ? foodText(s.city.food) : '') : liveRepairText(s.city.damages, running), liveQuestText(s.quests, running, tracker.sets.current(running, now))]
    // Umbrechen nur zwischen den beiden Angaben.
    .filter(Boolean).map((part) => part.replaceAll(' ', '\u00a0')).join(' · ') : '');
  countView.classList.toggle('long', countView.textContent!.length > 3);
  // Zum Einrichten ist das Kamerabild groß, danach gehört der Platz der Fabrik.
  const large = !tracker.calibration.done || problemShown;
  el('camera').classList.toggle('large', large);

  const { exercise } = tracker.live;
  const gauge = el('depth');
  gauge.hidden = !s.deep.open || large || pausedAt !== null || resting !== null || exercise !== 'squat' || tracker.onFloor;
  if (!gauge.hidden) {
    const { now: depth, reached } = tracker.squat.depth;
    gauge.classList.toggle('reached', reached);
    gauge.querySelector<HTMLElement>('i')!.style.transform = `scaleY(${depth.toFixed(3)})`;
  }

  if (notice && now > notice.until) notice = null;
  let text = '';
  let bad = false;
  if (pausedAt !== null) text = '';
  else if (!tracker.calibration.done) {
    text = tracker.calibration.issue ? CALIBRATION_TEXT[tracker.calibration.issue] : 'Gut so, kurz still stehen';
  } else if (problemShown && tracker.problem) {
    text = PROBLEM_TEXT[tracker.problem];
    bad = true;
  } else if (notice) ({ text, bad } = notice);
  setText(hintView, text);
  hintView.classList.toggle('bad', bad);
}

function renderBanner(now: number): void {
  if (now < bannerUntil) return;
  const next = banners.shift();
  banner.hidden = !next;
  if (!next) return;
  bannerUntil = now + 2600;
  setText(el('banner-title'), next.title);
  setText(el('banner-text'), next.text);
}

/** Öffnet das Mikrofon neben dem laufenden Training. Klappt es nicht, geht das Training normal weiter. */
function startSpeech(): void {
  el('mic').hidden = true;
  if (!voiceControl.enabled) return;
  const session = (speech = new VoiceSession(onVoice));
  session.start().then(
    () => { el('mic').hidden = speech !== session; },
    (error: unknown) => {
      console.error(error);
      if (speech !== session) return;
      speech = null;
      showNotice(error instanceof Error && error.message ? error.message : 'Sprachsteuerung nicht verfügbar', true);
    },
  );
}

function setPaused(on: boolean): void {
  const now = performance.now();
  if (on === (pausedAt !== null)) return;
  if (pausedAt !== null) workout?.delay(now - pausedAt);
  pausedAt = on ? now : null;
  // Eine halbe Wiederholung von vor der Pause soll danach nicht zählen.
  tracker.interrupt();
  problemSince = null;
  problemShown = false;
  notice = null;
  el('paused').hidden = !on;
  if (on) {
    sounds.tick();
    voice.say('Pause. Sag weiter, wenn du bereit bist.');
  } else {
    sounds.ready();
    voice.say('Weiter geht es!');
  }
}

/** „Weiter“ beendet die Pause auf Zuruf, sonst die Pause zwischen zwei Übungen. */
function resume(): void {
  if (pausedAt !== null) setPaused(false);
  else workout?.skip(performance.now());
}

function sayRemaining(): void {
  const s = host?.snapshot();
  if (!s) return;
  const answer = remainingText(s, current, workout, ride, pausedAt ?? performance.now());
  banners.unshift(answer);
  bannerUntil = 0;
  voice.say(`${answer.title.replace(/!$/, '')}. ${answer.text}.`);
}

function onVoice(event: VoiceEvent): void {
  if (event === 'pause') return setPaused(true);
  if (event === 'resume') return resume();
  if (event === 'count') return sayRemaining();
  el('ask').hidden = event !== 'ask';
  el('paused').hidden = pausedAt === null || event === 'ask';
  if (event === 'ask') {
    sounds.ready();
    voice.say('Training beenden? Sag ja oder nein.');
  } else if (event === 'end') host?.finish();
  else sounds.tick();
}
el('ask-yes').addEventListener('click', () => speech?.answer(true));
el('ask-no').addEventListener('click', () => speech?.answer(false));
el('resume-button').addEventListener('click', () => setPaused(false));

function renderStats(now: number): void {
  if (now - lastStatsAt < 250) return;
  lastStatsAt = now;
  const m = meter.read();
  const status = tracker.onFloor ? tracker.pushup.status : tracker.squat.status;
  setText(el('fps'), m ? m.fps.toFixed(0) : '–');
  el('fps').classList.toggle('bad', m !== null && m.fps < 15);
  setText(el('camera-fps'), m ? m.cameraFps.toFixed(0) : '–');
  setText(el('inference'), m ? `${m.inferenceMs.toFixed(0)} ms` : '–');
  setText(el('angle'), status.angle === null ? '–' : `${status.angle.toFixed(0)}°`);
  setText(el('phase'), PHASE_TEXT[status.phase]);
  if (recorder) setText(recordButton, `Stopp (${Math.round(recorder.durationMs / 1000)} s)`);
}

function drawScene(now: number): void {
  if (!stream || !host) return;
  requestAnimationFrame(drawScene);
  if (now - lastDraw < 30) return;
  const dt = Math.min(0.1, (now - lastDraw) / 1000);
  lastDraw = now;
  const view = prepare(sceneCanvas);
  if (!view) return;
  const s = host.snapshot();
  const { exercise, drive } = tracker.live;
  stage.draw(view.ctx, view.w, view.h, dt, s, {
    exercise,
    drive,
    momentum: tempo.current(now),
    set: tracker.sets.current(exercise, now),
    figure: worker.figure,
    strength: strengthOf(s),
    hour: new Date().getHours(),
  });
  renderBanner(now);
  speech?.tick(now);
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
  tempo.reset();
  worker.reset();
  stage.reset();
  problemSince = null;
  problemShown = false;
  notice = null;
  banners = [];
  bannerUntil = 0;
  banner.hidden = true;
  pausedAt = null;
  el('paused').hidden = true;
  lastSet = lastDeep = 0;
  wasDeep = false;
  recordCelebrated = false;
}

/** Öffnet die Kamera und lädt beim ersten Mal das Modell. */
export async function startTraining(
  options: { host: TrainingHost; workout: WorkoutRun | null; ride: RideRun | null; kneePushups: boolean },
  status: (text: string) => void,
): Promise<boolean> {
  const id = ++run;
  await sounds.start();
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
  ({ host, workout, ride } = options);
  stage = ride ? rideScene : hall;
  el('training').classList.toggle('riding', ride !== null);
  if (ride) rideScene.start(ride);
  tracker.kneePushups = options.kneePushups;
  meter.reset();
  resetCounts();
  stopAwake = keepScreenAwake();
  startSpeech();
  video.requestVideoFrameCallback(onVideoFrame);
  requestAnimationFrame(drawScene);
  return true;
}

/** Gibt die Wiederholungen der Einheit zurück. */
export function stopTraining(): Counts {
  run += 1;
  if (recorder) toggleRecording();
  for (const track of stream?.getTracks() ?? []) track.stop();
  stream = null;
  video.srcObject = null;
  speech?.stop();
  speech = null;
  el('mic').hidden = el('ask').hidden = el('paused').hidden = true;
  pausedAt = null;
  stopAwake?.();
  stopAwake = null;
  host = null;
  workout = ride = null;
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
  setText(el('save-counted'), countText(counted) || 'nichts');
  const exercise = el<HTMLSelectElement>('save-exercise');
  exercise.value = (Object.entries(counted) as Array<[ExerciseId, number]>)
    .filter(([id]) => id !== 'plank').sort((a, b) => b[1] - a[1])[0]![0];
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
el('skip-button').addEventListener('click', resume);
recordButton.addEventListener('click', toggleRecording);
modelSelect.addEventListener('change', () => {
  const choice = modelSelect.value;
  switchModel(choice === 'lite' ? 'lite' : 'full', choice === 'auto');
});
