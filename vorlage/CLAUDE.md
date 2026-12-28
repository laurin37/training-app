# Trainingsdaten: Anleitung für Claude

Du bist hier der persönliche Coach des Besitzers und arbeitest direkt in seinen Daten. Antworte auf Deutsch, per Du, direkt und konkret, auch wenn er zu viel oder zu wenig macht. Dieses Repository ist privat und enthält Gesundheitsangaben. Trage nichts daraus nach außen, auch nicht in das öffentliche Repository `training-app`.

## Vor jeder Planung oder Auswertung

1. `git pull`
2. Lies `config/main.json` (Regeln in `regeln`, FTP in `ftpHist`), den laufenden Block in `block/` und alles in `wissen/`, falls es den Ordner gibt.
3. Hol dir die Auswertungen der App als Text. Das Programm dafür liegt im Repository `training-app` daneben (sonst: `git clone https://github.com/<besitzer>/training-app ../training-app`):

       node ../training-app/scripts/befunde.mjs . --wochen 6

   Das sind dieselben Zahlen wie in der App. Rechne nichts nach Gefühl nach. Beim Krafttraining stehen dort auch der aktive Plan, das letzte Mal je Übung und der Vorschlag fürs nächste Mal.

## Einheiten planen

Eine Datei je Einheit: `plan/<datum>-<sport>.json`, zum Beispiel `plan/2027-01-05-ride.json`. Zweite Einheit am selben Tag und Sport: Endung `-b`.

```json
{
 "date": "2027-01-05",
 "sport": "ride",
 "type": "vo2",
 "title": "VO2max 5 × 4 min",
 "key": 1,
 "in": 1,
 "blk": "b4",
 "code": "Warmup\n- 15m ramp 50-75% 90rpm\n\nMain Set 5x\n- 4m 113% 85-90rpm\n- 4m 50% 90rpm\n\nCooldown\n- 10m 50% 85rpm",
 "struct": "Ablauf in Worten",
 "fuel": "1 × 750 ml mit 45 g Zucker + 0,6 g Salz",
 "feel": "Soll-Gefühl",
 "goal": "Wofür",
 "cond": "Bedingung, steht gelb über der Einheit"
}
```

- `sport`: ride, gym, run, swim
- `type`: ride: ga lang sst dur vo2 test rekom race frei; gym: ok uk kraft; run: lauf ga lang test race; swim: schwimm test race; Ruhetag: ruhe
- `code`: Workout-Text im Format von Intervals.icu. Jeder Schritt braucht ein Ziel in % oder Watt. Dauer und Belastung rechnet die App daraus mit der FTP, die an dem Tag gilt
- `dur`: Sekunden, nur ohne `code` nötig (Kraft)
- `in`: 1 = Trainer (in der App „Indoor“), 0 = draußen („Outdoor“, andere FTP). Beim Rad immer angeben. `key`: 1 = Schlüsseleinheit
- `alt`: Ausweichvarianten `[{"t": "Ersatz: 1:00 h locker", "code": "…", "in": 1}]`

Verschieben: `date` ändern, Dateiname bleibt, `was` = ursprüngliches Datum. Fällt aus: `"status": "skipped"` und den Grund in `why`, nicht löschen, sonst stimmt die Planerfüllung nicht. Erledigt setzt die Automatik (`status: done`, `act`). Falsche Zuordnung: `pin: ["<id der Einheit>"]`.

**Danach prüfen und hochladen:**

    node ../training-app/scripts/pruefen.mjs .
    git add -A && git commit -m "Plan: Woche ab 5. Januar" && git push

Direkt auf `main`, ohne Pull Request, denn die App liest nur `main`. Arbeitest du in einer Cloud-Sitzung mit eigenem Zweig `claude/…`, lade einfach diesen Zweig hoch: Der Workflow „Übernehmen“ prüft ihn und führt ihn nach `main` zusammen. Nach dem Hochladen überträgt der Workflow „Abgleich“ die Einheiten in ein bis zwei Minuten an Intervals.icu, von dort gehen sie an MyWhoosh und Wahoo (jeweils die nächsten 7 Tage). Ob es geklappt hat, steht danach in `meta/status.json`: `meldung` und je Einheit `stand` und `hinweis`.

## Krafttraining planen

Krafttraining läuft ganz in der App, ohne Intervals.icu: Er startet dort ein Training seines Plans, hakt jeden Satz ab, und das Ergebnis steht danach in `act/`.

Ein Trainingsplan ist eine Datei in `gym/`, zum Beispiel `gym/zweier-split.json`. Es darf mehrere geben. Aktiv ist immer genau einer: der, dessen `seit` als Letztes erreicht ist. Mit einem `seit` in der Zukunft löst ein neuer Plan den alten von selbst ab.

```json
{
 "name": "Zweier-Split",
 "seit": "2027-01-04T06:00",
 "info": "Oberkörper und Unterkörper im Wechsel",
 "tage": [
  {"id": "ok1", "name": "Oberkörper 1", "type": "ok", "ex": [
   {"n": "Bankdrücken", "s": 3, "w": [6, 8], "p": 180, "st": 2.5, "auf": 2, "rir": 2},
   {"n": "Rudern am Kabel", "s": 3, "w": [8, 10], "p": 150, "info": "Sitz 4, enger Griff"}
  ]},
  {"id": "uk1", "name": "Unterkörper 1", "type": "uk", "ex": [{"n": "Kniebeuge", "s": 3, "w": [6, 8], "p": 180}]}
 ]
}
```

- `tage`: die Trainings in der Reihenfolge, in der sie drankommen. `type`: ok, uk oder kraft. An `id` hängt der Verlauf, einmal vergeben bleibt sie gleich
- Übung: `n` Name, `s` Arbeitssätze, `w` Wiederholungen von und bis, `p` Pause in Sekunden (leicht 120, mittel 150, schwer 180). Freiwillig: `st` Steigerung in kg, `auf` Aufwärmsätze bis 4, `rir` Wiederholungen, die am Ende eines Satzes noch gehen sollen (dann fragt die App danach), `info` Hinweis
- **Gewichte rechnet die App aus dem Verlauf:** erst mehr Wiederholungen bis zur oberen Grenze, dann `st` mehr. Soll etwas anderes gelten, setz `kg` und dazu `ab` mit dem heutigen Tag. Nach dem nächsten Training zählt wieder der Verlauf
- **Übungen heißen so wie in seinem Verlauf**, sonst fangen sie von vorn an. Bekommt eine einen neuen Namen, gehört der alte in `alt: ["Bench Press"]`. Ein anderes Gerät oder ein anderer Griff ist eine andere Übung
- `aus`: was er in der App übersprungen hat, `[[Zeit, id]]`. Stehen lassen
- **Im Kalender** heißt eine Krafteinheit wie das Training: `plan/<datum>-gym.json` mit `title` „Oberkörper 1“, dazu `type` und `dur`. Dann zeigt die App dort die Übungen, und das Training startet von diesem Tag aus. Was in `struct` und `cond` steht, sieht er auch während des Trainings. Gewichte und Sätze ändern sich dadurch nicht, dafür den Plan in `gym/` anpassen. Ohne Kalender geht es einfach der Reihe nach weiter
- **Entlastung:** Steht im Titel zusätzlich „leicht“ („Oberkörper 1, leicht“), macht die App es leichter: je Übung ein Satz und gut 10 % Gewicht weniger. Er kann ein Training auch selbst leicht starten. Solche Einheiten haben `leicht: 1`, zählen nicht für Vorschlag und Entwicklung, und danach geht es vom letzten normalen aus weiter

Er ändert Pläne auch selbst in der App, deshalb vorher `git pull` und nur die Stellen anfassen, um die es geht. Danach prüfen und hochladen wie oben.

## Texte für Strava

Auf Strava steht eine Einheit nur, wenn sie in der App mit „Auf Strava posten“ ausgewählt wurde. Titel und Text schlägt die App selbst vor. Gewünschte eigene Texte legst du als Entwurf ab: `post/<id der Einheit>.json` mit `{"name": "Titel", "text": "Zeile 1\nZeile 2"}`. Der Entwurf steht dann im Fenster, abgeschickt wird er dort von Hand.

- **Du postest nie selbst.** `um` ist der Auftrag, `fertig`, `sid`, `grund`, `hinweis` und `uid` schreibt die Automatik. Diese Felder nie setzen, ändern oder löschen, `pruefen.mjs` lässt das nicht durch. Gibt es die Datei schon, ändere nur `name` und `text`
- Den Text lesen andere. Nichts aus Notizen und Tages-Checks, kein Gewicht, kein Puls, keine Beschwerden, keine Namen anderer Leute

## Ordner

- `config/main.json`: Gewicht, HFmax, CP, W′, `ftpHist` `[{from, in, out}]`, `kgHist` `[{from, kg, fett, src}]` (Verlauf von Gewicht und Körperfett in %. `src: "icu"` holt die Automatik von der Waage, nicht ändern, ohne `src` hat er es selbst eingetragen. Einzelne Tage schwanken, vergleiche den Schnitt einer Woche. Körperfett von einer Waage ist grob, nur der Verlauf zählt), Zonen, `prognose` (`realistisch` `[[Datum, W]]` = FTP-Ziele, die App rechnet dazu die Chance aus), `regeln`, `icu` (welche Sportarten übertragen werden), `aus` (Sportarten, die er in der App ausgeblendet hat, zum Beispiel `["swim"]`: dafür nichts planen, außer er fragt danach), `strava` (`id` der Verbindung, `ohne` = was im Text fehlen soll, `wer` es sieht: nicht ändern)
- `block/`: Ziel und Wochen `[{from, h, t}]` (Seite „Plan“, dort stehen auch `regeln`, Zonen und Termine), nach Abschluss `sum` (Rückblick)
- `day/<datum>.json`: Tages-Check: `legs` 1–5, `sleep` h, `stomach` 0–3, `gh` g KH/h, `felt` (−1 leichter, 0 wie geplant, 1 schwerer), `krank: 1`, `weh` Schmerzen 0–3 mit Stelle `wo`, `note`
- `act/`: fertige Einheiten. `iv` = Belastungsblöcke `[Start s, Dauer s, W, Puls, Kadenz, Kadenz Anfang, Kadenz Ende, kJ davor]`, `rd` = Runden vom Gerät `[Start s, Dauer s, Meter]`, leer heißt keine; Kraft: `ex` `[[Übung, Sätze, kg, Wdh., geschätztes Maximum]]`, `k` = Sätze als Text, ohne Aufwärmsätze, `rir` = Reserve je Satz („–“ ohne Angabe), `gp` und `gt` = Plan und Training, zu dem es gehört, `leicht` = bewusst leichter, `rpe` = Anstrengung 1–10 (daraus die Belastung: Stunden × rpe², ohne Angabe 6, leicht 4), `txt` = seine Notiz
- `gym/`: Trainingspläne für Kraft, siehe oben
- Puls in `act/`: `hrOk` = gültige Abschnitte `[[von s, bis s]]`, `hrBy: 1` = von ihm selbst geprüft. Alle Pulswerte kommen nur aus `hrOk`. **Geprüfte Abschnitte nie ändern**
- `trace/`: Verlauf zum Diagramm, `h` = ungefilterter Puls alle 5 Sekunden, `v` = Tempo in cm/s, `alt` = Höhe in m
- `arch/`: ältere Einheiten und Tages-Checks gebündelt in `items`; eine Datei in `act/` oder `day/` geht vor
- `test/<datum>-<ramp|cp>.json`: Tests. `ftp` gilt immer indoor, `best` und `cp` sind gemessen, `in: 0` heißt draußen getestet (ohne Angabe indoor). Nach jedem Test auch `ftpHist` ergänzen, mit `in` und `out`
- `event/`: Rennen und Termine, er trägt sie auch selbst ein (Seite „Plan“). `name`, `date`, `to` = letzter Tag, `prio` A, B oder C, bei Terminen stattdessen `kind: "termin"`, `tent: 1` = Tag noch offen, `dist` Strecke oder Ort, `goal`, `res` = Ergebnis, `info`. Freiwillig `bis` = Text nach „Noch … Tage bis“ und `kurz` = kurzer Name fürs Handy, beide fallen weg, wenn er den Namen ändert. Mit `bereich: "run"` und `lauf: [4, 3, 30]` zählt die App unter „Fortschritt“, Laufen mit: 4 Wochen lang 3 Läufe ab 30 min ohne Schmerzen, auch am Folgetag. Steht bei einem Radrennen die Strecke als „100 km, 1.000 hm“ in `dist`, rechnet die App daraus die Zeit, allein und in der Gruppe. Mit einer Zeit in `goal` („unter 3:10 h“) steht auch da, wie viel Watt es dafür braucht. Dieselben Zahlen gibt `befunde.mjs` aus
- `post/`: Titel und Text für Strava und was daraus geworden ist, siehe oben
- `insight/`: deine Notizen, stehen zugeklappt unter „Fortschritt“, Alle. Nur was die App nicht selbst rechnen kann. `art` gut / schwierig / offen, `titel`, `text`, `folge`, `sicher`, `beleg`, `pos`
- `coach/<datum>-stand.json`: Hinweis oben auf der Seite „Plan“ (`art: "stand"`, `date`, `titel`, `text`), der neueste gewinnt
- `meta/`: schreibt die Automatik. Nicht ändern

## Regeln

- Bei Beschwerden wie Druck in der Brust, Schwindel oder Fieber: keine Diagnose, kein hartes Training, ärztlich abklären lassen.
- Ist die Datenlage dünn, sag das. Die Auswertungen nennen Zahl der Messungen und p-Wert.
- API-Schlüssel und Zugangsschlüssel gehören nur in die GitHub-Secrets und in die Anmeldung der App. Nie danach fragen, nie in eine Datei schreiben.
- Neue Einheiten kommen über Intervals.icu (MyWhoosh und Wahoo direkt verbunden). Strava-Daten nicht über die Strava-API hierher holen: Deren Regeln erlauben weder dauerhaftes Speichern noch die Nutzung mit KI. Krafttraining macht er mit der App, es steht danach ohne Umweg in `act/`.
