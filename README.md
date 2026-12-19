# Vernis — un langage de style pour agents IA

> **Nom de code provisoire.** Extension de fichier : `.vrn` · Commande : `vernis` · Statut : spécification v0.2 (19 décembre 2026, après [revue](docs/revue-2026-12-19.md)) ; **prototype v0 implémenté** (jalons J0 à J9) ; expérience E1 faite, E2 et E3 préparées, **en attente de l'accord de l'humain** pour être lancées ([résultats](docs/experiences.md))

Vernis est un langage de style front **écrit par des agents IA et vérifié par une machine**, plutôt que relu ligne à ligne par un humain.

L'agent décrit une **intention** (mise en page, surfaces, typographie, thème) et des **contrats** (`ensures`). Le compilateur :

1. génère du **CSS standard** (aucun JavaScript à l'exécution) ;
2. affiche le résultat dans un **vrai navigateur**, à plusieurs largeurs d'écran, en clair et en sombre ;
3. **refuse la compilation** si une garantie est violée, avec une erreur rédigée pour que l'agent se corrige seul.

L'idée vient de [Rattle](https://github.com/anthropics/rattle), le langage de recherche d'Anthropic où chaque fonction porte des contrats `requires` / `ensures` vérifiés par la machine.

## Le principe en une image

```text
  fichier .vrn (intention + contrats)
            │
            ▼
      compilateur ───────────► vernis.css (CSS standard)
            │
            ▼
      vérificateur (Chromium sans interface, 320 → 1920 px, clair/sombre)
            │
      ┌─────┴──────┐
      ▼            ▼
    ✓ OK     ✗ erreurs structurées ──► l'agent corrige ──► recompile
```

## Deux usages visés

| | Mode **création** | Mode **intégration** |
|---|---|---|
| Pour | petits sites générés par IA, prototypes, landing pages | nouvelles fonctionnalités sur des sites existants dotés d'un design system |
| Thème | généré à partir de quelques paramètres (`hue`, `mood`, `density`…) | importé depuis les tokens existants (JSON DTCG, variables CSS) |
| Règles | garanties par défaut | politiques du design system, non négociables |
| CSS produit | autonome (avec reset) | isolé dans des `@layer`, sans reset, coexiste avec l'existant (seuls les `target` sont hors couche) |

## Lire dans l'ordre

| Fichier | Contenu |
|---|---|
| [`docs/00-contexte-et-reflexion.md`](docs/00-contexte-et-reflexion.md) | idée de départ, Rattle, analyse, options écartées, solution retenue |
| [`docs/01-principes.md`](docs/01-principes.md) | principes de conception |
| [`docs/02-langage.md`](docs/02-langage.md) | syntaxe, vocabulaire, exemples |
| [`docs/03-garanties.md`](docs/03-garanties.md) | catalogue des contrats et façon de les mesurer |
| [`docs/04-compilateur-et-verificateur.md`](docs/04-compilateur-et-verificateur.md) | architecture, CSS produit, format d'erreurs, CLI |
| [`docs/05-sites-existants-et-design-systems.md`](docs/05-sites-existants-et-design-systems.md) | intégration aux gros sites et aux design systems |
| [`docs/06-prototype-v0.md`](docs/06-prototype-v0.md) | périmètre, stack, jalons, expériences, critères d'acceptation |
| [`docs/07-questions-ouvertes.md`](docs/07-questions-ouvertes.md) | ce qui reste à trancher |
| [`docs/08-guide-implementation.md`](docs/08-guide-implementation.md) | pour les agents : flux de données, schéma, tests, pièges, définition de « terminé » |
| [`docs/decisions.md`](docs/decisions.md) | journal des décisions (le pourquoi de chaque choix) |
| [`docs/revue-2026-12-19.md`](docs/revue-2026-12-19.md) | revue de la v0.1 : défauts trouvés et corrections |
| [`docs/experiences.md`](docs/experiences.md) | résultats des expériences E1 à E3 |
| [`experiments/README.md`](experiments/README.md) | marche à suivre des expériences (briefs, scripts, lancement après accord) |
| [`CLAUDE.md`](CLAUDE.md) | consignes de travail pour Claude Code |
