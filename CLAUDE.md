# Trainingsapp: Anweisungen für Claude

Antworten auf Deutsch. Texte in der App in Schweizer Schreibung (ss statt ß, z. B. „Schliessen“, „Gesäss“).

## Git und GitHub

- Nach jedem funktionierenden Schritt committen (Build und Lint laufen durch). Kein Commit bei kaputtem Stand.
- Am Ende der Sitzung pushen, aber nur, wenn die App läuft: vorher `npm run build` und `npm run lint` ausführen. Schlägt eines davon fehl, nicht pushen und den Grund melden.
- Niemals committen oder pushen: Schlüssel, Tokens, `.env`-Dateien und exportierte Trainingsdaten. Vor jedem Commit mit `git status` prüfen, dass nichts davon dabei ist.

## Projekt

Siehe [README.md](README.md) für Aufbau und Befehle. Die Dateien `src/data/exercises.generated.json` und `src/data/instructions.de.json` sind generiert und werden nicht von Hand geändert.
