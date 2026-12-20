# Testprotokoll

## Automatisiert (`npm test`, 52 Tests)

- **Frequenz → Note:** 440 Hz = A4, 261,63 Hz = C4 = MIDI 60; C3/C4/C5 sauber getrennt; verschobene Referenz
  (Klavier 30 und 45 Cent zu tief, A4 = 442 Hz) – mit Referenz richtig, wo 440 Hz falsch läge.
- **Spielstand:** Serie, Rücksetzen bei Fehler, unklar neutral, richtig nach Fehlversuch nur für den Tageszähler,
  Rekord je Stufe/Schlüssel/Namenshilfe, Rekordmeldung genau einmal, Tageszähler und bester Tag.
- **Lieder:** deutsche Notennamen im Parser (H, B, Fis, Es), Dauern/Pausen/Taktstriche, alle Lieder im Tonumfang
  ihrer Stufe (rechts und links), Taktlängen, Wartemodus (hält an, Fehler bleibt stehen, früh gespielt springt),
  Sterne; zweihändig (Zusammenführen, gleichzeitige Töne in beliebiger Reihenfolge, nur eine Hand üben);
  eigene Lieder (Prüfung, Link-Kodierung mit Umlauten).
- **Deutsche Namen:** H4 statt B4, B = Ais, Kreuztöne Cis/Dis/Fis/Gis, Oktavgrenze H2 → C3.
- **Bewertung:** richtig / falsche Oktave / andere Note / unklar.
- **Lernstufen:** Fünf-Finger-Lage C (RH C4–G4, LH C3–G3), Oktave (C4–C5, C3–C4), Klangraum 2 (C4–F5, G2–C4);
  Fingersatz RH 1–5, LH 5–1; Aufgaben bleiben in Stufe und Schlüssel.
- **Kalibrierung:** Schwelle aus Raumruhe; Ton oder Lärm während der Ruhemessung wird abgelehnt; A4-Median;
  widersprüchliche A4-Messungen abgelehnt; A4 eine Oktave daneben erkannt; C4-Prüfung.
- **Erkennung mit synthetischem Klavierton** (Teiltöne, Inharmonizität, Abklingen, Rauschen; läuft durch Pitchy
  und den echten Tracker):
  richtige Taste, dieselbe Note eine Oktave höher, anderer Ton, Stille/Rauschen (kein Ereignis), ausklingender Ton
  (kein zweites Ergebnis), dieselbe Taste zweimal neu angeschlagen (zwei Ergebnisse), neue Taste nach Loslassen bzw.
  über leise nachklingender alter, Geräusch/Klopfen (= unklar, kein Fehler), zu leiser Anschlag (ignoriert), gesprochener Notenname als gleitende Stimme mit Vibrato (= unklar),
  **alle Töne E2–A5** mit richtiger Oktave.

## Im Browser geprüft (Chromium, 1280 × 800 = Fire HD 10, und 800 × 1280)

- Bildschirmtasten: falsche Taste, Oktavfehler, richtige Taste (nächste Note nach 0,35 s; ohne Namenshilfe 0,65 s), Modi, Punktestand.
- Mikrofon mit eingespeister WAV-Datei (synthetisches C4): Erkennung C4 262 Hz, Feedback je nach Aufgabe richtig,
  falsche Oktave oder andere Note; Stopp gibt das Mikrofon frei.
- Kalibrierung mit eingespeister WAV-Datei: Raumruhe −62 dBFS; A4 bei 436 Hz dreimal → Referenz 437,0 Hz;
  C4-Prüfung bestanden → gespeichert. Mit Ton in der Ruhephase → abgelehnt. Falsche Note bei der C4-Prüfung →
  nichts gespeichert.
- Lernstufen im Browser: je 40 Aufgaben pro Schlüssel in der Fünf-Finger-Lage nur C–G mit richtigem Finger;
  Oktave C4–C5; Stufe bleibt nach Neuladen.
- Spielstand im Browser: Serie/Rekord/heute zählen richtig, bleiben nach Neuladen (Serie startet neu);
  Notenname unter der Note an/aus, eigener Rekord ohne Namenshilfe.
- Liedmodus im Browser: Hänschen klein komplett über die markierten Tasten gespielt (1 Fehler → ★★☆, Bestwert
  gespeichert), linke Hand beginnt auf G3, Pause/Neu, hell und dunkel, Wechsel zurück zum Notenlesen.
- Zweihändiges Lied (3/4, 24 Takte, 68 Töne) per Import-Link geladen, mit beiden Händen fehlerfrei durchgespielt,
  nur rechte Hand (32 Töne); Formular: Fehlermeldung bei falscher Note, Speichern, Löschen.
- Durchlaufmodus (Ode an die Freude, geplante Anschläge im Browser): genau, +150 ms, −250 ms, +250 ms, ausgelassen,
  falsche Taste → Perfekt/Gut/Früh/Spät/Verpasst/Daneben wie berechnet, Exaktheit 88 % ★★☆.
- Klassik-Liste (6 Stücke, beide Hände), Für Elise im 3/8-Takt; „Anhören“ spielt mit Klang (Oszillatoren erzeugt),
  Tasten leuchten, Bildschirmtasten werden dabei nicht gewertet, Stopp/Ende/„Start“ danach.
- Eigene Lieder: Sichern als JSON-Download, Laden aus JSON und aus Textdatei mit `#lied=`-Link, nach Löschen des
  Speichers wiederhergestellt.
- Akkorde (gleichzeitige Töne beider Hände): ein erkannter Ton genügt, der zweite getippte Ton zählt nicht als Fehler.
- Notenblatt-Modus: Für Elise (3/8), Passacaglia (♭), Präludium gezeichnet; im Wartemodus nächster Ton blau,
  gespielte grün; im Durchlauf verpasste rot, Blatt scrollt zur aktuellen Zeile; nur rechte Hand → linke grau;
  hell und dunkel; Wahl bleibt nach Neuladen.
- Nachklang: nach „Richtig“ wird dieselbe Taste bei der nächsten Aufgabe ignoriert (Hinweis, kein Fehler, Serie bleibt).
- Mutopia-Stücke: Umsetzer prüft Raster, Taktzahl und Tonumfang; Notenblatt mit Vorzeichnung (g-Moll: zwei ♭),
  Haltebögen über das Zeilenende, Invention 13 mit Balken und Notenblatt angesehen.
- Rückmelde-Ton: falsch → tiefer Ton, richtig → zwei helle Töne, mit Haken „Ton“ aus → kein Ton.
- Volle Klaviatur: 88 Tasten A0–C8 passen ohne Scrollen auf 1280 px; Bildschirm-anlassen-Schalter vorhanden.
- Namenshilfe aus: Name erscheint erst nach dem richtigen Ton, keine Anleitungstexte.
- Dunkles Thema: folgt dem System bei „Automatisch“, Umschalter und Auswahl wirken und bleiben nach Neuladen;
  Vollbild an/aus (Chromium).
- Bundle als ES2019 geparst (für ältere Silk-Versionen).

## Noch am echten Klavier mit dem Fire-Tablet zu prüfen

Nicht simulierbar: echtes Tablet-Mikrofon, Silk, Raumakustik, echtes Klavier.

1. Seite in Silk öffnen, „Mikrofon starten“, Berechtigung erteilen. Pegel- und Hz-Anzeige (unter ⚙︎ einschaltbar, standardmäßig aus) reagiert auf Klatschen?
2. Kalibrierung komplett durchlaufen; angezeigte A4-Frequenz plausibel (meist 435–443 Hz)?
3. **Richtige Taste** → „Richtig“.
4. **Dieselbe Note eine Oktave höher** → „Richtiger Ton, falsche Oktave“, erkannt z. B. C5.
5. **Anderer Ton** → „Andere Note“.
6. **Stille** (eine Minute nichts spielen) → keine Wertung.
6a. **Notennamen laut sagen**, ohne zu spielen → höchstens „Nicht eindeutig erkannt“. Gleitende Sprechstimme wird
   verworfen (Tonhöhe muss vom Anschlag an stehen); ein lang gezogenes, gesungenes „Aaa“ kann aber als Ton zählen.
   Bitte beobachten, wie oft das beim normalen Sprechen passiert.
7. **Ausklingender Ton**: richtig spielen, Taste halten; die nächste Aufgabe darf nicht beantwortet werden.
8. **Dieselbe Taste zweimal neu anschlagen** (bei falscher Antwort): zweimal Feedback.
9. **Tiefe Basstöne G2–H2**: richtige Oktave? (Tablet-Mikrofone geben tiefe Grundtöne schwach wieder.)
10. Leises Spiel (piano): wird es noch erkannt, oder Kalibrierung wiederholen?
11. Stopp → Mikrofon-Symbol in der Statusleiste verschwindet.
11a. Vollbild-Taste in Silk: verschwinden Adress- und Statusleiste? Dunkles Thema gut lesbar am Notenpult?
12. Läuft es flüssig (Pegelanzeige ruckelt nicht)?
12b. **Zweihändig mit Mikrofon:** Wird der Ton der linken Hand erkannt, während die rechte noch eine lange Note hält?
12a. **Liedmodus mit Mikrofon:** gleiche Töne hintereinander (E E E in Jingle Bells) – wird jeder neue Anschlag
   gezählt? Kommt der Balken zuverlässig weiter, ohne dass ein Ton doppelt zählt?
12c. **Durchlaufmodus mit Mikrofon:** Erscheinen sauber im Takt gespielte Töne als *Perfekt/Gut*? Wenn fast alles
   *Spät* ist: ⚙︎ → Mikrofon-Verzögerung erhöhen (z. B. 100–150 ms).
12d. **Anhören auf dem Tablet:** Klingt der Klavierklang (Lautstärke des Tablets)? Läuft er synchron zu den Balken?
12d2. **MIDI-Import:** ⚙︎ → „Laden (Datei)“ mit einer .mid-Datei: Lied erscheint unter „Eigene Lieder“, Hinweise (Akkorde, Vorschläge, Tonumfang) plausibel?
12e. **Übertragung:** Datei per Bluetooth aufs Tablet geschickt und mit „Laden (Datei)“ geöffnet?
12f. **Zweihändig mit Mikrofon:** Werden gleichzeitige Töne beider Hände als ein Treffer gezählt?
12g. **Notenblatt auf dem Tablet:** Noten groß genug? Läuft der Positionsbalken flüssig, blättert es rechtzeitig?
12h. **Rückmelde-Ton mit Mikrofon:** Löst der eigene Ton der App eine falsche Wertung aus? (Soll nicht; 0,5 s Pause.)
12i. **Bildschirm anlassen:** Bleibt der Bildschirm in Silk beim Spielen an und geht etwa 2 Minuten nach dem letzten Ton (plus Abschaltzeit des Tablets) aus? Steht unter ⚙︎ „nicht unterstützt“?
12j. **Gehörtraining mit Mikrofon:** Wird der vorgespielte Ton der App fälschlich als Antwort gewertet? (Soll nicht; 1,5 s Pause.)
12k. **Begleitung mit Mikrofon:** Erzeugt die mitspielende Hand aus dem Lautsprecher „Daneben“-Meldungen? Mit Kopfhörer besser?
12l. **Tempo-Challenge:** Kommt die nächste Note schnell genug, zählt der Rekord?
12m. **Installieren:** Bietet Silk „Zum Startbildschirm hinzufügen“ an? Startet die App danach ohne Internet?
12n. **MusicXML/MXL:** Lässt sich eine Datei aus MuseScore laden (auch .mxl)? Stimmen Hände, Tonart und Auftakt?
12o. **Hanon/Tonleitern mit Mikrofon:** Werden schnelle Folgen (Sechzehntel bei Tempo 40, Achtel bei 70) sauber erkannt? Ab welchem Tempo nicht mehr?
12p. **Fingersätze:** Auf dem Tablet groß genug lesbar?
13. Kommt oft „Nicht eindeutig“ bei sauber gespielten Tönen? Dann sind die Stabilitätskriterien für dein Klavier zu
   streng (`src/audio/tracker.ts`: 5 Fenster innerhalb ±15 Cent, Drift max. 50 Cent) – Rückmeldung genügt.
