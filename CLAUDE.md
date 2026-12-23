# Trainingsapp: Anweisungen für Claude

Antworten auf Deutsch. Texte in der App in Schweizer Schreibung (ss statt ß, z. B. „Schliessen“, „Gesäss“). Jeden sichtbaren Text als `t('…')` schreiben und die englische Fassung in `src/i18n/en.ts` ergänzen.

## Git und GitHub

- Nach jedem funktionierenden Schritt committen (Build und Lint laufen durch). Kein Commit bei kaputtem Stand.
- Am Ende der Sitzung pushen, aber nur, wenn die App läuft: vorher `npm run build` und `npm run lint` ausführen. Schlägt eines davon fehl, nicht pushen und den Grund melden.
- Niemals committen oder pushen: Schlüssel, Tokens, `.env`-Dateien und exportierte Trainingsdaten. Vor jedem Commit mit `git status` prüfen, dass nichts davon dabei ist.

## Projekt

Siehe [README.md](README.md) für Aufbau und Befehle. Die Dateien `src/data/exercises.generated.json`, `src/data/instructions.de.json` und `src/data/instructions.en.json` sind generiert und werden nicht von Hand geändert.

## Aus Fehlern lernen

Wenn Claude beim Programmieren einen Fehler macht und ihn bemerkt (beim Testen, durch Build oder Lint oder durch einen Hinweis des Users), trägt Claude ihn unten unter «Bekannte Fehler» ein: kurz, was schiefging, und wie man es künftig vermeidet. Vor ähnlichen Arbeiten diese Liste beachten. Ein Eintrag gehört in denselben Commit wie die Korrektur.

### Bekannte Fehler

- **Regex auf Übungsnamen ohne Wortgrenzen:** `chin` traf «Ma**chin**e», dadurch landeten Maschinenübungen beim Latissimus. Kurze Muster mit `\b` oder genauer Schreibweise (`chin-?up`) eingrenzen und das Ergebnis an allen echten Übungsnamen prüfen.
- **Store-Version vor der Migration erhöht:** Der Dev-Server (HMR) hat die Daten im Browser schon auf die neue Version gehoben, bevor der Migrationsblock da war; die Migration lief danach nie. Migrationsblock und `version` im selben Schritt ändern, Tests mit einer Sicherung auf der alten Version starten.
- **Zahlenformat:** Dezimalzahlen erscheinen in der ganzen App mit Punkt («7.5»), auch auf Deutsch. Zahlen nur über `fmtNum`, `fmtSets`, `fmtFixed1`, `fmtPercent`, `fmtDelta` bzw. `fmtWeight` ausgeben (alle nutzen `en-GB`); nie `de-DE` oder `de-CH` für Zahlen verwenden. Eingabefelder (`NumInput`) akzeptieren weiterhin Komma und Punkt und speichern mit Punkt.
- **Lange Gruppennamen im Profil:** «Rotatorenmanschette» wurde in der schmalen Spalte abgeschnitten. Neue Namen bei 375 px Breite ansehen; die Spalte bricht mit `hyphens: auto` um.
- **Rangfolge mit `indexOf`:** Ein unbekannter Schlüssel ergab `-1` und rutschte damit nach vorne statt nach hinten. `-1` immer ausdrücklich behandeln.
- **Typumwandlung mit spitzen Klammern:** `<T>[...]` ist wegen `erasableSyntaxOnly` verboten. Immer `[...] as T` schreiben.
- **`sed -E` mit `\b` auf macOS:** BSD-sed kennt keine Wortgrenzen, die Ersetzung lief still ins Leere. Für Regex-Ersetzungen `perl -pi -e` verwenden und das Ergebnis mit `grep` prüfen.
- **Echte Daten im eingebauten Browser verloren:** Die Trainingsdaten lagen nur im eingebauten Browser der Claude-App (localhost:5173). Beim automatischen Update-Neustart am 11.12.2026 wurde dessen Speicher geleert, und die Sicherungen in `sessionStorage` gingen mit verloren. Der eingebaute Browser ist nur zum Testen da: Vor Tests mit echten Daten einen Export als Datei auf die Festplatte legen (nicht ins Repository) und den User darauf hinweisen, die App in seinem eigenen Browser zu benutzen.
- **Feste Einheit in der Anzeige:** Die Kopfzeile im Training zeigte fest «kg», und in Pfund umgerechnete Werte erschienen als «176.37». Gewichte immer mit der eingestellten Einheit über `fmtWeight` bzw. `toUnit` ausgeben.
- **Hook nach frühem `return`:** Hooks immer oben in der Komponente aufrufen, vor jedem `return`.
- **Sets mit allen Feldern kopiert:** `cloneExercises` übernahm die Markierung `outlier` in Routine und nächstes Training. Beim Kopieren von Sets nur übernehmen, was zur Vorlage gehört; trainingsbezogene Felder (`done`, `outlier`) ausdrücklich weglassen.
- **Speichern ohne Fehlerbehandlung:** zustand `persist` wirft bei vollem Speicher mitten in der Aktion, und ein Ladefehler beim Start liess den leeren Zustand die Daten überschreiben. Der Store nutzt deshalb `safeStorage` und `onLoadError` in `store.ts`; diese Absicherung bei Änderungen am Store nicht entfernen.
- **Alter Stand im Test-Browser:** Der Service Worker der PWA liefert nach `npm run build` zuerst noch das alte Bundle aus. Vor dem Prüfen kontrollieren, dass das geladene `index-*.js` dem neuen Build entspricht.
- **`t()` mit Bedingung im Argument:** `t(x ? 'a' : 'b')` sieht die Übersetzungsprüfung in `npm run lint` nicht. Immer `x ? t('a') : t('b')` schreiben.
- **Neue CSS-Klasse ohne Suche nach dem Namen:** `.chips` gab es schon (Übungsauswahl, Ziel-Dialog); die neuen Regeln `.chips button` überschrieben dort das Aussehen. Vor einer neuen Klasse mit `grep -n "\.name\b" src/index.css` prüfen, ob der Name frei ist.
- **Doppelter Übersetzungsschlüssel:** Beim Ergänzen von `en.ts` war `'aus {set}'` schon vorhanden; der Build brach mit TS1117 ab. Vor neuen Schlüsseln mit `grep -n "'Text'" src/i18n/en.ts` prüfen, ob es sie gibt. Ausserdem: `prettier` nur mit `--no-semi --single-quote --print-width 120` aufrufen (Projektstil), sonst wird die ganze Datei umformatiert.
- **Ersetzung über mehrere Stellen ohne Prüfung:** Ein Skript ersetzte `.connect(ctx.destination)` überall, auch im neuen Kompressor-Code, der dadurch auf eine unbekannte Variable zeigte (Build-Fehler). Bei Mehrfach-Ersetzungen die Trefferzahl vorher prüfen und nur die gewollte Stelle ändern.
- **Fremde, schon vorgemerkte Änderungen mitcommittet:** Eine andere Sitzung hatte im selben Ordner `GoalSection.tsx` gelöscht und die Löschung vorgemerkt; `git add <eigene Dateien> && git commit` nahm sie mit, der Deploy brach ab. Vor jedem Commit `git diff --cached --stat` prüfen und nur eigene Dateien committen (`git commit -- <pfade>`); Änderungen anderer nicht anfassen.
- **`useNow` mit veralteter Zeit:** Stand das Intervall still, zeigte das erste Bild einer neuen Pause «10:06» statt «2:00». Laufende Zeiten müssen schon im ersten Bild stimmen: `useNow(intervall, key)` mit dem Objekt, das sich ändert, als `key`; ein `setState` im Effekt kommt zu spät.
- **Neue Datenübersicht in ein laufendes Gespräch gesetzt:** Der Wochenrückblick tauschte den Systemprompt aus; thinking-Blöcke früherer Antworten gelten aber nur bei unverändertem Anfang (sonst kann die API mit 400 ablehnen). `system` eines Gesprächs nie ändern, neue Angaben als Nachricht hinten anhängen.
- **Audio-Typ auf iOS nicht nachgeprüft:** `audioSession.type = 'transient'` sollte Musik leiser stellen, landet in WebKit aber in «Ambient» (kein Leiserstellen, stumm im Stumm-Modus). Verhalten von iOS-APIs am WebKit-Quellcode belegen und am echten Gerät prüfen.
- **Doppelte Module beim Testen mit dem Dev-Server:** Nach HMR lädt die App `…ts?t=…`; `import('/src/store.ts')` in der Konsole liefert dann eine zweite Instanz. Die geladene URL aus `performance.getEntriesByType('resource')` verwenden.
- **Zeichnungen nur nach Namen zugeordnet:** Gleich benannte Zeichnungen zeigten teils etwas anderes (Reverse Butterfly falsch herum, Low Cable Crossover mit umgekehrter Bewegung, Sit-up auf der Schrägbank). Neue Einträge in `scripts/exercise-images.json` immer am Bild mit der Anleitung vergleichen; passt keine Zeichnung, keinen Eintrag machen, dann erscheint die Muskelgrafik.
