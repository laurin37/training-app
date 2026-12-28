# Trainingszentrale: Anleitung für die Entwicklung

Trainings-App ohne Server und ohne Bauschritt. Überblick und Einrichtung stehen in `README.md`. Wer Training planen oder auswerten will, arbeitet nicht hier, sondern im privaten Repository `training-daten` (Anleitung dort in `CLAUDE.md`).

## Grenzen, die nicht verhandelbar sind

- **Dieses Repository ist öffentlich.** Keine echten Trainingsdaten, Namen, Gesundheitsangaben oder Schlüssel in Code, Tests, Beispielen, Commit-Texten oder Screenshots. Tests laufen mit den erfundenen Daten aus `test/beispiel.mjs`.
- **Es muss kostenlos bleiben.** Keine bezahlten Dienste. Der Abgleich läuft im privaten Repository und verbraucht dort Actions-Minuten (2.000 im Monat frei).
- **Keine fremden Adressen.** Die App lädt nichts nach außer von sich selbst und `api.github.com`, das erzwingt die Content-Security-Policy in `app/index.html`. Schriften und Skripte liegen im Projekt.
- **Kein Import über die Strava-Schnittstelle.** Deren Regeln verbieten dauerhaftes Speichern und die Nutzung der Daten mit KI. Hochladen geht. Zurück kommen nur die Kennung und wer die Einheit dort sieht.
- **An Strava geht nur, was in der App ausgewählt wurde.** Den Auftrag (`um` in `post/`) setzt allein `posten.js` nach einem Klick auf „Posten“, kein Skript, keine Automatik und nicht Claude.
- **Vom Nutzer geprüfte Pulsabschnitte (`hrBy: 1`) überschreibt nichts**, auch kein neuer Import.
- Schlüssel erscheinen in keiner Ausgabe und in keinem Commit. Nie danach fragen.

## Arbeiten

```
npm start         http://localhost:4173, mit ../training-daten (falls vorhanden) oder Beispieldaten
npm test          node --test, muss vor jedem Push durchlaufen
npm run format    Prettier, Einstellungen in .prettierrc.json
```

Der lokale Server ahmt die GitHub-Schnittstelle nach (`scripts/lib/ghlokal.mjs`) und schreibt in den gewählten Ordner. Mit `node scripts/dev.mjs <ordner>` nimmt er einen anderen, zum Ausprobieren am besten eine Kopie.

Ein Push auf `main` testet und stellt die App bereit (`.github/workflows/seite.yml`). Pull Requests laufen durch dieselben Tests, online geht die App erst nach dem Zusammenführen. Änderungen an `scripts/` und `app/js/{metrics,model,kraft,befunde,einzel}.js` wirken sofort auch auf den Abgleich, weil der Workflow im Daten-Repository dieses Repository auscheckt.

## Aufbau

Gewöhnliche Skripte in fester Reihenfolge (siehe `app/index.html`), jedes in einer eigenen Funktion. Alles Gemeinsame hängt an `T`, die Rechenkerne laufen auch in Node.

| Datei | Aufgabe |
| --- | --- |
| `app/js/metrics.js` (`TM`) | Workout-Text lesen, NP, TSS, Zonen, Bestwerte, Entkopplung, Pulsprüfung (`hrAuto`, `mark`, `hrStats`) |
| `app/js/model.js` (`T`) | Datenmodell: Einheit aus Rohdaten (`actFull`, `actPuls`), Zuordnung Plan zu Einheit, Fitness und Form, Text für Intervals.icu |
| `app/js/kraft.js` (`T.K`) | Krafttraining ohne Oberfläche: Übungen und Muskeln, Trainingspläne lesen, Verlauf, Vorschlag fürs nächste Mal, Bestwerte, Vorlagen |
| `app/js/befunde.js` (`T.B`) | Statistik für „Fortschritt“, ohne Oberfläche |
| `app/js/einzel.js` (`T.Z`) | Analyse einer einzelnen Einheit ohne Oberfläche: Entkopplung mit Begründung, Blöcke, Runden, ähnliche Einheiten. Gezeichnet wird sie in `einzelbild.js` unter der Einheit |
| `app/js/ftp.js` (`T.F`) | FTP zwischen den Tests und Prognose mit Spannweite, ohne Oberfläche. Annahmen in `F.A`. Gezeichnet in `season.js` (`T.ftpBild`) für Übersicht und „Fortschritt“ |
| `app/js/leistung.js` (`T.L`) | Wie lange die FTP gehalten wurde, geschätzte VO2max und Zeiten auf Strecken, ohne Oberfläche. Annahmen in `L.A`. Gezeichnet unter „Fortschritt“, Rad und bei den Rennen auf „Plan“ |
| `app/js/strava.js` (`T.P`) | Titel und Text für Strava aus einer Einheit (`P.abschnitte`, `P.text`), Zustand eines Auftrags (`P.stand`), ohne Oberfläche |
| `app/js/util.js` | Text, Symbole, Diagramme (`timeChart`, `weekBars`, `dotChart`, `spark`) und ihr Rahmen (`fig`, `mehr`), Tabellen, Hinweise, Zahlenfelder (`zahlFeld`, `feldZahl`) |
| `app/js/gh.js` (`GH`) | Speicher über die GitHub-Schnittstelle: lesen, zusammenführen, Zwischenspeicher, ein Commit je Schub (10 s nach der letzten Änderung, spätestens nach 60 s, beim Verlassen der App sofort) |
| `app/js/store.js` | Zustand `T.S`, `T.put`, `T.del`, abgeleitete Listen (`T.acts()`, `T.plans()`, `T.env()`), ohne ausgeblendete Sportarten (`T.an`). Alles steht in `T.alleActs()` und `T.allePlans()` |
| `app/js/host.js` | Alles, was mit GitHub zu tun hat: Anmeldung, Automatik, Stand der Übertragung |
| `plan.js` | Seite „Plan“: Phasen, Wochen mit Einheiten, Kraftplan, Rennen und Termine (Fenster `T.terminDlg`), Zonen, Planen mit Claude und Regeln, Hinweis von Claude. Alles Geplante gehört hierher |
| `season.js`, `views.js`, `day.js`, `puls.js`, `eintragen.js`, `daten.js` | die Ansichten, `daten.js` sind die Einstellungen und das Fenster für FTP-Tests (`T.testDlg`) |
| `progress.js` | Seite „Fortschritt“: Aufbau je Sportart (`SEITE`), Zeitraum, Verläufe. `T.zuThema` führt von anderen Seiten direkt in ein Thema |
| `analyse.js` | Bausteine dafür (`T.ANA`): Kacheln, geplant und gemacht, Puls, Einheiten, Zusammenhänge, Rückblick je Phase, Notizen |
| `kraftplan.js`, `kraftverlauf.js` | Bereich „Kraft“, Plan-Editor (erreichbar über „Plan“), Rückblick unter „Fortschritt“ |
| `posten.js` | Knopf und Fenster „Auf Strava posten“, Verbindung zu Strava in den Einstellungen. Legt nur Aufträge in `post/` ab und wartet auf das Ergebnis |
| `training.js` | laufendes Krafttraining: Sätze abhaken, Pausentimer, wacher Bildschirm, Abschluss |
| `app/js/app.js` | Navigation, Klicks (`data-a="…"` ruft `T.ACT[…]`), Zeichnen |
| `app/sw.js` | Start ohne Netz und bei schwachem Empfang |
| `scripts/abgleich.mjs`, `scripts/lib/intervals.mjs` | Austausch mit Intervals.icu: Plan hin, fertige Einheiten, Gewicht und Körperfett (`gewichtHolen`) zurück. Runden vom Gerät stehen nur in der Originaldatei, `scripts/lib/fit.mjs` liest sie |
| `scripts/strava.mjs`, `scripts/lib/strava.mjs` | führt Aufträge aus `post/` aus: Aufzeichnung von Intervals.icu holen, hochladen, Titel und Text ändern, Zugang erneuern. Schreibt das Ergebnis in dieselbe Datei. Die Adresse der Schnittstelle steht nur in `ruf` |
| `scripts/lib/stravakraft.mjs`, `scripts/lib/stravaliste.mjs` | Krafttraining als Sätze für Strava: ordnet deutsche und englische Übungsnamen den 656 Kennungen von Strava zu (`kennung`) und baut die Datei (`kraftdatei`) |
| `scripts/pruefen.mjs`, `scripts/befunde.mjs` | Pläne prüfen und mit `main` vergleichen, Auswertungen als Text (beides nutzt Claude im Daten-Repository) |
| `test/dom.mjs` | kleiner Ersatz für den Browser: `oeffne` startet die ganze App in Node, zum Klicken und Tippen, auch auf mehreren Geräten. `test/welt.mjs` legt ein Daten-Repository mit den Beispieldaten dazu an. `test/stravalokal.mjs` ist ein nachgebautes Strava |
| `vorlage/` | Startinhalt für das Daten-Repository |

Die Felder der Daten beschreibt `vorlage/CLAUDE.md`. Ändert sich dort etwas, beide `CLAUDE.md` und die Datei im Daten-Repository anpassen.

## Keine Daten verlieren

- **Formulare speichern nur, was sich darin geändert hat**, und zwar auf dem neuesten Stand aus `T.S`. Nie einen ganzen Eintrag aus den Feldern bauen: Ein anderes Gerät oder Claude kann ihn inzwischen geändert haben.
- Ändern zwei Geräte dieselbe Datei, führt `vereinen` (`app/js/gh.js`) je Feld zusammen, `ftpHist` und `kgHist` je Eintrag (`LISTEN`). Eine neue Liste, die mehrere Geräte ergänzen, gehört auch dorthin.
- Zahlen über `T.zahlFeld` und `T.feldZahl`, nie `type="number"`. Passt eine Eingabe nicht, bleibt der alte Wert, und der Grund steht unter dem Feld.
- Ein laufendes Training liegt nach jeder Änderung in `localStorage` (`training.laeuft`) und kommt erst mit „Speichern“ in die Daten.
- Eine unlesbare Datei überschreiben weder App noch Abgleich, und sie hält alles andere nicht auf.
- Der Abgleich löscht eine Einheit erst, wenn sie in Intervals.icu mindestens 45 Minuten fehlt, höchstens drei auf einmal und nie eine mit geprüftem Puls.
- Gewicht in `kgHist`: Was von Hand eingetragen ist, ändert der Abgleich nie, er ergänzt nur `fett`. Geholtes trägt `src: 'icu'` und folgt Intervals.icu: Steht dort an dem Tag keine Messung mehr, verschwindet es. Steht in der ganzen Antwort kein Gewicht, bleibt alles. Eine Messung ist nur ein Gewicht mit Nachkommastelle und Körperfett am selben Tag. Intervals.icu trägt nämlich auch Gewichte aus Profilen ein (glatte Zahl, ohne Körperfett oder anstelle der Messung) und wiederholt an anderen Tagen das letzte (`tempWeight`).
- `scripts/pruefen.mjs` lässt keinen Zweig durch, in dem mehr als drei Einheiten, Tages-Checks, Tests, Trainingspläne oder Verläufe fehlen, geprüfter Puls anders ist oder etwas an Strava ginge.
- Auf Strava entsteht nichts doppelt: Die Ergebnisse eines Laufs liegen in einer Datei (`--merk`), bis sie gespeichert sind, und die Kennung (`sid`) bleibt auch, wenn danach etwas nicht klappt. Den neuen Zugang legt das Skript ab, bevor es hochlädt, denn der alte gilt dann nicht mehr.
- Einen Fehler zuerst in einem Test nachstellen: Speicher in `test/gh.test.mjs`, Import in `test/intervals.test.mjs`, Oberfläche in `test/oberflaeche.test.mjs`, Kraft in `test/{kraft,kraftplan,training}.test.mjs`, Strava in `test/strava.test.mjs` (App) und `test/posten.test.mjs` (Hochladen).

## Häufige Aufgaben

**Neuer Wert in der Tabelle „Was sich verändert hat“:** Eintrag in `B.WERTE` (`app/js/befunde.js`): `k` Kürzel, `sp` Sportart, unter der er steht (`alle` für jede), `n` Name, `u` Einheit, `d` Nachkommastellen, `dir` (1 mehr ist besser, −1 weniger ist besser, 0 neutral), `eq` Unterschied, der noch als gleich gilt, `f` Mittelwert oder Median, `v` Einzelwerte je Fahrt, `puls: 1`, wenn er Puls braucht. `saeule: 1` für Summen je Woche. App und `scripts/befunde.mjs` zeigen ihn dann von selbst.

**Neuer Zusammenhang:** Wert je Fahrt in `B.rides` berechnen (`x` Einfluss, `y` Ergebnis) und in `B.X` oder `B.Y` benennen, je Tag über alle Sportarten in `B.tage` und `B.TAG`, mit den Satzteilen für den Klartext und `kurz` für die Farbtafel.

**Neue Kennzahl je Einheit:** in `TM.analyse` rechnen, in `T.actFull` übernehmen. Bestehende Einheiten haben sie erst nach einem neuen Import. Kommt sie aus dem Puls, gehört sie in `T.HRK`, damit sie nur aus gültigen Abschnitten entsteht.

**Übung ohne Muskelgruppe:** Zeile in `REGELN` (`app/js/kraft.js`) mit Muster, Hauptmuskeln, Hilfsmuskeln und Schwere. Die erste passende gilt, Namen kommen deutsch und englisch vor. Von der Schwere hängt die Pause ab, die die App vorschlägt.

**Belastung:** immer über `T.tssVon`, nie `a.tss` direkt summieren. Kraft hat keine TSS, dort zählt Dauer mal Anstrengung (`rpe`) zum Quadrat. `T.loadAt(d)` gilt für alle Sportarten, `T.loadAt(d, 'ride')` nur fürs Rad (Saisonbild auf der Übersicht, Rückblick je Phase, FTP-Prognose). Die Form immer über `T.formPct` und `T.formZahl`: In den ersten sechs Wochen ist sie leer, weil die Fitness erst anläuft.

**Ampel und Laufziel:** `T.ampel` und `T.laufZiel` in `app/js/model.js`, ohne Oberfläche und mit Tests in `test/metrics.test.mjs`.

**FTP-Prognose:** Ein neuer Einfluss gehört in `F.last` und `F.anpassen` (`app/js/ftp.js`), aber erst, wenn `rueck()` damit frühere Tests besser trifft. Bei wenigen Tests bestimmen die Annahmen in `F.A` das Ergebnis, deshalb steht immer die Spanne dabei.

**Rennzeit:** `L.strecke` lernt den Luftwiderstand aus eigenen Fahrten draußen, `L.prognose` rechnet daraus Zeit und Spanne. Strecke und Zielzeit liest `L.lies` und `L.ziel` aus den Feldern des Rennens. Jede Annahme steht bei der Zeit unter „Details“ (`L.text`).

**Übung, die Strava nicht kennt:** Zeile in `UEBUNGEN` (`scripts/lib/stravakraft.mjs`) mit Muster, Kennung und genaueren Kennungen je Merkmal (Gerät, Griff, Haltung). Die erste passende Zeile gilt. Nennt der Name kein Gerät, gilt die Kennung ohne Gerät. Lieber keine Zuordnung als eine falsche: Dann fehlen die Sätze dort, und die App sagt es.

**Text für Strava:** Ein neuer Abschnitt gehört in `P.TEILE` und `P.abschnitte` (`app/js/strava.js`). Er nennt nur, was zur Einheit gehört, nie Notizen, Gewicht, Puls oder den Tages-Check: Den Text sehen andere.

**Neues Diagramm unter „Fortschritt“:** In `SEITE` (`app/js/progress.js`) zu einem Thema (`themen`), nicht nach oben (`haupt`): Dort stehen je Sportart höchstens fünf Bilder. Vorher prüfen, ob ein vorhandenes dasselbe sagt. Ein Thema ist `[Kürzel, Name, Befund, Inhalt]`: Der Befund steht schon zugeklappt da, und ohne Daten gibt es das Thema nicht. Welche vier Werte als Kachel erscheinen, legt `ZUERST` in `analyse.js` fest, die übrigen stehen in der Tabelle darunter.

**Neue Ansicht oder neuer Knopf:** `data-a="name"` ins HTML, Funktion nach `T.ACT.name`.

**Indoor und Outdoor:** Den Ort einer Radeinheit immer über `T.drin`, `T.ort` und `T.ortTag` holen. Watt draußen und am Trainer sind nicht dasselbe: FTP über `T.ftpAt(cfg, tag, indoor)`, Bestwerte durch `T.outF` teilen, Puls bei fester Leistung nur innerhalb eines Orts vergleichen.

**Auswahl von Sportarten:** immer `T.SPORT.filter(T.an)`, nie eine eigene Liste. Was in den Einstellungen ausgeblendet ist (`aus` in `config/main.json`), darf nirgends auftauchen.

**Neues Feld in den Daten:** auch in `test/beispiel.mjs` aufnehmen. `test/schadtext.test.mjs` prüft dann, dass es überall als Text erscheint.

## Statistik

- Vergleiche laufen über Permutationstests, kein Ergebnis ohne Anzahl der Messungen.
- Unter der Mindestzahl steht „zu wenig Daten“ statt einer Zahl mit falscher Sicherheit.
- Werden viele Paare geprüft, steht dabei, wie viele Zufallstreffer zu erwarten sind.
- Zusammenhänge heißen Zusammenhänge, nie Ursache.

## Oberfläche

- Deutsch, per Du, kurze Sätze, keine Fachwörter aus der Programmierung. Zahlen mit `T.nf` (Komma), Dauer mit `T.hm` und `T.hh`.
- Schrift ab 13 px, Bedienelemente ab 44 px Höhe, kein seitliches Scrollen ab 360 px Breite.
- Farben nur über die Variablen in `app.css`, sie gelten für hell und dunkel. Jede Sportart hat ihre feste Farbe. Nie Farbe allein: immer Symbol oder Text dazu.
- **Erst alle Sportarten, dann jede für sich.** „Fortschritt“ beginnt mit „Alle“ und zeigt dort, was für jede Sportart wichtig ist. Tieferes steht bei der Sportart. Der Bereich „Kraft“ ist nur zum Trainieren da, ohne Auswertung. Geplant wird unter „Plan“.
- **Jede Angabe hat genau einen Platz.** Vor etwas Neuem prüfen, wo es schon steht, und dorthin führen statt es zu wiederholen. Eingetragen wird, wo die Werte stehen: FTP-Tests und Gewicht unter „Fortschritt“, Rennen und Termine unter „Plan“. In den Einstellungen steht nur, was man selten braucht.
- **Die Übersicht zeigt, was heute zählt:** Countdown, vier Werte, heute, die Tage davor und danach, ein Saisonbild. Mehr nicht.
- **Wenig auf einmal:** Auf „Fortschritt“ steht oben, was sich verändert hat, darunter wenige Bilder. Alles Weitere liegt in Themen zum Aufklappen und wird erst dann gerechnet. Ein Zeitraum gilt für alles.
- **Bild vor Text.** Der Befund steht in der Überschrift, darunter höchstens eine Zeile mit der Zahl der Messungen, dann das Diagramm. Erklärung und Tabelle kommen zugeklappt unter „Details“ (`T.fig` mit `info` und `tab`).
- Was man nicht jeden Tag braucht, liegt zugeklappt in `<details>`: Schmerzen im Tages-Check, weitere Werte einer Einheit, Zonen, Regeln. In Formularen ist ein Teil offen, sobald dort etwas eingetragen ist.
- Diagramme haben eine Achse je Bild, einen Hinweis beim Antippen und eine Tabelle unter „Details“.
- Text aus Daten immer durch `T.esc`.
