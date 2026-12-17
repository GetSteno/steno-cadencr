# Sténo pour CadencR

[English version](README.md)

Un onglet [CadencR](https://github.com/merkr-software/CadencR) qui place vos réunions [Sténo](https://github.com/GetSteno/Steno) à côté de votre conversation avec l'agent.

## Ce que fait l'onglet

- **Consulter vos réunions.** Parcourez les plus récentes, cherchez dans toutes, et ouvrez-en une pour voir ses participants, ses décisions, ses actions, son compte rendu et sa transcription.
- **Démarrer et arrêter l'écoute.** Donnez un titre à la réunion et choisissez un projet Sténo, puis cliquez sur « Démarrer ». Cliquez sur « Arrêter » quand c'est fini.
- **Aller plus loin avec l'agent.** Chaque réunion propose une demande prête à copier. Collez-la dans la conversation : l'agent lit la réunion grâce au serveur MCP de Sténo.

## Prérequis

- Une version de Sténo qui inclut `steno listen` (GetSteno/Steno#1078). Avec une version plus ancienne, l'onglet vous demande de mettre Sténo à jour. Voir les [instructions d'installation](https://github.com/GetSteno/Steno#installation).
- `steno` dans le PATH de votre shell de connexion (par exemple `~/.local/bin`), car c'est là que CadencR cherche les programmes.
- macOS ou Linux, x86-64.
- Pour « Démarrer » et « Arrêter », l'application Sténo doit être ouverte : l'onglet ne la lance pas.

## Confiance et confidentialité

CadencR vous demande de confirmer « Je fais confiance à ce code » quand vous installez un onglet qui peut lancer des commandes. Cet onglet déclare un seul programme, `steno`, et n'en lance aucun autre. Il n'a ni accès réseau, ni serveur, ni autre permission.

- Il n'affiche que ce que `steno mcp call` et `steno listen status` renvoient. Les réunions confidentielles ne sont jamais listées ni affichées : c'est Sténo lui-même qui les écarte.
- Il se contente de lire. La seule action qui a un effet est l'écoute, et seulement quand vous cliquez sur « Démarrer » ou « Arrêter ». Rien ne démarre ni ne s'arrête tout seul, ni au chargement, ni quand vous changez de conversation.
- Il ne lit jamais la base de données ni les fichiers de Sténo.
- L'audio ne passe jamais par l'onglet.

### Quel texte de réunion peut parvenir à un agent IA

L'onglet n'appelle jamais lui-même d'agent IA et ne met jamais le texte d'une réunion dans une conversation. Deux autres chemins peuvent envoyer ce texte à l'éditeur d'un agent. Chacun a son propre agent, et ce peuvent être deux éditeurs différents.

**1. L'agent choisi dans Sténo** (Réglages → Agent IA : Claude Code, Codex…). Sténo transcrit sur votre ordinateur et n'envoie que du texte, jamais d'audio. L'éditeur traite ce texte selon ses propres conditions. Sténo envoie du texte quand :

- **Le compte rendu est rédigé.** Sténo envoie la transcription (avec le nom des intervenants, sans les apartés), le titre et la date, le nom des participants, vos notes et moments marqués, le contexte et les documents ajoutés à l'arrêt, et votre profil (nom, rôle, équipe). Si la réunion appartient à un projet, il envoie aussi le nom du projet, son contexte et ses documents, ses actions ouvertes, les décisions toujours en vigueur et les questions ouvertes du compte rendu précédent. Quand vous cliquez sur « Arrêter » dans l'onglet, la réunion se termine exactement comme avec le bouton « Arrêter » de Sténo. Qu'un compte rendu suive ou non dépend de Réglages → Comptes rendus → « Délai avant la rédaction » :
  - « Ne pas rédiger automatiquement » (le réglage par défaut) : rien n'est envoyé tant que vous ne demandez pas le compte rendu à Sténo : sa fenêtre après l'arrêt (ou sa notification de fin de réunion) propose de le rédiger maintenant ou plus tard.
  - Un délai : une fois écoulé, Sténo rédige le compte rendu tout seul et envoie le texte ci-dessus. Cliquer sur « Arrêter » dans l'onglet suffit alors à le déclencher.
- **Un compte rendu a été rédigé.** Certaines fonctions envoient alors du texte d'elles-mêmes :
  - La corrélation, si Réglages → Corrélation est en automatique (par défaut, elle se fait à la demande). Elle envoie les points techniques, les questions ouvertes et les décisions du compte rendu, et laisse l'agent lire en lecture seule les dépôts et connecteurs cochés.
  - L'état du projet, une fois que vous l'avez demandé dans un projet. Il est réécrit après chaque nouveau compte rendu, à partir des comptes rendus récents, des actions et des décisions du projet.
- **Vous demandez quelque chose pendant une réunion.** C'est-à-dire dire « Sténo » suivi d'une commande, ou taper une question. Sténo envoie votre question, les deux dernières minutes de la transcription (toute la transcription jusque-là pour un récapitulatif), vos notes, et les actions ouvertes, décisions et état du projet.
- **Vous demandez autre chose**, comme une question sur des réunions passées ou une vérification de projet.

**2. L'agent de votre conversation CadencR**, quand vous utilisez la demande préparée par l'onglet.

- **Copier** ne met que le titre et l'identifiant de la réunion dans votre presse-papiers. Rien n'est envoyé tant que vous n'avez pas collé la demande dans une conversation et ne l'avez pas envoyée vous-même.
- Une fois envoyée, votre agent CadencR peut lire cette réunion grâce au serveur MCP de Sténo, si vous avez ajouté ce serveur à l'agent (voir [l'installation de Sténo](https://github.com/GetSteno/Steno#after-installation)). Il lit en général le compte rendu, la transcription, les décisions et les actions. Il envoie ce qu'il lit à son propre éditeur, selon les conditions de cet éditeur. Sténo ne choisit pas cet agent et ne voit pas ce qu'il en fait.
- `steno mcp` (et le `steno mcp call` de l'onglet) se contente de lire la base de données et n'appelle jamais d'agent lui-même.

**Réglages de protection, et quand ils s'appliquent**

- **Réunion ou projet confidentiel.** Vous cochez « Confidentiel » dans Sténo, démarrez la réunion dans un projet confidentiel, ou lui donnez un titre qui contient un mot de Réglages → Confidentialité → « Titres exclus ». Une telle réunion ne fait aucun appel IA qui quitte votre ordinateur : pas de compte rendu par un agent en ligne, pas de corrélation, pas de question. Si un modèle local est téléchargé, son compte rendu est rédigé sur votre ordinateur par l'IA locale de Sténo. Il faut pour cela « Compte rendu local pour les réunions confidentielles » (Réglages → Confidentialité, activé par défaut) ; sinon, aucun compte rendu n'est rédigé. Une réunion confidentielle est aussi écartée de `steno mcp` : ni l'onglet ni votre agent CadencR ne peuvent la lire par Sténo. Si vous choisissez un projet confidentiel en cliquant sur « Démarrer » dans l'onglet, la réunion est confidentielle dès le départ.
- **IA locale** (Réglages → Agent IA → IA locale). Comme agent par défaut, elle rédige les comptes rendus sur votre ordinateur et rien n'est envoyé ; les autres fonctions IA de Sténo sont alors indisponibles. Si l'IA locale ne rédige que les comptes rendus, les autres fonctions (questions, corrélation, état du projet) passent toujours par votre agent en ligne.
- **Les apartés** (un raccourci maintenu pendant l'écoute) sont écartés du compte rendu et de `steno mcp` : ni l'onglet ni votre agent CadencR ne les reçoivent.
- **Ce que ces réglages ne couvrent pas.** Ils couvrent ce que Sténo envoie et ce que son serveur MCP renvoie. Ils ne couvrent pas ce qu'un agent peut lire de lui-même : un agent autorisé à lire les fichiers de votre ordinateur, dans CadencR ou ailleurs, pourrait ouvrir directement la base de données de Sténo. Voir le [`SECURITY.md`](https://github.com/GetSteno/Steno/blob/26af394084d332cd7469beb9bf959ed75d23eb79/SECURITY.md) de Sténo.

Cette section décrit **Sténo 1.1.2**, la plus ancienne version avec laquelle l'onglet fonctionne, avec les réglages nommés ci-dessus. Elle suit la [documentation de confidentialité de Sténo à cette version](https://github.com/GetSteno/Steno/blob/26af394084d332cd7469beb9bf959ed75d23eb79/README.fr.md#confidentialité) (commit `26af394`, tag `v1.1.2`). Un Sténo plus récent peut ajouter des fonctions : son propre README fait foi pour ce qu'il envoie.

## Installation locale

```bash
npm ci
npm run build
mkdir -p ~/.cadencr/plugins/tabs/steno
cp -r tab.json icon.svg dist ~/.cadencr/plugins/tabs/steno/
```

Redémarrez CadencR, puis ouvrez l'onglet Sténo dans une conversation.

## Développement

```bash
npm ci
npm run typecheck   # TypeScript
npm test            # Vitest
npm run build       # construit dist/
npm run validate    # nécessite la CLI cadencr dans votre PATH
```

Voir `docs/manual-check.md` pour la vérification manuelle dans CadencR. La CI épingle la CLI CadencR et valide l'onglet. Pousser un tag `v*` construit le paquet et le publie dans une release GitHub immuable (créée en brouillon, complétée de ses fichiers, puis publiée ; une release publiée n'est jamais modifiée, une correction passe par une nouvelle version) ; les modèles de soumission au registre sont dans `registry/`.

## Licence

MIT, voir `LICENSE`.
