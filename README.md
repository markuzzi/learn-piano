# Notenlesen am Klavier

Kleine Browser-App zum Üben des Notenlesens am **akustischen Klavier**: Die App zeigt eine Note im Violin- oder
Bassschlüssel, du sagst ihren Namen laut und spielst sie. Über das Mikrofon prüft die App, ob die richtige Taste
**inklusive Oktave** getroffen wurde. Die Stimme wird nicht ausgewertet. Ohne Mikrofon kannst du die
Bildschirmklaviatur antippen.

**Online:** https://markuzzi.github.io/learn-piano/

- Rein clientseitig: kein Backend, kein Konto, kein Upload, keine Aufnahme. Das Audiosignal wird nur im Browser
  analysiert (Web Audio + [Pitchy](https://github.com/ianprime0509/pitchy)); gespeichert werden nur Stimmreferenz,
  Pegelschwelle und Modus im `localStorage`.
- Noten werden mit [VexFlow](https://www.vexflow.com/) als SVG gerendert.
- Deutsche Notennamen (H statt B), wissenschaftliche Oktavzählung: **mittleres C = C4**, A4 = A über dem mittleren C.

## Bedienung

1. Schlüssel wählen (Violin = rechte Hand, Bass = linke Hand, oder gemischt) und die Lernstufe:

   | Stufe | Violinschlüssel (RH) | Bassschlüssel (LH) |
   |---|---|---|
   | Fünf-Finger-Lage C (Start) | C4–G4, Finger 1–5 | C3–G3, Finger 5–1 |
   | Oktave C–C | C4–C5 | C3–C4 |
   | Klangraum 2 | C4–F5 | G2–C4 |

   Nur weiße Tasten. In der Fünf-Finger-Lage zeigt das Feedback auch den Finger (z. B. „RH 3“).
   **Namen anzeigen** (unter dem Notensystem) schreibt den Notennamen unter die Note – dann suchst du nur die Taste.
   Ist die Namenshilfe aus, erscheint der Name nach dem richtigen Ton.
2. **Mikrofon starten** tippen (der Browser fragt einmal nach der Berechtigung). **Stopp** gibt das Mikrofon frei;
   das passiert auch automatisch, wenn die App in den Hintergrund geht.
3. Note lesen, laut sagen, Taste einzeln und ohne Pedal anschlagen.
4. Feedback: „Richtig“ (nach gut einer Sekunde kommt die nächste Note), „Richtiger Ton, falsche Oktave“, „Andere Note“
   oder „Nicht eindeutig erkannt“. Die Klaviatur zeigt die gesuchte Taste (blau/grün) und die erkannte (rot).
   „Nicht eindeutig“ zählt nicht als Fehler.
5. Oben rechts: **☾/☀** schaltet zwischen hell und dunkel um, **⛶** schaltet Vollbild ein (✕ oder Zurück beendet es).
   Unter ⚙︎ → *Darstellung* lässt sich „Automatisch“ wählen: dann folgt die App der Systemeinstellung des Tablets.
6. **Spielstand** oben rechts: *Serie* = richtig beim ersten Versuch in Folge (ab 5 🔥), *Rekord* = beste Serie für
   die aktuelle Kombination aus Stufe, Schlüssel und Namenshilfe (wird beim Überbieten gefeiert), *heute richtig*.
   „Nicht eindeutig“ zählt nicht. Gesamtzahl und bester Tag stehen unter ⚙︎, dort lässt sich die Statistik löschen.
   Klingt die zuletzt richtig gespielte Taste noch nach und wird bei der nächsten Aufgabe erneut erkannt, wird das
   nicht gewertet („… klingt noch nach“); die App wartet auf den nächsten Anschlag.
   **Ton:** Mit Haken bei „Ton“ gibt es bei richtig einen kurzen hellen, bei falsch einen tiefen Ton (abschaltbar,
   auch unter ⚙︎).
7. Unten rechts die Pegel- und Hz-Anzeige (unter ⚙︎ einschaltbar, standardmäßig aus): Pegel (roter Strich = Schwelle), Hz, erkannte Note mit Cent-Abweichung.
   Abschaltbar unter ⚙︎.

### Übungsarten im Notenlesen (Auswahl in der Kopfzeile)

- **Noten lesen:** eine zufällige Note der gewählten Stufe.
- **Problemnoten:** dieselben Noten, aber die mit vielen Fehlern oder langer Antwortzeit kommen häufiger. Die Statistik
  entsteht in allen Einzelnoten-Übungen (letzte ca. 20 Versuche je Note) und steht im Fortschritts-Dialog.
- **Tempo-Challenge:** 60 Sekunden, so viele Noten wie möglich; die Zeit läuft ab dem ersten Ton oder „Los“.
  Rekord je Stufe, Schlüssel und Namenshilfe.
- **Vorzeichen ♯ ♭:** auch schwarze Tasten, als erhöhter oder erniedrigter Ton notiert (Fis/Ges, B/Ais …).
- **Intervalle:** zwei Noten nacheinander spielen; der Intervallname (Terz aufwärts …) wird angezeigt.
- **Gehörtraining:** „Ton hören“ spielt einen Ton der Stufe, du suchst ihn auf dem Klavier; nach einem Fehlversuch
  sagt die App „zu tief“ oder „zu hoch“. Während die App spielt, hört das Mikrofon weg.

### Tagesziel und Fortschritt (Knopf „x/10 min“ in der Kopfzeile)

Gezählt wird die Zeit, in der wirklich gespielt wird (Pausen über 45 s zählen nicht). Der Dialog zeigt Tagesziel
(5–60 min), Tage in Folge, einen Kalender der letzten fünf Wochen, je Lied und Hand das beste Ergebnis (Sterne,
Exaktheit) mit „zuletzt geübt“ und die aktuellen Problemnoten. Alles liegt nur im localStorage dieses Geräts.

### Als App installieren (PWA)

Im Browser-Menü „Zum Startbildschirm hinzufügen“ bzw. „App installieren“ (wo der Browser es anbietet, erscheint
unter ⚙︎ ein Knopf). Ein Service Worker (`sw.js`, beim Build erzeugt) legt alle Dateien in den Cache; danach startet
die App auch ohne Internet. Updates kommen beim nächsten Start mit Netz.

### Lieder (Tab „Lieder“)

Farbige Balken mit dem Notennamen fallen auf die Klaviatur zu; die Zieltasten leuchten. Standardmäßig **läuft das
Lied durch** und wartet nicht: ein Ton zählt, wenn er bis etwa ⅓ Sekunde zu früh oder zu spät kommt. Kurz über dem
Balken steht die Bewertung (*Perfekt* ±90 ms, *Gut* ±180 ms, *Früh*/*Spät*, *Verpasst*, *Daneben* bei falscher
Taste). Am Ende: **Exaktheit in %** (Perfekt 100, Gut 75, Früh/Spät 50, Verpasst 0, je falscher Ton −25), Sterne
(★★★ ab 90 %, ★★ ab 70 %), mittlere Abweichung („eher zu früh/spät“); der Bestwert je Lied und Hand wird gespeichert.
Mit Haken bei **„Warten“** hält jeder Balken an der Klaviatur, bis die Taste gespielt ist (Sterne nach Fehlern).
Tempo per Regler, „Linke Hand“ spielt einhändige Lieder eine Oktave tiefer. Die Verzögerung des Mikrofons wird
abgezogen (⚙︎ → „Mikrofon-Verzögerung“, Standard 60 ms; erscheinen Mikrofon-Töne immer als *Spät*, Wert erhöhen).

| Lied | Stufe |
|---|---|
| Hänschen klein, Ode an die Freude, Jingle Bells (Refrain) | Fünf-Finger-Lage C |
| Alle meine Entchen, Morgen kommt der Weihnachtsmann | Oktave C–C |
| Ode an die Freude (beide Hände) | Fünf-Finger-Lage C, beide Hände |

**Klassik** (beide Hände, gemeinfrei):

- *Aus dem Mutopia-Projekt (mutopiaproject.org), Note für Note aus den dortigen MIDI-Dateien übernommen:*
  Präludium in C (BWV 846, vollständig), Menuett in G (BWV Anh. 114, vollständig), Menuett in g-Moll (BWV Anh. 115),
  Musette in D (BWV Anh. 126), Polonaise in g-Moll (BWV Anh. 119), Inventionen Nr. 4, 8, 13 und 14.
  Erzeugt mit `python3 tools/convert.py <Ordner mit .mid/.ly> out.json` → `src/mutopia-songs.ts`. Je Hand ein Ton:
  bei Akkorden (meist nur der Schlussakkord) rechts der höchste, links der tiefste Ton; Verzierungen und Vorschläge fehlen.
  Nur als „Public Domain“ gekennzeichnete Vorlagen.
- Für Elise (Beethoven; Thema und erster Zwischenteil, Form A A B A), mit der Mutopia-Ausgabe verglichen.
- Eigene vereinfachte Fassungen: Kanon in D (Pachelbel), Passacaglia (nach Händel), Gymnopédie Nr. 1 (Anfang, Satie).

Geschützte Werke (z. B. Einaudi, Tiersen, Yiruma, Zimmer, Senneville) sind bewusst nicht enthalten – sie lassen sich
aus eigenen Noten privat als „Eigenes Lied“ eingeben.

**♫ (Notenblatt)** schaltet von den fallenden Balken auf echte Noten um: Klaviersystem mit Violin- und
Bassschlüssel, Taktangabe, Vorzeichen, Pausen und Balken. Der nächste Ton ist blau, gespielte Töne grün, verpasste rot,
die nicht geübte Hand grau; ein Balken zeigt die Position, das Blatt blättert zeilenweise mit. Funktioniert im
Durchlauf, mit „Warten“ und beim Anhören. Die Wahl bleibt gespeichert.

**▶ (Anhören)** spielt das gewählte Lied mit einfachem Klavierklang (Web Audio) vor, beide Hände, im eingestellten
Tempo; die Balken laufen mit und die Tasten leuchten. Dabei wird nichts gewertet. „Start“ beginnt danach das eigene Spiel.

**Zweihändige Lieder** (blau = rechte Hand, lila = linke Hand): wählbar *Beide Hände*, *Nur rechte* oder *Nur linke
Hand*; die andere Hand läuft dann blass als Begleitung mit. Gleichzeitige Töne werden nacheinander gespielt.

**Eigene Lieder** (z. B. aus dem Lehrbuch): „＋“ (Eigenes Lied) öffnet ein Formular für Titel, Tempo, Takt und die Töne beider
Hände. Sie werden **nur auf diesem Gerät** gespeichert (localStorage), nicht im öffentlichen Code – geschützte
Bearbeitungen aus Lehrbüchern gehören deshalb hierhin. Ein Link der Form `…/learn-piano/#lied=…` importiert ein Lied
direkt; der Teil nach `#` wird vom Browser nie an einen Server gesendet.

**Auf ein anderes Gerät übertragen** (z. B. vom Handy aufs Tablet ohne E-Mail): ⚙︎ → „Sichern (Datei)“ lädt alle
eigenen Lieder als `klavier-lieder-DATUM.json` herunter. Die Datei per Bluetooth („Teilen → Bluetooth“) oder mit
einer App wie LocalSend aufs Tablet schicken, dort ⚙︎ → „Laden (Datei) …“ und die Datei auswählen (meist im Ordner
*Download* oder *Bluetooth*). Eine Textdatei mit `#lied=`-Links wird ebenfalls gelesen. Gleichnamige Lieder werden ersetzt.

**Abschnitt üben (⟲):** Takte von–bis wählen; mit „Wiederholen“ läuft der Abschnitt in Schleife, auf Wunsch wird
das Tempo nach jedem sauberen Durchgang (ohne Fehler bzw. Exaktheit ≥ 90 %) um 5 erhöht. Abschnitte ändern keine Bestwerte.

**Begleitung (♪):** Bei zweihändigen Liedern und einer einzelnen Hand spielt die App die andere Hand leise mit.
Das Mikrofon hört den Lautsprecher mit; Töne, die gerade als Begleitung klingen, werden deshalb nicht als gespielt
gewertet. Am zuverlässigsten mit Kopfhörer.

**Blattspiel:** Vier Einträge in der Liedliste erzeugen zufällige achttaktige Stücke aus Stammtönen (drei Stufen und
beide Hände). „Neu“ würfelt ein neues Stück; das Notenblatt wird dabei eingeschaltet.

**Technik-Übungen** (eigene Gruppen in der Liedliste, mit allen Liedfunktionen: Warten, Schleife, Tempo, Anhören):
- *Tonleitern:* C, G, D, A, E, F, B-Dur und a-, e-, d-Moll (harmonisch), eine Oktave auf und ab, mit Standardfingersatz.
- *Akkordbrechungen:* Dreiklänge über eine Oktave (sechs Dur-, drei Moll-Tonarten).
- *Fingerübungen (Hanon):* neun Übungen aus Ch.-L. Hanon, „Der Klaviervirtuose“, Teil 1 (1873, gemeinfrei):
  Nr. 1, 2, 3, 4, 7, 8, 11, 14, 16. Figuren und Fingersätze werden aus den Mustern erzeugt, hier über eine Oktave
  (links ab C3, rechts ab C4; das Original läuft über zwei Oktaven ab C2/C3). Die Originalgestalt des Generators
  wurde Ton für Ton gegen die Mutopia-Ausgabe geprüft.
- *Skalen zum Improvisieren:* C-Dur- und a-Moll-Pentatonik, Blues-Tonleiter in A und C (ohne festen Fingersatz).

**Fingersätze im Notenblatt:** kleine Ziffern (1 = Daumen) über der rechten bzw. unter der linken Hand – bei den
Technik-Übungen fest hinterlegt, sonst automatisch, wenn eine Hand das ganze Stück in einer Fünf-Finger-Lage bleibt.
Abschaltbar unter ⚙︎. Eigene Lieder und die klassischen Stücke mit Lagenwechsel haben (noch) keine Fingersätze.

**Fehlerstellen:** Nach jedem ganzen Durchgang merkt sich die App die Fehler je Takt (je Lied und Hand; Älteres
verblasst). Das Ergebnis bietet „Takt x–y üben“ an und startet die Stelle als Schleife; im Dialog „Abschnitt üben“
steht die gemerkte Fehlerstelle ebenfalls bereit.

**Lernpfade** (im Fortschritts-Dialog): drei feste Reihenfolgen – „Noten lesen und erste Lieder“, „Beide Hände
zusammen“, „Technik“. „Los“ stellt Übung bzw. Lied und Hand ein. Ein Schritt gilt als geschafft, sobald der
gespeicherte Rekord (Serie, Tempo-Challenge) bzw. zwei Sterne im Lied erreicht sind.

**MusicXML-Import:** „Laden (Datei) …“ liest auch `.musicxml`/`.xml` und komprimierte `.mxl` (z. B. aus MuseScore):
Tonhöhen in der notierten Schreibweise, Hände nach System 1/2, Taktart, Tonart, Tempo, Haltebögen und Auftakt.
Akkorde und Mehrstimmigkeit werden auf einen Ton je Hand gekürzt, Vorschläge entfallen, Wiederholungen werden nicht
ausgeschrieben. `.mxl` braucht einen Browser mit `DecompressionStream`; sonst unkomprimiert speichern.

**MIDI-Import:** ⚙︎ → „Laden (Datei) …“ liest auch `.mid`-Dateien (z. B. gemeinfreie Stücke von mutopiaproject.org) und
legt sie als eigenes Lied an – rein im Browser, nichts wird hochgeladen. Akkorde werden auf einen Ton je Hand reduziert
(rechts der oberste, links der unterste), Vorschläge entfallen, das Raster ist die 32stel; die Meldung nach dem Laden
nennt, was vereinfacht wurde. Eine Spur wird bei C4 auf zwei Hände geteilt.

Weitere gemeinfreie Lieder: in `src/songs.ts` als Text eintragen, z. B. `C4 D4 E4:2 | P:1 ...` (Name mit Oktave, `:Schläge`,
`P` = Pause, `|` = Taktstrich). Die Tests prüfen Tonumfang und Taktlängen.

### Weitere Einstellungen (⚙︎)

- **Bildschirm beim Üben anlassen:** hält den Bildschirm an, solange geübt wird – also solange in den letzten
  zwei Minuten ein Ton am Mikrofon ankam, getippt wurde oder ein Lied lief. Danach geht er wie gewohnt aus, damit ein
  vergessenes Tablet nicht leerläuft (Screen Wake Lock; steht dort „nicht unterstützt“, die Bildschirm-Abschaltzeit
  in den Tablet-Einstellungen erhöhen).
- **Volle Klaviatur A0–C8:** zeigt alle 88 Tasten (schmaler) statt C2–E6. Die Mikrofon-Erkennung ist davon unabhängig.

### Kalibrierung (⚙︎ → Kalibrieren …)

1. **Raumruhe**: 3 s still sein → Pegelschwelle (Ruhepegel + ca. 10 dB). Ist dabei ein Ton zu hören oder der Raum
   zu laut, wird wiederholt.
2. **A4** dreimal einzeln ohne Pedal spielen → Median als Stimmreferenz in Hz. Liegen die drei Messungen mehr als
   15 Cent auseinander (oder war es nicht A4), wird nichts gespeichert und wiederholt.
3. **C4** einmal spielen → prüft, ob die Oktave richtig erkannt wird. Erst dann wird gespeichert.

Standard ohne Kalibrierung: A4 = 440 Hz. „Zurücksetzen“ stellt den Standard wieder her.

## Entwicklung

```
npm install
npm run dev        # http://localhost:5173 – Mikrofon funktioniert auf localhost ohne HTTPS
npm test           # Unit-Tests (Vitest)
npm run build      # statische Dateien nach dist/
```

Aufbau:

| Datei | Inhalt |
|---|---|
| `src/notes.ts` | Notenlogik: MIDI, deutsche Namen, Frequenz ↔ Note, Übungsbereiche, Bewertung |
| `src/audio/analyze.ts` | Pegel (RMS) und Tonhöhe (Pitchy/MPM) eines Messfensters – ohne Browser-API |
| `src/audio/tracker.ts` | Anschlagserkennung, Stabilitätsprüfung, ein Ergebnis pro Anschlag |
| `src/audio/mic.ts` | getUserMedia + AnalyserNode, Start/Stopp |
| `src/notation.ts` | Lied → Takte, Notenwerte, Pausen und Haltebögen für das Notenblatt |
| `src/ui/sheet.ts` | Notenblatt-Ansicht (VexFlow), Farben und Positionsbalken |
| `src/songs.ts` | Lieder, Melodie-Parser, Wartemodus und Sterne |
| `src/own-songs.ts` | Eigene Lieder: lokal speichern, prüfen, Import-Link |
| `src/stats.ts` | Serie, Rekorde, Tageszähler |
| `src/calibration.ts` | Schwelle aus Raumruhe, A4-Median, Widerspruchs- und C4-Prüfung |
| `src/ui/*`, `src/main.ts` | Oberfläche: Notensystem, Klaviatur, Kalibrierassistent |

### Auf dem Tablet per HTTPS öffnen

Das Mikrofon gibt es im Browser nur in einem *sicheren Kontext* (HTTPS oder localhost).

- **Am einfachsten:** die GitHub-Pages-Adresse oben öffnen. Jeder Push auf `main` testet, baut und veröffentlicht
  (`.github/workflows/pages.yml`). Einmalig im Repo einschalten: *Settings → Pages → Source: GitHub Actions*.
- **Lokaler Stand im WLAN:** `npm run dev:https` startet Vite mit selbstsigniertem Zertifikat auf allen
  Netzwerkschnittstellen. Auf dem Tablet `https://<IP-des-Rechners>:5173` öffnen und die Zertifikatswarnung
  bestätigen („Erweitert → Weiter“).
- **Alternativ per USB:** USB-Debugging am Tablet aktivieren, am Rechner `adb reverse tcp:5173 tcp:5173`, dann auf dem
  Tablet `http://localhost:5173` öffnen – localhost gilt als sicher.

### Hinweise zum Fire-Tablet

- Der vorinstallierte Browser ist **Silk** (basiert auf Chromium). Der Build zielt auf ES2019/Chromium 79, damit auch
  ältere Silk-Versionen den Code ausführen. Mikrofonfreigabe in Silk: beim ersten Start „Zulassen“, sonst
  *Silk → Einstellungen → Website-Einstellungen → Mikrofon*. Silk über den Appstore aktuell halten.
- Tablet aufs Notenpult stellen, Mikrofon (meist an der Oberkante) nicht abdecken.
- Hochformat geht auch; dann scrollt die Klaviatur.

## Grenzen des MVP

Eine Note zur Zeit, keine Akkorde, kein MIDI, keine Vorzeichen, kein Zeitdruck, keine Kalibrierung pro Taste.
Lang gezogene, gesungene Vokale können als Ton zählen (normales Sprechen wird verworfen). Mit gehaltenem Pedal oder nachklingenden Nachbartönen kann die Erkennung „nicht eindeutig“ melden oder sich irren.
