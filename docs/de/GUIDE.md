# Handbuch für das Board

[English](../GUIDE.md) · [Español](../es/GUIDE.md) · [Deutsch](../de/GUIDE.md) · [Français](../fr/GUIDE.md) · [Italiano](../it/GUIDE.md) · [Português (Brasil)](../pt-BR/GUIDE.md) · [日本語](../ja/GUIDE.md) · [简体中文](../zh-CN/GUIDE.md)

[Startseite](../../README.md) · [Ein Plugin erstellen](PLUGINS.md) · [Demo aufnehmen](../DEMO.md)

## Erste Schritte

Starte Next Desk auf deinem Computer und öffne [das lokale Board](http://127.0.0.1:5178/). Falls du das Programm noch nicht hast, lade das Paket für dein System aus einem [erfolgreichen Build](https://github.com/RemakeLive/Next-Desk/actions/workflows/ci.yml) herunter. Entpacke beide Archive und lass den Ordner `plugins` neben der ausführbaren Datei liegen.

[Startansicht mit Audiosteuerung, Ordnern und Werkzeugen](https://remakelive.github.io/Next-Desk/de/demo.html?scene=board)

Öffne **Einstellungen → Board → Sprache**. Zur Auswahl stehen Spanisch, Englisch, Deutsch, Französisch, Italienisch, brasilianisches Portugiesisch, Japanisch und vereinfachtes Chinesisch. Der Browser speichert deine Auswahl. Die Beschriftungen der Vorlage wechseln die Sprache, deine eigenen Namen bleiben erhalten. Du kannst auf dem Handy und am Computer unterschiedliche Sprachen verwenden.

[Sprache und Einstellungen des Boards](https://remakelive.github.io/Next-Desk/de/demo.html?scene=settings)

Tippe zum Ausprobieren auf **Zähler**. Dabei geht kein Befehl an den Computer. Der kreisförmige Pfeil setzt den Zähler auf null zurück. Öffne **Medien**, um den Inhalt eines Ordners zu sehen. Kleine diagonale Pfeile kennzeichnen ganzseitige Ansichten. Mit **Zurück** gelangst du wieder zum Board.

## Eine Aktion finden oder hinzufügen

Mit **Einstellungen → Board → Board durchsuchen** findest du Tasten und Seiten. Auf der Tastatur geht das mit Strg+K oder ⌘K. Wenn du einen Treffer auswählst, siehst du seine Position, ohne ihn auszulösen. Über **Taste hinzufügen** durchsuchst du mit derselben Suchfunktion alle verfügbaren Aktionen für eine neue Taste.

| Ansicht | Funktion |
| --- | --- |
| Alle | Nach Namen, Feldern oder Befehlen in deiner Sprache, auf Spanisch oder auf Englisch suchen. |
| Favoriten | Aktionen aufrufen, die du mit dem Stern markiert hast. |
| Zuletzt | Die letzten acht Einträge aufrufen, die du in diesem Browser ausgewählt hast. |
| Plugins | Eine Gruppe wählen, die Trefferzahl prüfen und nach Aktion filtern. Der Pfeil führt zurück zur Plugin-Liste. |

Das Suchfeld ist ein Kombinationsfeld. Mit den Pfeiltasten gehst du die Treffer durch. Bild ab und Bild auf springen sechs Einträge vor oder zurück. Die Eingabetaste wählt den markierten Eintrag aus. Escape löscht den Suchtext. Bei leerem Feld führt Escape zurück zur Plugin-Liste oder schließt den Dialog. Tippe auf dem Handy ins Feld, wenn du die Tastatur brauchst.

| Eingabe auf Spanisch | Ergebnis |
| --- | --- |
| `micrfono` | Mikrofonaktionen, auch wenn ein Buchstabe und der Akzent fehlen. |
| `@obs grabacion -pausar` | Aufnahmeaktionen in OBS ohne Titel, die „pausar“ enthalten. |
| `@keyboard "atajo de teclado"` | Ein exakter Ausdruck im Tastatur-Plugin. |
| `@mixer volumen` | Einzelne Regler für Audio-Apps. |

Tippe zum Diktieren einer Suche auf das Mikrofon. Sonora zeigt Treffer ohne Wiedergabestart. Im Editor füllt das Diktat das Suchfeld aus. Der Browser kann einen Online-Sprachdienst nutzen. Im LAN über HTTP oder ohne Spracherkennung kannst du das Tastaturmikrofon nutzen oder tippen.

Gib im Sonora-Editor mindestens zwei Zeichen ein. Wähle einen Treffer mit Enter oder per Fingertipp aus, um Titel und Interpret zu übernehmen. Du kannst auch einen freien Suchtext speichern. Die Suche startet keine Wiedergabe.

[Plugin-Verzeichnis auf dem Handy](https://remakelive.github.io/Next-Desk/de/demo.html?scene=plugins) · [Filter für Aufnahmeaktionen in OBS](https://remakelive.github.io/Next-Desk/de/demo.html?scene=search)

## Bearbeiten auf kleinen Bildschirmen

Erstelle Seiten auf der Startseite. Bei mehreren Seiten kannst du mit den Pfeilen wechseln oder auf den Seitennamen tippen. Wische nach links für die nächste und nach rechts für die vorherige Seite. Auch ←/→, Bild auf/Bild ab, horizontales Scrollen oder Umschalt + Mausrad funktionieren. In Ordnern kannst du Unterordner anlegen.

In Ordnern und Plugins gehst du mit **Esc** oder einem horizontalen Wischen in beide Richtungen eine Ebene zurück. Beginne abseits der Bildschirmränder. Unter **Einstellungen → Board** kannst du die automatische Zurück-Taste auf diesem Gerät ausblenden. Sie ist standardmäßig sichtbar und erscheint wieder, wenn du Gesten deaktivierst. Öffne im Editor **Position** und tippe auf das Zielfeld. Das Zahnrad markiert die Einstellungen.

Öffne am Computer **Einstellungen → Board → Board bearbeiten**. Über das Kontextmenü einer Taste kannst du sie direkt bearbeiten. Ändere die Reihenfolge durch Ziehen oder mit Alt und den Pfeiltasten. Mit **Speichern** übernimmst du die Änderungen. Das X in der oberen Leiste verwirft den gesamten Entwurf.

Wähle auf schmalen Bildschirmen die Seite nach Namen und Nummer aus. Über das Ordnersymbol fügst du Ordner hinzu, über das Listensymbol Seiten. Das Reglersymbol öffnet die Optionen für Spalten, Seitenreihenfolge und Löschen. Die Startseite lässt sich nicht löschen. Auf dem Desktop erscheinen bis zu drei Seiten als Tabs. Bei mehr Seiten siehst du eine Auswahlliste. Auf einem per LAN gekoppelten Handy kannst du nur navigieren und die lokalen Einstellungen verwenden.

Du kannst die Taste **Einstellungen** verschieben. Sie bleibt immer erhalten. Wenn du lokale Tastenkürzel aktivierst, lösen die Tasten `1234`, `QWER` und `ASDF` die ersten zwölf Positionen aus. Die Plugin-Aktion **Tastenkürzel senden** übermittelt eine Tastenkombination an den Computer.

Der Editor verwendet den aktuellen Ordner oder die Startseite. Suche unter **Konfiguration** eine App oder Audiositzung und wähle einen Treffer aus. Unter **Aussehen** kannst du eine Farbe wählen, ein Symbol eingeben, ein Bild hochladen oder eine HTTPS-URL einfügen und auf den Importpfeil klicken. Die Galerie enthält wiederverwendbare Symbole. PNG, JPEG und WebP bis 5 MiB sind möglich. Blockiert eine Website den Download, lade die Datei selbst hoch. Die JSON-Sicherung enthält die gespeicherten Symbole.

[Editor mit Seitenoptionen](https://remakelive.github.io/Next-Desk/de/demo.html?scene=editor) · [Editor für das Design Indigo](https://remakelive.github.io/Next-Desk/de/demo.html?scene=theme)

## Design anpassen

Wähle unter **Einstellungen → Design** Minze, Indigo oder Grafit oder passe Hintergrund, Tasten, Akzentfarbe, Ecken und Abstand an. Du kannst Symbole einfarbig darstellen, Bewegungen reduzieren und das Design als JSON teilen. **Standard** setzt das Design zurück. Jeder Browser speichert deine Auswahl, auch im LAN. WindRust WASM kompiliert Farben und Maße im Browser. Die Systemeinstellungen für reduzierte Bewegung werden berücksichtigt.

## Ordner und Ansichten

In der Startvorlage enthält **Medien** die Tasten für Wiedergabe und Lautstärke. **Sonora**, **Serein** und **Monitor** öffnen ihre Ansichten direkt aus dem Raster. Mit **Zurück** gelangst du eine Ebene nach oben. Auch die Navigationstasten des Browsers funktionieren. Beim Neuladen bleibt der aktuelle Ordner oder die aktuelle Ansicht geöffnet.

[Ordner Medien mit Wiedergabe, Lautstärke und Zugriff auf Plugins](https://remakelive.github.io/Next-Desk/de/demo.html?scene=media)

Wechsle am Computer mit Strg+E, über **Einstellungen → Board → Board bearbeiten** oder per Rechtsklick auf eine Taste in den Bearbeitungsmodus.

- **Neuer Ordner → Tasten** gruppiert die ausgewählten Tasten in ihrer aktuellen Reihenfolge. Du kannst auch mit einem leeren Ordner beginnen. Über das Symbol für den geöffneten Ordner in der Ecke gelangst du direkt im Editor hinein und kannst dort einen weiteren Ordner anlegen.
- Ziehe eine Taste auf die Mitte eines Ordners, um sie dorthin zu verschieben. Lasse sie am Rand los, um die Reihenfolge zu ändern.
- **Neuer Ordner → Ansicht** fügt dem Raster eine Vue-Ansicht des gewählten Plugins hinzu. Name und Farbe lassen sich anpassen. Für Ansichten mit Parametern wählst du über **Taste hinzufügen** die Aktion des Plugins aus.
- **Gruppierung aufheben und Tasten behalten** verschiebt den Inhalt eine Ebene nach oben, wenn dort Platz ist und nur ein Link zum Ordner führt. Löschst du nur den Link, bleibt die Seite über die Seitenauswahl oder die Tabs im Editor erreichbar.

Schließe mit **Speichern** ab. Bei einem Update behalten gespeicherte Boards ihre Anordnung. Unter **Einstellungen → Board** kannst du die [Startvorlage](../../plugins/default.json) als Entwurf importieren.

### WebDeck v2 importieren

Wähle unter **Als Entwurf importieren** eine JSON-Datei mit `schema_version: 2` und `layout.folders` aus. Prüfe vor dem Öffnen des Entwurfs die Liste der ausgelassenen Einträge. Übernommen werden Ordner, ihre Links, Einstellungen, Vollbild, Neuladen, Zurück, freie Plätze, unterstützte Messwerte, Wiedergabe, Stummschaltung der Ausgabe, Lautstärkeänderungen in Fünferschritten, App-Lautstärke, unterstützte Tastenkombinationen und HTTP(S)-Links. Dunkle Farben werden an den Rasterhintergrund angepasst. Skripte, Zugangsdaten und Netzwerkeinstellungen bleiben außen vor. Exportiere dein eigenes Board, bevor du es ersetzt.

## Plugins

Öffne am Computer **Einstellungen → Plugins**, um Webpakete zu suchen, zu aktivieren, zu deaktivieren, zu installieren oder zu entfernen. Probiere [Fokus](../../examples/focus.ndplugin) mit **Datei installieren** aus. Prüfe die Aktionen und bestätige die Installation. Füge anschließend **Fokuszeit** hinzu und wähle die Dauer. Wie du eigene Plugins erstellst, steht im [Plugin-Handbuch](PLUGINS.md).

- Mit **Tastenkürzel senden** zeichnest du eine Tastenkombination für das aktive Fenster am Computer auf oder gibst sie ein. Unterstützt werden Strg, Alt, Umschalt und Meta mit Buchstaben, Ziffern, F1–F12 und Navigationstasten. Gib unter Wayland die Tastatur im Desktop-Portal frei. X11 erfordert `xdotool`, Windows nutzt SendInput und macOS benötigt die Berechtigung für Bedienungshilfen.
- **App öffnen** sucht installierte Programme nach Namen oder Kennung. Unter Linux nutzt die Suche grafische XDG-Einträge und `gtk-launch`, unter Windows das Startmenü und unter macOS die App-Pakete im Ordner „Programme“. Bei jedem Tastendruck prüft der Computer die Kennung erneut.
- Unter **Medien → Mixer** steuerst du Audiositzungen mit Schiebereglern, Fünferschritten und Stummschaltung. Auf einem älteren Board kannst du über **Taste hinzufügen** den **App-Mixer** ergänzen. Du kannst auch eine einzelne Taste für Lautstärke oder Stummschaltung speichern. Spiele beim Einrichten der Taste Ton ab, damit du die App findest. Linux nutzt `pactl` im JSON-Format. Windows nutzt die Core Audio-Sitzungen des Standardgeräts. Unter macOS lassen sich die laufenden Apps Musik und Spotify über „Automation“ steuern. Beim Stummschalten dieser beiden Player merkt sich Next Desk die bisherige Lautstärke im Arbeitsspeicher und setzt sie auf null.

- **Serein** zeigt den Anrufstatus sowie den Zustand von Mikrofon und Tonausgabe an, wenn das Serein-Symbol im Linux-Infobereich aktiv und `busctl` verfügbar ist. Du kannst beide Funktionen umschalten und das Fenster einblenden. Die unteren Tasten regeln unter Linux, Windows und macOS den Systemton. Gibst du diese Ansicht für ein Handy frei, lässt sich darüber auch das Serein-Mikrofon wieder einschalten.
- **Sonora** steuert die Wiedergabe, filtert die Warteschlange und sucht nach Titeln, Playlists, Alben oder Künstlern. Wähle einen Treffer, um ihn sofort oder als Nächstes abzuspielen oder zur Warteschlange hinzuzufügen. **Gespeicherte Suche öffnen** zeigt Treffer an, ohne die Wiedergabe zu starten. Auf dem Computer muss Sonora mit Protokoll 2 laufen. Über `SONORA_SOCKET` kannst du einen anderen Socket angeben.
- **Systemmonitor** zeigt die Messwerte des Computers an. Für CPU, Arbeitsspeicher, Benutzerlaufwerk, gesendete und empfangene Daten sowie die Uhr gibt es auch einzelne Tasten. Die Netzwerksummen umfassen alle Schnittstellen des Computers, einschließlich der virtuellen. Der freie Speicherplatz wird alle zehn Sekunden aktualisiert. Solange der Monitor geöffnet ist, zeigt er für CPU, RAM, GPU und VRAM den Verlauf der letzten zwei Minuten. Die Grafiksensoren hängen vom Treiber ab. Der Monitor fragt DRM unter Linux, NVIDIA SMI unter Linux und Windows, GPU-Engine-Zähler unter Windows und IOAccelerator unter macOS ab. Ein Strich steht für einen fehlenden Wert.
- **OBS Studio** bietet im Editor 14 Aktionen. Aktiviere dafür den Server für [OBS WebSocket v5](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md) und setze vor dem Start von Next Desk in dessen Umgebung `NEXT_DESK_OBS_PORT`. Wenn OBS eine Anmeldung verlangt, gib auch `NEXT_DESK_OBS_PASSWORD` an. Die Verbindung bleibt lokal. Das Passwort wird nicht im Board gespeichert.

**Gekoppelte Handys können alle gespeicherten Tasten auslösen**, auch Tastenkürzel und App-Starts. Die vollständige Mixer-Ansicht zeigt alle Audiositzungen und erlaubt Änderungen. Wenn du nur einen festen Pegel brauchst, speichere die Einzelaktion und entferne die Mixer-Ansicht. Prüfe vor dem Speichern die Aktionen importierter Boards. Speichere eine Sonora-Taste mit der Aktion **Player öffnen**, um die ganze Seite freizugeben. Wähle einen einzelnen Befehl, um den Zugriff auf die gespeicherte Konfiguration zu beschränken.

[Mixer mit simulierten Audiositzungen](https://remakelive.github.io/Next-Desk/de/demo.html?scene=mixer)

## Kompatibilität

| Hostsystem | Audio und Mikrofon | Wiedergabe |
| --- | --- | --- |
| Windows | Core Audio steuert die standardmäßigen Multimediageräte. | Medientasten des Systems. |
| Linux | `pactl` mit PulseAudio oder PipeWire mit PulseAudio-Unterstützung. | `gdbus` steuert den ersten MPRIS-Player der Sitzung. |
| macOS | `osascript` regelt den Ausgang und wechselt den Eingangspegel zwischen null und dem vorherigen Wert. Das Gerät muss diese Einstellung unterstützen. | Spotify oder Musik, in dieser Reihenfolge, wenn beide geöffnet sind. macOS kann nach der Berechtigung für Automation fragen. |

Unter macOS garantiert ein Eingangspegel von null bei externen Mikrofonen keine physische Stummschaltung. Next Desk kann nur einen Pegel wiederherstellen, den es während der Sitzung gespeichert hat. War das Mikrofon bereits auf null gestellt, passe zuerst den Eingangspegel im System an.

Zähler und Timer werden auf allen Geräten gemeinsam genutzt. Links und Vollbild öffnen sich in dem Browser, in dem du die Taste drückst. Zum Kopieren von Text brauchst du eine Berechtigung und einen sicheren Kontext wie localhost.

## Ein Handy koppeln

1. Öffne in [Next Desk auf dem Computer](http://127.0.0.1:5178) **Einstellungen → LAN**.
2. Wähle die private IPv4-Adresse in dem Netz, mit dem auch dein Handy verbunden ist, und einen freien Port zwischen 1024 und 65535. Tippe auf **LAN aktivieren**.
3. Tippe auf **Handy koppeln** und scanne den QR-Code. Er läuft nach 60 Sekunden ab und gilt nur einmal. Erstelle für jedes Gerät einen neuen Code.
4. **Zugriff widerrufen** beendet die Sitzungen und hebt die Einladung auf. Auch **Änderungen übernehmen** und **LAN deaktivieren** widerrufen die Zugriffe. Falls sich ein neuer Port nicht öffnen lässt, bleibt der bisherige aktiv.

Änderungen gelten sofort und bis zum Beenden des Prozesses. Beim Start lauscht der Server nur auf dem lokalen Computer, außer du aktivierst mit `--lan` alle verfügbaren privaten IPv4-Adressen. Nur der lokale Computer darf das Board bearbeiten, das LAN ändern und Einladungen ausstellen. **Verwende nur ein vertrauenswürdiges Netz**. Die Daten werden unverschlüsselt über HTTP übertragen. Gib den Port nicht im Internet frei. Gekoppelte Geräte können Tasten auslösen und ihren Inhalt lesen, auch Texte zum Kopieren. Speichere keine vertraulichen Daten.

Der Server verwendet weiterhin die Datei `~/.next-desk/board.json` der Vorversion im persönlichen Ordner des Benutzers. Den Pfad kannst du mit `NEXT_DESK_FILE` ändern, den Port mit `PORT`. Starte pro Datei nur eine Instanz. Bei einem Neustart gehen Zählerstände, Timer und Zugriffsrechte verloren. Auf dem Handy bleibt der Zugriff im Browser-Tab bis zu acht Stunden gespeichert.
