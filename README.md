# Trainingsapp

Web-App (PWA) für Krafttraining: Routinen anlegen, daraus Trainings starten, Sets protokollieren.

## Entwicklung

```sh
npm install
npm run dev     # http://localhost:5173, im WLAN auch über die Network-URL erreichbar
npm run build   # Produktions-Build nach dist/
npm run lint
```

## Aufbau

- `src/store.ts`: Zustand (zustand + localStorage): Routinen, Trainings, laufendes Training, Pausen-Timer
- `src/types.ts`: Datenmodell
- `src/data/exercises.ts`: Übungsbibliothek (Mappings, deutsche Labels, Migration alter IDs)
- `src/data/exercises.generated.json`, `src/data/instructions.de.json`: generiert, nicht von Hand ändern
- `src/photos.ts`: Fotos eigener Übungen (IndexedDB)
- `src/components/ExerciseList.tsx`: Set-Tabelle, im Routinen-Editor und im Training verwendet
- `src/pages/`: Startseite, Routinen-Editor, laufendes Training, Verlauf

Alle Daten liegen lokal im Browser (localStorage, Schlüssel `trainingsapp`).

## Übungsdatenbank

Quelle: [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense / Public Domain),
fixiert auf einen Commit in `scripts/build-exercises.mjs`. Bilder werden von GitHub geladen und vom
Service Worker gecacht.

```sh
npm run data:split   # englische Anleitungen in Pakete scripts/translations/en/ aufteilen
npm run data:build   # Index + deutsche Anleitungen erzeugen; prüft scripts/translations/de/
```
