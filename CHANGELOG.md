# Versionshinweise

## 1.7.2 · 29. Dezember 2026

- In beiden Diagrammen der iPad-Übersicht ist der Vortag leicht schattiert. Eine feine gestrichelte Linie und die fett gedruckte Uhrzeit **00:00** markieren den Tageswechsel an der Wetterstation.
- Nach dem Update die iPad-Seite einmal neu laden. Die bestehende Konfiguration bleibt gültig.

## 1.7.1 · 28. Dezember 2026

- Das [iPad-Dashboard](docs/ipad.md#farbschema) wechselt bei Sonnenaufgang auf Hell und bei Sonnenuntergang auf Dunkel. Maßgeblich sind die Zeiten der Wetterstation. Nach dem Update ist „Auto“ aktiv. Oben rechts lassen sich auch Hell und Dunkel dauerhaft wählen.
- Nach dem Update die iPad-Seite einmal neu öffnen, damit sie das neue Skript lädt. Die vorhandene Konfiguration bleibt gültig.

## 1.7.0 · 28. Dezember 2026

- Das optionale [iPad-Dashboard](docs/ipad.md) zeigt aktuelle Messwerte sowie Temperatur, Taupunkt, Regensumme und Regenrate auf einer gemeinsamen Zeitachse für die letzten 24 Stunden.
- Ein Tipp auf eine Messwertkarte öffnet das Detaildiagramm. Acht Zeiträume von einer Stunde bis zu 30 Tagen, Zoom, Verschieben und gemeinsame Markierungen erleichtern den Vergleich.
- Das Dashboard aktualisiert sich automatisch. Bei Verbindungsproblemen bleibt der letzte Stand sichtbar und die Seite versucht den Abruf erneut.
- `ipad_enabled = true` in `[[[Extras]]]` des Wetterkiek-Berichts aktiviert den Unterordner `ipad/`. Die Funktion ist standardmäßig ausgeschaltet. Bestehende Startseiten und Web-App-Verknüpfungen bleiben unverändert.

## 1.6.3 · 17. Dezember 2026

- Browser und Home-Bildschirm zeigen das Wetterkiek-Logo auf Weiß. Jeder Bericht erhält ein eigenes Web-App-Manifest mit Stationsnamen, Kurzname, Sprache und Schnellzugriffen auf Übersicht, Verlauf, Vergleich und Kalender.
- In der installierten Web-App öffnet sich nach mindestens 30 Minuten im Hintergrund die Übersicht. Bei kürzeren Pausen bleiben Ansicht, Zoom und Markierungen erhalten. Normale Browser-Tabs sind davon unabhängig.
- `app_short_name` und `app_home_minutes` in `[[[Extras]]]` passen Kurzname und Wartezeit an. Bereits gespeicherte Symbole bei Bedarf entfernen und neu hinzufügen.

## 1.6.2 · 16. Dezember 2026

- „Heute“ ist im Verlauf wieder die erste Auswahl. Von der Übersicht und über einen Direktlink ohne Datumsangaben öffnet sich der aktuelle Tag ab 00:00 Uhr Stationszeit. „24 Std.“ zeigt weiterhin die letzten 24 Stunden.
- Auf schmalen Displays bis 380 Pixel verteilen sich die sechs Zeiträume auf zwei Reihen mit je drei Schaltflächen.

## 1.6.1 · 16. Dezember 2026

- Die Zeitraumwahl im Verlauf hat im Hell- und Dunkelmodus eine klarere Umrandung, kontrastreichere Beschriftungen und eine kräftigere Markierung des ausgewählten Zeitraums.
- Auswahlmenüs und Datumsfelder haben deutlichere Konturen. Der Tastaturfokus ist auch auf dem ausgewählten Zeitraum gut sichtbar.

## 1.6.0 · 16. Dezember 2026

- Die automatische Aktualisierung hält die Scrollposition auch bei geöffneten Details und markierten Diagrammen. Die Regenkachel passt ihre kleine Kurve vor dem Neuzeichnen der Seite ein.
- „Heute“ steht auf der Übersicht. Der Verlauf öffnet von dort mit den letzten 24 Stunden. Freie Zeiträume, Links und Tagesansichten aus dem Kalender bleiben verfügbar.
- Ein Klick auf den Almanach öffnet die Zeiten für Morgen- und Abendröte, drei Dämmerungsstufen sowie Höhe und Richtung von Sonne und Mond. Dazu kommen Sonnenhöchststand, Mondaufgang, Mondhöchststand, Monduntergang, Mondalter und die nächsten vier Mondphasen.

## 1.5.1 · 15. Dezember 2026

- Auf dem iPhone reichen Hintergrund und Kopfzeile im Hell- und Dunkelmodus bis an die Bildschirmränder. Inhalte und Navigation halten im Hoch- und Querformat Abstand zu Kamera und Home-Indikator. In der Webapp bleibt die kompakte Kopfzeile im Hochformat oben sichtbar.
- Die Übersicht zeigt aktuelle Messwerte, Wetterbild und Almanach, während die Tagesdiagramme laden. Für die Grafiken wird nur noch eine kompakte Auswahl von D3-Funktionen übertragen. Wetterkiek fasst außerdem die eigenen Skripte zu einem Abruf zusammen.
- Beim direkten Öffnen eines Klimaberichts wird die Grafikbibliothek nicht geladen.

## 1.5.0 · 15. Dezember 2026

- Die Vergleichstabelle unter dem Diagramm zeigt Monats- oder Tageswerte, Referenz und Abweichung. Sie folgt der Auswahl, dem Zoom und der Markierung im Diagramm.
- Aufklappbare Zeilen zeigen Datenabdeckung, beteiligte Archivjahre und Messzeitpunkte von Extremwerten. Auf schmalen Geräten bleibt die Tabelle kompakt.
- Bei neuen Messwerten aktualisieren sich das Diagramm und die Tabelle für den laufenden Zeitraum gemeinsam. Geöffnete Zeilen bleiben erhalten.

## 1.4.1 · 15. Dezember 2026

- Nach einer Auswahl per Touch wird das Menü beim Aktualisieren der Ansicht nicht erneut fokussiert. Das verhindert unter anderem das sofortige Wiederöffnen der Messgrößenauswahl im Jahresvergleich auf dem iPhone. Bei Tastaturbedienung bleibt der Fokus erhalten.

## 1.4.0 · 15. Dezember 2026

- Das Böenband zeigt das Windmittel und die jeweils stärkste Böe. Die Auflösung folgt dem sichtbaren Zeitraum bis hin zu den einzelnen Archivwerten.
- „Gefühlt“ im Wetterbild nutzt die WeeWX-Berechnung für die Temperatur im Schatten.
- Bei sichtbarer Seite prüft Wetterkiek jede Minute auf neue Messungen. Tagesübersicht, laufender Verlauf und offene Stationsdiagnose aktualisieren sich ohne Neuladen. Bei Übertragungsfehlern bleibt der letzte gültige Stand sichtbar.
- „Wetterkiek für WeeWX“ im Fußbereich verlinkt auf das GitHub-Projekt.

## 1.3.1 · 15. Dezember 2026

- Die Übersicht zeigt „Wetterverlauf · Heute“ ohne Zeitraumwahl. „Zum Verlauf“ führt direkt zu allen Zeiträumen.
- Im Verlauf stehen alle Diagramme auf jeder Bildschirmbreite untereinander. Ältere Übersichtslinks mit anderen Zeiträumen öffnen sich dort mit der gespeicherten Auswahl.

## 1.3.0 · 15. Dezember 2026

- Die Übersicht beginnt standardmäßig um 00:00 Uhr in Stationszeit. „Heute“ und die zurückliegenden 24 Stunden sind getrennt auswählbar.
- Die blaue Niederschlagskurve summiert die gemessenen Mengen innerhalb des gewählten Zeitraums. Beim Zoomen beginnt die Rechnung am Anfang des Ausschnitts neu.
- Der Wertezeiger zeigt die laufende Summe, die einzelne Intervall- bzw. Tagesmenge und die getrennte Regenrate. Bei Tagesauflösung wird die Spitzenrate angezeigt.
- Auch die kleinen Kurven der Übersicht beginnen am Tagesanfang. Die Stationsdiagnose umfasst weiterhin die letzten 24 Stunden.

## 1.2.1 · 15. Dezember 2026

Die Regenkachel warnt erst unter 99 % Datenabdeckung. Bei kleineren Lücken erscheint ein neutrales Infosymbol. Ein Tipp auf das Symbol zeigt die Abdeckung seit Mitternacht und die fehlenden Messintervalle. Die Tagessumme umfasst weiterhin ausschließlich gemessenen Niederschlag.

## 1.2.0 · 15. Dezember 2026

Erste öffentliche Version von Wetterkiek für WeeWX 5.

- Responsive Wetterübersicht mit Wetterbild, Sonnenlauf, Mondphase, automatischem Hell- und Dunkelmodus und Warnung bei veralteten Messungen.
- Interaktive Diagramme mit Messpunktmarkierung, Zoom und teilbaren Links mit festen Zeitgrenzen.
- Jahreskalender und Monats- und Jahresvergleiche mit wählbarer Datenabdeckung. Der Stichtagsvergleich endet am letzten abgeschlossenen Archivtag.
- Optionale Stationsdiagnose mit 24 Stunden Funkempfang, schwächstem Messintervall, Batteriestatus und zwei Spannungsverläufen.
- Monatliche und jährliche NOAA-Klimaberichte mit Datenstand und TXT-Download.
- Statische Ausgabe mit getrennten Stundenabschnitten und unveränderlichen Archivdateien. Laufende Klimaberichte werden stündlich und bei Periodenabschluss erneuert.
- Deutsche und englische Oberfläche, lokale Schrift und Diagrammbibliotheken sowie optionale regionale Wetterbilder über Open-Meteo.

[Installation](docs/installation.md) · [Konfiguration](docs/konfiguration.md) · [Bedienung](docs/bedienung.md)
