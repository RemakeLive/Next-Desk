# Guide du panneau

[English](../GUIDE.md) · [Español](../es/GUIDE.md) · [Deutsch](../de/GUIDE.md) · [Français](../fr/GUIDE.md) · [Italiano](../it/GUIDE.md) · [Português (Brasil)](../pt-BR/GUIDE.md) · [日本語](../ja/GUIDE.md) · [简体中文](../zh-CN/GUIDE.md)

[Accueil](../../README.md) · [Créer un plugin](PLUGINS.md) · [Enregistrer la démo](../DEMO.md)

## Premiers pas

Lancez Next Desk sur votre ordinateur et ouvrez [le panneau local](http://127.0.0.1:5178/). Si vous n’avez pas encore le programme, téléchargez le paquet correspondant à votre système depuis une [exécution réussie de la CI](https://github.com/RemakeLive/Next-Desk/actions/workflows/ci.yml). Décompressez les deux archives et gardez le dossier `plugins` à côté de l’exécutable.

[Panneau initial avec commandes audio, dossiers et outils](https://remakelive.github.io/Next-Desk/fr/demo.html?scene=board)

Ouvrez **Réglages → Panneau → Langue**. Vous pouvez choisir l’espagnol, l’anglais, l’allemand, le français, l’italien, le portugais du Brésil, le japonais ou le chinois simplifié. Le navigateur mémorise votre choix. Les titres du modèle changent de langue et les noms personnalisés restent tels quels. Vous pouvez utiliser une langue sur votre téléphone et une autre sur votre ordinateur.

[Langue et préférences du panneau](https://remakelive.github.io/Next-Desk/fr/demo.html?scene=settings)

Pour faire un essai sans envoyer de commande à l’ordinateur, appuyez sur **Compteur**. La flèche circulaire le remet à zéro. Ouvrez **Médias** pour voir le contenu d’un dossier. Les petites flèches diagonales indiquent les vues en plein écran. **Retour** vous ramène au panneau.

## Trouver ou ajouter une action

**Réglages → Panneau → Rechercher sur le panneau** permet de retrouver les boutons et les pages. Au clavier, utilisez Ctrl+K ou ⌘K. Sélectionnez un résultat pour voir son emplacement sans déclencher l’action. **Ajouter un bouton** ouvre le même outil de recherche avec toutes les actions disponibles pour créer un bouton.

| Vue | Utilisation |
| --- | --- |
| Tout | Recherchez un nom, un champ ou une commande dans votre langue, en espagnol ou en anglais. |
| Favoris | Retrouvez les actions marquées d’une étoile. |
| Récents | Revenez aux huit derniers choix faits dans ce navigateur. |
| Plugins | Choisissez un groupe, consultez le nombre de résultats et filtrez par action. La flèche vous ramène à la liste des plugins. |

Le champ de recherche comporte une liste déroulante. Parcourez les résultats avec les flèches. Les touches Page suivante et Page précédente déplacent la sélection de six lignes. Entrée valide l’option en surbrillance. Échap efface le texte ou, si le champ est vide, revient à la liste des plugins ou ferme la boîte de dialogue. Sur mobile, touchez le champ pour afficher le clavier.

| Exemple en espagnol | Résultats |
| --- | --- |
| `micrfono` | Les actions du micro, même avec une lettre et un accent en moins. |
| `@obs grabacion -pausar` | Les actions d’enregistrement dans OBS, sauf celles dont le titre contient « pausar ». |
| `@keyboard "atajo de teclado"` | Une expression précise dans le plugin de clavier. |
| `@mixer volumen` | Les commandes individuelles des applis audio. |

Touchez le micro pour dicter une recherche. Sonora affiche les résultats sans démarrer la lecture. Dans l’éditeur, la dictée remplit le champ de recherche. Le navigateur peut utiliser un service vocal en ligne. En réseau local HTTP ou sans reconnaissance vocale, utilisez le micro du clavier ou saisissez le texte.

Dans l’éditeur Sonora, saisissez au moins deux caractères. Touchez un résultat ou appuyez sur Entrée pour remplir le titre et l’artiste. Vous pouvez aussi enregistrer une requête libre. La recherche ne lance pas la lecture.

[Liste des plugins sur mobile](https://remakelive.github.io/Next-Desk/fr/demo.html?scene=plugins) · [Filtrage des actions d’enregistrement dans OBS](https://remakelive.github.io/Next-Desk/fr/demo.html?scene=search)

## Modifier le panneau sur petit écran

Créez les pages au niveau de l’accueil. Avec plusieurs pages, utilisez les flèches ou touchez le nom de la page. Balayez vers la gauche pour avancer et vers la droite pour reculer. Vous pouvez aussi utiliser ←/→, Page précédente/Page suivante, le défilement horizontal ou Maj + molette. Dans un dossier, créez des sous-dossiers.

Dans un dossier ou un plugin, appuyez sur **Échap** ou balayez horizontalement dans un sens ou dans l’autre pour remonter d’un niveau. Évitez les bords. Dans **Réglages → Panneau**, vous pouvez masquer le bouton Retour automatique sur cet appareil. Visible par défaut, il revient si vous désactivez les gestes. Dans l’éditeur, ouvrez **Position** et touchez la case voulue. L’engrenage repère les réglages.

Sur l’ordinateur, ouvrez **Réglages → Panneau → Modifier le panneau**. Le menu contextuel d’un bouton permet de le modifier directement. Pour changer l’ordre, faites glisser les boutons ou utilisez Alt et les flèches. Appuyez sur **Enregistrer** pour conserver les modifications. Le X de la barre supérieure annule tout le brouillon.

Sur un écran étroit, choisissez la page par son nom et son numéro. Les icônes de dossier et de liste ajoutent des dossiers et des pages. L’icône de curseurs donne accès au nombre de colonnes, à l’ordre des pages et à leur suppression. La page d’accueil est protégée. Sur ordinateur, jusqu’à trois pages peuvent s’afficher sous forme d’onglets. Au-delà, utilisez le sélecteur. Sur un téléphone associé par le réseau local, seules la navigation et les préférences locales sont disponibles pour la personnalisation.

Vous pouvez déplacer le bouton **Réglages**, qui reste toujours sur le panneau. Si vous activez les raccourcis locaux, les touches `1234`, `QWER` et `ASDF` déclenchent les douze premières positions. L’action **Envoyer un raccourci clavier** du plugin envoie une combinaison de touches à l’ordinateur.

L’éditeur utilise le dossier actuel ou la page d’accueil. Dans **Configuration**, recherchez et sélectionnez une application ou une session audio. Dans **Apparence**, choisissez une couleur, saisissez un symbole, importez une image ou collez une URL HTTPS et appuyez sur la flèche d’importation. La galerie permet de réutiliser les icônes. Les formats PNG, JPEG et WebP sont acceptés jusqu’à 5 Mio. Si le site bloque le téléchargement, importez le fichier. La sauvegarde JSON inclut les icônes enregistrées.

[Éditeur avec options de page](https://remakelive.github.io/Next-Desk/fr/demo.html?scene=editor) · [Éditeur du thème Indigo](https://remakelive.github.io/Next-Desk/fr/demo.html?scene=theme)

## Personnalisation

Dans **Réglages → Thème**, choisissez Menthe, Indigo ou Graphite, ou ajustez le fond, les boutons, la couleur d’accent, les angles et l’espacement. Vous pouvez uniformiser les icônes, réduire les animations et partager le thème au format JSON. **Par défaut** rétablit la présentation d’origine. Chaque navigateur conserve son choix, y compris sur le réseau local. WindRust WASM compile les couleurs et les dimensions dans le navigateur. Next Desk respecte les préférences du système en matière d’animations.

## Dossiers et écrans

Dans le modèle initial, **Médias** regroupe les commandes de lecture et de volume. **Sonora**, **Serein** et **Moniteur** ouvrent leurs écrans depuis la grille. **Retour** remonte d’un niveau. Les commandes de navigation du navigateur fonctionnent également. Si vous rechargez la page, le dossier ou l’écran reste ouvert.

[Dossier Médias avec commandes de lecture, volume et accès aux plugins](https://remakelive.github.io/Next-Desk/fr/demo.html?scene=media)

Sur l’ordinateur, passez en mode édition avec Ctrl+E, via **Réglages → Panneau → Modifier le panneau** ou par un clic droit sur un bouton.

- **Nouveau dossier → Boutons** regroupe les boutons sélectionnés dans leur ordre actuel. Vous pouvez commencer par un dossier vide. L’icône de dossier ouvert dans le coin permet d’y entrer sans quitter l’éditeur et d’y créer un autre dossier.
- Faites glisser un bouton au centre d’un dossier pour l’y déplacer. Déposez-le sur le bord pour changer sa position dans la grille.
- **Nouveau dossier → Écran** ajoute à la grille un écran en Vue du plugin choisi. Vous pouvez personnaliser son nom et sa couleur. Pour un écran avec paramètres, utilisez **Ajouter un bouton** et choisissez l’action du plugin.
- **Dissocier et garder les boutons** remet le contenu au niveau supérieur s’il reste assez de place et si un seul lien pointe vers le dossier. Si vous supprimez uniquement le lien, la page reste accessible dans le sélecteur de pages ou les onglets de l’éditeur.

Terminez par **Enregistrer**. Les panneaux enregistrés gardent leur disposition lors des mises à jour. Vous pouvez importer le [modèle initial](../../plugins/default.json) en brouillon depuis **Réglages → Panneau**.

### Importer un panneau WebDeck v2

Dans **Importer en brouillon**, choisissez un fichier JSON contenant `schema_version: 2` et `layout.folders`. Consultez la liste des éléments ignorés avant d’ouvrir le brouillon. Next Desk convertit les dossiers et leurs liens, les boutons Réglages, plein écran, rechargement et retour, les cases vides, les mesures compatibles, les commandes de lecture et de coupure du son, les réglages de volume par pas de cinq points, le volume par appli, les combinaisons de touches compatibles et les liens HTTP(S). Les couleurs sombres s’adaptent au fond de la grille. Les scripts, les identifiants de connexion et les réglages réseau sont exclus. Pensez à exporter votre panneau avant de le remplacer.

## Plugins

Sur l’ordinateur, ouvrez **Réglages → Plugins** pour rechercher, activer, désactiver, installer ou retirer des paquets web. Essayez [Concentration](../../examples/focus.ndplugin) avec **Installer un fichier**, vérifiez ses actions et confirmez. Ajoutez ensuite **Session de concentration** et choisissez la durée. Consultez le [guide des plugins](PLUGINS.md) pour créer les vôtres.

- **Envoyer un raccourci clavier** permet d’enregistrer ou de saisir une combinaison pour la fenêtre active de l’ordinateur. Utilisez Ctrl, Alt, Maj et Meta avec des lettres, des chiffres, F1 à F12 et les touches de navigation. Sous Wayland, autorisez le clavier dans le portail du bureau. X11 nécessite `xdotool`, Windows utilise SendInput et macOS demande l’autorisation Accessibilité.
- **Ouvrir une appli** recherche les programmes installés par nom ou identifiant. La recherche utilise les entrées graphiques XDG et `gtk-launch` sous Linux, le menu Démarrer sous Windows et les paquets du dossier Applications sous macOS. L’ordinateur vérifie à nouveau l’identifiant quand vous appuyez sur le bouton.
- **Médias → Mixeur** permet de régler les sessions audio avec des curseurs, des pas de cinq points et une commande de coupure du son. Sur un ancien panneau, ajoutez **Mixeur d’applis** via **Ajouter un bouton**. Vous pouvez aussi enregistrer une commande individuelle de volume ou de coupure du son. Lancez un son dans l’appli pendant la configuration du bouton pour la repérer. Linux utilise `pactl` au format JSON et Windows les sessions Core Audio du périphérique par défaut. Sur macOS, l’autorisation Automatisation permet de contrôler Musique et Spotify lorsqu’ils sont ouverts. Pour couper le son de ces deux lecteurs, Next Desk mémorise le volume précédent et le règle sur zéro.

- **Serein** affiche l’état de l’appel, du micro et de l’écoute sous Linux quand l’icône de Serein est active dans la zone de notification et que `busctl` est disponible. Vous pouvez activer ou couper le micro et l’écoute, et afficher la fenêtre. Les boutons du bas règlent le son général de l’ordinateur sous Linux, Windows et macOS. Si vous partagez cet écran avec un téléphone, celui-ci pourra aussi réactiver le micro de Serein.
- **Sonora** contrôle la lecture, filtre la file et recherche des morceaux, playlists, albums ou artistes. Choisissez un résultat pour le lire maintenant, le lire ensuite ou l’ajouter à la file. **Ouvrir une recherche enregistrée** affiche les résultats sans lancer la lecture. Sonora doit fonctionner sur l’ordinateur avec le protocole 2. Vous pouvez définir un autre socket avec `SONORA_SOCKET`.
- **Moniteur système** affiche les mesures de l’ordinateur. Des boutons individuels sont également disponibles pour le CPU, la mémoire, le disque personnel, les données envoyées et reçues et l’horloge. Le trafic réseau cumulé additionne toutes les interfaces de l’ordinateur, y compris les interfaces virtuelles. L’espace disque est actualisé toutes les dix secondes. Tant qu’il reste ouvert, le moniteur conserve deux minutes d’historique du CPU, de la RAM, du GPU et de la VRAM. Les capteurs graphiques dépendent du pilote. Le moniteur consulte DRM sous Linux, NVIDIA SMI sous Linux et Windows, les compteurs des moteurs GPU sous Windows et IOAccelerator sous macOS. Un tiret indique une donnée indisponible.
- **OBS Studio** propose 14 actions dans l’éditeur. Activez le serveur [OBS WebSocket v5](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md) et définissez `NEXT_DESK_OBS_PORT` dans l’environnement de Next Desk avant de le lancer. Si OBS exige une authentification, renseignez aussi `NEXT_DESK_OBS_PASSWORD`. La connexion reste locale et le panneau ne contient pas le mot de passe.

**Les téléphones associés peuvent déclencher tous les boutons enregistrés**, y compris les raccourcis et l’ouverture d’applis. L’écran complet du mixeur affiche les sessions audio et permet de les modifier. Si vous avez seulement besoin d’un niveau fixe, enregistrez l’action individuelle et retirez l’écran du mixeur. Vérifiez les actions des panneaux importés avant de les enregistrer. Pour donner accès à toute la page de Sonora, enregistrez un bouton avec l’action **Ouvrir le lecteur**. Pour limiter l’accès aux paramètres prévus, choisissez une commande individuelle.

[Mixeur avec des sessions simulées](https://remakelive.github.io/Next-Desk/fr/demo.html?scene=mixer)

## Compatibilité

| Système hôte | Audio et micro | Lecture |
| --- | --- | --- |
| Windows | Core Audio contrôle les périphériques multimédias par défaut. | Touches multimédias du système. |
| Linux | `pactl` avec PulseAudio ou PipeWire en mode de compatibilité PulseAudio. | `gdbus` contrôle le premier lecteur MPRIS de la session. |
| macOS | `osascript` règle la sortie et commute l’entrée entre zéro et son niveau précédent. Le périphérique doit accepter ce réglage. | Spotify ou Musique, dans cet ordre si les deux sont ouverts. macOS peut demander l’autorisation Automatisation. |

Sous macOS, régler l’entrée sur zéro ne garantit pas la coupure physique d’un micro externe. Next Desk ne peut rétablir qu’un niveau mémorisé pendant la session. Si le micro était déjà à zéro, réglez d’abord le niveau d’entrée dans le système.

Les appareils partagent les compteurs et les minuteurs. Les liens et le plein écran s’ouvrent dans le navigateur où vous appuyez sur le bouton. La copie de texte nécessite une autorisation et un contexte sécurisé comme localhost.

## Associer un téléphone

1. Dans [Next Desk sur l’ordinateur](http://127.0.0.1:5178), ouvrez **Réglages → Réseau**.
2. Choisissez l’adresse IPv4 privée du réseau que partage le téléphone et un port libre entre 1024 et 65535. Appuyez sur **Activer le réseau local**.
3. Appuyez sur **Associer un téléphone** et scannez le code QR. Il expire au bout de 60 secondes et ne sert qu’une fois. Générez un nouveau code pour chaque appareil.
4. **Révoquer l’accès** ferme les sessions et annule l’invitation. **Appliquer les changements** et **Désactiver le réseau local** révoquent aussi les accès. Si l’ouverture d’un nouveau port échoue, le port précédent reste actif.

Les changements sont immédiats et durent jusqu’à l’arrêt du processus. Au démarrage, le serveur écoute uniquement sur l’ordinateur local, sauf si vous utilisez `--lan` pour activer toutes les adresses IPv4 privées disponibles. Seul l’ordinateur local peut modifier le panneau, configurer le réseau local et émettre des invitations. **Utilisez uniquement un réseau de confiance**. Le trafic passe par HTTP sans chiffrement. N’exposez pas le port à Internet. Les appareils associés peuvent activer les boutons et en lire le contenu, y compris le texte à copier. Évitez d’y enregistrer des informations confidentielles.

Le serveur conserve le fichier `~/.next-desk/board.json` de la version précédente dans le dossier personnel de l’utilisateur. Vous pouvez modifier le chemin avec `NEXT_DESK_FILE` et le port avec `PORT`. Lancez une seule instance par fichier. Les compteurs, les minuteurs et les autorisations d’accès sont perdus au redémarrage. Le téléphone conserve son accès dans l’onglet pendant huit heures au maximum.
