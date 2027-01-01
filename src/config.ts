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
    minBodyHeight: 0.4,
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

  ui: {
    fpsWindowMs: 1000,
    /** Wie lange Hinweise wie "tiefer gehen" stehen bleiben. */
    noticeMs: 2000,
  },
} as const;

export type SquatConfig = { [K in keyof typeof CONFIG.squat]: number };
