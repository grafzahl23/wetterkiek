# Installation und Betrieb

[Startseite](../README.md) · [Konfiguration](konfiguration.md) · [Bedienung](bedienung.md)

## Vor dem ersten Bericht

1. Prüfe, dass WeeWX 5 läuft und Archivdaten schreibt. `weectl --version` muss zu der Installation gehören, die auch den Dienst ausführt. Bei einer virtuellen Umgebung diese zuerst aktivieren.
2. Sichere `weewx.conf`. Verwende für `--config` immer den **absoluten** Pfad deiner Station.
3. Lade aus dem [Release](https://github.com/grafzahl23/wetterkiek/releases/tag/v1.7.2) `Wetterkiek-1.7.2.zip` und `Wetterkiek-1.7.2.zip.sha256` in denselben Ordner. Prüfe dort die Datei:

```sh
sha256sum -c Wetterkiek-1.7.2.zip.sha256
```

Unter macOS lautet der Befehl `shasum -a 256 -c Wetterkiek-1.7.2.zip.sha256`. Verwende das ZIP unverändert.

## Ubuntu mit Systemdienst

Beispiel für die Paketinstallation mit `/etc/weewx/weewx.conf`, `/usr/bin/weectl` und Benutzer und Gruppe `weewx`. Passe den Downloadpfad und bei Bedarf den Dienstnamen an.

```sh
ZIP="$HOME/Downloads/Wetterkiek-1.7.2.zip"
cd /etc/weewx
CFG=/etc/weewx/weewx.conf
BACKUP=$(sudo mktemp -d /var/backups/weewx-install.XXXXXXXX)
sudo chgrp weewx "$BACKUP"
sudo chmod 0750 "$BACKUP"
sudo cp -a "$CFG" "$BACKUP/weewx.conf"
sudo install -g weewx -m 0640 "$ZIP" "$BACKUP/Wetterkiek-1.7.2.zip"
sudo -u weewx /usr/bin/weectl extension install "$BACKUP/Wetterkiek-1.7.2.zip" --config="$CFG"
sudo -u weewx /usr/bin/weectl report run WetterkiekReport --config="$CFG"
sudo systemctl restart weewx
```

`cd /etc/weewx` ist wichtig: Der Dienstbenutzer braucht auch Zugriff auf das Arbeitsverzeichnis. Bei einer Installation im eigenen Benutzerkonto genügen die [Schnellstartbefehle](../README.md#schnellstart).

## Funktion prüfen

Der Installer ergänzt `[StdReport]` um `[[WetterkiekReport]]`. In der Regel wird an das globale `HTML_ROOT` der Ordner `wetterkiek` angehängt. Maßgeblich ist das **eingetragene `HTML_ROOT` im neuen Bericht**. Relative Pfade beginnen bei `WEEWX_ROOT`. Bei `HTML_ROOT = /var/www/html/weewx` im übergeordneten Abschnitt ist die neue Ausgabe z. B. `/var/www/html/weewx/wetterkiek/`.

1. Prüfe Datum und Größe der erzeugten `index.html`. Bei einem belegten Archiv müssen auch `data/` und `live/` existieren. Ein leeres Archiv ergibt zunächst eine Seite ohne Messdaten.
2. Öffne die Seite über HTTP(S). Für einen lokalen Test im Ausgabeordner genügt `python3 -m http.server 8765 --bind 127.0.0.1`. Öffne dann `http://127.0.0.1:8765/`. `file://` verhindert das Nachladen in vielen Browsern.
3. Prüfe die letzte Messung, einen früheren Kalendertag und einen TXT-Download unter „Klimaberichte“. Lass die Übersicht geöffnet. Nach dem nächsten veröffentlichten Archivintervall sollte spätestens beim nächsten Minutenabruf ein neuer Messzeitpunkt erscheinen.

**Parallelbetrieb:** Jeder Bericht braucht ein eigenes Ziel. Bestehende Berichte im übergeordneten Verzeichnis können weiterlaufen. Für die spätere Verwendung als Hauptseite zuerst konkurrierende Berichte auf ein eigenes Ziel umstellen oder deaktivieren. Dann das gesicherte Hauptverzeichnis als `HTML_ROOT` im Wetterkiek-Bericht setzen, Bericht neu erzeugen und Links prüfen. Ein geänderter Pfad erzeugt einen neuen privaten Berichtsstand.

## Auf einen Webserver übertragen

Übertrage nur das öffentliche Ausgabeverzeichnis, einschließlich Unterverzeichnissen. `weewx.conf`, Messdatenbank und `wetterkiek-work/` gehören nicht in den Webroot. Die veröffentlichten JSON-Dateien enthalten auch die historischen Einzelmessungen.

- `data/` enthält nach Inhalt benannte Dateien. Diese können lange im Browser zwischengespeichert werden.
- Für die [Web-App](bedienung.md#web-app) die Website über HTTPS bereitstellen. `manifest.webmanifest` mit dem Typ `application/manifest+json` ausliefern. Manifest, `favicon.svg`, `favicon.ico` und `apple-touch-icon.png` liegen neben `index.html` und sollten bei Änderungen neu abgerufen werden. Der öffentliche Verzeichnispfad bestimmt die App-Identität.
- `live/` enthält die letzten Stunden unter stabilen Namen. `index.html` und `live/` sollten bei jedem Abruf revalidiert werden, z. B. mit `Cache-Control: no-cache`.
- Bei aktiviertem [iPad-Dashboard](ipad.md) auch `ipad/` übertragen. `ipad/index.html` und die Dateien in `ipad/v1/` bei jedem Abruf revalidieren. Die Blöcke der laufenden Zeiträume können unter demselben Namen ergänzt werden. Möglichst zuerst die Blöcke und `live/`, dann `ipad/v1/status.json` und `ipad/index.html` übertragen.
- Lade nach Möglichkeit zuerst `data/` und `live/`, dann `index.html` hoch. Veraltete Dateien auch am Ziel entfernen, jedoch ausschließlich innerhalb des dafür vorgesehenen Verzeichnisses. Ein neuer HTML-Stand kann während eines Uploads bereits sichtbar sein, bevor der passende Stundenabschnitt angekommen ist. In diesem Fall „Erneut versuchen“ wählen.

## Updates und Wartung

**Update:** Konfiguration sichern, neues Release-ZIP prüfen, das ZIP mit `weectl extension install` über die bestehende Installation installieren, Bericht ausführen und WeeWX neu starten. Vorherige Deinstallation ist nicht nötig. Kontrolliere nach dem Update den Berichtsabschnitt und die Anzeige im Browser.

**Ältere Messungen korrigiert?** Der Generator liest bei Folgeläufen ab dem letzten bearbeiteten Archivtag. Nach Korrekturen früherer Tage zuerst die WeeWX-Tageszusammenfassungen für die betroffenen Daten erneuern (`weectl database rebuild-daily --help`). Dann bei pausiertem Bericht die zugehörige Datei `WEEWX_ROOT/wetterkiek-work/<Kennung>/state.json` umbenennen und den Bericht manuell starten. Bei mehreren Berichten die `index`-Adresse in der Datei mit der in `index.html` abgleichen. Prüfe anschließend den korrigierten Tag sowie Monats- und Jahresbericht. Änderungen an Einheiten, Sprache, Archivbindung oder NOAA-Vorlagen lösen selbst einen Neuaufbau aus.

**Deinstallation:** `weectl extension uninstall Wetterkiek --config="$CFG"` im selben Benutzerkontext wie die Installation ausführen, verbleibende eigene Berichtseinstellungen prüfen und den Dienst neu starten. Ausgabedaten und private Arbeitsdateien bei Bedarf separat sichern und entfernen. Die WeeWX-Messdatenbank bleibt erhalten.

## Fehlersuche

| Beobachtung | Prüfung |
|---|---|
| `Done.`, aber keine neue Seite | `HTML_ROOT`, Schreibrechte und WeeWX-Log kontrollieren, unter systemd z. B. `sudo journalctl -u weewx -n 100 --no-pager`. |
| `Permission denied` | Für Dienstbenutzer erreichbares Arbeitsverzeichnis, lesbares ZIP und Schreibrechte an Skin-, Benutzer-, Arbeits- und Ausgabeordner prüfen. |
| Messwerte sichtbar, Diagramme fehlen | In den Browser-Netzwerkanfragen nach fehlenden `.js`- oder `.json`-Dateien suchen. Übertragung und Caching prüfen. |
| Datenstand zu alt | Letzten Archivzeitpunkt, lokale `index.html` und öffentliche Seite nacheinander vergleichen. Auch Uhrzeit des Endgeräts prüfen. |
| Stationsdiagnose fehlt | Die letzten 24 Archivstunden müssen mindestens einen gültigen Diagnosewert enthalten. Siehe [Feldzuordnung](konfiguration.md#stationsdiagnose). |
