# iPad-Dashboard

[Startseite](../README.md) · [Installation](installation.md) · [Konfiguration](konfiguration.md)

Das Dashboard ist für ein stationäres iPad im Querformat mit 1024 × 768 Pixeln
ausgelegt. Es zeigt Messwerte und den Verlauf der letzten 24 Stunden. Sprache,
Einheiten und Stationszeit übernimmt es vom Wetterkiek-Bericht. Die normale
Startseite und die Web-App öffnen sich wie bisher. Es gibt keine Geräteumleitung.

![iPad-Dashboard mit Messwertkarten und zwei Diagrammen für die letzten 24 Stunden](bilder/ipad.png)

*Beispielansicht mit synthetischen Messdaten der Station Musterort.*

## Aktivieren

Im vorhandenen Bericht in `weewx.conf` unter `[[[Extras]]]` ergänzen:

```ini
[StdReport]
    [[WetterkiekReport]]
        [[[Extras]]]
            ipad_enabled = true
            ipad_refresh_seconds = 60
```

Den [Bericht neu erzeugen und WeeWX neu starten](installation.md#updates-und-wartung).
Öffne anschließend `ipad/` relativ zur Adresse des Berichts. Bei einer
Startseite unter `https://example.org/` ist das `https://example.org/ipad/`,
bei `https://example.org/wetterkiek/` entsprechend `https://example.org/wetterkiek/ipad/`.
Den Ordner `ipad/` für die Ausgabe freihalten. Symlinks und fremde Dateien verhindern das
Schreiben. Bei Fehlern den WeeWX-Logeintrag zur iPad-Ausgabe prüfen.
Der Hauptbericht ist dann bereits veröffentlicht. Standardmäßig ist die
Option deaktiviert. Deaktivieren lässt bereits erzeugte Dateien stehen.

**Hinweis zu iOS 9.3.5:** Safari kann bei fehlendem Zertifikatsvertrauen
die Seite oder Datenabrufe blockieren. Prüfe auf dem vorgesehenen Gerät,
ob die Messwerte und Kurven erscheinen und nach dem nächsten Archivintervall
aktualisiert werden. Die Reaktionszeiten und der Dauerbetrieb auf dem iPad 2
sind noch nicht vollständig geprüft.

## Ohne Safari-Adressleiste

1. In Safari direkt den Pfad `ipad/` öffnen und die Seite laden lassen.
2. Auf „Teilen“ (Quadrat mit Pfeil) → „Zum Home-Bildschirm“ tippen.
3. Den vorgeschlagenen Stationskurznamen prüfen und „Hinzufügen“ wählen.
4. Zum Home-Bildschirm wechseln und das neue Symbol antippen.

Die Seite fordert beim Start über das Symbol die eigenständige Darstellung
an. Die iOS-Statusleiste kann sichtbar bleiben. Ein normaler Safari-Tab
behält seine Browserleisten. Ein älteres Symbol gegebenenfalls neu anlegen.
Das Symbol verweist weiterhin auf die beim Anlegen geöffnete Adresse und
benötigt eine Verbindung. Automatische Sperre und Ruhezustand steuert iOS.
Der Start ohne Safari-Adressleiste wurde im lokalen Test auf einem iPad 2
mit iOS 9.3.5 bestätigt.

## Farbschema

Oben rechts lässt sich das Farbschema wählen:

- **Auto** schaltet bei Sonnenaufgang auf Hell und bei Sonnenuntergang auf
  Dunkel. Maßgeblich sind der Standort und die Sonnenzeiten der Wetterstation.
  Der Wechsel erfolgt bei sichtbarer Seite mit dem nächsten Uhrentakt
  (alle 15 Sekunden) und nach dem Aufwecken. Die Auswahl im Diagramm bleibt erhalten.
- **Hell** und **Dunkel** bleiben unabhängig vom Sonnenstand aktiv.

Nach dem Update von 1.7.0 die Seite einmal neu laden. Sie startet mit **Auto**,
auch wenn vorher manuell umgeschaltet wurde. Die neue Auswahl wird je Pfad
gespeichert, sofern der Browser das erlaubt. Bei einem WLAN-Ausfall laufen
die Wechsel mit den bereits geladenen Zeiten des aktuellen Stationstags weiter.
Fehlen gültige Sonnenzeiten für heute, bleibt die aktuelle Darstellung erhalten.
Ohne gespeicherten Stand startet die Seite dann hell.

## Bedienung

Die **Übersicht** zeigt immer die letzten 24 Stunden bis zur jüngsten
Messung. Oben verlaufen Temperatur und Taupunkt, darunter auf derselben
Zeitachse die blaue Regensumme (links) und die türkise Regenrate (rechts).
In beiden Diagrammen ist der Vortag leicht schattiert. Eine feine
gestrichelte Linie und die fett gedruckte **00:00** markieren Mitternacht
in der Zeitzone der Wetterstation.
Die Treppe zählt ab dem linken Rand. Die Karte „Regen heute“ zählt ab
Stationsmitternacht. Bei Ausfällen zeigt die Kurve nur bekannte Mengen.
Ein Tipp in einen der Bereiche markiert beide und zeigt alle vier Werte.
Ein zweiter Tipp auf dieselbe Stelle hebt die Markierung auf.

Für Details eine Messwertkarte antippen. Erst hier erscheinen die Zeitwahl,
die Diagrammauswahl und die Zoomtasten. **‹ Übersicht** führt zurück zur
laufenden 24-Stunden-Ansicht.

Die Karten zeigen den jüngsten Stationsstand, auch beim Blättern in der
Vergangenheit. Die Pfeile an der Temperatur stehen für Tagesmaximum und
-minimum. Tippe auf die Luftfeuchte neben dem Taupunkt, um ihr eigenes
Diagramm zu öffnen. „Trend 3 h“ zeigt die Änderung des Luftdrucks gegenüber
der Messung genau drei Stunden zuvor. Der Pfeil folgt der angezeigten
Differenz: ↗ gestiegen, ↘ gefallen, → gleich. Fehlt einer der beiden
Druckwerte, erscheint ein Strich. Bei unvollständiger Regenmessung steht unter der bekannten
Menge der abgedeckte Zeitanteil. Ein Strich bezeichnet fehlende Messwerte.

* Karte antippen oder im Auswahlfeld das Diagramm wechseln. Zeitraum,
  Zoom und Markierungszeit bleiben erhalten. Luftdruck und Luftfeuchte
  haben eigene Diagramme, Solarstrahlung und UV erscheinen bei vorhandenen
  Sensorwerten ebenfalls einzeln.
* In der Legende einzelne Kurven und Windpfeile antippen, um sie aus-
  und wieder einzublenden. Mindestens eine Reihe bleibt aktiv. Die
  Detailzeile nennt weiterhin alle Werte der Gruppe.
* **Temperatur & Taupunkt:** Türkis zeigt die Temperatur, die gestrichelte
  blaue Linie den Taupunkt. Beide verwenden dieselbe Skala.
* **Wind & Böen:** Türkis zeigt den Wind, Blau die Böenspitzen. Pfeile und
  Himmelsrichtungen darunter geben die Herkunft an. Bis zwei Stunden
  werden die Originalintervalle angezeigt, bis sechs Stunden fünf Minuten,
  bis 25 Stunden zehn Minuten und darüber eine Stunde. Gröbere
  Archivintervalle werden nicht aufgeteilt.
* **Niederschlag:** Die blaue Treppe zeigt die bekannte Summe seit dem
  linken Rand (linke Achse), Türkis die gemessene Rate (rechte Achse).
  Bei Zoom oder Verschieben wird die Summe neu berechnet. „Intervall“
  ist der Beitrag der gewählten Messung oder Gruppe.
* In den Details unten eine Dauer wählen. Standard ist **Heute** ab
  Stationsmitternacht. Das Intervall bis genau 00:00 schließt
  den Vortag ab. 1 bis 48 Stunden laufen in Echtzeit zurück.
  7 oder 30 Tage umfassen den laufenden Archivtag und 6 bzw. 29 vorherige
  Kalendertage der Station.
* Die Detailzeile bleibt anfangs leer. Tippen oder klicken markiert einen
  Zeitpunkt und zeigt die Werte. Erneut auf denselben Punkt tippen,
  Escape drücken, einen Zeitraum wählen oder Reset verwenden, um die
  Markierung und die Werte auszublenden. Bei fokussierter Kurve
  mit den Pfeiltasten zur vorherigen oder nächsten Messung wechseln.
  Die Detailzeile zeigt Stationszeit und Werte aller Reihen. Bei Gruppen
  stehen dort die Zeitspanne, das zeitgewichtete Mittel (Ø) und bei Böen
  und Regenrate die gemessene Spitze (↑) mit Uhrzeit.
* In den Details verschiebt Ziehen den Ausschnitt, Spreizen und Zusammenziehen zoomen um
  den Mittelpunkt beider Finger. Außerhalb des Diagramms bleibt der
  Browserzoom erhalten. Alternativ die Tasten ‹ und › für eine halbe
  Fensterbreite oder − und + für die doppelte bzw. halbe Dauer verwenden.
  Bei einer Markierung dient diese als Anker. Grenzen deaktivieren Tasten.
* Nach einem Eingriff bleibt das Zeitfenster fest. **Live** rückt den
  Ausschnitt an die jüngste Messung. **Reset** stellt die gewählte
  Grunddauer wieder her. Einheiten, Archivtage und Uhrzeiten kommen von
  der Station. Striche in der Kurve zeigen die Spannweite, Unterbrechungen
  kennzeichnen Lücken. Windpfeile zeigen die Herkunft. Regen ist die
  bekannte Summe im Ausschnitt, Böen und Regenrate zeigen die Spitzen.
* Detailauswahl, Grunddauer und Farbschema werden je Pfad gespeichert, sofern
  Safari dies erlaubt. Der Start öffnet immer die Übersicht. Beim Antippen
  bestimmt die Karte die Messgröße, der zuletzt gewählte Detailzeitraum
  bleibt erhalten. Ohne Speicher läuft die Seite mit Standardwerten.

## Verbindung und Daten

Oben stehen Stationsdatum und Uhrzeit. Unten zeigt „Messung“ das Alter
des letzten Archivstands und „Abruf“ die Zeit seit der letzten erfolgreichen
Statusprüfung. Gleiche Altersangaben erscheinen zusammen. Ein Tipp auf
die Angabe zeigt beide genauen Zeitpunkte. Ein zweiter Tipp oder der
nächste Anzeigewechsel nach etwa 15 bis 30 Sekunden führt zur Altersanzeige
zurück. Der sichtbare Bericht prüft mit dem größten Wert aus
`ipad_refresh_seconds` (1 bis 86400, Vorgabe 60), Berichtstakt und
Archivintervall. „Veraltet“ berücksichtigt die Warnschwelle des Berichts.
„Uhr prüfen“ weist auf auffällige Zeitabweichungen hin. Bei Netzfehlern
bleibt der letzte Stand sichtbar. Nach 15 Sekunden endet ein hängender
Abruf. Weitere Versuche folgen nach 5, 10, 20, 40, 80, 160, dann jeweils
300 Sekunden. Die Statusschaltfläche erlaubt einen sofortigen Versuch.
Nach dem Entsperren kann Safari den Tab neu laden, falls iOS ihn beendet hat.

`v1/status.json` enthält Schema `v`, Generation `gen`, Sonnenaufgang `rise`
und Sonnenuntergang `sunset` (Unix-Sekunden oder `null`), letzte Zeile `row`
mit Endzeit in Unix-Sekunden, Intervall und Messwerten, Feldliste,
Bezeichnungen, Einheiten, Stellen, Tagesregen, Abdeckung, Tagesextreme,
Druckänderung `pressureChange3h` in der Druckeinheit der Station,
Archivgrenzen, Mitternächte, UTC-Versätze und Takte. `through` bezeichnet
die letzte vorbereitete UTC-Stundengrenze. `live` verweist bei Bedarf
auf die bereits vorhandene offene Stunde im Nachbarordner `../live/`.
Beide Verzeichnisse müssen unter demselben Ursprung erreichbar sein.

Die Übersicht verwendet drei gemeinsame Abschnitte mit Temperatur, Taupunkt,
Regen und Rate in dieser Reihenfolge. In den letzten 24 abgeschlossenen
UTC-Stunden enthält `edge` die älteste Stunde im Originaltakt, `early` die
folgenden elf und `late` die letzten zwölf Stunden in Stufe `overviewStep`
(300 bei Minutenarchiv, sonst 0 bei Intervallen ab fünf Minuten).
Die Pfade folgen dem Blockschema unten mit `edge`, `early` oder `late` als
Verzeichnis und `overview` als Feld im Block. Beim Stundenwechsel werden
die Abschnitte ersetzt. Der Browser schneidet die erste Stunde am exakten
Fensterbeginn ab und ergänzt die offene Stunde aus derselben Berichtsausgabe.

`groups` nennt die Felder je Diagramm in der Reihenfolge der Daten.
Unter `v1/<Generation>/<erstes Feld>/<Stufe>/<Blockbeginn>.json` stehen
die Reihen gemeinsam mit einer Zeitachse relativ zum Blockbeginn.
Die Stufen 0, 300, 600 (nur Wind) und 3600 bezeichnen
Originalintervalle, fünf Minuten, zehn Minuten und eine Stunde. Bei einem Minutenarchiv
im Querformat werden bis zwölf Stunden Originalwerte, bis 48 Stunden
Fünfminutenwerte und darüber Stundenwerte verwendet (Wind siehe oben). Ausschnittränder
werden aus Originalintervallen gebildet. Für Regen zählt das Intervallende
in `(von, bis]`. Messlücken werden nicht aufgefüllt. Windrichtungen werden
nach Geschwindigkeit und Intervalllänge vektoriell gewichtet.

Privat im Arbeitsverzeichnis des Hauptberichts stehen `ipad.json`
(Fortschritt und Besitzliste) und beim Schreiben neuer Dateien vorübergehend
`ipad-pending.json`. Bei rückwirkenden Korrekturen den regulären Neuaufbau
des Hauptberichts durchführen. Die iPad-Besitzliste aufbewahren. Beim
Neuaufbau wechselt die Generation. Überholte Blöcke und Ressourcen bleiben
ab Ablösung mindestens 48 Stunden erhalten. Kein separates Datenbankarchiv.

## Prüfweg

Im Repository mit einem aktivierten synthetischen Testbericht und vorhandenem
Node.js mit integriertem Acorn sowie Playwright ausführen. Für die
Browserprüfung eine lokale, statische Minuten-Testausgabe unter `IPAD_URL`
bereitstellen. `VISUAL` kann auf ein vorhandenes Verzeichnis für Bildschirmfotos
zeigen.

```sh
node --expose-internals tests/ipad-check.cjs .station/public_html/wetterkiek/ipad
node tests/ipad-data.cjs .station/public_html/wetterkiek/ipad
IPAD_URL=http://127.0.0.1:8765/wetterkiek/ipad/ node tests/ipad-browser.cjs
```

Die erste Prüfung liest das ausgegebene HTML und seine Ressourcen,
parst das Skript als ES5 und prüft ausgeschlossene APIs und CSS-Merkmale
sowie absichtlich inkompatible Beispiele. Prüfe auf dem Zielgerät zusätzlich
Lesbarkeit, Zwei-Finger-Zoom und die Rückkehr nach einer WLAN-Unterbrechung
oder dem Ruhezustand. WebKitGTK steht aus: Version, Zertifikatsspeicher,
Schrift, Canvas, Touch, Maus, Tastatur, Fensterwechsel, Speicher und
Wiederaufnahme müssen auf der tatsächlichen Linux-Installation geprüft werden.
