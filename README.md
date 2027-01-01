# RepFactory

Ein Incremental Game, das mit echten Fitnessübungen vor der Handykamera gesteuert wird.

**Stand:** Der Spieler ist der Motor. Nichts läuft von selbst: Jede Übung treibt live eine Maschine an (Kniebeugen die Presse, Hampelmänner den Ofen, Liegestütze den Hammer, Plank den Generator). Die Teile wandern in Bauprojekte vom Traktor bis zur Raumstation. Gleichmäßiger Rhythmus bringt bis zu doppelt so viel, Serien am Stück bauen die Maschinen um. Fertige Fahrzeuge fahren in der eigenen Stadt, erschließen Land und schalten Gebäude frei. Gebaut wird mit Bausteinen, die nur aus echten Trainingspunkten entstehen, und die Bewohner machen jede Wiederholung wertvoller. Die Bewohner vergeben Aufträge, die sich nach den eigenen Rekorden richten und mit Bausteinen oder besonderen Gebäuden belohnen. Die Stadt will auch erhalten werden: Sie verbraucht täglich Strom aus der Stadtbatterie, die nur Training lädt, und immer wieder muss ein Gebäude mit einer bestimmten Übung repariert werden. Beides wächst mit der Stadt, ist aber nach oben begrenzt, und zerstört wird nie etwas. Auf Stadtfahrten bewegt die Übung live ein Fahrzeug: Kniebeugen den Traktor, Hampelmänner den Zug, Plank das Schiff, Liegestütze die Rakete. Dabei entstehen keine Maschinenteile: Traktor, Zug und Schiff bringen Nahrung für die Bewohner, die Rakete zusätzliche Energie. Ohne Nahrung helfen die Bewohner nur halb so viel mit. Ab 20 Kniebeugen am Stück zählen tiefe Kniebeugen anderthalbfach, eine Anzeige im Training zeigt die Tiefe live. Ein Wochenplan verteilt drei Trainingstage und passt das Tagesziel an: nach vollen Wochen etwas mehr, nach Pausen weniger. Das „Training des Tages“ reicht bis dorthin. Dazu kommen geführte Trainings, Erfolge und eine Statistik mit Diagrammen zu Training, besten Serien und Bewohnern. Auf Wunsch hört das Spiel im Training auf „Pause“, „Weiter“, „Wie viele noch?“ und „Training beenden“. Die installierte App kann an das Training erinnern. Neue Spieler sehen beim ersten Besuch einen gezeichneten Einstiegsfilm mit Themen zum Antippen. Mit `#intro` am Ende der Adresse öffnet er sich immer. Die Anzeige auf dem Fernseher ist zurückgestellt.

## Datenschutz

Die Bildauswertung läuft komplett im Browser. Modell und WASM-Dateien kommen von der eigenen Seite. Eine Content Security Policy blockiert Verbindungen zu fremden Servern, auch die Nutzungsmetriken, die MediaPipe sonst an Google sendet. Aufnahmen enthalten nur Körperpunkte und bleiben auf dem Gerät.

Die Sprachsteuerung ist anfangs aus. Auch sie läuft komplett im Browser, mit [Vosk](https://alphacephei.com/vosk/) und dem Modell `vosk-model-small-de-0.15` (beide Apache 2.0). Das Modell lädt beim Einschalten von der eigenen Seite, das Mikrofon ist nur während eines Trainings offen. Der Worker mit der Erkennung unterliegt derselben Content Security Policy und kann nichts nach außen senden.

Erinnerungen sind anfangs aus und kommen ohne Server aus. Das Spiel legt auf dem Gerät einen Plan für die nächsten zwei Wochen ab. Chrome weckt die installierte App ab und zu (Periodic Background Sync), dann zeigt `public/reminder-sw.js` die Nachricht des Tages. Wann und wie oft geweckt wird, entscheidet Chrome.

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
| `src/reminders/` | Erinnerungen: Plan und Anmeldung bei Chrome |
| `src/training.ts` | Trainingsablauf: verbindet Kamera, Zähler, Spiel und Anzeige |
| `src/ui/` | Fabrik, Erhalt der Stadt, Aufträge, Erfolge, Statistik, Töne, Ansagen, Texte |
| `src/ui/scene/` | Zeichnungen: Halle, Maschinen, Bauprojekte, Spielfigur |
| `src/ui/intro/` | Einstiegsfilm: Texte, Szenen, Ablauf und Steuerung |
| `src/ui/city/` | Stadt: schräge Draufsicht, Gebäude, Fahrzeuge, Verkehr, Bedienung |
| `src/config.ts` | alle Schwellwerte und Balancing-Zahlen |

`FactoryView` braucht nur einen `GameSnapshot` (reines JSON). Damit kann später auch der Fernseher das Spiel anzeigen.

Trainings des Tages für verschiedene Stärken ausgeben: `PLAN=1 npx vitest run --reporter=verbose tests/week.test.ts`

Spieltempo über 16 Wochen simulieren: `PACING=1 npx vitest run --reporter=verbose tests/game.test.ts`

## Veröffentlichen

Jeder Push auf `main` testet, baut und veröffentlicht die Seite auf GitHub Pages. Dafür einmalig unter **Settings → Pages → Source** den Eintrag **GitHub Actions** wählen.

Für einen eigenen Webserver genügt es, den Inhalt von `dist/` zu kopieren. HTTPS ist Pflicht, sonst gibt der Browser die Kamera nicht frei.

## Eigene Aufnahmen als Tests

Aufnahmen entstehen im Training unter **Diagnose → Aufnehmen**. Die Dateien nach `recordings/` legen, dann prüft `npm test` sie mit. Git ignoriert den Ordner.
