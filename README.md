# Conocto

**Ein Leistungsverzeichnis auf einen Blick verstehen.** Conocto öffnet deine GAEB-Datei im
Browser, zeigt jede Position als Punkt in einem Graphen und hebt hervor, worauf es ankommt.

**[→ Conocto im Browser öffnen](https://doc.conocto.app/)** · kostenlose Beta

Kein Server · kein Upload · kein Konto

---

## Für wen

Für **Bauunternehmen**, die ein LV bekommen und schnell wissen wollen, was drinsteckt:
Umfang, Mengen, Risiken, offene Angaben. Meist kommt das LV **ohne Preise** (X83) — Conocto
ist genau dafür gebaut. Angebote mit Preisen (X84, X86) gehen auch.

## Was Conocto kann

- **Das ganze LV als Graph** — gegliedert nach Abschnitt oder Mengeneinheit, oder als
  Matrix aus beidem. Große LVs mit bis zu ~10.000 Positionen laufen flüssig.
- **Das Wichtige hervorgehoben** — Geld und Menge, Risiko, Normen, Fristen direkt im Text.
- **Prüfhinweise** — z. B. offene Bieterangaben, Bedarfs- und Alternativpositionen, fehlende
  Bewehrung. Jeder Hinweis nennt seine Fundstelle und Norm. Hinweis, kein Rechtsrat.
- **Filtern und suchen** — nach Abschnitt, Einheit, Menge, Prüfhinweis, Freitext.
- **Positionen vergleichen** — bis zu vier nebeneinander, ähnliche Positionen werden
  vorgeschlagen.
- **Mehrere LVs nebeneinander** — weitere GAEB-Dateien dazuladen, jede mit eigener Kennung
  (LV1, LV2 …) und als Filter.
- **Eigene Notizen** — Positionen markieren und kommentieren, als Datei sichern und in eine
  neue Fassung des LV übernehmen.
- **Teilen und weitergeben** — Link auf eine einzelne Position, Export als CSV oder
  Markdown, Druck.

Ohne eigene Datei ausprobieren: Beim Öffnen liegt ein **Demo-LV** mit Preisen bereit.

## Deine Daten bleiben bei dir

- Die Datei wird **nur in deinem Browser** gelesen. Sie wird nirgendwohin hochgeladen.
- Kein Konto, kein Login.
- Nur die zuletzt geöffnete Datei und deine Notizen bleiben in diesem Browser gespeichert —
  mit einem Klick beim Öffnen gelöscht.

## Beta und Feedback

Conocto ist in der **öffentlichen Beta**. Was sich geändert hat, steht im
[Changelog](CHANGELOG.md). Fehler oder Ideen gern als
[Issue](https://github.com/NicPalapte/conocto-doc/issues).

Conocto kalkuliert nicht und ersetzt keine AVA-Software. Es hilft beim Lesen.

## Für Entwickler

Aufbau, Befehle und Abläufe im Repo: [`docs/entwicklung.md`](docs/entwicklung.md) ·
Entscheidungen: im privaten Projekt-Repo, siehe [`docs/decisions/`](docs/decisions/README.md)

## Lizenz

**Alle Rechte vorbehalten.** Der Code ist öffentlich lesbar, darf aber ohne schriftliche
Erlaubnis nicht genutzt, kopiert oder verändert werden ([`LICENSE`](LICENSE)).
Fremd-Bausteine (React, Schriften u. a.) behalten ihre eigenen Lizenzen; die Liste liegt der
App als `lizenzen.txt` bei.
