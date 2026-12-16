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

Voir `docs/manual-check.md` pour la vérification manuelle dans CadencR. La CI épingle la CLI CadencR et valide l'onglet. Pousser un tag `v*` construit le paquet et l'attache à une release GitHub ; les modèles de soumission au registre sont dans `registry/`.

## Licence

MIT, voir `LICENSE`.
