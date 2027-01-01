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
    /**
     * Ab hier gilt die Kniebeuge als tief: In der Aufnahme mit bekannter Tiefe liegen die Oberschenkel dann waagerecht.
     * Ganz unten misst das Modell dort etwa 78°.
     */
    deepAngle: 92,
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

  /**
   * Schwung: Wer im Rhythmus bleibt, holt mehr aus jeder Wiederholung.
   * Schneller als das Zieltempo bringt absichtlich nichts, damit die Technik sauber bleibt.
   */
  tempo: {
    /** Zieltempo in ms pro Wiederholung. */
    targetMs: { squat: 3000, jumpingJack: 1300, kneePushup: 3000, pushup: 3000 },
    /** Wie schnell sich der Schwung dem aktuellen Tempo anpasst, je Wiederholung. */
    response: 0.35,
    /** Nach dieser Zeit ohne Wiederholung (Vielfaches des Zieltempos) fällt der Schwung ab. */
    graceFactor: 1.5,
    decayMs: 2500,
    /** So lange Halten beim Plank ergibt vollen Schwung. */
    plankFullMs: 30_000,
    /** Zusätzlicher Ertrag bei vollem Schwung: 1 heißt doppelt so viel. */
    bonus: 1,
    /** Ab diesem Schwung heißt es "Volldampf". */
    fullSteam: 0.8,
  },

  game: {
    /** Grundwerte pro Wiederholung, beim Plank pro Sekunde. */
    exercises: {
      squat: { parts: 1, energy: 10, points: 2 },
      jumpingJack: { parts: 1, energy: 4, points: 1 },
      kneePushup: { parts: 1, energy: 14, points: 3 },
      pushup: { parts: 1.4, energy: 20, points: 4 },
      plank: { parts: 1, energy: 2, points: 0.5 },
    },
    /** Tiefe Kniebeugen: freigeschaltet ab so vielen Kniebeugen am Stück, und so viel mehr zählen sie. */
    deep: { unlock: 20, factor: 1.5 },
    /** Trainingspunkte für das Tagesziel in der ersten Woche. Danach passt der Wochenplan es an. */
    dailyGoal: 100,
    /** Wochenplan: Änderung des Tagesziels je Woche und seine Grenzen. */
    plan: {
      /** Nach einer Woche mit allen Tageszielen. */
      more: 5,
      /** Nach einer Woche ohne Tagesziel und für jede ganz ausgelassene Woche. */
      less: 10,
      min: 70,
      max: 180,
      maxRounds: 6,
      restMs: 30_000,
      roundRestMs: 60_000,
    },
    bonus: {
      /** Ausgeruht, bis zum Tagesziel. */
      normal: 2,
      /** Am Tag nach einem erreichten Tagesziel. Ein Ruhetag lohnt sich also. */
      restDay: 1,
      /** Nach dem Tagesziel sinkt der Bonus gleichmäßig bis hierhin ... */
      min: 0.25,
      /** ... und erreicht diesen Wert beim Vielfachen des Tagesziels. */
      minAtGoals: 2,
    },
    /** So viele Tagesziele pro Woche bringen einen Stern. */
    weeklyGoal: 3,
    /** Dauerhaft mehr Ertrag je Stern und je Erfolg. */
    starBonus: 0.05,
    achievementBonus: 0.02,
    /** Zusätzliche Energie für ein vollständig geschafftes Training, als Anteil des dabei Verdienten. */
    workoutBonus: 0.5,
    /** Jede Ausbaustufe einer Maschine vervielfacht den Ertrag pro Wiederholung. */
    levelFactor: 1.13,
    costGrowth: 1.17,
    /** Jeder Umbau (Leistung am Stück) vervielfacht den Ertrag zusätzlich. */
    tierFactor: 1.5,
    machines: {
      squat: { cost: 200, tiers: [10, 20, 30, 45] },
      jumpingJack: { cost: 120, tiers: [20, 40, 70, 100] },
      /** Der erste Umbau geht auch auf den Knien, danach zählen nur normale Liegestütze. */
      pushup: { cost: 200, tiers: [5, 10, 18, 25] },
      plank: { cost: 120, tiers: [20, 45, 75, 120] },
    },
    /** Bedarf je Bauprojekt in Teilen. Jede weitere Runde durch die Liste wird teurer. */
    projects: {
      tractor: { squat: 25, jumpingJack: 30, pushup: 8, plank: 30 },
      locomotive: { squat: 110, jumpingJack: 90, pushup: 40, plank: 110 },
      crane: { squat: 200, jumpingJack: 140, pushup: 90, plank: 250 },
      ship: { squat: 420, jumpingJack: 300, pushup: 150, plank: 450 },
      plane: { squat: 750, jumpingJack: 600, pushup: 300, plank: 850 },
      rocket: { squat: 1500, jumpingJack: 1200, pushup: 600, plank: 1700 },
      fireTruck: { squat: 2250, jumpingJack: 2700, pushup: 720, plank: 2700 },
      bus: { squat: 9900, jumpingJack: 8100, pushup: 3600, plank: 9900 },
      submarine: { squat: 18_000, jumpingJack: 12_600, pushup: 8100, plank: 22_500 },
      helicopter: { squat: 37_800, jumpingJack: 27_000, pushup: 13_500, plank: 40_500 },
      airship: { squat: 67_500, jumpingJack: 54_000, pushup: 27_000, plank: 76_500 },
      station: { squat: 135_000, jumpingJack: 108_000, pushup: 54_000, plank: 153_000 },
    },
    projectRoundFactor: 8100,
    /** Die Stadt wächst nur mit echtem Training: Trainingspunkte werden zu Bausteinen. */
    city: {
      /** 20 Punkte sind 10 Kniebeugen. Ein Tagesziel bringt also 5 Bausteine. */
      pointsPerBrick: 20,
      /** So viel zählen Punkte über dem Tagesziel noch. */
      overGoalShare: 0.25,
      /** Blöcke zu Beginn und je fertigem Fahrzeug. Insgesamt gibt es 25. */
      startBlocks: 4,
      blocksPerProject: 2,
      maxLevel: 3,
      /** Mehr Ertrag je Wurzel der Bewohnerzahl: 100 Bewohner bringen 10 %, 10.000 bringen 100 %. */
      bonusPerRoot: 0.01,
      /** Ab so vielen Bewohnern: Siedlung, Dorf, Kleinstadt, Stadt, Großstadt, Metropole. */
      ranks: [0, 50, 300, 1500, 6000, 20_000],
      /**
       * residents: Bewohner je Stufe. boost: Zuschlag je Stufe für alle Wohnhäuser im selben Block.
       * projects: so viele Fahrzeuge müssen fertig sein.
       */
      buildings: {
        house: { residents: [10, 25, 50], boost: 0, projects: 0 },
        park: { residents: [], boost: 0.4, projects: 0 },
        cafe: { residents: [], boost: 0.4, projects: 0 },
        farm: { residents: [], boost: 0.45, projects: 1 },
        market: { residents: [], boost: 0.5, projects: 2 },
        tower: { residents: [30, 70, 140], boost: 0, projects: 3 },
        wheel: { residents: [], boost: 0.6, projects: 4 },
        stadium: { residents: [], boost: 0.7, projects: 5 },
        observatory: { residents: [], boost: 0.8, projects: 6 },
        /** Feuerwache und Stromspeicher helfen zusätzlich beim Erhalt, siehe care. */
        firehouse: { residents: [], boost: 0.5, projects: 7 },
        storage: { residents: [], boost: 0.5, projects: 8 },
        school: { residents: [], boost: 0.85, projects: 9 },
        hospital: { residents: [], boost: 0.9, projects: 10 },
        castle: { residents: [], boost: 1, projects: 11 },
        dome: { residents: [60, 130, 260], boost: 0, projects: 12 },
        /** Geschenke aus Aufträgen: kosten keine Bausteine und haben nur eine Stufe. */
        playground: { residents: [], boost: 0.6, projects: 0 },
        fountain: { residents: [], boost: 0.6, projects: 0 },
        stage: { residents: [], boost: 0.6, projects: 0 },
        pool: { residents: [], boost: 0.6, projects: 0 },
        balloon: { residents: [], boost: 0.6, projects: 0 },
        statue: { residents: [], boost: 0.6, projects: 0 },
        carousel: { residents: [], boost: 0.6, projects: 0 },
        zoo: { residents: [], boost: 0.6, projects: 0 },
        icerink: { residents: [], boost: 0.6, projects: 0 },
        lighthouse: { residents: [], boost: 0.6, projects: 0 },
      },
    },
    /**
     * Erhalt der Stadt. Je größer sie ist, desto mehr Hilfe braucht sie, aber immer nach oben begrenzt:
     * Drei normale Einheiten pro Woche reichen auch für eine Metropole.
     */
    care: {
      /** Ab so vielen Gebäuden braucht die Stadt Strom bzw. geht etwas kaputt. */
      powerFrom: 4,
      damageFrom: 6,
      /** Stromverbrauch pro Tag in Trainingspunkten: Grundlast plus Anteil der Wurzel der Bewohnerzahl. */
      needBase: 4,
      needPerRoot: 0.3,
      needMax: 30,
      /** So viele Tage reicht die volle Stadtbatterie. */
      batteryDays: 3,
      /** Jede Stufe eines Stromspeichers verlängert das, bis zur Obergrenze. */
      extraDaysPerLevel: 0.5,
      extraDaysMax: 2,
      /** Jede Stufe einer Feuerwache senkt den Verschleiß um diesen Anteil, bis zur Obergrenze. */
      wearCutPerLevel: 0.08,
      wearCutMax: 0.4,
      /** Plank lädt mehrfach, der Generator ist schließlich dafür da. */
      plankCharge: 4,
      /** Ohne Strom helfen die Bewohner nur noch so viel mit. */
      darkBonus: 0.5,
      /** Verschleiß pro Tag, wächst mit der Summe aller Gebäudestufen. */
      wearBase: 0.3,
      wearPerLevel: 0.006,
      wearMax: 2,
      /** Höchstzahl offener Schäden: einer, je so viele Gebäudestufen einer mehr. */
      levelsPerOpen: 60,
      maxOpen: 4,
      /** Aufwand einer Reparatur: Anteil am Rekord, begrenzt auf [min, max], je Gebäudestufe mehr. */
      repairShare: 0.4,
      repair: { squat: [5, 15], jumpingJack: [8, 30], pushup: [2, 8], plank: [8, 40] },
      levelExtra: 0.25,
    },
    /**
     * Nahrung für die Bewohner. Sie entsteht nur auf Fahrten, in Trainingspunkten mal charge gerechnet.
     * Eine Traktorfahrt füllt den Speicher fast, eine bis zwei Fahrten pro Woche reichen also.
     */
    food: {
      needBase: 3,
      needPerRoot: 0.2,
      needMax: 20,
      /** So viele Tage reicht der volle Speicher. Jede Stufe eines Bauernhofs verlängert das. */
      storeDays: 7,
      /** Anfangsvorrat in Tagen. Nicht voll, damit schon die erste Fahrt etwas bringt. */
      startDays: 3,
      extraDaysPerLevel: 0.5,
      extraDaysMax: 3,
      charge: { tractor: 3, train: 2, ship: 3, rocket: 0 },
      /** Hungrig helfen die Bewohner nur noch so viel mit. */
      hungryBonus: 0.5,
    },
    /** Fahrten durch die Stadt, angetrieben von einer Übung. Dabei entstehen keine Bauteile. */
    rides: {
      /** Länge: Vielfaches des Rekords am Stück, begrenzt auf [min, max]. Pausen sind erlaubt. */
      share: 1.5,
      goal: { squat: [12, 40], jumpingJack: [20, 80], pushup: [4, 20], plank: [20, 90] },
      /** Mit vollem Schwung kommt das Fahrzeug je Wiederholung so viel weiter. */
      tempoBoost: 0.5,
      stops: 4,
      /** Bausteine für die erste Fahrt des Tages. */
      bricks: 2,
      /** Die Rakete bringt keine Nahrung, sondern Forschung: so viel mehr Energie. */
      rocketEnergy: 1.5,
    },
    /** Aufträge der Bewohner. Der Umfang richtet sich nach dem eigenen Rekord am Stück. */
    quests: {
      /** Grundumfang: Anteil am Rekord, begrenzt auf [min, max]. Beim Plank Sekunden. */
      baseShare: 0.6,
      base: { squat: [6, 20], jumpingJack: [10, 40], pushup: [2, 12], plank: [10, 60] },
      /** Serie am Stück: knapp unter dem Rekord, also fordernd, aber machbar. */
      setShare: 0.8,
      set: { squat: [8, 30], jumpingJack: [15, 60], pushup: [3, 15], plank: [15, 90] },
      /** Vielfache des Grundumfangs. */
      totalFactor: 2,
      steamFactor: 1.5,
      /** Geschenke brauchen anfangs 3-mal den Grundumfang, mit jedem Geschenk etwas mehr, höchstens 8-mal. */
      giftFactor: 3,
      giftFactorMax: 8,
      bricks: { total: 1, set: 2, steam: 2 },
    },
    autosaveMs: 5000,
  },

  /** Sprachsteuerung. Die Wendungen stehen in speech/commands.ts. */
  speech: {
    sampleRate: 16_000,
    /** Ein Stück Ton sind 0,2 Sekunden. */
    chunkSamples: 3_200,
    /** So viele Stücke lang muss ein noch nicht endgültiges Ergebnis gleich bleiben. */
    stableChunks: 3,
    /** „Pause“ und „Weiter“ sind kurz und kommen auch im Gespräch vor, da hört das Spiel länger hin. */
    shortStableChunks: 5,
    /** So lange wartet das Spiel auf Ja oder Nein. */
    answerMs: 8_000,
    /** Nachhall nach einer eigenen Ansage. */
    echoMs: 500,
    modelBytes: 46_500_000,
  },

  /** Erinnerungen der installierten App. */
  reminders: {
    /** Nur zwischen diesen Uhrzeiten, in vollen Stunden. */
    from: 9,
    to: 21,
    /** So viele Tage im Voraus. Wer länger wegbleibt, wird in Ruhe gelassen. */
    days: 14,
    /** Wunsch an Chrome. Wie oft es die App wirklich weckt, entscheidet es selbst. */
    minIntervalMs: 12 * 3_600_000,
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
