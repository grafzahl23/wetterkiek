# Konfiguration

[Startseite](../README.md) · [Installation](installation.md) · [Bedienung](bedienung.md)

Ändere den vorhandenen Abschnitt in `weewx.conf`. Die Einrückung dient der Lesbarkeit; die Anzahl der eckigen Klammern bestimmt die Ebene. Übernimm für `HTML_ROOT` den bei dir installierten Pfad. Nach Änderungen den Bericht erneut ausführen und WeeWX neu starten.

```ini
[StdReport]
    [[WetterkiekReport]]
        skin = Wetterkiek
        enable = true
        HTML_ROOT = public_html/wetterkiek
        data_binding = wx_binding
        lang = de
        unit_system = metricwx
        report_timing = * * * * *
        [[[Units]]]
            [[[[Groups]]]]
                group_speed = meter_per_second
                group_pressure = mbar
        [[[Extras]]]
            station_name = Wetterstation
            station_location =
            app_short_name =
            app_home_minutes = 30
            ipad_enabled = false
            ipad_refresh_seconds = 60
            diagnostics = auto
            report_interval_minutes = 1
            stale_minutes = 15
            conditions_provider = none
            conditions_refresh_minutes = 15
            conditions_max_age_minutes = 30
```

## Station und Einheiten

- `station_name` steht neben dem Logo. Leer verwendet Wetterkiek den übersetzten Standardtitel. `station_location` steht im Wetterbild; leer übernimmt der Skin `location` aus `[Station]`. HTML-Sonderzeichen in Namen sind zulässig.
- `lang` unterstützt Deutsch und Englisch einschließlich Varianten wie `en_US`. Andere Sprachen fallen auf Deutsch zurück. Die WeeWX-Berichtsvorgaben gelten, wenn keine eigenen Werte gesetzt werden.
- `unit_system`: `metricwx`, `metric` oder `us`. Die gezeigten `Groups` überschreiben gezielt die Geschwindigkeit und den Luftdruck. Entferne den `Units`-Block, um die Einheiten des Systems zu übernehmen. Für km/h: `group_speed = km_per_hour`.
- `data_binding` wählt das WeeWX-Archiv. Es wird keine zweite Messdatenbank benötigt. Sonnenzeiten und Tagesgrenzen richten sich nach Stationskoordinaten und lokaler Zeitzone des WeeWX-Prozesses. Für manuelle Läufe dieselbe Zeitzone wie beim Dienst verwenden.

## Web-App

- `app_short_name` legt die vorgeschlagene Beschriftung unter dem Symbol fest. Leer erzeugt Wetterkiek sie aus `station_name`: „Wetterstation Musterort“ wird zu „WS Musterort“, „Gartenstation“ zu „WS Gartenstation“. Ein vorhandenes „WS“ bleibt einfach. Bei einem allgemeinen Titel wie „Wetterstation“ kommt der Standort bis zum ersten Komma hinzu. Der Seitentitel bleibt unabhängig davon.
- `app_home_minutes` zählt ganze Minuten im Hintergrund. Ab diesem Wert öffnet die laufende Web-App bei der Rückkehr die Übersicht. Standard: `30`. Mit `0` bleibt die letzte Ansicht auch bei längeren Pausen erhalten, solange das Betriebssystem die App im Speicher hält.

## iPad-Dashboard

- `ipad_enabled = true` erzeugt das [iPad-Dashboard](ipad.md) unter `ipad/` im Ausgabeordner des Berichts. Vorgabe: `false`. Beim Abschalten bleiben vorhandene Dateien erhalten.
- `ipad_refresh_seconds` bestimmt den Mindestabstand der regulären Statusabrufe in Sekunden (1 bis 86400, Vorgabe `60`). Bei längeren Berichts- oder Archivintervallen wartet das Dashboard entsprechend länger.

## Berichtsintervall und Warnschwelle

`report_timing = * * * * *` lässt jeden minütlichen Bericht zu. Der WeeWX-Archivzyklus bestimmt, wann neue Messungen vorliegen. Eine Station mit fünfminütigem Archiv erzeugt dadurch keine zusätzlichen Messungen.

`report_interval_minutes` beschreibt den erwarteten Abstand der Veröffentlichungen für die Warnanzeige. Er steuert den Zeitplan nicht. Der Browser vergleicht seine Uhr mit der letzten Stationsmessung und prüft das Alter auch bei geöffnetem Fenster. Die Schwelle ist der größte Wert aus:

- 15 Minuten und dem eingestellten `stale_minutes`,
- drei erwarteten Veröffentlichungsintervallen,
- drei Intervallen der letzten Archivmessung.

Bei minütlicher Veröffentlichung beträgt die Schwelle im Beispiel 15 Minuten, bei zehnminütlicher 30 Minuten. Für einen abweichenden Zeitplan z. B. `report_timing = */10 * * * *` **und** `report_interval_minutes = 10` setzen. Das gilt auch für manuelle Läufe, bei denen `weectl` die Zeitsteuerung übergeht.

## Stationsdiagnose

Die Diagnose erscheint unter den vier Diagrammen, wenn in den letzten 24 Archivstunden gültige Werte vorhanden sind. Fehlende Felder werden ausgelassen. Die Belegung hängt von Hardware, Treiber und Sensorzuordnung ab.

| Archivfeld | Bedeutung |
|---|---|
| `rxCheckPercent` | Tatsächlich gemeldeter Funkempfang in Prozent, einschließlich 0 % |
| `txBatteryStatus` | Außensender: `0` keine Batteriewarnung, `1` Batterie schwach |
| `supplyVoltage` | Versorgungsspannung, bei der unten beschriebenen Vue-Zuordnung Kondensatorspannung |
| `referenceVoltage` | Referenzspannung, bei der Vue-Zuordnung Solarzellenspannung |

`diagnostics = auto` erkennt `Meteostick` im konfigurierten Stationstyp, sonst gelten allgemeine Bezeichnungen. `generic` erzwingt die allgemeinen Bezeichnungen. `meteostick` ist für die entsprechende Feldzuordnung der Davis Vantage Vue mit [Meteostick-Treiber](https://github.com/matthewwall/weewx-meteostick) gedacht. Prüfe bei eigener Sensorzuordnung die Bedeutung der beiden Spannungen. Die Batteriemeldung ist keine Messung der Batteriespannung.

`diagnostics = off` deaktiviert die Ausgabe neuer Diagnosedaten. Bereits publizierte Stundenabschnitte können bis zur Bereinigung weiterhin abrufbar sein.

![Stationsdiagnose mit Empfangslücke, tatsächlichen 0 Prozent und zwei Spannungen](bilder/diagnose.png)

## Wetterbild und Almanach

Der [Almanach](bedienung.md#almanach) verwendet Stationszeit, Koordinaten und Höhe aus WeeWX. Die Detailansicht nutzt die erweiterten Berechnungen des WeeWX-Almanachs mit PyEphem (`ephem`). Fehlen diese auf der Station, bleiben die verfügbaren Grunddaten sichtbar.

Das Wetterbild zeigt lokal je nach Messlage Niederschlag, Wind, Frost, Dämmerung, Tag oder Nacht. Für Sonne oder Bewölkung vergleicht der Skin drei Strahlungsmessungen mit `maxSolarRad`. Die Beschriftung kennzeichnet diese Schätzung.

**Optional:** `conditions_provider = open-meteo` lässt WeeWX die Koordinaten der Station an [Open-Meteo](https://open-meteo.com/en/docs) senden und `current=weather_code` mit Modellzeit abrufen. Der Browser sendet keine Modellanfragen. Das Motiv erhält den Zusatz „Region“, eine Quellenangabe und die Uhrzeit. Sämtliche Mess- und Vergleichswerte bleiben Stationswerte.

`conditions_refresh_minutes` bestimmt den Mindestabstand der Versuche (Standard 15 Minuten), `conditions_max_age_minutes` das Höchstalter ab Modellzeit (30 Minuten). Ohne gültige Antwort greift die lokale Darstellung. Mit `none` ist der externe Abruf ausgeschaltet. Beachte die [Nutzungsbedingungen](https://open-meteo.com/en/terms) des Anbieters.
