# Créer un plugin pour Next Desk

[English](../PLUGINS.md) · [Español](../es/PLUGINS.md) · [Deutsch](../de/PLUGINS.md) · [Français](../fr/PLUGINS.md) · [Italiano](../it/PLUGINS.md) · [Português (Brasil)](../pt-BR/PLUGINS.md) · [日本語](../ja/PLUGINS.md) · [简体中文](../zh-CN/PLUGINS.md)

Un plugin peut enregistrer des commandes pour les boutons, une page qui remplace la grille ou les deux. L’hôte fournit le bouton **Retour**, qui reste utilisable même si la compilation du composant échoue. La touche Échap permet aussi de fermer la page.

| Exemple | Interface | Limites de l’hôte |
| --- | --- | --- |
| [Sonora](../../plugins/sonora/) | Lecteur, recherche, file et recherches enregistrées. | [Adaptateur du protocole 2](../../server/sonora.rs) sur socket Unix ou canal nommé Windows. Jusqu’à 100 éléments à suivre et 40 résultats de recherche. Le serveur conserve le lien et accepte un identifiant temporaire pendant dix minutes au maximum pour agir sur le résultat exact. |
| [Serein](../../plugins/serein/) | Micro, écoute, état de l’appel et volume de l’ordinateur. | [Zone de notification de Linux](../../server/serein.rs) et opérations audio natives déclarées dans le manifeste. |
| [Moniteur](../../plugins/monitor/) | Historique du CPU, mémoire, disque, trafic cumulé et temps de fonctionnement. | Lecture interne de mesures agrégées, sans noms de processus ni chemins. |
| [OBS Studio](../../plugins/obs/) | Quatorze commandes et des champs propres à la scène et au raccourci. | [Client OBS](../../server/obs.rs) connecté à l’interface de bouclage locale. Seules les commandes des boutons enregistrés sont acceptées. |

[Page de Sonora avec une file simulée](https://remakelive.github.io/Next-Desk/fr/demo.html?scene=sonora)

## Installation depuis le navigateur

Dans **Réglages → Plugins → Installer un fichier**, choisissez un manifeste JSON ou sélectionnez ensemble `manifest.json` et `Panel.vue`. Vous pouvez aussi distribuer les deux au format JSON dans un fichier `.ndplugin` avec les propriétés `manifest` et `panel` (texte Vue). L’[exemple de concentration](../../examples/focus.ndplugin) comprend un schéma pour la durée en minutes et un écran avec commande de pause. Le minuteur de cet exemple fonctionne uniquement tant que l’écran est ouvert.

Le programme d’installation compile le composant avant de demander confirmation. Installez uniquement du code de confiance. L’interface web accepte `view`, `blank`, `counter`, `clock`, `timer`, les mesures du tableau du moniteur et `monitor.read`. Pour utiliser le clavier, le lancement d’applis, le mixeur, OBS ou d’autres commandes natives, installez le manifeste dans le dossier de l’hôte. Aucun exécutable n’est téléchargé.

Le serveur enregistre les installations et les plugins désactivés dans `board.json.plugins.json` à côté du panneau. Les limites sont de 64 paquets, 256 Kio par manifeste, 512 Kio par composant et 8 Mio au total. Les identifiants doivent être uniques. Lors de la désactivation ou de la suppression d’un plugin, le serveur vérifie tous les dossiers enregistrés. S’il manque une action, il conserve le catalogue actif. Les téléphones associés ne peuvent pas modifier le catalogue.

## Enregistrer une extension

[Rust](../../server/plugins.rs) détecte les dossiers de plugins à côté de l’exécutable. Vous pouvez définir un autre dossier racine avec `NEXT_DESK_PLUGINS`. Le fichier facultatif `default.json` à la racine définit la grille initiale quand aucun panneau n’a encore été enregistré. Avec un dossier racine vide, le panneau contient uniquement le bouton protégé Réglages. Le JSON du panneau conserve les références aux actions et les paramètres.

1. Placez ce manifeste dans `plugins/demo/manifest.json`. Utilisez des identifiants uniques. Une action avec `handler: "view"` ouvre la page du plugin avec la configuration du bouton. Pour un paquet sans page, utilisez `panel: false`. Les actions avec `internal: true` sont réservées aux appels depuis une page.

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

2. Créez `plugins/demo/Panel.vue`. Seul le module `vue` peut être importé. Écrivez les classes WindRust en toutes lettres. L’hôte fournit les propriétés `messages` pour les traductions, `invoke` pour les opérations autorisées, `action` pour l’identifiant et `config` pour les paramètres.

```vue
<script setup>
const props = defineProps(['config'])
</script>
<template>
  <main class="grid h-screen place-items-center text-3xl">{{ props.config.note || 'Demo' }}</main>
</template>
```

3. Sur l’ordinateur, choisissez **Réglages → Plugins → Recharger les plugins**. Rust vérifie les manifestes, les identifiants et la compatibilité avec le panneau avant de publier le catalogue complet. Si Rust refuse la modification, la session conserve le catalogue précédent. Corrigez les fichiers avant de redémarrer. Le navigateur compile le composant à l’ouverture.
4. Dans **Réglages → Panneau → Ajouter un bouton**, recherchez **Show note** (ou **Mostrar nota**), saisissez le texte et enregistrez. Pour retirer un plugin, supprimez d’abord ses boutons enregistrés, retirez son dossier puis rechargez le catalogue.

Vous pouvez ajouter des pages et réutiliser les opérations enregistrées sans recompiler Next Desk. Les fonctionnalités natives comme l’audio, Sonora, OBS et la lecture des mesures ont leurs propres adaptateurs Rust. Pour ajouter une opération système, vous devez développer, valider et compiler son adaptateur. Le manifeste ne peut pas exécuter de commandes arbitraires.

## Schémas et langues

Chaque titre, description, avertissement et message comprend `es` et `en`. Vous pouvez ajouter `de`, `fr`, `it`, `pt-BR`, `ja` et `zh-CN`. Si la langue choisie manque, Next Desk utilise le texte anglais de l’entrée. Pour traduire le champ de l’exemple précédent, remplacez sa propriété `title` par cet objet.

```json
{ "es": "Texto", "en": "Text", "de": "Text", "fr": "Texte", "it": "Testo", "pt-BR": "Texto", "ja": "テキスト", "zh-CN": "文本" }
```

Dans le modèle initial, vous pouvez enregistrer dans `messages` une clé `pad.<id del botón>` en remplaçant la partie entre chevrons par l’identifiant du bouton. Le libellé est traduit uniquement s’il correspond au libellé espagnol enregistré. Pour mettre en valeur les commandes directes comme celles de l’audio, ajoutez `"keyStyle": "solid"` à l’action. Le thème personnalisé reste prioritaire.

Chaque entrée de `fields` définit un titre par langue et un type. Les actions utilisent une liste de clés de ces champs. Les types acceptés sont les chaînes de longueur limitée ou à valeurs énumérées et les entiers dont les bornes minimale et maximale sont positives ou nulles. Utilisez `required` pour les champs obligatoires et `default` pour la valeur initiale. Le [manifeste de Sonora](../../plugins/sonora/manifest.json) illustre les trois variantes. Traduisez les clés des énumérations dans `messages` en conservant leur valeur d’origine dans le fichier.

Le registre des actions génère les groupes du sélecteur. L’éditeur convertit la définition en schéma pour `SchemaForm` de Remake UI et le valide avant l’enregistrement. Rust vérifie à nouveau les clés, les types et les limites avec le même manifeste. Les libellés personnalisés conservent leur langue d’origine. Certains diagnostics de l’hôte restent en espagnol.

Le champ `widget` permet de choisir une commande compacte. Utilisez `shortcut` pour une combinaison de touches, `application` pour l’identifiant d’une appli installée, `session` pour un flux audio ou `percent` pour un entier entre 0 et 100. Consultez les manifestes du [clavier](../../plugins/keyboard/manifest.json), du [lanceur](../../plugins/launcher/manifest.json) et du [mixeur](../../plugins/mixer/manifest.json). L’enregistreur reprend l’ordre des touches de modification de [TikTools](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/hotkeys) sous [licence MIT](../../plugins/keyboard/LICENSE).

Les panneaux reçoivent `theme` et les variables CSS `--accent`, `--surface`, `--background`, `--radius` et `--gap`. Prévoyez des valeurs de repli pour le thème d’origine. Par exemple, utilisez `color: var(--accent, #c0f388)`.

Sonora utilise `"suggestions": "sonora.search"`. Rust exige une recherche interne en lecture seule du même plugin. L’éditeur envoie `text` et éventuellement `filter`, puis conserve la requête sans le jeton temporaire.

Utilisez `"widget": "search"` pour un champ de texte avec dictée. Ajoutez `"voiceSearch": true` au manifeste pour afficher le micro de l’hôte. Observez `props.dictation?.value` pour recevoir `{ text }` ou `{ focus: true }` pour activer la saisie manuelle. L’iframe ne reçoit aucun son. Excluez les commandes horizontales du geste de retour avec `data-no-swipe`.

## Compilation et autorisations

Le [compilateur](../../src/stage/) adapte l’extraction des classes, la liaison des modules et le traitement en arrière-plan de [Stage Engine](https://github.com/RemakeLive/stage-engine/tree/0e2be5e2668a47eb3e853eac96a07581fc6c4950/src/compiler) sous [licence MIT](../../src/stage/LICENSE). Vize et WindRust s’exécutent dans un worker du navigateur à l’ouverture de la première page d’un plugin. Les deux fichiers WASM compressés représentent environ 10,3 Mo dans cette version. Le navigateur les met en cache par URL et garde en mémoire le résultat de la compilation de chaque composant jusqu’au rechargement.

Le composant est monté dans une iframe avec `sandbox="allow-scripts"` et une politique de sécurité du contenu qui bloque les connexions réseau directes. Un `MessageChannel` transmet les commandes et les résultats. Les identifiants de connexion de l’utilisateur restent sur l’hôte. Installez uniquement du code local de confiance. Le rechargement accepte les dossiers locaux sans vérifier les signatures de tiers.

En mode édition, **Nouveau dossier → Écran** transforme tout plugin avec `panel: true` en bouton ouvrant sa vue complète. L’hôte et les téléphones associés naviguent depuis la même grille. Enregistrer la page de Sonora donne accès à la file, aux recherches et aux commandes de lecture. Un bouton de commande individuel n’utilise que ses paramètres enregistrés. Les pages de la grille partagent les autorisations du panneau.

L’adaptateur de Sonora provient de l’[exemple de TikTools](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/sonora) sous [licence MIT](../../plugins/sonora/LICENSE). Il n’est pas nécessaire de lancer TikTools en même temps que Next Desk.

### Serein

[Écran de Serein avec des données d’appel simulées](https://remakelive.github.io/Next-Desk/fr/demo.html?scene=serein)

Le [menu de Serein](https://github.com/ViceVerse-cz/Serein/blob/cba7149f9544499ae88182176337b048e37767ec/crates/platform/src/tray.rs) regroupe entre deux séparateurs deux cases à cocher pour la voix et la commande de déconnexion. L’adaptateur Linux identifie l’icône `serein` de la zone de notification et vérifie la structure avant d’utiliser les cases. Il déduit l’état de l’appel de la disponibilité de la commande de déconnexion. Il ne demande aucun nom de compte ou de canal. Il permet uniquement de régler le micro et l’écoute et d’afficher la fenêtre. Si l’icône est absente ou le format incompatible, la section de volume général reste disponible.
