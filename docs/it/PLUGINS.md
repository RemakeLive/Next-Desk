# Creare un plugin per Next Desk

[English](../PLUGINS.md) · [Español](../es/PLUGINS.md) · [Deutsch](../de/PLUGINS.md) · [Français](../fr/PLUGINS.md) · [Italiano](../it/PLUGINS.md) · [Português (Brasil)](../pt-BR/PLUGINS.md) · [日本語](../ja/PLUGINS.md) · [简体中文](../zh-CN/PLUGINS.md)

Un plugin può registrare comandi per i pulsanti, aggiungere una pagina che sostituisce la griglia o fare entrambe le cose. Il pulsante **Indietro** appartiene all’host, quindi puoi tornare indietro anche se la compilazione del componente fallisce. Anche il tasto Esc chiude la pagina.

| Esempio | Interfaccia | Limiti dell’host |
| --- | --- | --- |
| [Sonora](../../plugins/sonora/) | Lettore, ricerca, coda e ricerche salvate. | [Adattatore per il protocollo 2](../../server/sonora.rs) su socket Unix o named pipe di Windows. Fino a 100 brani successivi e 40 risultati di ricerca. Il server conserva il link e accetta per un massimo di dieci minuti un identificativo temporaneo per agire sul risultato esatto. |
| [Serein](../../plugins/serein/) | Microfono, ascolto, stato della chiamata e volume del computer. | [Area di notifica di Linux](../../server/serein.rs) e operazioni audio native dichiarate nel manifesto. |
| [Monitor](../../plugins/monitor/) | Cronologia della CPU, memoria, disco, traffico totale e tempo di attività. | Una lettura interna delle metriche aggregate, senza nomi di processi né percorsi. |
| [OBS Studio](../../plugins/obs/) | Quattordici comandi e campi specifici per scena e scorciatoia. | [Client OBS](../../server/obs.rs) collegato all’interfaccia di loopback locale. Sono ammessi solo i comandi dei pulsanti salvati. |

[Pagina di Sonora con una coda simulata](https://remakelive.github.io/Next-Desk/it/demo.html?scene=sonora)

## Installazione dal browser

In **Impostazioni → Plugin → Installa file** seleziona un manifesto JSON oppure seleziona insieme `manifest.json` e `Panel.vue`. Puoi anche distribuire entrambi in formato JSON in un file `.ndplugin` con le proprietà `manifest` e `panel` (testo Vue). L’[esempio di Concentrazione](../../examples/focus.ndplugin) include uno schema per i minuti e una schermata con il comando di pausa. Il timer di questo esempio rimane attivo solo finché la schermata è aperta.

Il programma di installazione compila il componente prima di chiedere conferma. Installa solo codice affidabile. L’interfaccia web accetta `view`, `blank`, `counter`, `clock`, `timer`, le metriche della tabella del monitor e `monitor.read`. Per usare la tastiera, avviare programmi, accedere al mixer, a OBS o ad altri controlli nativi devi installare il manifesto nella cartella dell’host. Non vengono scaricati eseguibili.

Il server salva le installazioni e i plugin disattivati accanto al pannello, in `board.json.plugins.json`. I limiti sono 64 pacchetti, 256 KiB per manifesto, 512 KiB per componente e 8 MiB in totale. Gli identificativi devono essere univoci. Quando disattivi o rimuovi un plugin, il server verifica tutte le cartelle salvate. Se manca un’azione, rimane attivo il catalogo precedente. I telefoni associati non possono modificare il catalogo.

## Registrare un’estensione

[Rust](../../server/plugins.rs) rileva le cartelle dei plugin accanto all’eseguibile. Puoi impostare una cartella radice diversa con `NEXT_DESK_PLUGINS`. Il file facoltativo `default.json` in quella cartella definisce la griglia iniziale quando non esiste ancora un pannello salvato. Se la cartella è vuota, il pannello contiene solo il pulsante protetto Impostazioni. Il JSON del pannello memorizza i riferimenti alle azioni e i relativi parametri.

1. Salva questo manifesto in `plugins/demo/manifest.json`. Usa identificativi univoci. Un’azione con `handler: "view"` apre la pagina del plugin con la configurazione del pulsante. Per un pacchetto senza pagina usa `panel: false`. Le azioni con `internal: true` sono riservate alle chiamate da una pagina.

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

2. Crea `plugins/demo/Panel.vue`. L’unico modulo importabile è `vue`. Scrivi i nomi delle classi di WindRust come valori letterali. L’host passa le proprietà `messages` con le traduzioni, `invoke` per le operazioni consentite, `action` con l’identificativo e `config` con i parametri.

```vue
<script setup>
const props = defineProps(['config'])
</script>
<template>
  <main class="grid h-screen place-items-center text-3xl">{{ props.config.note || 'Demo' }}</main>
</template>
```

3. Sul computer apri **Impostazioni → Plugin → Ricarica plugin**. Rust verifica i manifesti, gli identificativi e la compatibilità con il pannello prima di pubblicare l’intero catalogo. Se rifiuta la modifica, la sessione conserva il catalogo precedente. Correggi i file prima di riavviare. Il browser compila il componente all’apertura.
4. In **Impostazioni → Pannello → Aggiungi pulsante**, cerca **Show note** (in spagnolo **Mostrar nota**), inserisci il testo e salva. Per rimuovere un plugin elimina prima i suoi pulsanti salvati, poi rimuovi la cartella e ricarica il catalogo.

Puoi aggiungere pagine e riutilizzare le operazioni registrate senza ricompilare Next Desk. Le funzionalità native come audio, Sonora, OBS e lettura delle metriche hanno adattatori dedicati in Rust. Per una nuova operazione di sistema occorre implementare, verificare e compilare il relativo adattatore. Il manifesto non può eseguire comandi arbitrari.

## Schemi e lingue

Ogni titolo, descrizione, avviso e messaggio include `es` ed `en`. Puoi aggiungere `de`, `fr`, `it`, `pt-BR`, `ja` e `zh-CN`. Se manca la lingua scelta, Next Desk usa il testo inglese della singola voce. Per tradurre il campo dell’esempio precedente, sostituisci la proprietà `title` con questo oggetto.

```json
{ "es": "Texto", "en": "Text", "de": "Text", "fr": "Texte", "it": "Testo", "pt-BR": "Texto", "ja": "テキスト", "zh-CN": "文本" }
```

Nel modello iniziale puoi registrare in `messages` una chiave nel formato `pad.<ID del pulsante>`. La traduzione si applica solo se l’etichetta spagnola salvata corrisponde. Per evidenziare i controlli diretti, come quelli audio, puoi aggiungere `"keyStyle": "solid"` all’azione. Il tema personalizzato ha la precedenza su questo stile.

Ogni voce di `fields` definisce un titolo per lingua e un tipo. Le azioni usano un elenco di chiavi di questi campi. Sono ammesse stringhe con un limite di lunghezza o un elenco di valori consentiti e numeri interi con minimo e massimo non negativi. Usa `required` per indicare i campi obbligatori e `default` per definire il valore iniziale. Il [manifesto di Sonora](../../plugins/sonora/manifest.json) illustra le tre varianti. Le chiavi di un’enumerazione si traducono con `messages` e mantengono il valore originale nel file.

Il registro delle azioni genera i gruppi del selettore. L’editor converte la definizione in uno schema per `SchemaForm` di Remake UI e verifica i dati prima di salvarli. Rust controlla di nuovo chiavi, tipi e limiti usando lo stesso manifesto. Le etichette personalizzate conservano la lingua in cui sono state scritte. Alcuni messaggi diagnostici dell’host sono ancora in spagnolo.

Il campo `widget` permette di scegliere un controllo compatto. Usa `shortcut` per una combinazione di tasti, `application` per l’identificativo di un’app installata, `session` per un flusso audio o `percent` per un intero tra 0 e 100. Consulta i manifesti di [tastiera](../../plugins/keyboard/manifest.json), [avvio app](../../plugins/launcher/manifest.json) e [mixer](../../plugins/mixer/manifest.json). Durante la registrazione delle scorciatoie, Next Desk usa l’ordine dei tasti modificatori di [TikTools](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/hotkeys) sotto [licenza MIT](../../plugins/keyboard/LICENSE).

I pannelli ricevono `theme` e le variabili CSS `--accent`, `--surface`, `--background`, `--radius` e `--gap`. Fornisci valori di riserva per il tema predefinito. Puoi usare, per esempio, `color: var(--accent, #c0f388)`.

Sonora usa `"suggestions": "sonora.search"`. Rust richiede una ricerca interna in sola lettura dello stesso plugin. L’editor invia `text` e il parametro facoltativo `filter` e salva la ricerca senza il token temporaneo.

Usa `"widget": "search"` per un campo di testo con dettatura. Aggiungi `"voiceSearch": true` al manifesto per mostrare il microfono dell’host. Osserva `props.dictation?.value` per ricevere `{ text }` o `{ focus: true }` per attivare l’inserimento manuale. L’iframe non riceve audio. Escludi i controlli orizzontali dal gesto Indietro con `data-no-swipe`.

## Compilazione e autorizzazioni

Il [compilatore](../../src/stage/) adatta l’estrazione delle classi, il collegamento dei moduli e l’elaborazione in background di [Stage Engine](https://github.com/RemakeLive/stage-engine/tree/0e2be5e2668a47eb3e853eac96a07581fc6c4950/src/compiler) sotto [licenza MIT](../../src/stage/LICENSE). Vize e WindRust vengono eseguiti in un Web Worker del browser all’apertura della prima pagina di un plugin. In questa build i due file WASM compressi occupano in totale circa 10,3 MB. Il browser li memorizza nella cache per URL e conserva in memoria il risultato della compilazione di ciascun componente fino alla ricarica.

Il componente viene montato in un iframe con `sandbox="allow-scripts"` e una politica di sicurezza dei contenuti che blocca le connessioni dirette alla rete. Un `MessageChannel` trasmette comandi e risultati. Le credenziali dell’utente rimangono sull’host. Installa solo codice locale affidabile. La ricarica supporta cartelle locali e non verifica le firme di terze parti.

In modalità modifica, **Nuova cartella → Schermata** crea per ogni plugin con `panel: true` un pulsante che ne apre la vista completa. L’host e i telefoni associati navigano dalla stessa griglia. Salvare la pagina di Sonora dà accesso alla coda, alle ricerche e ai controlli di riproduzione. Un pulsante con un singolo comando lo esegue solo con i parametri salvati. Le pagine della griglia condividono le autorizzazioni del pannello.

L’adattatore di Sonora proviene dall’[esempio di TikTools](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/sonora) sotto [licenza MIT](../../plugins/sonora/LICENSE). Non serve eseguire TikTools insieme a Next Desk.

### Serein

[Schermata di Serein con dati di chiamata simulati](https://remakelive.github.io/Next-Desk/it/demo.html?scene=serein)

Il [menu di Serein](https://github.com/ViceVerse-cz/Serein/blob/cba7149f9544499ae88182176337b048e37767ec/crates/platform/src/tray.rs) raggruppa tra due separatori le due caselle di controllo per la voce e il comando di disconnessione. L’adattatore Linux individua l’icona `serein` nell’area di notifica e verifica la struttura del menu prima di usare le caselle. Determina lo stato della chiamata in base alla disponibilità del comando di disconnessione. Non richiede i nomi dell’account o del canale. Consente solo di attivare o disattivare il microfono e l’ascolto e di mostrare la finestra. Se l’icona manca o il formato non è compatibile, rimane disponibile la sezione del volume generale.
