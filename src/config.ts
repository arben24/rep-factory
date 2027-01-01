/** Alle Schwellwerte und Balancing-Zahlen an einer Stelle. */
export const CONFIG = {
  camera: {
    width: 640,
    height: 480,
    frameRate: 30,
  },

  pose: {
    minDetectionConfidence: 0.5,
    minPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  },

  /** Automatischer Wechsel von "full" auf "lite". */
  autoModel: {
    /** Anlaufzeit nach dem Modellstart, die nicht gemessen wird. */
    warmupMs: 3000,
    /** Messdauer bis zur Entscheidung. */
    windowMs: 4000,
    /** Darunter gilt "full" als zu langsam (Ziel sind mindestens 15 FPS). */
    minFps: 17,
    /** Nur wechseln, wenn die Erkennung selbst bremst und nicht die Kamera (z. B. bei wenig Licht). */
    minInferenceMs: 40,
  },

  visibility: {
    /** Ab diesem Wert gilt ein Körperpunkt als sichtbar. */
    min: 0.5,
    /** So weit darf ein Punkt außerhalb des Bildes liegen (Anteil der Bildgröße). */
    frameMargin: 0.02,
    /** Kürzere Aussetzer werden überbrückt. */
    graceMs: 400,
  },

  calibration: {
    /** Körpergröße im Bild als Anteil der Bildhöhe. */
    minBodyHeight: 0.33,
    maxBodyHeight: 0.93,
    /** Kniewinkel, ab dem jemand als stehend gilt. */
    minStandingAngle: 150,
    /** So lange muss alles passen. */
    holdMs: 1200,
  },

  squat: {
    /** Glättung des Kniewinkels: Zeitkonstante in ms. Höher = ruhiger, aber träger. */
    smoothingMs: 70,
    /** Kniewinkel in Grad: darunter ist "unten" erreicht. Kleiner = tiefere Kniebeuge nötig. */
    downAngle: 110,
    /** Darüber ist "oben" erreicht. Der Abstand zu downAngle ist die Hysterese. */
    upAngle: 150,
    /** Ab dieser Tiefe gibt es bei einem Abbruch den Hinweis "tiefer". */
    shallowAngle: 130,
    /**
     * Größter Unterschied zwischen linkem und rechtem Knie (sonst wird z. B. nur ein Knie angehoben).
     * Auch bei sauberen Kniebeugen schätzt das Modell das hintere Bein bis etwa 50° anders ein.
     */
    maxAsymmetry: 75,
    /** Erlaubte Dauer einer Wiederholung. */
    minRepMs: 600,
    maxRepMs: 8000,
    /** So weit dürfen die Füße wandern, als Anteil der Beinlänge im Bild. */
    maxFootDrift: 0.35,
    /** Neigung des Oberkörpers gegen die Senkrechte. Darüber liegt oder stützt jemand, statt zu stehen. */
    maxTilt: 60,
  },

  jumpingJack: {
    /** Glättung von Armwinkel und Fußabstand in ms. Kurz, weil die Bewegung schnell ist. */
    smoothingMs: 25,
    /** Arme: Winkel zwischen Oberkörper und Arm in Grad. 0 = hängend, 180 = über dem Kopf. */
    armsUp: 120,
    armsDown: 60,
    /** Füße: Abstand der Knöchel als Anteil der Beinlänge. */
    feetApart: 0.5,
    feetTogether: 0.42,
    /** Ab diesem Armwinkel gilt es als Versuch und es gibt den Hinweis "Arme höher". */
    armsAttempt: 75,
    minRepMs: 350,
    maxRepMs: 4000,
  },

  /** Gilt für Liegestütze und Plank. */
  floor: {
    /** Mindestneigung des Oberkörpers gegen die Senkrechte in Grad. 90 = waagerecht. */
    minTilt: 54,
    /** Hüftwinkel: darunter ist der Po zu hoch oder die Person kniet sitzend. */
    minHipAngle: 125,
  },

  pushup: {
    smoothingMs: 60,
    /** Ellbogenwinkel: darunter ist "unten", darüber "oben" erreicht. */
    downAngle: 100,
    upAngle: 138,
    shallowAngle: 120,
    minRepMs: 500,
    maxRepMs: 10_000,
  },

  plank: {
    /** So lange muss die Haltung ruhig sein, bevor die Sekunden zählen (rückwirkend). */
    startMs: 3000,
    /** Gerade Linie: kleinster Winkel an Hüfte und Knie. */
    minHipAngle: 150,
    minKneeAngle: 140,
    /** Erlaubte Bewegung im Ellbogen. Mehr ist ein Liegestütz. */
    maxElbowChange: 18,
    /** Abstand der Schultern zum Boden als Anteil der Oberkörperlänge. Weniger heißt: liegt. */
    minShoulderHeight: 0.4,
  },

  /** Längste Pause in ms, bei der eine Serie "am Stück" weiterläuft. */
  setPauseMs: { squat: 5000, jumpingJack: 3000, kneePushup: 6000, pushup: 6000, plank: 1600 },

  game: {
    /**
     * Ertrag einer Wiederholung = base + seconds * Produktion pro Sekunde.
     * So bleibt Training wertvoll, ohne dass je mehr Wiederholungen nötig werden.
     */
    exercises: {
      squat: { base: 100, seconds: 150, points: 2 },
      jumpingJack: { base: 40, seconds: 60, points: 1 },
      kneePushup: { base: 150, seconds: 220, points: 3 },
      pushup: { base: 220, seconds: 320, points: 4 },
      /** Pro gehaltener Sekunde. */
      plank: { base: 20, seconds: 30, points: 0.5 },
    },
    /** Trainingspunkte für das Tagesziel, z. B. 30 Kniebeugen und 40 Hampelmänner. */
    dailyGoal: 100,
    bonus: {
      /** Bis zum Tagesziel. */
      normal: 2,
      /** An einem Ruhetag, also am Tag nach einem erreichten Tagesziel. */
      restDay: 1,
      /** Nach dem Tagesziel sinkt der Bonus gleichmäßig bis hierhin ... */
      min: 0.25,
      /** ... und erreicht diesen Wert beim Vielfachen des Tagesziels. */
      minAtGoals: 2,
    },
    /** Nach erreichtem Tagesziel laufen die Maschinen bis zum Ende des nächsten Tages schneller. */
    restBoost: 1.5,
    /** So viele Tagesziele pro Woche bringen einen Stern. */
    weeklyGoal: 3,
    /** Dauerhaft mehr Produktion je Stern. */
    starBonus: 0.1,
    /** Dauerhaft mehr Produktion je Erfolg. */
    achievementBonus: 0.02,
    /** Zusätzliche Energie für ein vollständig geschafftes Training, als Anteil des dabei Verdienten. */
    workoutBonus: 0.5,
    /** So lange läuft die Produktion ohne dich weiter, in Stunden. */
    storageHours: 2,
    /** Alle so viele Stufen verdoppelt eine Maschine ihre Leistung. */
    milestone: 25,
    upgrades: {
      crank: { cost: 400, growth: 1.12, perSecond: 0.2 },
      conveyor: { cost: 9000, growth: 1.12, perSecond: 2.5 },
      press: { cost: 200_000, growth: 1.12, perSecond: 30 },
      hammer: { cost: 5_000_000, growth: 1.12, perSecond: 400 },
      furnace: { cost: 120_000_000, growth: 1.12, perSecond: 6000 },
      turbine: { cost: 4_000_000_000, growth: 1.12, perSecond: 120_000 },
      /** Mehr Ertrag pro Wiederholung, je Stufe. */
      gears: { cost: 2500, growth: 2.6, repBonus: 0.15 },
      /** Zusätzliche Stunden Lager je Stufe. */
      storage: { cost: 4000, growth: 3, hours: 1, maxLevel: 10 },
    },
    /** Maschinen gibt es erst nach einer echten Leistung am Stück. Eine der Übungen genügt. */
    unlocks: {
      conveyor: { exercises: ['squat'], set: 10 },
      press: { exercises: ['pushup', 'kneePushup'], set: 5 },
      hammer: { exercises: ['jumpingJack'], set: 40 },
      furnace: { exercises: ['pushup'], set: 10 },
      turbine: { exercises: ['plank'], set: 60 },
    },
    /** Ab dieser Abwesenheit erscheint beim Öffnen eine Zusammenfassung. */
    welcomeBackMs: 60_000,
    autosaveMs: 5000,
  },

  ui: {
    fpsWindowMs: 1000,
    /** Wie lange Hinweise wie "tiefer gehen" stehen bleiben. */
    noticeMs: 2000,
  },
} as const;

export type SquatConfig = { [K in keyof typeof CONFIG.squat]: number };
export type JumpingJackConfig = { [K in keyof typeof CONFIG.jumpingJack]: number };
export type PushupConfig = { [K in keyof typeof CONFIG.pushup]: number };
