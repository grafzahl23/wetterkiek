# Bedienung und Statistik

[Startseite](../README.md) · [Konfiguration](konfiguration.md) · [Installation](installation.md)

Das optionale [iPad-Dashboard](ipad.md) öffnest du unter `ipad/` im jeweiligen Bericht. Tippe auf eine Messwertkarte, um vom 24-Stunden-Verlauf zu den Detaildiagrammen zu wechseln.

## Web-App

Öffne die Startseite der Station über HTTPS. Zum Starten und Aktualisieren braucht die Web-App eine Internetverbindung.

- **iPhone und iPad:** In Safari „Teilen“ → „Zum Home-Bildschirm“ wählen. Falls angeboten, „Als Web-App öffnen“ einschalten. Beschriftung prüfen und auf „Hinzufügen“ tippen.
- **Android:** Im Browsermenü „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen und die Installation bestätigen. Je nach Gerät führt langes Drücken auf das Symbol direkt zu Übersicht, Verlauf, Vergleich oder Kalender.

Zeigt das Gerät noch den alten Namen oder das alte Symbol, entferne den bisherigen Eintrag und füge ihn erneut hinzu.

Beim Start über das Symbol öffnet sich die Übersicht. Kehrst du zur laufenden App zurück, prüft sie sofort auf neue Messungen. Nach weniger als 30 Minuten im Hintergrund bleibt die Ansicht erhalten, nach längerer Pause beginnt die Übersicht wieder ganz oben. Die [Wartezeit und den Kurznamen](konfiguration.md#web-app) kannst du ändern. Ein normaler Browser-Tab wechselt nach einer Pause nicht die Ansicht. Geteilte Links öffnen die verlinkte Auswahl.

## Übersicht

Oben steht die **Zeit der letzten Archivmessung** in Stationszeit. Wird der Datenstand zu alt, wechselt die Markierung von Grün auf Orange und der Kopf nennt das Datum der letzten Messung. Ein Klick auf diesen Hinweis lädt die Seite neu. Wie schnell die Anzeige umschaltet, regelt die [Warnschwelle](konfiguration.md#berichtsintervall-und-warnschwelle).

**Automatische Aktualisierung:** Solange die Seite sichtbar ist, prüft sie alle 60 Sekunden auf neue Messungen, bei Rückkehr aus einem anderen Tab sofort. Übersicht, laufende Verläufe und die geöffnete Stationsdiagnose übernehmen neue Werte ohne Neuladen. Bei unterbrochener Verbindung oder einem noch laufenden Upload bleibt der letzte gültige Stand sichtbar. Die Seite erhält die Scrollposition sowie Zoom und Markierungen innerhalb des verfügbaren Zeitraums. „Heute“ wechselt mit dem ersten Intervall des nächsten Archivtages zum neuen Tag. Ein WeeWX-Intervall, das genau um Mitternacht endet, schließt den vorigen Tag ab.

Das Wetterbild zeigt Temperatur, Tagesmaximum, Tagesminimum und Taupunkt. **„Gefühlt“** ist eine Schätzung für den Schatten. WeeWX berechnet sie mit `apptempC` aus der Lufttemperatur, der relativen Feuchte und der Windgeschwindigkeit des letzten Archivintervalls. Direkte Sonnenstrahlung geht nicht ein. Fehlt ein Eingangswert, entfällt die Anzeige.

Die vier Startdiagramme zeigen **„Heute“ von 00:00 Uhr in Stationszeit bis zur letzten Messung**. Die kleinen Kurven der Kacheln beziehen sich ebenfalls auf den laufenden Archivtag. Die Regenkachel zeigt die bisherige Tagessumme.

Über **„Zum Verlauf“** wechselst du zur Zeitraumwahl. Ein Klick oder Tipp auf eine Messkachel öffnet dort direkt die passende Messgröße.

Bei Lücken in der heutigen Niederschlagsmessung erscheint rechts neben „Niederschlag“ ein **Infosymbol**. Erst bei **weniger als 99 %** Datenabdeckung wird daraus ein Warnsymbol. Tippe auf das Symbol, um Abdeckung und Zahl der fehlenden Messintervalle einzublenden. Ein weiterer Tipp schließt die Details. Bei einem Taktwechsel kann statt der Anzahl die fehlende Zeit angezeigt werden.

Die Abdeckung bezieht sich auf die Zeit von Mitternacht bis zur letzten Archivmessung in Stationszeit. Gemessene 0 mm zählen als gültig. Fehlende Regenwerte werden nicht ergänzt; die angezeigte Tagessumme kann daher zu niedrig sein. Die 99-%-Schwelle gilt nur für die Regenkachel.

### Almanach

Der Almanach zeigt Sonnenaufgang, Sonnenuntergang, Tageslänge, Mondphase und beleuchteten Anteil. Tippe auf die Leiste, um die [Details für den Stationsort](bilder/almanach.png) zu öffnen. Ein weiterer Tipp schließt sie. Mit der Tastatur funktionieren Enter und Leertaste.

- **Morgen- und Abendröte:** Die Zeitfenster entsprechen der bürgerlichen Dämmerung vor Sonnenaufgang und nach Sonnenuntergang. Ob sich der Himmel rot färbt, hängt vom Wetter ab.
- **Dämmerung:** Die Tabelle nennt den Beginn am Morgen und das Ende am Abend. Der Sonnenmittelpunkt steht dabei 6° (bürgerlich), 12° (nautisch) oder 18° (astronomisch) unter dem Horizont. `(+1)` bezeichnet den Folgetag, `(−1)` den Vortag.
- **Sonne und Mond:** Höhe über dem Horizont und Himmelsrichtung gelten für den letzten Messzeitpunkt. Negative Höhen liegen unter dem Horizont. Die Richtung zählt von Norden über Osten. Die Zeiten der Höchststände bezeichnen den Meridiandurchgang.
- **Mond:** Aufgang und Untergang beziehen sich auf den jeweiligen Kalendertag. Der Mond kann morgens untergehen und erst abends wieder aufgehen. Das Mondalter zählt ab dem letzten Neumond. Die nächsten vier Hauptphasen stehen in zeitlicher Reihenfolge mit Datum und Uhrzeit.

Alle Angaben werden lokal für die Station berechnet. Ein Strich kennzeichnet ausbleibende Ereignisse, etwa wenn die Sonne im Sommer nachts keine 18° unter den Horizont sinkt.

### Stationsdiagnose

Unter den vier Diagrammen liegt die eingeklappte Diagnose. Beim Öffnen lädt Wetterkiek die Daten der letzten 24 Stunden. Jede Anzeige nennt den Zeitpunkt ihres **eigenen** letzten gültigen Messwerts. Bei zeitweise ausgefallenen Sensoren können diese Uhrzeiten voneinander abweichen.

„Schwächster Empfang“ ist der kleinste gemessene Prozentwert mit Uhrzeit. Eine Meldung von 0 % zählt; eine fehlende Meldung bleibt eine Lücke. Die Zahl belegter Archivintervalle ist keine Empfangsqualität. Die Spannungskurven teilen sich einen Zeitzeiger, damit du z. B. den Verlauf des Kondensators nach Sonnenuntergang prüfen kannst. [Zuordnung der Sensoren](konfiguration.md#stationsdiagnose)

## Verlauf und Messpunkte

Auf der Seite [„Verlauf“](bilder/verlauf.png) stehen die Diagramme auch auf breiten Bildschirmen untereinander. Wähle im Menü „Alle Diagramme“ eine einzelne Messgröße, um dich auf ihren Verlauf zu konzentrieren.

1. Von der Übersicht öffnet sich der Verlauf mit **„Heute“**: von 00:00 Uhr in Stationszeit bis zur jüngsten Messung. **„24 Std.“** reicht von der jüngsten Messung 24 Stunden zurück. 7 und 30 Tage schließen den laufenden Archivtag ein. „1 Jahr“ beginnt am ersten Tag des ältesten der zwölf gezeigten Monate. Unter „Freie Wahl“ bestimmst du Start- und Enddatum selbst.
2. Klicke oder tippe auf einen Punkt. Der Wert bleibt stehen. Mit ‹ und › wechselst du auch bei dicht beieinanderliegenden Punkten jeweils ein Intervall weiter. Mit × löst du die Markierung.
3. Ziehe waagerecht über einen Bereich, um ihn in den zugehörigen Diagrammen zu vergrößern. Beispiel: Aus sieben Tagen drei auswählen und anschließend eine einzelne Regenstunde vergrößern. „Zoom zurücksetzen“ stellt die Ausgangsauswahl wieder her.

**Tastatur:** Mit Tab ins Diagramm springen, mit Pfeiltasten navigieren, mit Enter markieren. Umschalt + Pfeiltaste wählt einen Bereich, Enter zoomt, Escape hebt die Auswahl auf. Pos1 und Ende springen an die Ränder.

Bis einschließlich sieben Tagen erscheinen die archivierten Intervalle, bei längeren Zeiträumen Tageswerte. Die Temperatur wird über die tatsächlich belegte Zeit gemittelt. Niederschlag wird summiert; die Regenrate ist eine Intensität, bei Tageswerten die Spitzenrate. Windpfeile zeigen, **woher** der Wind kommt. Für die mittlere Richtung werden Dauer und Windgeschwindigkeit berücksichtigt. Bei Windstille bleibt die Richtung leer.

### Wind und Böen

Die **türkise Linie** zeigt den zeitlich gewichteten Mittelwind, die **blaue Linie** die stärkste gemessene Böe im selben Zeitraum. Je breiter das Band zwischen beiden ist, desto stärker heben sich die Böen vom mittleren Wind ab. Beim Antippen siehst du die Werte und bei zusammengefassten Messungen auch die Uhrzeit der stärksten Böe.

| Sichtbarer Zeitraum | Auflösung bei minütlicher Messung |
|---|---|
| Bis 2 Stunden | Einzelne Messungen |
| Über 2 bis 6 Stunden | 5 Minuten |
| Über 6 bis 25 Stunden | 10 Minuten |
| Längere Verläufe mit Archivintervallen | 1 Stunde |
| Verläufe mit Tageswerten | 1 Tag |

Beim Zoomen wird das Band aus den Messungen im Ausschnitt neu berechnet. Gröbere Archivintervalle werden nicht künstlich unterteilt. Messlücken unterbrechen das Band. Die Statistik unter dem Diagramm beruht auf den Archivwerten vor der Zusammenfassung.

### Niederschlagsmenge und Regenrate

Die **blaue Treppenkurve** zeigt an der linken Achse die Summe seit Beginn des gewählten Zeitraums. Regnet es erst 0,4 mm und später 0,8 mm, steigt sie zunächst auf 0,4 mm und dann auf 1,2 mm. Bei trockenem Wetter bleibt sie waagerecht. Über mehrere Tage läuft die Summe über Mitternacht weiter. Zoomst du nur auf den zweiten Schauer, endet die Kurve bei 0,8 mm.

Die **türkise Kurve** zeigt an der rechten Achse die Regenrate des jeweiligen Messzeitpunkts, beispielsweise in mm/h. Sie wird nie aufaddiert. Bei Tageswerten zeigt sie die gemessene Tagesspitze. Durch Markieren eines Punktes siehst du zusätzlich zur laufenden Summe die einzelne Intervall- oder Tagesmenge. Bei Messlücken wird die Kurve unterbrochen und anschließend mit den belegten Mengen fortgesetzt.

## Vergleich

Wähle Messgröße, Kennzahl, Zeitraum, Jahr und Referenz. „Ganzes Jahr“ zeigt Monate, eine Monatsauswahl die einzelnen Tage. Ein Minimum oder Maximum ist der tatsächliche Extremwert im jeweiligen Zeitraum. Beim Markieren siehst du die Messzeit. Für Niederschlag zählt die Summe, für Böen und Regenrate die Spitze.

**Einzeljahr oder Archivmittel?** Ein Einzeljahr zeigt dessen Messwerte einschließlich gekennzeichneter Lücken. Für ein Archivmittel berechnet Wetterkiek zuerst die Kennzahl je Jahr. Dann zählt jedes geeignete Jahr einmal. Beispiel: Die drei Julimaxima 29, 33 und 34 °C ergeben ein mittleres Julimaximum von 32 °C. In der normalen Jahres- und Monatsansicht kann auch das ausgewählte Jahr zum Archivmittel beitragen.

### Vergleichstabelle

„Zur Tabelle“ springt vom Seitenkopf zu den Monats- oder Tageswerten unter dem Diagramm. Markierst du einen Punkt im Diagramm, hebt die Tabelle die passende Zeile hervor. Ziehst du einen Bereich auf, zeigt sie nur die sichtbaren Monate oder Tage. Mit „Zum Diagramm“ kommst du zurück zur Auswahl.

Die Abweichung ist der Wert des gewählten Jahres minus Referenz. Orange steht für höhere, Blau für niedrigere Werte. Wetterkiek rundet erst nach der Berechnung. Für Windrichtungen zählt der kürzeste Winkel: 1° gegenüber 359° ergibt +2°. Fehlt einer der beiden Werte, steht anstelle der Differenz ein Strich.

Tippe auf eine Zeile oder öffne sie mit der Eingabetaste. Dort findest du die Datenabdeckung und bei Extremwerten den Messzeitpunkt. Für ein Archivmittel siehst du auch auf dem Smartphone, welche Jahre eingeflossen sind. Ein offener Kreis kennzeichnet ein Mittel mit Messlücken.

![Monatswerte des Niederschlags für zwei Jahre mit geöffneter Januarzeile](bilder/vergleichstabelle.png)

### Bis zum Stichtag

Steht die Station am 19. Juni um 16:40 Uhr, vergleicht Wetterkiek den **1. Januar bis einschließlich 18. Juni** in allen beteiligten Jahren. Eine Messung genau um Mitternacht schließt den vorangegangenen Archivtag ab. Am 1. Januar vor Abschluss des ersten Tages liegt der Stichtag daher noch am 31. Dezember. Ein 29. Februar wird in Nichtschaltjahren auf den 28. Februar begrenzt.

![Stichtagsvergleich des Niederschlags bis zum 18. Juni](bilder/stichtag.png)

Die Referenz ist ein früheres Jahr oder das Mittel geeigneter **Vorjahre**. Die Abweichung ist Stationswert minus Referenz. Im Beispiel sind 103,6 mm gegenüber 104,2 mm eine Abweichung von −0,6 mm. Ohne verwertbare Referenz steht ein Strich anstelle einer Differenz.

Die Balken und Punkte vergleichen einzelne Monate bis zum Stichtag. Für die Bilanz darunter wird der **gesamte Zeitraum** je Jahr geprüft. Deshalb können für die Bilanz andere Jahre zählen als für einen einzelnen Monat. Auch beim Zoomen bleibt die Stichtagsbilanz auf den Zeitraum ab 1. Januar bezogen.

### Datenabdeckung

Die Abdeckung ergibt sich aus der Dauer gültiger Messintervalle der gewählten Messgröße im Verhältnis zur erwarteten Dauer. Ein Tag mit Zeitumstellung kann 23 oder 25 Stunden haben.

| Auswahl | Welche Zeiträume tragen zum Mittel bei? |
|---|---|
| Automatisch | Vollständige Zeiträume haben Vorrang. Gibt es für einen Monat oder die Stichtagsbilanz keinen vollständigen Wert, zählen abgeschlossene Zeiträume mit mindestens 95 % Abdeckung. Einzelne Tage bleiben streng. |
| Nur vollständige Zeiträume | Ausschließlich lückenlose Zeiträume. |
| Mindestens 95 % | Auch abgeschlossene Zeiträume mit kleinen Lücken, selbst wenn vollständige Werte verfügbar sind. |

Der Browser speichert die Wahl pro Website-Pfad. Markiere einen Punkt, um die Datenabdeckung je Jahr zu prüfen. Offene Kreise zeigen Mittel mit Lücken. Fehlende Messungen werden weder ergänzt noch hochgerechnet. Insbesondere Regensummen können dadurch zu niedrig ausfallen.

## Kalender und Klimaberichte

Im Kalender ändern Jahr und Messgröße die Farbskala. Wähle einen Tag für dessen Wert und öffne bei vorhandenen Daten den Tagesverlauf. „Zurück zum Kalender“ führt zur Auswahl zurück.

Unter „Klimaberichte“ stehen Jahresberichte und alle belegten Monate als NOAA-Text zur Verfügung. Laufende Texte tragen ihren **eigenen Datenstand**. Sie werden bei einem neuen Stundenabschnitt sowie beim Abschluss einer Periode aktualisiert. Der TXT-Download enthält dieselben Zeilen wie die Anzeige. Auf schmalen Geräten lässt sich der Text horizontal verschieben.

## Link kopieren

Unten auf jeder Seite kopiert „Link kopieren“ die aktuelle Ansicht. Fehlt der Zugriff auf die Zwischenablage, lässt sich die Adresse aus einem Dialog übernehmen. Ein geteilter Verlauf enthält feste Datumsgrenzen, Messgröße, Zoom und markierte Zeitpunkte. Ein Vergleich speichert auch die gewählte Kennzahl, Referenz, Datenabdeckung und gegebenenfalls den Stichtag. Kalender und NOAA-Berichte öffnen die gewählte Periode.

Ein Link speichert die Auswahl, kein Abbild der Datenbank. Nachträglich korrigierte Messungen und aktualisierte Klimaberichte erscheinen auch über alte Links. Die Wetterübersicht und die Diagnose zeigen weiterhin den aktuellen Stationsstand; eine Diagnosemarkierung ist nur innerhalb des verfügbaren 24-Stunden-Fensters sichtbar.
