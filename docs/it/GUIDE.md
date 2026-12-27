# Guida al pannello

[English](../GUIDE.md) · [Español](../es/GUIDE.md) · [Deutsch](../de/GUIDE.md) · [Français](../fr/GUIDE.md) · [Italiano](../it/GUIDE.md) · [Português (Brasil)](../pt-BR/GUIDE.md) · [日本語](../ja/GUIDE.md) · [简体中文](../zh-CN/GUIDE.md)

[Home](../../README.md) · [Creare un plugin](PLUGINS.md) · [Registrare la demo](../DEMO.md)

## Primi passi

Avvia Next Desk sul computer e apri [il pannello locale](http://127.0.0.1:5178/). Se non hai ancora il programma, scarica il pacchetto per il tuo sistema da una [compilazione riuscita](https://github.com/RemakeLive/Next-Desk/actions/workflows/ci.yml). Estrai entrambi gli archivi e lascia la cartella `plugins` accanto all’eseguibile.

[Pannello iniziale con controlli audio, cartelle e strumenti](https://remakelive.github.io/Next-Desk/it/demo.html?scene=board)

Apri **Impostazioni → Pannello → Lingua**. Puoi scegliere tra spagnolo, inglese, tedesco, francese, italiano, portoghese brasiliano, giapponese e cinese semplificato. Il browser salva la tua scelta. I titoli del modello cambiano lingua e i nomi personalizzati rimangono invariati. Puoi usare lingue diverse sul telefono e sul computer.

[Lingua e preferenze del pannello](https://remakelive.github.io/Next-Desk/it/demo.html?scene=settings)

Per fare pratica senza inviare comandi al computer, premi **Contatore**. La freccia circolare lo riporta a zero. Apri **Multimedia** per vedere il contenuto di una cartella. Le piccole frecce diagonali indicano le viste a schermo intero. **Indietro** ti riporta al pannello.

## Trovare o aggiungere un’azione

Usa **Impostazioni → Pannello → Cerca nel pannello** per trovare pulsanti e pagine. Con la tastiera usa Ctrl+K o ⌘K. Selezionando un risultato, ne vedrai la posizione senza eseguire l’azione. **Aggiungi pulsante** usa la stessa ricerca tra tutte le azioni disponibili per creare un pulsante.

| Vista | A cosa serve |
| --- | --- |
| Tutte | Cerca per nome, campo o comando nella tua lingua, in spagnolo o in inglese. |
| Preferite | Ritrova le azioni che hai contrassegnato con la stella. |
| Recenti | Recupera le ultime otto selezioni effettuate in questo browser. |
| Plugin | Scegli un gruppo, controlla il numero di risultati e filtra per azione. La freccia riporta all’elenco dei plugin. |

Il campo di ricerca funziona come una casella combinata. Usa le frecce per scorrere i risultati. Pag giù e Pag su spostano la selezione di sei posizioni in avanti o indietro. Invio seleziona la voce evidenziata. Esc cancella il testo. Se il campo è vuoto, Esc riporta all’elenco dei plugin o chiude la finestra di dialogo. Sul telefono tocca il campo quando ti serve la tastiera.

| Esempio in spagnolo | Cosa troverai |
| --- | --- |
| `micrfono` | Azioni del microfono anche se mancano una lettera e l’accento. |
| `@obs grabacion -pausar` | Azioni di registrazione in OBS, esclusi i titoli che contengono «pausar». |
| `@keyboard "atajo de teclado"` | Una frase esatta nel plugin della tastiera. |
| `@mixer volumen` | Controlli per le singole app audio. |

Tocca il microfono per dettare una ricerca. Sonora mostra i risultati senza avviare la riproduzione. Nell’editor la dettatura compila il campo di ricerca. Il browser può usare un servizio vocale online. Su LAN HTTP o senza riconoscimento vocale, usa il microfono della tastiera o scrivi.

Nell’editor Sonora digita almeno due caratteri. Tocca un risultato o premi Invio per inserire titolo e artista. Puoi anche salvare una ricerca libera. La ricerca non avvia la riproduzione.

[Elenco dei plugin sul telefono](https://remakelive.github.io/Next-Desk/it/demo.html?scene=plugins) · [Filtro per le azioni di registrazione in OBS](https://remakelive.github.io/Next-Desk/it/demo.html?scene=search)

## Modificare il pannello su schermi piccoli

Crea le pagine al livello iniziale. Se ce ne sono più di una, usa le frecce o tocca il nome della pagina. Scorri a sinistra per avanzare o a destra per tornare indietro. Puoi anche usare ←/→, Pag su/Pag giù, lo scorrimento orizzontale o Maiusc + rotellina. Nelle cartelle puoi creare sottocartelle.

In una cartella o in un plugin, premi **Esc** o scorri in orizzontale in una delle due direzioni per tornare al livello precedente. Parti lontano dai bordi. In **Impostazioni → Pannello** puoi nascondere il pulsante Indietro automatico su questo dispositivo. È visibile per impostazione predefinita e riappare se disattivi i gesti. Nell’editor apri **Posizione** e tocca la casella di destinazione. L’ingranaggio indica le impostazioni.

Sul computer apri **Impostazioni → Pannello → Modifica pannello**. Per modificare direttamente un pulsante, usa il suo menu contestuale. Trascina i pulsanti per riordinarli oppure usa Alt e le frecce. Premi **Salva** per conservare le modifiche. La X nella barra superiore annulla l’intera bozza.

Sugli schermi stretti seleziona la pagina per nome e numero. L’icona della cartella aggiunge una cartella, quella dell’elenco aggiunge una pagina. L’icona dei cursori mostra le opzioni per le colonne, l’ordine e l’eliminazione delle pagine. La pagina iniziale non si può eliminare. Sul desktop, fino a tre pagine vengono visualizzate come schede. Se sono di più, compare un selettore. Sul telefono associato tramite LAN puoi solo navigare e usare le preferenze locali.

Puoi spostare il pulsante **Impostazioni**, che rimane sempre disponibile. Se attivi le scorciatoie locali, i tasti `1234`, `QWER` e `ASDF` attivano le prime dodici posizioni. L’azione del plugin **Invia scorciatoia da tastiera** invia una combinazione di tasti al computer.

L’editor usa la cartella corrente o la pagina iniziale. In **Configurazione**, cerca e scegli un’app o una sessione audio. In **Aspetto**, scegli un colore, digita un simbolo, carica un’immagine o incolla un URL HTTPS e premi la freccia per importarla. La galleria permette di riutilizzare le icone. Sono ammessi PNG, JPEG e WebP fino a 5 MiB. Se il sito blocca il download, carica il file. Le icone salvate sono incluse nel backup JSON.

[Editor con opzioni della pagina](https://remakelive.github.io/Next-Desk/it/demo.html?scene=editor) · [Editor del tema Indaco](https://remakelive.github.io/Next-Desk/it/demo.html?scene=theme)

## Personalizzazione

In **Impostazioni → Tema** scegli Menta, Indaco o Grafite oppure regola sfondo, pulsanti, colore di accento, angoli e spaziatura. Puoi uniformare le icone, ridurre le animazioni e condividere il tema in formato JSON. **Predefinito** ripristina l’aspetto iniziale. Ogni browser conserva la tua scelta, anche in LAN. WindRust WASM compila colori e dimensioni nel browser. Il pannello rispetta le preferenze di sistema per la riduzione del movimento.

## Cartelle e schermate

Nel modello iniziale, **Multimedia** raggruppa i pulsanti di riproduzione e volume. **Sonora**, **Serein** e **Monitor** aprono le rispettive schermate dalla griglia. Il pulsante **Indietro** riporta al livello precedente. Puoi usare anche i comandi di navigazione del browser. Se ricarichi la pagina, la cartella o la schermata corrente rimane aperta.

[Cartella Multimedia con controlli di riproduzione, volume e accesso ai plugin](https://remakelive.github.io/Next-Desk/it/demo.html?scene=media)

Sul computer, entra in modalità modifica con Ctrl+E, da **Impostazioni → Pannello → Modifica pannello** oppure con un clic destro su un pulsante.

- **Nuova cartella → Pulsanti** raggruppa i pulsanti selezionati nell’ordine attuale. Puoi anche partire da una cartella vuota. Usa l’icona della cartella aperta nell’angolo per entrarvi senza uscire dall’editor e creare una sottocartella.
- Trascina un pulsante al centro di una cartella per spostarlo al suo interno. Rilascialo sul bordo per riordinarlo.
- **Nuova cartella → Schermata** inserisce nella griglia una vista Vue del plugin scelto. Puoi personalizzarne nome e colore. Per le schermate con parametri usa **Aggiungi pulsante** e scegli l’azione del plugin.
- **Separa e mantieni i pulsanti** riporta il contenuto al livello superiore se c’è spazio e la cartella ha un solo collegamento. Se elimini solo il collegamento, la pagina rimane accessibile dal selettore delle pagine o dalle schede dell’editor.

Concludi con **Salva**. I pannelli salvati mantengono la disposizione dopo un aggiornamento. Puoi importare il [modello iniziale](../../plugins/default.json) come bozza da **Impostazioni → Pannello**.

### Importare da WebDeck v2

Con **Importa come bozza** scegli un file JSON con `schema_version: 2` e `layout.folders`. Controlla l’elenco delle voci escluse prima di aprire la bozza. La conversione comprende cartelle e relativi collegamenti, Impostazioni, schermo intero, ricarica, ritorno alla pagina precedente, spazi vuoti, metriche supportate, riproduzione, silenziamento dell’uscita, regolazioni del volume a passi di cinque punti, volume per app, combinazioni di tasti supportate e link HTTP(S). I colori scuri si adattano allo sfondo della griglia. Script, credenziali e impostazioni di rete restano esclusi. Prima di sostituire il tuo pannello, ti conviene esportarlo.

## Plugin

Sul computer apri **Impostazioni → Plugin** per cercare, attivare, disattivare, installare e rimuovere pacchetti web. Prova [Concentrazione](../../examples/focus.ndplugin) con **Installa file**, controlla le azioni e conferma. Poi aggiungi **Sessione di concentrazione** e scegli la durata. Consulta la [guida ai plugin](PLUGINS.md) per crearne di tuoi.

- Con **Invia scorciatoia da tastiera** puoi registrare o digitare una combinazione per la finestra attiva del computer. Puoi usare Ctrl, Alt, Maiusc e Meta con lettere, cifre, F1–F12 e tasti di navigazione. Su Wayland autorizza la tastiera nel portale desktop. X11 richiede `xdotool`, Windows usa SendInput e macOS richiede l’autorizzazione per Accessibilità.
- **Apri app** cerca i programmi installati per nome o identificativo. Usa le voci grafiche XDG e `gtk-launch` su Linux, il menu Start su Windows e i pacchetti della cartella Applicazioni su macOS. Quando premi il pulsante, il computer verifica di nuovo l’identificativo.
- In **Multimedia → Mixer** regoli le sessioni audio con i cursori, i pulsanti per alzare o abbassare il volume di cinque punti e il comando per silenziare. Su un pannello precedente aggiungi **Mixer delle app** da **Aggiungi pulsante**. Puoi anche salvare un singolo comando per regolare il volume o silenziare un’app. Riproduci dell’audio mentre configuri il pulsante per trovare l’app. Linux usa `pactl` in formato JSON e Windows usa le sessioni Core Audio del dispositivo predefinito. Su macOS, tramite Automazione, puoi controllare Musica e Spotify quando sono in esecuzione. Quando silenzi uno di questi lettori, Next Desk conserva in memoria il volume precedente e lo imposta a zero.

- **Serein** mostra lo stato della chiamata, del microfono e dell’ascolto quando l’icona di Serein è attiva nell’area di notifica di Linux ed è disponibile `busctl`. Puoi attivare o disattivare il microfono e l’ascolto e mostrare la finestra. I pulsanti inferiori regolano l’audio generale del computer su Linux, Windows e macOS. Se condividi questa schermata con un telefono, anche da lì si potrà riattivare il microfono di Serein.
- **Sonora** controlla la riproduzione, filtra la coda e cerca brani, playlist, album o artisti. Scegli un risultato per riprodurlo subito, subito dopo il brano corrente o per aggiungerlo alla coda. **Apri ricerca salvata** mostra i risultati senza avviare la riproduzione. Richiede Sonora sul computer con il protocollo 2. Puoi indicare un socket alternativo con `SONORA_SOCKET`.
- **Monitor di sistema** mostra le metriche del computer. Sono disponibili anche pulsanti singoli per CPU, memoria, disco utente, dati inviati e ricevuti e orologio. I totali di rete sommano i dati delle interfacce del computer, comprese quelle virtuali. Lo spazio su disco si aggiorna ogni dieci secondi. Finché rimane aperto, il monitor conserva gli ultimi due minuti di dati di CPU, RAM, GPU e VRAM. I sensori grafici dipendono dal driver. Il monitor consulta DRM su Linux, NVIDIA SMI su Linux e Windows, i contatori dei motori GPU su Windows e IOAccelerator su macOS. Un trattino indica un dato mancante.
- **OBS Studio** offre 14 azioni nell’editor. Per abilitarle, attiva il server [OBS WebSocket v5](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md) e imposta `NEXT_DESK_OBS_PORT` nell’ambiente di Next Desk prima di avviarlo. Se OBS richiede l’autenticazione, specifica anche `NEXT_DESK_OBS_PASSWORD`. La connessione è locale e la password rimane fuori dal pannello.

**I telefoni associati possono attivare tutti i pulsanti salvati**, comprese le scorciatoie e l’apertura delle app. La schermata completa del mixer mostra le sessioni audio e permette di modificarle. Se ti serve solo un livello fisso, salva l’azione singola e rimuovi la schermata del mixer. Controlla le azioni dei pannelli importati prima di salvarli. Salva un pulsante di Sonora con l’azione **Apri lettore** per dare accesso all’intera pagina oppure scegli un solo comando per limitare l’accesso alla configurazione salvata.

[Mixer con sessioni simulate](https://remakelive.github.io/Next-Desk/it/demo.html?scene=mixer)

## Compatibilità

| Sistema host | Audio e microfono | Riproduzione |
| --- | --- | --- |
| Windows | Core Audio controlla i dispositivi multimediali predefiniti. | Tasti multimediali di sistema. |
| Linux | `pactl` con PulseAudio o PipeWire con supporto per PulseAudio. | `gdbus` controlla il primo lettore MPRIS della sessione. |
| macOS | `osascript` regola l’uscita e alterna il livello di ingresso tra zero e il livello precedente. Il dispositivo deve supportare questa regolazione. | Spotify o Musica, in quest’ordine se sono aperti entrambi. macOS può richiedere l’autorizzazione per Automazione. |

Su macOS abbassare l’ingresso a zero non garantisce il silenziamento fisico di un microfono esterno. Next Desk può ripristinare solo un livello che ha salvato durante la sessione. Se il microfono era già a zero, regola prima l’ingresso nelle impostazioni di sistema.

Contatori e timer sono condivisi tra i dispositivi. I link e lo schermo intero si aprono nel browser in cui premi il pulsante. Per copiare testo servono un’autorizzazione e un contesto sicuro come localhost.

## Associare un telefono

1. In [Next Desk sul computer](http://127.0.0.1:5178) apri **Impostazioni → LAN**.
2. Scegli l’indirizzo IPv4 privato della rete condivisa con il telefono e una porta libera tra 1024 e 65535. Premi **Attiva LAN**.
3. Premi **Associa telefono** e scansiona il codice QR. Scade dopo 60 secondi ed è monouso. Generane uno per ogni dispositivo.
4. **Revoca accesso** chiude le sessioni e annulla l’invito. Anche **Applica modifiche** e **Disattiva LAN** revocano gli accessi. Se l’apertura di una nuova porta fallisce, rimane attiva quella precedente.

Le modifiche hanno effetto immediato e durano fino alla chiusura del processo. All’avvio il server rimane in ascolto solo sul computer locale, a meno che tu non usi `--lan` per abilitare tutti gli indirizzi IPv4 privati disponibili. Solo il computer locale può modificare il pannello, cambiare la LAN e generare inviti. **Usa solo una rete fidata**. Il traffico viaggia su HTTP senza cifratura. Evita di esporre la porta a Internet. I dispositivi associati possono attivare i pulsanti e leggerne il contenuto, incluso il testo da copiare. Non salvare dati segreti.

Il server conserva il file `~/.next-desk/board.json` della versione precedente nella cartella personale dell’utente. Puoi cambiare il percorso con `NEXT_DESK_FILE` e la porta con `PORT`. Avvia una sola istanza per file. Al riavvio si perdono contatori, timer e accessi. Il telefono conserva l’accesso nella scheda del browser per un massimo di otto ore.
