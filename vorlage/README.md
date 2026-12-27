# Trainingsdaten

Privates Daten-Repository zur [Trainings-App](../../../training-app). Hier liegen Pläne, Einheiten, Tages-Checks und Tests als JSON-Dateien. **Nicht öffentlich machen, es enthält Gesundheitsangaben.**

- Die App liest und schreibt diese Dateien. Änderungen kurz nacheinander stehen in einem Commit, jeder frühere Stand lässt sich zurückholen.
- Der Workflow „Abgleich“ schickt den Plan an Intervals.icu (von dort weiter an MyWhoosh und Wahoo) und holt fertige Einheiten. Er braucht das Secret `INTERVALS_KEY`.
- Der Workflow „Strava“ postet, was in der App ausgewählt wurde, und sonst nichts. Er läuft erst, wenn die App mit Strava verbunden ist. Wie das geht, steht in der App unter „Einstellungen“.
- Zum Planen mit Claude: dieses Repository in Claude Code öffnen und sagen, was du willst, zum Beispiel „Plane die nächste Woche“. Wie Claude dabei vorgeht, steht in `CLAUDE.md`.
