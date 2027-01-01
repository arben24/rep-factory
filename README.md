# RepFactory

Ein Incremental Game, das mit echten Fitnessübungen vor der Handykamera gesteuert wird.

**Stand:** Spiel auf dem Handy mit gezeichneter Fabrik. Eine Spielfigur macht die eigenen Bewegungen live mit. Erkannt werden Kniebeugen, Hampelmänner, Liegestütze (normal oder auf den Knien) und Plank. Neue Maschinen gibt es für Serien am Stück. Dazu kommen geführte Trainings, Erfolge und Offline-Fortschritt. Die Anzeige auf dem Fernseher ist zurückgestellt.

## Datenschutz

Die Bildauswertung läuft komplett im Browser. Modell und WASM-Dateien kommen von der eigenen Seite. Eine Content Security Policy blockiert Verbindungen zu fremden Servern, auch die Nutzungsmetriken, die MediaPipe sonst an Google sendet. Aufnahmen enthalten nur Körperpunkte und bleiben auf dem Gerät.

## Entwickeln

Benötigt Node.js ab 22.12.

```sh
npm ci
npm run dev      # Entwicklungsserver (Kamera nur über localhost oder HTTPS)
npm test         # Tests
npm run build    # fertige Seite in dist/
```

Beim ersten Start werden die Modelle geladen (15 MB, mit Prüfsumme).

## Aufbau

| Ordner | Aufgabe |
|---|---|
| `src/pose/` | Kamera und Posenerkennung, austauschbar über `PoseDetector` |
| `src/counter/` | Kniewinkel, Kalibrierung und Zähler, ohne Browser testbar |
| `src/game/` | Spiellogik und Spielstand, ohne Browser testbar |
| `src/training.ts` | Trainingsablauf: verbindet Kamera, Zähler, Spiel und Anzeige |
| `src/ui/` | Fabrik, Erfolge, Töne, Ansagen, Texte |
| `src/ui/scene/` | Zeichnungen: Halle, Maschinen, Spielfigur |
| `src/config.ts` | alle Schwellwerte und Balancing-Zahlen |

`FactoryView` braucht nur einen `GameSnapshot` (reines JSON). Damit kann später auch der Fernseher das Spiel anzeigen.

Spieltempo über 12 Wochen simulieren: `PACING=1 npx vitest run tests/game.test.ts`

## Veröffentlichen

Jeder Push auf `main` testet, baut und veröffentlicht die Seite auf GitHub Pages. Dafür einmalig unter **Settings → Pages → Source** den Eintrag **GitHub Actions** wählen.

Für einen eigenen Webserver genügt es, den Inhalt von `dist/` zu kopieren. HTTPS ist Pflicht, sonst gibt der Browser die Kamera nicht frei.

## Eigene Aufnahmen als Tests

Aufnahmen entstehen im Training unter **Diagnose → Aufnehmen**. Die Dateien nach `recordings/` legen, dann prüft `npm test` sie mit. Git ignoriert den Ordner.
