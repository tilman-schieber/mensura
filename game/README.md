# Mensura – Die fünf Urmaße (Spiel)

Web-Spiel zum [Spielkonzept](../konzept/spielkonzept.md). TypeScript + Phaser 4 + Vite.

## Starten

Voraussetzung: Node.js 20.19 oder neuer (getestet mit Node 22).

```sh
npm install
npm run dev        # Entwicklungsserver (mit --host, also auch vom Tablet im WLAN erreichbar)
npm run build      # Typprüfung + Produktions-Build nach dist/
```

Entwickler-Einstiege (nur im Entwicklungsmodus):

- `?puzzle=OreCartPuzzle` (oder `RailPuzzle`, `RoundingPuzzle`, `VaultPuzzle`, `ColossusScene`, `RomanPuzzle`, `BinaryPuzzle`, `FogBattleScene`, `MirrorWallPuzzle`, `SymmetryPuzzle`, `QuadPuzzle`, `CoordinatePuzzle`, `DoppelgangerScene`, `LengthPuzzle`, `ScalePuzzle`, `EstimatePuzzle`, `FerryPuzzle`, `BeetleScene`, `TilePuzzle`, `NetPuzzle`, `VolumePuzzle`, `PaintPuzzle`, `KubusScene`) startet ein Rätsel direkt, endlos viele Runden
- `?tage=3` stellt die Uhr drei Tage vor, um die verteilte Wiederholung zu testen (lässt sich mit `?test` kombinieren: `?test&tage=3`)
- `?test` lässt die Spielschleife auch in einem unsichtbaren Browser-Tab laufen (für automatisierte Tests)
- `window.game` ist die Phaser-Instanz

## Stand

Erster spielbarer Ausschnitt für Klasse 5, Herbst (Bildungsplan 3.1.1: Dezimalsystem, große Zahlen,
Zahlenstrahl, Runden):

0. **Titelbild** (`TitleScene`): Weiterspielen, neues Spiel, Spiel laden, Einstellungen. Die fünf
   Splitter kreisen um den Titel; geborgene leuchten. Vor dem ersten Spiel ein **Vorspann**
   (`PrologueScene`, gesprochen von der Erzählerin, überspringbar): die Urmaße steigen über dem Land
   auf, Vagor zerbricht sie, der Nebel kommt, Meisterin Elle bleibt.
1. **Avatar-Editor**: Frisur, Haarfarbe, Kleidung, Kleidungsfarbe, Name
2. **Eichstadt**: Meisterin Elle schickt die Spielfigur zur Mine
3. **Stellenstollen, äußere Ebene**: Vorarbeiter Brom und drei Stationen
   - **Erzloren** (Z1): Stellenwert-Blöcke laden; später bündeln und mit dem Spalthammer entbündeln
   - **Lorenbahn** (Z6): Lore an eine Zahl schieben oder ablesen, Skalen von 0–100 bis 0–1 000 000
   - **Haltestellen** (Z18): Runden auf Zehner bis Zehntausender, erst mit Bild, später ohne
4. **Der Erzkoloss** (Endgegner, `src/puzzles/ColossusScene.ts`): erscheint nach den drei Stationen.
   Drei Phasen ohne Zeitdruck: Rüstungsplatten (Stellenwert einer Ziffer), Felsbrocken (Runden),
   Stampfen (sichere Stelle am Zahlenstrahl). 3 Herzen; ohne Herzen beginnt nur die Phase neu.
5. **Tresor von König Durin** (Z2): Zahlen-Diktat mit eigenen Sprachaufnahmen, bis in die Billionen
6. Zurück zu Elle mit dem ersten Splitter, „Fortsetzung folgt“

**Stellenstollen, tiefe Ebene: das Rechenwerk** (Klasse 5, Winter; Aufzug rechts im Stollen,
`MineDeepScene`): öffnet sich nach dem Tresor.
Tüftlerin Grete, vier Stationen:
- **Das Rechenwerk** (`ColumnPuzzle`, Z12): schriftlich addieren (Übertrag selbst schieben) und
  subtrahieren (selbst entbündeln), Spalte für Spalte
- **Die Frachtwaage** (`MultiplyPuzzle`, Z12): schriftlich multiplizieren wie im Heft, Ziffer für
  Ziffer, Überträge klein notiert; bei zweistelligem Faktor Zeile für Zeile, dann zusammenzählen
- **Die Beute teilen** (`DividePuzzle`, Z12, Z21): schriftlich dividieren Schritt für Schritt
  (wie oft passt es, mal nehmen, abziehen, herunterholen), danach die Probe als schriftliche Multiplikation
- **Die Runentafel** (`TermPuzzle`, Z22–Z25): Fachbegriffe, Punkt vor Strich, Klammern setzen,
  Sachaufgabe als Term, geschickt rechnen
- **Finale: Der Zahlenautomat** am alten Tor (`AutomatonPuzzle`, Z27): Rückwärtsrechnen. Dahinter
  schläft der Primgolem (Klasse 6).

**Nebenaufgabe Ruine der Alten** (Eichstadt, Westweg; Z1: anderes Zahlsystem):
- **Tafel der Alten** (`RomanPuzzle`): römische Zahlen lesen und meißeln, bis 20 → 100 → 3 999
- **Leuchtsteine** (`BinaryPuzzle`): Zweiersystem mit Steinen 1, 2, 4, 8 …, erst mit, dann ohne Wertangabe
- Sind beide gelöst, öffnet sich das **Tor der Alten**: Die Stimme der Alten erzählt, wie das Urmaß der Zahl entstand, es gibt Lichtfunken und eine Messbuch-Seite, die Vagor hinter dem Siegel gelassen hat (mit einem Fehler beim Lesen römischer Zahlen).

**Nebelwesen** (Eichstadt, Ostweg; Z11 Kopfrechnen, `FogBattleScene`): Kommt man ihnen nahe,
beginnt ein kurzer Kampf. Jede Aufgabe hat vier Antworten, die falschen sind typische Fehler.
Zeitdruck ist im Menü abschaltbar. Besiegte Wesen kehren beim nächsten Betreten des Dorfs zurück.

**Spiegeltempel** (Klasse 5, Frühjahr; Südweg aus Eichstadt, `TempleScene`): öffnet sich, wenn das Rechenwerk wieder
läuft (sonst Nebel). Hüterin Lumen, vier Spiegel und das Prisma:
- **Spiegelwand** (`MirrorWallPuzzle`, R13): Spiegelbild auf dem Raster ergänzen; Achse senkrecht → waagerecht → schräg
- **Siegel der Symmetrie** (`SymmetryPuzzle`, R4): Achsen zählen, symmetrische Figuren finden, Punktsymmetrie
- **Haus der Vierecke** (`QuadPuzzle`, R6): benennen, Eigenschaften, Schlüssel/Schloss nach der Viereck-Hierarchie
- **Sternenkarte** (`CoordinatePuzzle`, R12): Punkte setzen/ablesen (mit Tauschfehler als Ablenker), Achsen in 2er/5er-Schritten, Viereck aus Punkten
- **Endgegner Spiegel-Doppelgänger** (`DoppelgangerScene`, R13): Spiegelbild vorhersagen, senkrechte/waagerechte Achse, Punktspiegelung
- Belohnung: Splitter der Form

**Riesental** (Klasse 5, Sommer; Nordweg aus Eichstadt, `ValleyScene`): öffnet sich nach dem
Spiegeltempel. Riesin Hanna (dreifache Größe), vier Stationen:
- **Skalenkappe** (`LengthPuzzle`, M5): Längen umrechnen, mm bis km, später Kommazahlen und gemischte Angaben; Einheitentreppe als Hinweis
- **Riesenwaage** (`ScalePuzzle`, M5M): Gewichtsstücke auflegen, bis die Waage im Gleichgewicht ist; g → kg → t
- **Schätzauge** (`EstimatePuzzle`, M6): Größenordnung schätzen (16 Alltagsdinge, Symbole in `public/assets/icons/estimate.png`)
- **Fährenuhr** (`FerryPuzzle`, M5Z): Wartezeiten und Ankunftszeiten, Eingabe in Stunden und Minuten
- **Endgegner Riesenkäfer** (`BeetleScene`): Schwachstelle in cm auf dem mm-Lineal treffen, kg ↔ g, Sekunden ↔ Minuten
- Belohnung: Splitter der Größe

**Würfelfestung** (Klasse 5, Sommer; mit dem Boot aus dem Riesental, `FortressScene`): fährt, wenn im Riesental
wieder jedes Maß stimmt. Baumeister Quadro, vier Stationen:
- **Fliesenhalle** (`TilePuzzle`, M13/M9): Fläche und Umfang von Rechtecken und L-Räumen, mit und ohne Raster
- **Faltstab** (`NetPuzzle`, R14): Würfelnetze erkennen, gegenüberliegende Flächen (`src/learn/cubeNets.ts` rollt einen Würfel übers Netz; findet genau die 11 Würfelnetze)
- **Würfellager** (`VolumePuzzle`, M15): Einheitswürfel zählen, a · b · c, Liter
- **Malerwerkstatt** (`PaintPuzzle`, M15): Oberfläche von Würfel und Quader, auch ohne Deckel; Netz als Hinweis
- **Endgegner Kubus-Wächter** (`KubusScene`): Schild-Fläche/Umfang, Schwachstelle gegenüber im Netz, Volumen
- Belohnung: Splitter des Raums. Damit ist die Geschichte von Klasse 5 abgeschlossen.

**Eichstadt, Aufgaben im Dorf:**
- **Dorfumfrage** bei Bürgermeister Rudolf (`SurveyPuzzle`, D1/D3/D4/D5): Strichliste aus der Urliste,
  Häufigkeitstabelle, Säulendiagramm zeichnen, Diagramme lesen (auch Maximum/Minimum, Mittelwert).
  Die Strichliste führt man nur beim ersten Mal von Hand, danach füllt sie sich animiert und man trägt
  nur die Tabelle ein. Zwei Aufgaben pro Besuch.
  Danach hängt eine ehrliche Umfrage neben Vagors Plakaten.
- **Miras Marktstand** (`MarketPuzzle`, Z11/M5G): Reicht das Geld (Überschlag), Wechselgeld,
  Stückpreise, Euro und Cent. Immer mit Cent, erst halbe Euro, dann 10-, dann 5-Cent-Schritte;
  beim Malnehmen höchstens 4 Stück zu höchstens 3 €
- **Elles Kartentisch** (`MapTablePuzzle`, R12): Orte von Eichstadt ins Koordinatensystem eintragen
  und ablesen; die Karte füllt sich nach und nach. Selbst vermessen und Maßstab kommen in Klasse 6.

**Spiegeltempel:** Das **Prisma** in der Mitte ist die fünfte Station (`LightBridgePuzzle`, R1):
Lichtbrücken parallel oder senkrecht ziehen und erkennen.

**Schriftliche Subtraktion:** Der Bildungsplan der Grundschule BW (3.2.1.2 (9)) lässt „Abziehen oder
Ergänzen“ offen. Das Rechenwerk kann beides; beim ersten Minus wählt das Kind an einem Beispiel,
was es kennt (`settings.subtraction` im Spielstand, änderbar unter Einstellungen).

**Klasse 5 laut Spielkonzept ist damit vollständig.** Aus dem Doppeljahrgang 5/6 des Bildungsplans
fehlen noch unter anderem Potenzen und Quadratzahlen (3.1.1 (14)), Dreiecksarten (3.1.3 (5)),
Körper benennen (3.1.3 (7)) und Kreise zeichnen; das Konzept legt sie in Klasse 6. Liegen sie an der
Schule in Klasse 5, lassen sie sich vorziehen.

**Nebel des Ungefähren** (`fogDensity()` / `clearFog()` in `WorldScene`): Jede Region ist grau
(Farbfilter der Kamera), bis ihr Splitter geborgen ist; dann kehrt die Farbe langsam zurück.
Eichstadt wird mit jedem abgegebenen Splitter farbiger.

**Die Geschichte der Brücke** (siehe [kritik.md](../konzept/kritik.md)): Nach jedem Endgegner spricht
Vagor aus dem Nebel (`vagorSays()`, die Welt verdunkelt sich). Durin gesteht, dass er den Splitter
gehortet hat; die Spiegel zeigen Vagor und Elle an der Großen Brücke; der Riesenkäfer ist Hannas
Marienkäfer Tupfi; Quadro hat Vagors Zitadelle gebaut. Am Ende von Klasse 5 gesteht Elle, dass sie
die Probe weggelassen hat.

**Nebenwege** (siehe [kritik.md](../konzept/kritik.md)): In jeder Region steht **Pi-mal-Daumen**, Vagors
Nebelkobold, und schummelt (`CheatPuzzle`, Thema je Region). Überall liegt eine versteckte Seite aus
**Vagors Messbuch** (`src/messbuch.ts`, `addPage()`), im Riesental im Mauseloch, das man nur mit der
Skalenkappe erreicht. Im Menü unter „Messbuch“ liest man die Seiten und findet Vagors Rechenfehler.
**Eichstadt** füllt sich mit jedem Splitter (Mira, Rudolf, Flora, Harald), erlöste Nebelwesen bleiben
als Schaf, Fuchs und Laterne. Einfache Holzschilder mit Ortsnamen (`addSign()`), in Eichstadt ein Wegweiser.
**Eule Pünktchen** bringt die Hinweise in allen Rätseln.

Endgegner mit Phasen erben von `BossScene` (Herzen, Lebensbalken, Zeitbalken, Treffer, Sieg).
**Zeit im Bosskampf:** Jede Aufgabe hat eine Zeit (Koloss 30 s, Käfer 35 s, Kubus 40 s,
Doppelgänger 15 s pro Runde). Läuft sie ab, erholt sich der Gegner um einen Treffer und es kommt eine
neue Aufgabe; man verliert nicht, braucht nur mehr Aufgaben. Abschaltbar mit „Zeitdruck im Kampf“.
Die Rätsel an den Stationen haben keinen Zeitdruck.
Das Ziffernfeld kann Kommazahlen (`createNumpad(…, { decimal: true, unit: 'cm' })`).

**Reihenfolge:** Die Orte öffnen sich nacheinander wie im Schuljahr (Stellenstollen → Rechenwerk →
Spiegeltempel → Riesental → Würfelfestung); in der Geschichte weicht der Nebel mit jedem geschafften Ort.
Die Schwierigkeit richtet sich nur nach dem Können (`getLevel` in `progress.ts`). Früher gab es
abzuhakende Schulthemen; das ist entfallen.

**Markierungen** (`Interactable.marker` in `WorldScene`): gelbes „!“ über allem mit etwas Neuem oder
einer offenen Aufgabe, „?“ über Elle, wenn ein Splitter abzugeben ist, rotes „!“ über Endgegnern.
Sie liegen in der Hud-Szene, damit der Nebel-Farbfilter sie nicht grau färbt. Das nächste antippbare
Ding in Reichweite leuchtet (Glow-Filter) und bekommt einen kleinen Pfeil. Geheimnisse wie Messbuch-
Seiten haben kein „!“, sie leuchten nur, wenn man davorsteht. Ortsnamen hängen drinnen als Plakette an
der Wand (`addPlaque`).

**Menü** (oben rechts oder Esc, `src/scenes/MenuScene.ts`): Links nur Handlungen (Weiterspielen,
Spielstände, Figur ändern, Einstellungen, Titelbild), rechts Reiter zum Nachschauen: **Übersicht**
(Ziel, Splitter der fünf Urmaße, Lichtfunken, Spielzeit), **Lernstand** pro Skill, **Messbuch** (sobald
eine Seite gefunden ist) und **Tagesaufgaben** (sobald es welche gibt). Beim ersten Durchspielen sind
es also nur zwei Reiter.

**Spielstände** (`src/save.ts`, `SlotScene`): drei Plätze in `localStorage`, einer ist aktiv. Die Welt
speichert alle drei Sekunden (Ort und Spielzeit), jede Story-Merker- und Lernstand-Änderung sofort.
Pro Platz: laden, speichern (auch in einen anderen Platz), löschen, als JSON-Datei sichern und
einlesen. `loadSave()`/`writeSave()` arbeiten immer auf dem aktiven Platz.

**Einstellungen** (`SettingsScene`): Dialoge vorlesen an/aus, Lautstärke, Vollbild; im laufenden Spiel
auch Zeitdruck im Kampf (gehört zum Spielstand). Stimme und Lautstärke gelten für alle Spielstände
(`mensura.prefs`).

**Tagesaufgaben (wie Daily Quests)** (`src/learn/review.ts`, Lernmodell in `src/learn/progress.ts`):
Sie beginnen erst, wenn die Geschichte von Klasse 5 durch ist (`DAILIES_AFTER`, Elle hat den vierten
Splitter). Beim ersten Durchspielen gibt es also keine blauen Zeichen, keinen zurückgekrochenen Nebel
und keine Menüseite dafür. Danach haben die Leute an jedem freigeschalteten Ort jeden Tag etwas zu tun.
Jeden Tag gibt es bis zu drei Aufgaben. Die Figur, die darum bittet, hat ein **blaues „!“**
(`Interactable.giver` in `WorldScene`; Brom, Grete, Lumen, Hanna, Quadro, Elle, Mira, Rudolf, Flora,
Harald, Pünktchen). Die Aufgabe liegt an einer Station: Dort ist der Nebel zurückgekrochen
(Schwaden und „≈“, `Interactable.review`). Ist die Station gelöst, schwebt über der Figur ein
**blaues „?“**; bei der Abgabe gibt es 5 Lichtfunken. Sind alle Aufgaben des Tages abgegeben,
gibt es 5 extra, und Tage in Folge zählen mit. Flora und Harald schicken einen in andere Regionen
(Riesenwaage, Malerwerkstatt). Pi-mal-Daumen belohnt sofort. Die Geschichte geht immer vor: Hat
eine Figur ein eigenes „!“ oder „?“, redet sie zuerst darüber.

Welche Orte drankommen, entscheidet die verteilte Wiederholung: Jeder Skill hat einen Abstand in
Tagen (1 → 2 → 5 → 12 → 28 → 60); gewusst heißt längerer Abstand, ein Fehler halbiert ihn. Zuerst
kommen die am längsten überfälligen Skills dran; ist nichts fällig, füllt das Spiel mit anderen
freigeschalteten Orten auf (möglichst bei verschiedenen Figuren). Was lange überfällig ist, verblasst:
Die Aufgaben werden langsam leichter (bis auf 60 % des alten Stands). Die Auswahl steht für den Tag
fest (`review` im Spielstand). **Eule Pünktchen** auf Elles Dach erzählt morgens, wer heute Hilfe
braucht; das Hud-Ziel zeigt „Tagesaufgaben 1 von 3“, sobald die Geschichte nichts anderes zu tun
hat; die Menüseite „Tagesaufgaben“ listet alles auf.

**Lichtfunken** (✦, oben links): +1 für jede gelöste Station, +5 pro abgegebener Tagesaufgabe, +5 Tagesbonus.

**Eichstadt ausbauen** (`BuildPuzzle`, Bauplätze in `VillageScene.plotOf()`): Wo Pflöcke und ein Seil
stehen, ist ein Bauplatz; ein „!“ erscheint, sobald die Funken reichen. Bürgermeister Rudolf erklärt das
Projekt, dann kommen zwei Rechenaufgaben, danach wird gebaut. Projekte öffnen sich mit den Splittern:
Blumenbeet (5 ✦, Kopfrechnen), Gemüsegarten mit Zaun (10 ✦, Rand des Gartens, schriftlich rechnen),
Laternen auf beiden Seiten des Wegs (15 ✦, Zaunpfahl-Problem: Laternen = Abstände + 1), Obstwiese
(20 ✦, Längen umrechnen), Vorratslager (25 ✦, Volumen und Oberfläche ohne Deckel). Für die alte Eiche
oben links fällt Harald den Baum, sobald er zurück ist.

**Lernstand im Menü** zeigt alle geübten Skills (zum Blättern), wie oft richtig, wie oft mit Hinweis und
wann jeder Skill wieder dran ist.

Jede Station besteht aus 3 Aufgaben mit zufälligen Zahlen. Die Schwierigkeit richtet sich nach dem
gespeicherten Können pro Skill (`src/learn/progress.ts`). Stationen lassen sich jederzeit wiederholen.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/main.ts` | Phaser-Konfiguration, Boot-Szene (lädt gemeinsame Assets, wählt Startszene) |
| `src/scenes/TitleScene.ts`, `SlotScene.ts`, `SettingsScene.ts`, `PrologueScene.ts` | Titelbild, Spielstände, Einstellungen, Vorspann |
| `src/scenes/flow.ts` | Übergänge zwischen Titelbild und Welt |
| `src/scenes/AvatarScene.ts` | Avatar-Editor |
| `src/scenes/HudScene.ts` | Ziel-Anzeige und Dialoge über der Welt (ohne Kamera-Zoom) |
| `src/world/WorldScene.ts` | Grundlage aller Orte: Laufen per Tippen mit Wegsuche oder Pfeiltasten, Figuren/Objekte antippen, Ausgänge, Rätsel starten |
| `src/world/terrain.ts` | Gelände aus PixelLab-Wang-Kachelsets (auch Felswände mit Vorderseite); weitere Sets als Auflagen darüber (Wasser, Pflaster, Blumen, Klippen) |
| `src/world/deco.ts` | Dekoration je Ort: Büsche, Blumen, Tiere, Säulen, Stalagmiten … (Bild, Zelle, gesperrt, Größe) |
| `src/world/pathfind.ts` | A*-Wegsuche |
| `src/world/VillageScene.ts`, `MineScene.ts`, `TempleScene.ts`, `ValleyScene.ts`, `FortressScene.ts` | die Orte mit ihrer Handlung: Eichstadt, Stellenstollen, Spiegeltempel, Riesental, Würfelfestung |
| `src/puzzles/PuzzleScene.ts` | Grundgerüst der Rätsel: Runden, Hinweis-Leiter, Lernfortschritt |
| `src/puzzles/*Puzzle.ts` | die Rätsel-Stationen |
| `src/puzzles/BossScene.ts`, `*Scene.ts` | Endgegner (Erzkoloss, Doppelgänger, Riesenkäfer, Kubus-Wächter) und Nebelwesen-Kampf |
| `src/puzzles/blocks.ts` | Stellenwert-Blöcke (im Code gezeichnet, damit jedes Kästchen stimmt) |
| `src/puzzles/rail.ts` | Lorenschiene als Zahlenstrahl |
| `src/learn/` | Skill-Katalog, Könnensstand mit verteilter Wiederholung (`progress.ts`), Nebel-Orte und Lichtfunken (`review.ts`), Zahl-Hilfen (Zahlwörter, Runden, Formatierung) |
| `src/avatar/` | Avatar-Varianten, Palettentausch |
| `src/ui/` | Schrift/Farben/Knöpfe, Dialogbox, Ziffernfeld, Sprachausgabe |
| `src/save.ts` | Spielstände im Browser: drei Plätze, Export/Import, Einstellungen |
| `src/story.ts` | Urmaße, Splitter-Zählung, Ortsnamen (für Titelbild und Spielstände) |
| `src/messbuch.ts` | Die Seiten aus Vagors Messbuch (Rechnung, Fehler, Vagors Satz) |
| `src/ui/screens.ts` | Nebel-Hintergrund, Rückfrage-Fenster, kurze Meldungen |
| `tools/build_avatar_sheets.py` + `avatar_characters.json` | Avatar-Spritesheets aus PixelLab bauen |
| `tools/fetch_assets.py` + `assets.json` | Kachelsets, Objekte und NPCs von PixelLab holen |

## Musik

Eigener kleiner Sequenzer auf Web Audio (`src/audio/music.ts`) mit synthetisierten Instrumenten im
Stil alter Konsolen (Rechteck-Lead, Flöte, Zupfen, Bass, Flächen, Glockenspiel, Schlagzeug, Amboss,
Uhrwerk-Ticken). Die Lieder stehen als Notendaten in `src/audio/songs.ts`: Melodien von Hand,
Begleitung, Bass und Schlagzeug aus der Akkordfolge. Jeder Ort hat ein eigenes Lied, dazu Titel,
Vorspann, Endgegner und eine Fanfare für jeden Splitter. Die Melodie des Spiegeltempels ist ihr
eigenes Spiegelbild (zweite Hälfte = erste Hälfte rückwärts).

**Nebel des Ungefähren:** In einer Region vor ihrem Splitter und im Kampf gegen Nebelwesen klingt die
Musik verstimmt, wacklig und dumpf, Begleitung und Schlagzeug treten zurück. Mit dem Splitter wird sie
wieder genau (`music.setFog`). In Eichstadt bleibt sie immer sauber.

**Eigene MIDI-Dateien:** `public/assets/music/<id>.mid` ersetzt das eingebaute Lied, siehe
`public/assets/music/README.md`. Lautstärke der Musik: Einstellungen.

## Grafiken

Alles Pixelart von PixelLab, außer den Stellenwert-Blöcken und der Schiene (im Code gezeichnet).
Die Schrift ist **Andika**, gemacht für Leseanfänger, mit eindeutigen Ziffern (2 ≠ Z).

### Gelände

Jeder Ort hat ein Grund-Kachelset mit zwei Geländearten (Wiese/Weg, Boden/Wand). Mehr Abwechslung
kommt durch **gestapelte Sets**: Teich, Pflasterplatz und Blumenwiese in Eichstadt, Fluss und Klippen
im Riesental, Spiegelbecken im Tempel, Grundwasser im tiefen Stollen sind eigene `Terrain`-Auflagen
mit eigenem Eckpunkt-Raster (`depth` über -1000, `skip` lässt Kacheln frei, die ganz aus dem
Grundgelände bestehen). Damit die Naht unsichtbar bleibt, sind die Sets bei PixelLab über
`base_tile_id` verkettet, das gemeinsame Gelände ist also pixelgleich. Die IDs der Grundkacheln stehen
in [`../konzept/grafik-ideen.md`](../konzept/grafik-ideen.md). Auflagen sperren ihre Zellen selbst
per `block()`, die Wegsuche kennt nur das Grundgelände.

Dekoration steht in `src/world/deco.ts`: je Ort eine Liste (Bild, Zelle, gesperrt, Größe), dazu
`DECO_ANIM` (Flackern, Picken, Atmen) und `SHADOW_KEYS` (welche Dinge einen Bodenschatten bekommen).
`WorldScene.ambient()` streut je Ort Partikel (Blätter, Pollen, Staub, Lichtstäubchen, Sand).

### Avatar

Alle 12 Kombinationen aus Frisur (kurz, Strubbelkopf, kurze Locken, lang, Zöpfe, große Locken) und
Kleidung (Tunika & Hose, Robe) sind eigene PixelLab-Figuren. Die Laufanimationen sind mit dem Modus
`skeleton-v3` erzeugt (die einfachen Vorlagen-Animationen hatten Fehlbilder). Die Figuren wurden mit
**Schlüsselfarben** erzeugt: Haare magenta, Kleidung grün. Im Spiel erkennt `palette.ts` diese Pixel
am Farbton und färbt sie in die gewählte Farbe um. Eine neue Farbe braucht deshalb keine neuen
Grafiken, nur einen Eintrag in `HAIR_COLORS` oder `CLOTH_COLORS`.

Spritesheet-Format: 4 Zeilen (Süd, Ost, Nord, West), Spalte 0 = Stehen, Spalten 1–6 = Laufen,
je 80 × 80 px (Figur zentriert).

`fetch_assets.py` braucht Pillow: `uv run --with pillow python3 tools/fetch_assets.py objects`.

```sh
python3 tools/build_avatar_sheets.py            # alle Avatar-Sheets
python3 tools/build_avatar_sheets.py kurz_robe  # eines
python3 tools/fetch_assets.py                   # Kacheln, Objekte, NPCs
```

## Sprachaufnahmen

Die Browser-Sprachausgabe fehlt auf manchen Systemen ganz (z. B. Chrome unter Linux ohne
speech-dispatcher). Der Tresor liest seine Codes deshalb mit **eigenen Aufnahmen** vor
(`public/assets/audio/codes/`, `src/ui/numberVoice.ts`). Jede Zahl ist am Stück gesprochen,
einmal normal und einmal langsam mit Pausen („drei Millionen, vierzigtausend, fünf“).
Aus Einzelwörtern zusammengesetzte Zahlen klangen unnatürlich, weil jedes Wort wie ein eigener
Satz betont wird. Deshalb gibt es einen festen Vorrat: 30 Codes je Stufe (`src/learn/vaultCodes.ts`),
aus dem der Tresor zufällig wählt.

Erzeugt mit der freien Offline-Stimme Piper (`de_DE-thorsten-high`). Neu erzeugen:

```sh
cd tools/tts
uv venv .venv && uv pip install --python .venv/bin/python piper-tts
mkdir -p models && cd models
curl -LO https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/thorsten/high/de_DE-thorsten-high.onnx
curl -LO https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/thorsten/high/de_DE-thorsten-high.onnx.json
cd ../../..
tools/tts/.venv/bin/python tools/tts/make_number_audio.py        # optional: Codes pro Stufe, z. B. 50
```

### Dialoge

Alle festen Dialogzeilen (`{ speaker: '…', text: '…' }` im Code) sind mit **Gemini-TTS** vertont
(`tools/tts/make_dialog_audio.py`, Modell `gemini-2.5-pro-preview-tts`). Damit jede Figur immer gleich
klingt:

1. **Feste Stimme und Charakter pro Figur** (`VOICES`), immer mit „Hochdeutsch ohne Akzent, natürliches
   Tempo“. Das neuere `gemini-3.8-flash-tts` liest solche Anweisungen mit vor und taugt dafür nicht.
2. **Prüfung durch ein zweites Modell** (`gemini-3.8-flash` hört zu): stimmt der gesprochene Text, gibt
   es einen Akzent (Muttersprache 1–5, nur 5 gilt), ist das Tempo normal, wurde etwas dazugesprochen?
   Fällt eine Aufnahme durch, wird sie neu gemacht (bis zu 4-mal), sonst bleibt die beste.
   Ergebnis: `tools/tts/qc-report.json`, schlechteste zuerst.
3. **Gleiches Tempo:** Jede Aufnahme wird per ffmpeg (`atempo`) auf das Zieltempo ihrer Figur gebracht
   (Zeichen pro Sekunde, in `VOICES`), damit niemand quälend langsam oder gehetzt spricht.

Nach Textänderungen einfach neu ausführen; es werden nur neue Zeilen aufgenommen, veraltete gelöscht.
Zeilen mit eingesetzten Werten haben keine Aufnahme; dafür springt die Browser-Stimme ein.

Schlüssel: `GEMINI_API_KEY=…` in `tools/tts/.env` (nicht im Git). Braucht nur Python 3 und ffmpeg.

```sh
python3 tools/tts/make_dialog_audio.py          # fehlende Zeilen
python3 tools/tts/make_dialog_audio.py --probe  # je Figur eine Hörprobe nach tools/tts/probe/
python3 tools/tts/make_dialog_audio.py --alle   # alles neu
```

Die Tresor-Codes (oben) bleiben bei Piper.
