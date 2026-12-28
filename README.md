# Trainingszentrale

Trainingsplan, Kalender, Verlauf und Auswertung für Rad, Laufen, Schwimmen und Kraft. Der Plan geht von selbst an Intervals.icu und von dort an MyWhoosh und Wahoo, fertige Einheiten kommen auf demselben Weg zurück. Gewicht und Körperfett kommen auf Wunsch von der Waage dazu.

Dieses Repository enthält nur das Programm. Die Trainingsdaten liegen in einem zweiten, privaten Repository. Hier gehören **keine persönlichen Daten und keine Schlüssel** hinein, denn GitHub Pages ist nur bei öffentlichen Repositories kostenlos.

## So hängt es zusammen

```
App im Browser  ⇄  training-daten (privat)  ⇄  GitHub Action „Abgleich“  ⇄  Intervals.icu  ⇄  MyWhoosh, Wahoo
(GitHub Pages)       eine JSON-Datei                jede Stunde, bei jeder            ↖  Waage über Health Connect
                     je Einheit, Tag, Test          Planänderung, beim Öffnen
                              ⇅                  ↘  GitHub Action „Strava“  →  Strava
                     Claude plant und wertet aus      nur, was du auswählst
```

- Die App hat keinen eigenen Server. Sie liest und schreibt die Dateien direkt über die GitHub-Schnittstelle. Änderungen kurz nacheinander fasst sie zu einem Commit zusammen, jeder frühere Stand lässt sich zurückholen.
- Ohne Netz zeigt sie den letzten Stand. Änderungen speichert sie zwischen und lädt sie später hoch.
- Claude arbeitet im Daten-Repository. Die Anleitung dafür steht dort in `CLAUDE.md` (Vorlage: `vorlage/CLAUDE.md`).

## Einrichten

1. **Zwei Repositories anlegen:** `training-app` (öffentlich) und `training-daten` (privat). Dieses Projekt kommt nach `training-app`, der Inhalt von `vorlage/` nach `training-daten`. In dessen `config/main.json` stehen Gewicht, Maximalpuls und FTP, die Startwerte dort ersetzen.
2. **App bereitstellen:** In `training-app` unter Settings → Pages bei „Source“ den Punkt „GitHub Actions“ wählen. Danach unter Actions → „App bereitstellen“ auf „Run workflow“ klicken. Die Adresse lautet `https://<name>.github.io/training-app/`.
3. **Intervals.icu verbinden:** Dort unter Settings → Developer Settings den API-Schlüssel kopieren. In `training-daten` unter Settings → Secrets and variables → Actions als neues Secret mit dem Namen `INTERVALS_KEY` eintragen.
4. **MyWhoosh und Wahoo verbinden:** In den Einstellungen von Intervals.icu müssen beide verbunden sein, mit Hochladen der geplanten und Herunterladen der fertigen Einheiten.
5. **App öffnen:** Sie führt durch das Anlegen des Zugangsschlüssels. Der gilt nur für `training-daten`, bleibt im Browser und läuft nach einem Jahr ab. Am iPhone die App zuerst auf den Home-Bildschirm legen und dort verbinden.
6. **Strava, wenn du willst:** Die App führt unter „Einstellungen“ Schritt für Schritt durch die Verbindung. Mehr dazu unter [Auf Strava posten](#auf-strava-posten).
7. **Waage, wenn du willst:** Schreibt die App deiner Waage am Android-Handy nach Health Connect, zum Beispiel Renpho Health, kommen Gewicht und Körperfett ohne Eintippen an. Die Schritte stehen in der App unter „Einstellungen“ bei Intervals.icu.

## Was wo steht

- **Übersicht:** Noch wie viele Tage, vier Werte, heute mit dem Tages-Check, die Tage davor und danach und die Saison als Bild, wahlweise mit Fitness oder FTP.
- **Kalender:** Monat, Woche, Tag und jede Einheit für sich. Einheiten verschiebst, planst und trägst du hier ein. An jeder fertigen Einheit steht der Knopf für Strava.
- **Plan:** Phasen und Wochen, Rennen und Termine, Kraftplan, Zonen und wie du mit Claude planst. Bei Radrennen mit Strecke steht, welche Zeit zu erwarten ist, und für jede andere Strecke lässt sie sich ausrechnen.
- **Kraft:** Trainieren, sonst nichts.
- **Fortschritt:** Was sich verändert hat, erst für alle Sportarten, dann für jede einzeln. Oben stehen wenige Bilder, der Rest liegt darunter zum Aufklappen. Beim Rad stehen dort auch, wie lange du deine FTP hältst, und eine geschätzte VO2max. FTP-Tests trägst du bei „Rad“ ein, dein Gewicht bei „Alle“. Dort steht auch das Körperfett, wenn es von der Waage kommt.
- **Einstellungen** (Regler oben rechts): Sportarten ausblenden, Pulsgrenzen, Verbindung zu Intervals.icu und Strava, Sicherung.

## Krafttraining

Krafttraining planst, machst und siehst du ganz in der App, ohne Umweg über Intervals.icu.

- **Pläne:** Unter „Plan“ liegen beliebig viele Trainingspläne, einer ist aktiv. Den ersten legst du aus deinen letzten Trainings oder aus einer Vorlage an. Auch Claude kann im Daten-Repository Pläne schreiben und ändern.
- **Training:** Das nächste steht oben, du startest oder überspringst es. Gewicht und Wiederholungen sind für jeden Satz vorausgefüllt: erst mehr Wiederholungen, dann mehr Gewicht. Nach jedem Haken läuft die Pause, die für diese Übung eingestellt ist.
- **Entlastung:** „Leicht starten“ nimmt je Übung einen Satz und gut 10 % Gewicht weniger. Danach geht es vom letzten normalen Training aus weiter.
- **Anstrengung:** Am Ende tippst du an, wie anstrengend es war. Daraus und aus der Dauer schätzt die App die Belastung, damit Kraft in Fitness, Ermüdung und Form mitzählt. Das Saisonbild auf der Übersicht und die FTP-Prognose rechnen nur mit dem Rad.
- **Schlechter Empfang:** Ein laufendes Training liegt auf dem Gerät, braucht kein Netz und übersteht einen Neustart der App.
- **Bildschirm und Ton:** Während eines Trainings bleibt der Bildschirm an, am iPhone als App auf dem Home-Bildschirm ab iOS 18.4 und nicht im Stromsparmodus. Der Ton am Ende der Pause kommt nur, solange die App offen und das iPhone nicht stumm geschaltet ist.
- **Rückblick:** Unter „Fortschritt“, Kraft siehst du, was sich gegenüber den Wochen davor geändert hat, Gewichte je Übung und Sätze pro Woche. Alle Übungen mit Entwicklung und Bestwert stehen darunter zum Aufklappen.

## Auf Strava posten

Von selbst geht nichts an Strava. An jeder fertigen Einheit steht „Auf Strava posten“: Die App schlägt Titel und Text vor, du änderst sie, wenn du magst, und schickst genau diese Einheit ab.

- **Text:** Er nennt die Blöcke mit Watt und Prozent der FTP, NP, IF, TSS und kJ, Bestwerte, Zonen, Fitness und Form. Beim Krafttraining stehen darin alle Übungen mit ihren Sätzen, der Umfang und neue Bestwerte. Was du abwählst, schlägt die App künftig nicht mehr vor. Notizen, Gewicht, Puls und der Tages-Check kommen nie hinein.
- **Krafttraining:** Zusätzlich zum Text bekommt Strava jeden Satz mit Übung, Wiederholungen und Gewicht. Kennt Strava eine Übung nicht, fehlen ihre Sätze dort, und an der Einheit steht welche.
- **Später ändern:** Titel und Text änderst du in der App. Die Sätze eines Krafttrainings bleiben in Strava, wie sie beim Posten waren. Löschen und mehr Leuten zeigen geht nur in Strava, das lässt Strava keine App tun.
- **Ohne Verbindung:** Der Text lässt sich kopieren und in Strava einfügen.

Voraussetzungen für die Verbindung:

- ein Abo bei Strava, sonst gibt Strava keinen Zugang
- das automatische Hochladen zu Strava ist in der Wahoo-App und in MyWhoosh aus, sonst steht jede Einheit schon dort
- in Strava steht bei „Wer kann Aktivitäten sehen“ nicht „Nur du“, denn so erscheinen sie, wenn du postest
- der Workflow `strava.yml` aus `vorlage/.github/workflows/` liegt in `training-daten`, und dort gibt es zwei Secrets: `STRAVA_SECRET` und `SECRETS_KEY`. Woher sie kommen, steht in der App

## Kosten

Nichts, nur die Verbindung zu Strava setzt dort ein Abo voraus. GitHub Pages ist für öffentliche Repositories frei. Der Abgleich läuft im privaten Repository und braucht etwa 550 der 2.000 freien Minuten im Monat, dazu kommt je Öffnen der App höchstens alle 20 Minuten eine und je Posten auf Strava eine. Ist das Kontingent aufgebraucht, hält GitHub die Automatik bis zum Monatswechsel an.

## Daten

Fertige Einheiten holt die App über Intervals.icu, nicht über Strava. An Strava schickt sie nur, von dort holt sie nichts. Strava erlaubt Programmen nur eine kurze Zwischenspeicherung und keine Nutzung der Daten mit KI. Was nur über Strava zu Intervals.icu kommt, gibt Intervals.icu deshalb nicht weiter. Die App zeigt solche Tage an, die Einheit lässt sich von Hand eintragen.

- **Doch noch aufgezeichnet:** Kommt zu einer von Hand eingetragenen Fahrt später die Aufzeichnung an, ersetzt sie den Eintrag. Titel und Notiz bleiben erhalten. Krafttraining bleibt, wie du es gemacht oder eingetragen hast, auch wenn nebenbei eine Uhr lief.
- **Löschen:** Lösche Einheiten immer in Intervals.icu, sonst holt der Abgleich sie wieder. Ist eine noch keine fünf Tage alt, verschwindet sie danach in ein bis zwei Stunden auch hier. Hast du ihren Puls geprüft, bleibt sie, bis du sie auch in der App löschst. Ältere löscht Claude auf Zuruf im Daten-Repository.
- **Gewicht und Körperfett:** Sie kommen von der Waage über Health Connect und die Android-App von Intervals.icu, je Tag ein Wert. Die liest Health Connect nur, wenn du sie öffnest. Es zählen nur Tage mit beiden Werten, denn Gewicht allein stammt in Intervals.icu oft aus einem Profil, zum Beispiel bei Strava. Trägst du ein Gewicht selbst ein, geht das vor. Änderst du einen Wert in Intervals.icu, zieht der Abgleich nach, bis zu 90 Tage zurück.
- **Sicherung:** Jeder frühere Stand steht im Verlauf auf GitHub. Zusätzlich lädst du unter „Einstellungen“ alles als eine Datei herunter. „Sicherung einspielen“ ergänzt nur, was fehlt, und überschreibt nichts. In einem leeren Daten-Repository bietet die App das gleich auf der Startseite an.

## Entwickeln

Node.js ab Version 22, sonst nichts. Kein Bauschritt, keine Abhängigkeiten.

```
npm start         App unter http://localhost:4173, mit ../training-daten oder Beispieldaten
npm test          Tests für Kennzahlen, Speicher, Abgleich, Strava, Prüfung und Oberfläche
npm run format    Code einheitlich formatieren (Prettier)
npm run pruefen   Pläne in ../training-daten prüfen und mit main vergleichen
npm run befunde   Auswertungen aus ../training-daten als Text
npm run abgleich  Abgleich von Hand (braucht INTERVALS_KEY in der Umgebung)
```

Ein Push auf `main` testet die App und stellt sie bereit. Wie der Code aufgebaut ist, steht in `CLAUDE.md`.

## Mit Claude Code

**Am PC:** [Claude für Windows](https://claude.ai/claude-code/desktop-download?platform=win), [Git](https://git-scm.com/downloads/win) und [Node.js](https://nodejs.org) installieren. Beide Repositories nebeneinander in einen Ordner klonen, zum Beispiel `C:\Projekte`, aber nicht in OneDrive. Im Code-Tab „Local“ und den Ordner `training-app` wählen. Die Vorschau startet über `.claude/launch.json` und zeigt die echten Daten aus `../training-daten`. Vor dem Anfangen `git pull`, am Ende `git push`.

**Unterwegs und auf weiteren Geräten:** [claude.ai/code](https://claude.ai/code) oder der Code-Tab der Claude-App mit „Cloud“, dann das Repository wählen. Dafür muss die [Claude GitHub App](https://github.com/apps/claude/installations/new) Zugriff auf beide Repositories haben.

- In `training-app` lädt eine Cloud-Sitzung einen eigenen Zweig hoch. Pull Request ansehen, Tests abwarten, zusammenführen, danach geht die neue Fassung online.
- In `training-daten` prüft der Workflow „Übernehmen“ den Zweig und führt ihn selbst zusammen. Fehlen darin mehr als drei Einheiten oder Tages-Checks oder ist geprüfter Puls verändert, bleibt `main`, wie es ist. War das Absicht, führst du den Zweig auf GitHub mit einem Pull Request selbst zusammen.

Schrift: Overpass, SIL Open Font License (`app/fonts/OFL.txt`).
