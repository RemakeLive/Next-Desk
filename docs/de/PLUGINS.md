# Ein Plugin für Next Desk erstellen

[English](../PLUGINS.md) · [Español](../es/PLUGINS.md) · [Deutsch](../de/PLUGINS.md) · [Français](../fr/PLUGINS.md) · [Italiano](../it/PLUGINS.md) · [Português (Brasil)](../pt-BR/PLUGINS.md) · [日本語](../ja/PLUGINS.md) · [简体中文](../zh-CN/PLUGINS.md)

Ein Plugin kann Befehle für die Tasten registrieren, das Raster durch eine eigene Seite ersetzen oder beides kombinieren. Die Taste **Zurück** gehört zum Host. So kannst du selbst dann zurückkehren, wenn die Kompilierung der Komponente fehlschlägt. Auch Escape schließt die Seite.

| Beispiel | Oberfläche | Grenzen auf dem Host |
| --- | --- | --- |
| [Sonora](../../plugins/sonora/) | Player, Suche, Warteschlange und gespeicherte Suchanfragen. | [Adapter für Protokoll 2](../../server/sonora.rs) über einen Unix-Socket oder eine Named Pipe unter Windows. Bis zu 100 kommende Titel und 40 Suchtreffer. Der Server behält den Link und akzeptiert bis zu zehn Minuten lang eine temporäre Kennung, um genau den gewählten Treffer anzusteuern. |
| [Serein](../../plugins/serein/) | Mikrofon, Tonausgabe, Gesprächsstatus und Systemlautstärke. | [Linux-Infobereich](../../server/serein.rs) und die im Manifest deklarierten nativen Audiofunktionen. |
| [Monitor](../../plugins/monitor/) | CPU-Verlauf, Arbeitsspeicher, Laufwerk, gesamter Datenverkehr und Laufzeit. | Eine interne Abfrage zusammengefasster Messwerte ohne Prozessnamen oder Pfade. |
| [OBS Studio](../../plugins/obs/) | Vierzehn Befehle und eigene Felder für Szene und Tastenkürzel. | Der [OBS-Client](../../server/obs.rs) verbindet sich über die lokale Loopback-Schnittstelle. Er akzeptiert nur Befehle gespeicherter Tasten. |

[Sonora-Seite mit simulierter Warteschlange](https://remakelive.github.io/Next-Desk/de/demo.html?scene=sonora)

## Installation über den Browser

Wähle unter **Einstellungen → Plugins → Datei installieren** ein JSON-Manifest oder die beiden Dateien `manifest.json` und `Panel.vue` zusammen aus. Du kannst beides auch als JSON in einer `.ndplugin`-Datei mit den Eigenschaften `manifest` und `panel` (Vue-Quelltext) verteilen. Das [Fokus-Beispiel](../../examples/focus.ndplugin) enthält ein Schema für die Minutenzahl und eine Ansicht mit Pausenfunktion. Der Timer dieses Beispiels läuft nur, solange die Ansicht geöffnet ist.

Das Installationsprogramm kompiliert die Komponente, bevor es um Bestätigung bittet. Installiere nur vertrauenswürdigen Code. Die Weboberfläche akzeptiert `view`, `blank`, `counter`, `clock`, `timer`, die Messwerte aus der Monitortabelle und `monitor.read`. Für Tastatur, Programmstart, Mixer, OBS und andere native Funktionen musst du das Manifest im Verzeichnis des Hosts installieren. Es werden keine ausführbaren Dateien heruntergeladen.

Der Server speichert Installationen und deaktivierte Plugins neben dem Board in `board.json.plugins.json`. Zulässig sind 64 Pakete, 256 KiB pro Manifest, 512 KiB pro Komponente und insgesamt 8 MiB. Kennungen müssen eindeutig sein. Beim Deaktivieren oder Entfernen eines Plugins prüft der Server alle gespeicherten Ordner. Fehlt eine Aktion, bleibt der bisherige Katalog aktiv. Gekoppelte Handys können den Katalog nicht ändern.

## Eine Erweiterung registrieren

[Rust](../../server/plugins.rs) erkennt die Plugin-Ordner neben der ausführbaren Datei. Über `NEXT_DESK_PLUGINS` kannst du ein anderes Stammverzeichnis festlegen. Die optionale Datei `default.json` in diesem Verzeichnis definiert das Startraster, wenn noch kein gespeichertes Board vorhanden ist. Bei einem leeren Verzeichnis enthält das Board nur die geschützte Taste „Einstellungen“. Die JSON-Datei des Boards enthält Verweise auf Aktionen und die zugehörigen Parameter.

1. Speichere dieses Manifest als `plugins/demo/manifest.json`. Verwende eindeutige Kennungen. Eine Aktion mit `handler: "view"` öffnet die Plugin-Seite mit der Konfiguration der Taste. Für ein Paket ohne Seite setzt du `panel: false`. Aktionen mit `internal: true` sind Aufrufen von einer Seite aus vorbehalten.

```json
{
  "id": "demo",
  "version": 1,
  "panel": true,
  "title": { "es": "Demo", "en": "Demo" },
  "messages": {},
  "fields": {
    "note": {
      "type": "string", "required": true, "maxLength": 120,
      "title": { "es": "Texto", "en": "Text" }
    }
  },
  "actions": [
    { "id": "demo.show", "handler": "view", "fields": ["note"],
      "title": { "es": "Mostrar nota", "en": "Show note" } }
  ]
}
```

2. Erstelle `plugins/demo/Panel.vue`. Nur das Modul `vue` lässt sich importieren. Gib WindRust-Klassen als Literale an. Der Host übergibt die Eigenschaften `messages` mit den Übersetzungen, `invoke` für erlaubte Operationen, `action` mit der Kennung und `config` mit den Parametern.

```vue
<script setup>
const props = defineProps(['config'])
</script>
<template>
  <main class="grid h-screen place-items-center text-3xl">{{ props.config.note || 'Demo' }}</main>
</template>
```

3. Öffne am Computer **Einstellungen → Plugins → Plugins neu laden**. Rust prüft Manifeste, Kennungen und die Kompatibilität mit dem Board, bevor es den gesamten Katalog veröffentlicht. Lehnt Rust die Änderung ab, bleibt der bisherige Katalog in der Sitzung erhalten. Korrigiere die Dateien vor dem Neustart. Der Browser kompiliert die Komponente beim Öffnen.
4. Suche unter **Einstellungen → Board → Taste hinzufügen** nach **Show note** (auf Spanisch **Mostrar nota**), gib den Text ein und speichere die Taste. Um ein Plugin zu entfernen, lösche zuerst seine gespeicherten Tasten. Entferne dann den Ordner und lade den Katalog neu.

Du kannst Seiten hinzufügen und registrierte Operationen wiederverwenden, ohne Next Desk neu zu kompilieren. Für native Funktionen wie Audio, Sonora, OBS und das Abrufen von Messwerten gibt es eigene Rust-Adapter. Für eine neue Systemoperation musst du deren Adapter implementieren, prüfen und kompilieren. Das Manifest kann keine beliebigen Befehle ausführen.

## Schemata und Sprachen

Jeder Titel, jede Beschreibung, jeder Hinweis und jede Meldung enthält `es` und `en`. Du kannst `de`, `fr`, `it`, `pt-BR`, `ja` und `zh-CN` ergänzen. Fehlt die gewählte Sprache, verwendet Next Desk den englischen Text des jeweiligen Eintrags. Um das Feld aus dem vorherigen Beispiel zu übersetzen, ersetze seine Eigenschaft `title` durch dieses Objekt.

```json
{ "es": "Texto", "en": "Text", "de": "Text", "fr": "Texte", "it": "Testo", "pt-BR": "Texto", "ja": "テキスト", "zh-CN": "文本" }
```

Für die Startvorlage kannst du unter `messages` einen Schlüssel nach dem Muster `pad.<Tasten-ID>` registrieren. Die Übersetzung greift nur, wenn die gespeicherte spanische Beschriftung übereinstimmt. Um direkte Steuerelemente wie die Audiotasten hervorzuheben, kannst du der Aktion `"keyStyle": "solid"` hinzufügen. Ein eigenes Design hat Vorrang vor dieser Darstellung.

Jeder Eintrag in `fields` definiert einen Titel je Sprache und einen Typ. Aktionen verwenden eine Liste dieser Feldschlüssel. Unterstützt werden Zeichenketten mit Längenbegrenzung oder einer Liste erlaubter Werte sowie Ganzzahlen mit nichtnegativen Unter- und Obergrenzen. Markiere Pflichtfelder mit `required` und lege mit `default` den Anfangswert fest. Das [Sonora-Manifest](../../plugins/sonora/manifest.json) zeigt alle drei Varianten. Schlüssel einer Aufzählung werden über `messages` übersetzt. In der Datei bleibt ihr ursprünglicher Wert erhalten.

Aus dem Aktionsregister entstehen die Gruppen in der Auswahl. Der Editor wandelt die Definition in ein Schema für `SchemaForm` von Remake UI um und prüft die Eingaben vor dem Speichern. Rust prüft Schlüssel, Typen und Grenzen erneut anhand desselben Manifests. Eigene Beschriftungen bleiben in der Sprache erhalten, in der sie eingegeben wurden. Einige Diagnosemeldungen des Hosts sind weiterhin auf Spanisch.

Mit dem Feld `widget` wählst du ein kompaktes Steuerelement. Verwende `shortcut` für eine Tastenkombination, `application` für die Kennung einer installierten App, `session` für einen Audiostream oder `percent` für eine Ganzzahl zwischen 0 und 100. Sieh dir die Manifeste für [Tastatur](../../plugins/keyboard/manifest.json), [App-Starter](../../plugins/launcher/manifest.json) und [Mixer](../../plugins/mixer/manifest.json) an. Beim Aufzeichnen verwendet Next Desk die Reihenfolge der Modifikatortasten aus [TikTools](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/hotkeys) unter der [MIT-Lizenz](../../plugins/keyboard/LICENSE).

Die Ansichten erhalten `theme` und die CSS-Variablen `--accent`, `--surface`, `--background`, `--radius` und `--gap`. Gib für das Standarddesign Ersatzwerte an, etwa `color: var(--accent, #c0f388)`.

Sonora verwendet `"suggestions": "sonora.search"`. Rust lässt nur die interne, schreibgeschützte Suche desselben Plugins zu. Der Editor sendet `text` und optional `filter` und speichert nur den Suchtext.

Verwende `"widget": "search"` für ein Textfeld mit Diktierfunktion. Mit `"voiceSearch": true` im Manifest erscheint die Mikrofontaste des Hosts. Beobachte `props.dictation?.value` für `{ text }` oder `{ focus: true }` zum Fokussieren der manuellen Eingabe. Das iframe erhält kein Audio. Nimm horizontale Bedienelemente mit `data-no-swipe` von der Zurück-Geste aus.

## Kompilierung und Berechtigungen

Der [Compiler](../../src/stage/) übernimmt in angepasster Form die Klassenextraktion, die Modulverknüpfung und die Hintergrundverarbeitung aus [Stage Engine](https://github.com/RemakeLive/stage-engine/tree/0e2be5e2668a47eb3e853eac96a07581fc6c4950/src/compiler) unter der [MIT-Lizenz](../../src/stage/LICENSE). Beim Öffnen der ersten Plugin-Seite starten Vize und WindRust in einem Web Worker des Browsers. In diesem Build sind die beiden WASM-Dateien komprimiert zusammen etwa 10,3 MB groß. Der Browser speichert sie nach URL zwischen. Das Kompilierungsergebnis jeder Komponente bleibt bis zum Neuladen im Arbeitsspeicher.

Die Komponente wird in einen Iframe mit `sandbox="allow-scripts"` eingebunden. Eine Inhaltsrichtlinie blockiert direkte Netzwerkverbindungen. Ein `MessageChannel` überträgt Befehle und Ergebnisse. Die Zugangsdaten bleiben auf dem Host. Installiere ausschließlich vertrauenswürdigen lokalen Code. Beim Neuladen werden lokale Verzeichnisse unterstützt. Signaturen von Drittanbietern werden nicht geprüft.

Im Bearbeitungsmodus erstellst du mit **Neuer Ordner → Ansicht** für jedes Plugin mit `panel: true` eine Taste, die seine vollständige Ansicht öffnet. Host und gekoppelte Handys navigieren über dasselbe Raster. Wenn du die Sonora-Seite speicherst, gibst du damit die Warteschlange, die Suche und die Wiedergabesteuerung frei. Eine einzelne Befehlstaste führt nur ihren Befehl mit den gespeicherten Parametern aus. Für alle Seiten im Raster gelten die Berechtigungen des Boards.

Der Sonora-Adapter stammt aus dem [TikTools-Beispiel](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/sonora) unter der [MIT-Lizenz](../../plugins/sonora/LICENSE). TikTools muss nicht zusammen mit Next Desk laufen.

### Serein

[Serein-Ansicht mit simulierten Anrufdaten](https://remakelive.github.io/Next-Desk/de/demo.html?scene=serein)

Das [Serein-Menü](https://github.com/ViceVerse-cz/Serein/blob/cba7149f9544499ae88182176337b048e37767ec/crates/platform/src/tray.rs) gruppiert zwei Kontrollkästchen für Sprachfunktionen und den Befehl zum Trennen der Verbindung zwischen zwei Trennlinien. Der Linux-Adapter erkennt das Symbol `serein` im Infobereich und prüft die Menüstruktur, bevor er auf die Kontrollkästchen zugreift. Ob ein Gespräch läuft, erkennt er daran, ob die Verbindung getrennt werden kann. Er fragt keine Konto- oder Kanalnamen ab. Er kann nur Mikrofon und Tonausgabe umschalten und das Fenster anzeigen. Fehlt das Symbol oder ist das Format inkompatibel, bleibt der Bereich für die Systemlautstärke verfügbar.
