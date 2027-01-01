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

  game: {
    /**
     * Ertrag einer Wiederholung = base + seconds * Produktion pro Sekunde.
     * So bleibt Training wertvoll, ohne dass je mehr Wiederholungen nötig werden.
     */
    exercises: {
      squat: { base: 100, seconds: 150, points: 2 },
      jumpingJack: { base: 40, seconds: 60, points: 1 },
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
    /** So lange läuft die Produktion ohne dich weiter, in Stunden. */
    storageHours: 2,
    /** Alle so viele Stufen verdoppelt eine Maschine ihre Leistung. */
    milestone: 25,
    upgrades: {
      crank: { cost: 400, growth: 1.12, perSecond: 0.2 },
      conveyor: { cost: 9000, growth: 1.12, perSecond: 2.5 },
      press: { cost: 200_000, growth: 1.12, perSecond: 30 },
      /** Mehr Ertrag pro Wiederholung, je Stufe. */
      gears: { cost: 2500, growth: 2.6, repBonus: 0.15 },
      /** Zusätzliche Stunden Lager je Stufe. */
      storage: { cost: 4000, growth: 3, hours: 1, maxLevel: 10 },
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
