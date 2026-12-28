# Entwicklung und Tests

[Startseite](../README.md) · [Versionshinweise](../CHANGELOG.md)

## Aufbau

- `Wetterkiek/install.py` enthält Versionsnummer, Dateiliste und die Vorgaben für `WetterkiekReport`.
- `Wetterkiek/bin/user/wetterkiek.py` erstellt die statische Ausgabe und nutzt den WeeWX-Cheetah-Generator für Klimaberichte. `wetterkiek_data.py` übernimmt Einheiten, Archivtage und Statistik, `wetterkiek_weather.py` Almanach, lokale Motive und den optionalen Modellabruf.
- `Wetterkiek/skins/Wetterkiek/` enthält Vorlagen, Sprachen und Browsercode. `app.js` steuert die Ansichten, `data.js` die Statistik, `charts.js` die Diagramme, `live.js` die Aktualisierung und `links.js` die teilbare Auswahl. Der Generator fasst die Skripte in einer Datei zusammen.
- Für das [iPad-Dashboard](ipad.md) erzeugt `wetterkiek_ipad.py` eigene Blöcke. Nach Änderungen in `ipad/data.js`, `ipad/chart.js` oder `ipad/app.js` vor dem Paketbau mit `npm run build:ipad --prefix tools` die mitgelieferte `ipad/bundle.js` neu erstellen. Das vorhandene esbuild wird nur auf dem Entwicklungsrechner benötigt.

Die aktuelle Übersicht erscheint unabhängig von der Grafikbibliothek. Diagramme und Kalender verwenden ein lokal mitgeliefertes D3-Modul. Nur bei Änderungen an der Funktionsauswahl in `tools/d3.js` oder den Abhängigkeiten muss es neu gebaut werden:

```sh
npm ci --prefix tools
npm run build --prefix tools
```

Das erzeugte `vendor/d3.min.js` gehört ins Repository. Für den Stationsbetrieb und den Paketbau genügt Python. Der Webserver muss `.js` mit einem JavaScript-Medientyp ausliefern.

### Datenfluss

Der Generator schreibt zuerst Ressourcen und Messdaten, dann die HTML-Datei über einen atomaren Dateiaustausch. HTML enthält den letzten Messwert und den laufenden Tagesstand. `live/` enthält Stundenabschnitte mit stabilen Dateinamen. Wetter und Diagnose sind getrennt. Der Zeitstempel im Abruf dient zur Prüfung unvollständiger Uploads. Neuere Intervallwerte werden für eine ältere HTML-Version ausgeblendet.

Bei Tagesabschluss wandern die Einzelmessungen in eine Tagesdatei. Pro Jahr enthält eine weitere Datei die Tageskennzahlen. Die Inhalte unter `data/` haben einen Hash im Pfad. Ein Index verknüpft Jahre, belegte Monate und Klimaberichte. Der offene Tag wird beim Laden aus dem HTML ergänzt. Neue Archivminuten erzeugen daher keine fortlaufenden Kopien der gesamten Tages- und Jahresdateien.

`wetterkiek-work/` liegt außerhalb der Website. Es enthält pro Bericht den letzten erfolgreichen Stand, die Liste abgelöster Dateien sowie bei Bedarf den Modellcache. Die Bereinigung läuft höchstens einmal täglich. Abgelöste Hash-Dateien bleiben ab Erkennung mindestens sieben Tage erhalten. Alte Stundenabschnitte werden nach einer Schonfrist entfernt. Der Generator überspringt Dateien mit identischem Inhalt.

## Reproduzierbare Teststation

Die folgenden Befehle sind für eine frische Arbeitskopie unter Linux oder macOS gedacht. Verwende ausschließlich das lokale Testverzeichnis `.station/`. Getestet mit Python 3.14 und WeeWX 5.6.0.

```sh
python3.14 -m venv .venv
source .venv/bin/activate
python -m pip install weewx==5.6.0 pytest
export TZ=Europe/Berlin
weectl station create "$PWD/.station" --location=Musterort \
  --latitude=53.28 --longitude=9.16 --altitude=20,meter --units=metricwx --no-prompt
CFG="$PWD/.station/weewx.conf"
python tests/station.py
weectl extension install Wetterkiek --config="$CFG" --yes
python tests/setup.py
weectl report run WetterkiekReport WetterkiekEN WetterkiekUS StandardReport --config="$CFG"
```

`tests/station.py` erzeugt synthetische Messungen von Januar 2024 bis Juni 2026 mit Schaltjahr, Zeitumstellungen, fehlendem März 2025, einer echten Null beim Funkempfang und getrennten Sensorausfällen. `tests/setup.py` konfiguriert drei Varianten für Deutsch, Englisch und US-Einheiten. Der Standardbericht dient als NOAA-Referenz.

Nach Änderungen an Skin oder Generator den Installations- und Berichtsaufruf wiederholen. Die Station verwendet Kopien der Quelldateien.

## App-Symbole

Die Vorlage liegt in `Wetterkiek/skins/Wetterkiek/icons/favicon.svg`. Nur bei Änderungen am Motiv mit CairoSVG und Pillow `python tools/icons.py` ausführen und die erzeugten Dateien mit einchecken. Die maskierbare Variante hat einen zusätzlichen weißen Rand. Für Paketbau und Berichtsgenerator ist kein SVG-Konverter nötig.

## Prüfungen und Paketbau

```sh
python package.py
WETTERKIEK_PACKAGE=Wetterkiek-1.7.0.zip python -m pytest -q tests
python tests/verify.py
node tests/statistics.cjs
```

`package.py` liest die Installationsliste und erzeugt ZIP und Prüfsummendatei. Die Python-Tests installieren das angegebene Paket in einer weiteren temporären Station. Sie prüfen unter anderem leeres Archiv, Folgeintervalle, Jahreswechsel, Korrekturen und Deinstallation. Der Minutentest vergleicht Pfade und Änderungszeiten direkt im Ausgabeordner. `verify.py` gleicht 32 NOAA-Perioden in drei Varianten ab. `statistics.cjs` prüft die Berechnungen gegen echte Intervallzeilen der Teststation.

`python tests/ipad-measure.py` erzeugt ein temporäres Minutenarchiv und prüft Datenvolumen, Stundenwechsel und Wiederanlauf des iPad-Dashboards mit Node.js. Die [Browserprüfung für das Dashboard](ipad.md#prüfweg) benötigt eine eigene Minuten-Testausgabe.

### Browserprüfung

Für diese Prüfung werden ein aktuelles Node.js, Chromium und WebKit benötigt. In einem ersten Terminal im Projektordner:

```sh
python tests/server.py
```

In einem zweiten Terminal im selben Verzeichnis:

```sh
npm install --prefix .tools playwright
.tools/node_modules/.bin/playwright install chromium webkit --only-shell
NODE_PATH=.tools/node_modules node tests/browser.cjs
NODE_PATH=.tools/node_modules node tests/mobile.cjs
```

Mit `VISUAL=.tools/bilder` vor dem Node-Aufruf werden zusätzlich Screenshots gespeichert. Der Browserlauf prüft unter anderem die Breiten 320 bis 1360 Pixel, Hell- und Dunkelmodus, Berührung und Tastatur, Links, Diagnose, Stichtag, TXT-Download und eine zeitweise unvollständige Übertragung.

`mobile.cjs` prüft die Scrollposition bei neuen Messungen im iPhone-Profil mit WebKit und Chromium, auch mit markierten Messpunkten, geöffnetem Almanach und im Verlauf für „Heute“ und „24 Std.“.

## Veröffentlichung

Version in `install.py` und Paketnamen in der Dokumentation gemeinsam aktualisieren. Änderungen im [Changelog](../CHANGELOG.md) beschreiben. Erst nach Prüfung des gebauten ZIP das passende Git-Tag setzen und ZIP sowie `.zip.sha256` als Release-Dateien hochladen. Stationsdaten, generierte Berichte und private Konfigurationen gehören nicht ins Repository.
