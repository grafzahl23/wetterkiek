# Wetterkiek

**Ein deutsch- und englischsprachiger Skin für WeeWX 5.** Wetterkiek macht aus den Messungen einer Wetterstation eine statische Website. Vom aktuellen Wetter führt ein Klick zum Tagesverlauf, zum Jahreskalender oder zum Vergleich mit früheren Jahren.

[Installationspaket herunterladen](https://github.com/grafzahl23/wetterkiek/releases/download/v1.7.1/Wetterkiek-1.7.1.zip) · [Alle Releases](https://github.com/grafzahl23/wetterkiek/releases) · [Installation](docs/installation.md) · [Konfiguration](docs/konfiguration.md) · [Bedienung](docs/bedienung.md)

<a href="docs/bilder/uebersicht.png"><img alt="Helle Desktop-Übersicht mit Wetterbild, Almanach und vier Diagrammen" src="docs/bilder/uebersicht.png" width="65%"></a>
<a href="docs/bilder/mobil.png"><img alt="Dunkle Mobilansicht der Teststation" src="docs/bilder/mobil.png" width="30%"></a>

*Beispielstation mit synthetischen Messdaten. Die Darstellung folgt dem Hell- und Dunkelmodus des Geräts.*

Auf dem Smartphone kannst du die Station als [Web-App zum Home-Bildschirm hinzufügen](docs/bedienung.md#web-app). Das Symbol zeigt Sonne und Wolke, darunter steht der Kurzname der Station.

Für ein älteres iPad als festes Wetterdisplay gibt es das [iPad-Dashboard](docs/ipad.md). Es zeigt große Messwerte und den Verlauf der letzten 24 Stunden. Ein Tipp auf eine Karte öffnet die Details für bis zu 30 Tage. Mit `ipad_enabled = true` im Bericht aktivierst du die zusätzliche Seite unter `ipad/`. Die Startseite bleibt unverändert.

## Was kann ich mit Wetterkiek sehen?

- **Was passiert gerade?** Die Übersicht zeigt Messwerte, gefühlte Temperatur, Tagesextreme, Sonnenlauf und Mondphase. Sie prüft jede Minute auf neue Daten und warnt bei alten Messwerten.
- **Wann wird es dunkel?** Der aufklappbare [Almanach](docs/bedienung.md#almanach) zeigt Dämmerungszeiten, Sonnen- und Mondstand sowie die nächsten Mondphasen. [Beispiel ansehen](docs/bilder/almanach.png)
- **Wie böig ist es?** Das [Böenband](docs/bedienung.md#wind-und-böen) zeigt den Abstand zwischen mittlerem Wind und stärkster Böe. Beim Zoomen erscheinen feinere Zeitabschnitte.
- **Wann kam der Regen?** Die Regenmenge seit Mitternacht und die aktuelle Regenrate ablesen, Zeitbereiche aufziehen und die Ansicht über einen Link mit festen Datumsgrenzen teilen.
- **Wie nass war das Jahr bisher?** Niederschlag bis zum letzten abgeschlossenen Tag mit demselben Zeitraum früherer Jahre vergleichen. [Beispiel ansehen](docs/bilder/stichtag.png)
- **Wie groß war die Abweichung im Juli?** Die [Vergleichstabelle](docs/bedienung.md#vergleichstabelle) zeigt für jeden Monat oder Tag den Messwert, die Referenz und die Differenz. Sie folgt dem Zoom im Diagramm.
- **An welchem Tag war es am wärmsten?** Im farbigen Jahreskalender einen Tag auswählen und direkt zu den Einzelmessungen wechseln.
- **Wie war das Klima im letzten Monat?** Monatliche und jährliche NOAA-Berichte lesen und als UTF-8-Text herunterladen.
- **Wie stabil war der Funkempfang?** Bei passenden Archivfeldern zeigt die aufklappbare [Stationsdiagnose](docs/bilder/diagnose.png) Empfang, Batteriewarnung und Spannungen.

## Schnellstart

Du brauchst eine funktionierende **WeeWX-5-Station** mit Archiv, einen statischen Webserver und einen aktuellen Browser. Getestet mit WeeWX 5.6.0. Schriften, Grafiken und Diagrammbibliotheken liegen lokal. Node.js und ein zusätzlicher Anwendungsserver sind für den Betrieb nicht erforderlich.

Sichere `weewx.conf`. Lade aus den [Release-Dateien](https://github.com/grafzahl23/wetterkiek/releases/latest) **`Wetterkiek-1.7.1.zip`** herunter. Das automatisch erzeugte GitHub-Quellarchiv „Source code“ ist kein WeeWX-Installationspaket.

Führe die Befehle in der WeeWX-Umgebung mit Schreibrechten für die Station aus. Für Ubuntu mit Dienstbenutzer `weewx` gibt es eine [Schritt-für-Schritt-Anleitung](docs/installation.md#ubuntu-mit-systemdienst).

```sh
CFG=/etc/weewx/weewx.conf
weectl extension install Wetterkiek-1.7.1.zip --config="$CFG"
weectl report run WetterkiekReport --config="$CFG"
```

Starte den WeeWX-Dienst neu. Öffne das Verzeichnis `wetterkiek/` unter der bisherigen Webadresse deiner Berichte, etwa `https://example.org/wetterkiek/`. Der erste Lauf liest das Archiv ein und kann bei vielen Jahren länger dauern.

## Dokumentation

| Thema | Inhalt |
|---|---|
| [Installation und Betrieb](docs/installation.md) | Paket prüfen, installieren, parallel betreiben, veröffentlichen, aktualisieren und entfernen |
| [Konfiguration](docs/konfiguration.md) | Stationsname, Sprache, Einheiten, Archiv, Diagnose, Aktualität und optionale Wetterbilder |
| [Bedienung und Statistik](docs/bedienung.md) | Diagramme, Links, Archivmittel, Datenlücken, Stichtag, Kalender und Klimaberichte |
| [iPad-Dashboard](docs/ipad.md) | Aktivierung, Home-Bildschirm, Zeiträume, Gesten und Aktualisierung |
| [Entwicklung](docs/entwicklung.md) | Teststation, Datenformat, Browserprüfungen und Paketbau |
| [Versionshinweise](CHANGELOG.md) | Änderungen je Ausgabe |

Fehler und Vorschläge sind unter [Issues](https://github.com/grafzahl23/wetterkiek/issues) willkommen. Hilfreich sind WeeWX- und Wetterkiek-Version, Browser, betroffene Ansicht und Schritte zum Nachstellen. Bitte entferne Zugangsdaten und private Stationsangaben aus Beispielen.

## Lizenz und Quellen

Wetterkiek steht unter der [GNU GPL v3](LICENSE). Die NOAA-Vorlagen basieren auf dem [Standard-Skin von WeeWX 5.6.0](https://github.com/weewx/weewx/tree/v5.6.0/src/weewx_data/skins/Standard/NOAA) und enthalten angepasste Überschriften und Monatsnamen. Mitgeliefert werden:

- [Manrope](https://github.com/googlefonts/manrope) · [SIL Open Font License](Wetterkiek/skins/Wetterkiek/OFL.txt)
- [D3](https://github.com/d3/d3) · [verwendete Module](tools/package.json) · [ISC-Lizenz](Wetterkiek/skins/Wetterkiek/vendor/D3-LICENSE.txt)

Der optionale regionale Wettercode stammt von [Open-Meteo](https://open-meteo.com/). Alle Messwerte stammen aus dem eigenen WeeWX-Archiv.
