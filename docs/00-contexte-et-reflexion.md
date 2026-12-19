# 00 — Contexte et réflexion

## 1. L'idée de départ

Le 18 décembre 2026, Arnaud fait ce constat : React, Vue, Tailwind et CSS ont été inventés **par des développeurs, pour des développeurs**. Or aujourd'hui, l'essentiel du code est écrit par des agents IA. Pourquoi continuer à écrire avec des outils pensés pour des humains ? Pourquoi ne pas passer à un langage simple pour l'IA, quitte à ce qu'il soit incompréhensible pour l'humain ?

Avec une question en suspens : garde-t-on des langages lisibles **pour ne pas perdre la main**, pour que l'humain reste le garde-fou de l'IA ?

Le besoin formulé :

- un langage de style front qui ne soit **pas du CSS écrit par l'agent**, mais que les navigateurs exploitent **comme du CSS** ;
- pour **économiser des tokens**, aller **plus vite**, être **plus performant** et **plus créatif** ;
- dans l'esprit de Tailwind, qui avait changé la façon d'écrire du style… mais pour des développeurs. Avec les agents, Tailwind n'a plus la même raison d'être ;
- qui réponde à **tous les sites** : des petits sites statiques générés par IA jusqu'à l'ajout de fonctionnalités sur de gros sites dotés d'un design system et de règles.

## 2. Rattle, la source d'inspiration

Dépôt : <https://github.com/anthropics/rattle> (README consulté le 19 décembre 2026).

Ce que le README en dit :

- Rattle est un langage **proche de Rust**, à **types dépendants**. C'est une **préversion de recherche** : non maintenue, sans contributions acceptées, sans audit de sécurité.
- Il comporte trois parties : le langage, **AnTT** (une théorie des types et un assistant de preuve, où s'écrivent les contrats et les preuves) et un modèle formel du processeur x86 et de Linux.
- Ses objectifs : une correction vérifiée **de bout en bout, jusqu'aux octets de l'exécutable** ; une compilation très rapide (cible : des builds de débogage 10 fois plus rapides que Rust) ; des binaires rapides.
- Chaque fonction porte des contrats **`requires`** (ce que l'appelant doit garantir) et **`ensures`** (ce que la fonction garantit en retour). Le compilateur les transforme en obligations de preuve. Un programme compilé sans preuves n'a aucune garantie.
- Sa syntaxe, son système de types et sa bibliothèque standard suivent **Rust** : il reste lisible.
- Il est pensé pour un monde où **les LLM écrivent l'essentiel du code**, et livré avec deux *skills* au format Agent Skills pour travailler avec un modèle.
- Le mot-clé `unsafe` délimite les zones où le programmeur prend la responsabilité.

### La leçon de Rattle

Rattle n'est pas un langage illisible pour les humains. C'est un langage **vérifiable**. Son pari : l'humain ne relit plus chaque ligne écrite par l'IA, il **lit et valide des contrats**, et la machine prouve qu'ils sont tenus.

C'est une réponse directe à « pour ne pas perdre la main ? » : on garde la main **par les garanties**, pas par la lecture.

## 3. Analyse : pourquoi pas un « CSS illisible pour l'IA » ?

### 3.1 Les navigateurs ne comprennent que le CSS

Un nouveau langage de style ne peut être que :

- **compilé en CSS** (comme Sass ou Tailwind) ;
- ou **interprété en JavaScript au chargement**, ce qui coûte en performance et provoque un flash de page non stylée.

Une adoption native par les navigateurs demanderait des années de standardisation : hors de portée.

### 3.2 Plus compact ne veut pas dire moins de tokens

Les tokenizers des modèles sont appris sur des textes existants. `flex`, `gap`, `padding` coûtent un token chacun. Une notation cryptique inventée est souvent découpée en plusieurs morceaux et coûte **plus**. Tailwind est déjà très dense.

### 3.3 Les modèles sont bons sur ce qu'ils ont vu

Les modèles ont été entraînés sur des milliards de lignes de CSS et de Tailwind. Face à un langage inconnu, ils font plus d'erreurs. Et la documentation nécessaire pour l'apprendre coûte des tokens à chaque session.

### 3.4 La lisibilité garde une valeur

Elle sert à déboguer, relire un diff, auditer. Mais l'humain n'a pas à relire 800 lignes de CSS : il doit pouvoir lire **l'essentiel**.

### 3.5 Les vrais problèmes d'un agent qui écrit du style

Tailwind résolvait des problèmes humains : nommer des classes, faire des allers-retours entre HTML et CSS, rester cohérent grâce à la configuration. Pour un agent, nommer et faire des allers-retours ne coûte rien.

Ses vrais problèmes sont ailleurs :

| Problème | Conséquence |
|---|---|
| Il **ne voit pas** (ou mal) le rendu | débordements sur mobile, contrastes insuffisants, boutons trop petits, chevauchements |
| Il **dérive** | valeurs « magiques », quatorze nuances de gris, écarts avec le design system |
| Il est **verbeux** | beaucoup de CSS, donc de tokens, pour peu d'intention |
| Ses erreurs sont **silencieuses** | une mise en page cassée reste un CSS parfaitement valide |

**Le constat clé : le CSS n'échoue jamais.** Une erreur de typage fait échouer une compilation Rust, alors qu'un bouton illisible ou une page qui déborde sur mobile passent sans bruit. Vernis donne au style **une notion d'échec**.

## 4. Options étudiées

| Option | Verdict | Pourquoi |
|---|---|---|
| A. Syntaxe ultra-compacte, illisible pour l'humain | ❌ écartée | plus de tokens en pratique, plus d'erreurs, aucun garde-fou |
| B. Nouveau langage interprété en JS dans le navigateur | ❌ écartée | coût de performance, flash au chargement, dépendance d'exécution |
| C. Proposer un nouveau standard aux navigateurs | ❌ hors de portée | des années de standardisation |
| D. Tailwind + linters + tests visuels | ⚖️ **référence de comparaison** | crédible, mais sans intention de haut niveau, sans thème généré, sans garanties intégrées au build, sans erreurs pensées pour l'agent, sans politiques de design system |
| E. **Langage d'intention compilé + contrats vérifiés sur le rendu réel** | ✅ **retenue** | voir ci-dessous |

## 5. La solution retenue

Trois couches :

1. **L'intention**, ce que l'agent écrit : un thème et des composants décrits par rôles (`stack`, `surface raised`, `text xl strong`…), sans pixels ni couleurs en dur.
2. **Les garanties**, des contrats `ensures` : contraste, absence de débordement, taille des zones tactiles, cohérence avec le thème, performance. Avec des **défauts sûrs** appliqués partout.
3. **Le compilateur et le vérificateur** : il génère le CSS, affiche les pages dans un vrai navigateur, mesure, et renvoie des erreurs structurées que l'agent sait corriger.

Deux idées reprises directement de Rattle :

- **`raw { }`**, l'équivalent de `unsafe` : du CSS brut autorisé mais signalé, hors garanties statiques. L'humain sait exactement où regarder.
- **La créativité sous contrainte** (`explore`, v1) : le compilateur génère des variantes, élimine celles qui cassent une garantie et montre une galerie des survivantes.

## 6. Le rôle de l'humain

| L'humain… | L'agent… | La machine… |
|---|---|---|
| fixe le thème et les politiques (quelques dizaines de lignes) | écrit les composants en `.vrn` | génère le CSS |
| choisit parmi les variantes proposées | corrige à partir des erreurs | mesure le rendu réel |
| relit les zones `raw` signalées et les captures | n'écrit du CSS brut qu'en dernier recours | refuse ce qui casse un contrat |

L'humain ne relit plus le CSS généré. **Le garde-fou, ce sont les contrats.**
