# Trainingsapp

Web-App (PWA) für Krafttraining: Routinen anlegen, daraus Trainings starten, Sets protokollieren.

## Entwicklung

```sh
npm install
npm run dev     # http://localhost:5173, im WLAN auch über die Network-URL erreichbar
npm run build   # Produktions-Build nach dist/
npm run lint
```

## Veröffentlichung

Jeder Push auf `main` baut die App über GitHub Actions (`.github/workflows/deploy.yml`) und
veröffentlicht sie auf GitHub Pages: <https://orell-m.github.io/trainingsapp/>. Der Build läuft
deshalb mit `base: '/trainingsapp/'`, der Dev-Server weiterhin unter `/`. Auf dem iPhone in Safari
öffnen und «Teilen» → «Zum Home-Bildschirm» wählen. Die Daten liegen pro Gerät im Browser.

## Aufbau

- `src/store.ts`: Zustand (zustand + localStorage): Routinen, Trainings, laufendes Training, Pausen-Timer
- `src/profileStats.ts`, `src/progress.ts`: Auswertungen im Profil (Muskelsätze bzw. Progression, Stillstand, Befinden)
- `src/types.ts`: Datenmodell
- `src/data/exercises.ts`: Übungsbibliothek (Mappings, deutsche Labels, Migration alter IDs)
- `src/data/exercises.generated.json`, `src/data/instructions.de.json`, `src/data/instructions.en.json`: generiert, nicht von Hand ändern
- `src/data/hiddenExercises.ts`: ausgeblendete Übungen (Streichliste); bleiben für alte Trainings erhalten und erscheinen in der Auswahl nur, wenn sie schon verwendet werden
- `src/data/variants.ts`: Griffe am Kabelzug (z. B. Seil, V-Griff) und frühere Varianten, die zu einer Übung mit Griff zusammengeführt sind
- `src/photos.ts`: Fotos eigener Übungen (IndexedDB)
- `src/settings.ts`, `src/pages/Settings.tsx`: Einstellungen (Farbschema, Sprache, Einheiten, Aufwärmen, Pausenton, Export)
- `src/i18n/`: Deutsch und Englisch. Texte stehen als `t('Deutscher Text')` im Code, die englische Fassung in `en.ts`; `npm run lint` meldet fehlende Übersetzungen
- `src/components/ExerciseList.tsx`: Set-Tabelle, im Routinen-Editor und im Training verwendet
- `src/pages/`: Startseite, Routinen-Editor, laufendes Training, Verlauf

Alle Daten liegen lokal im Browser (localStorage, Schlüssel `trainingsapp`).

## Übungsdatenbank

Quelle: [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense / Public Domain),
fixiert auf einen Commit in `scripts/build-exercises.mjs`. Die Fotos der Datenbank werden nicht verwendet.

```sh
npm run data:split   # englische Anleitungen in Pakete scripts/translations/en/ aufteilen
npm run data:build   # Index + deutsche Anleitungen erzeugen; prüft scripts/translations/de/
```

## Zeichnungen der Übungen

Die Bilder in `public/exercises/` stammen von [Everkinetic](https://github.com/everkinetic/data) (`ek-…`) und
[Workout Guide](https://github.com/bryllim/workout-guide) von Bryl Lim (`wg-…`), beide
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Sie sind bearbeitet (zugeschnitten, einheitliche
Strichstärke) und stehen unter derselben Lizenz. Der Service Worker speichert sie beim ersten Anzeigen.

`scripts/exercise-images.json` ordnet jeder Übung eine Zeichnung zu. Nach Änderungen
`python3 scripts/build-exercise-images.py` ausführen (Voraussetzungen stehen im Skript). Übungen ohne passende
Zeichnung zeigen eine Muskelgrafik (`src/components/MuscleFigure.tsx`, Umrisse in `src/data/bodyMap.ts`, MIT).
