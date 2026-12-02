# DOC-0123 – Claude hält Sperrzeit und Bot-Regeln technisch ein

- **Status:** vorgeschlagen
- **Datum:** 2026-12-02
- **Betrifft:** `.claude/settings.json`, `.claude/hooks/` (`sperrzeit.sh`, `bot-dateien.sh`,
  `test_hooks.sh`), `.claude/skills/entscheidung-anlegen/`, `.mcp.json`, `.claude/CLAUDE.md`,
  `.gitignore`; gelöscht: `.claude/commands/`, `.claude/settings.local.json`
- **Baut auf:** 0113 (Nummern beim Merge), 0119 (CLAUDE.md schlank)
- **Gleich in:** CORE, BIM, DS (Hooks und Skill wortgleich, wie `entscheidungen.py`)

## Worum geht's

- Die Git-Sperrzeit (Mo–Fr 06:45–19:00) und die Bot-Dateien (Changelog, Übersicht der
  Entscheidungen, Version) standen nur als Text in den Regeln. Ein Agent konnte sie übersehen.
- In `.claude/commands/` lagen acht Befehle aus der Anfangszeit (Datenbank, Read-API,
  Zuständigkeit, LLM-Klassifizierer). Sie widersprechen „kein Backend“ und dem Scope.
- `.claude/settings.local.json` war eingecheckt. Sie ist eine persönliche Datei und erlaubte
  Befehle eines alten Stacks (alembic, pytest, Postgres).

## Entscheidung

- **Hook `sperrzeit.sh`** (vor jedem Bash-Befehl): blockt in der Sperrzeit Commit, Push, Merge,
  neue Branches, Tags und schreibende GitHub-Aufrufe, auch in zusammengesetzten Befehlen.
  Erlaubt bleiben Lesen und lokale Schritte ohne neuen Commit (`add`, `reset`, `restore`,
  `config`), weil sie keine Spur in der Historie hinterlassen. `gh pr`, `gh issue` und
  `gh release` sind ganz gesperrt, auch zum Lesen; PRs liest ein Agent tagsüber mit `gh api`.
  Keine Abschaltung; die Testuhr wirkt nur, wenn `test_hooks.sh` den Hook mit `--testuhr`
  aufruft.
- **Hook `bot-dateien.sh`** (vor Edit/Write): blockt `CHANGELOG.md`,
  `docs/decisions/README.md`, `frontend/package-lock.json` und Änderungen der Versionsnummer.
  Er nennt den erlaubten Weg. Doc-eigene Pfade stehen in `.claude/hooks/bot-dateien.repo`.
- **Skill `entscheidung-anlegen`:** legt `docs/decisions/neu-<titel>.md` richtig an.
- **context7** (`.mcp.json`): aktuelle Doku zu Bibliotheken. Sendet nur Bibliotheksnamen und
  Suchbegriffe, nie Inhalte aus LVs oder Projekttexten. Kein API-Schlüssel im Repo. Nur für
  die Entwicklung am Rechner; die Agenten in den Workflows dürfen context7 nicht nutzen
  (`--allowedTools` in `claude-review.yml`).
- Die acht alten Befehle und `settings.local.json` sind gelöscht; Git hält die Historie.
  `settings.local.json` steht in `.gitignore`.

## Verworfen

- **Sperrzeit nur als Text-Regel:** reicht nicht; ein einziger Push in der Arbeitszeit ist
  schon zu viel.
- **Umgehung per Umgebungsvariable:** würde die Sperre aushebeln.
- **Alte Befehle umschreiben statt löschen:** ihr Inhalt passt nicht mehr zum Produkt.

## Folgen

- Will ein Agent tagsüber committen, stoppt der Hook mit einem Hinweis auf die Nachtschicht.
- Schreibwege über Bash (z. B. `sed` auf `CHANGELOG.md`) fängt der Hook nicht ab; dort gilt
  weiter die Regel in `CLAUDE.md`. Die CI-Prüfung `entscheidungen.py pruefen` bleibt.
- Ausnahme: In GitHub Actions (z. B. Review-Agent) greift die Sperre nicht; Bot-Läufe sind
  nicht Arbeit des Owners. Der Hook erkennt das an mehreren Merkmalen des Runners, eine einzelne
  Variable reicht nicht.
- Grenze: Der Hook prüft nur den Befehl selbst. Werkzeuge und Skripte, die Git selbst aufrufen
  (`npm version`, `make`, `bash skript.sh`, `python3` mit `subprocess`), erkennt er nicht; dort
  gilt die Regel in `CLAUDE.md`.
- Nichts für den Owner zu tun. Wer context7 viel nutzt, kann sich einen eigenen Schlüssel holen
  und ihn lokal eintragen, nicht im Repo.
