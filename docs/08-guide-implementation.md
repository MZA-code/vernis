# 08 — Guide d'implémentation pour les agents

Ce document ne définit pas le langage (docs 02 à 05) : il dit **comment construire** le prototype sans diverger. En cas de conflit, la spécification l'emporte ; signale l'écart dans `decisions.md`.

## 1. Flux de données

Chaque étape est une **fonction pure** qui reçoit des données et renvoie des données plus des diagnostics. Seuls `check/` (navigateur, serveur), `fix/loop.ts` (par les fonctions de lecture et d'écriture qu'on lui donne) et `cli.ts` (fichiers, processus) ont des effets de bord. Aucune étape ne lance d'exception pour une erreur de l'utilisateur : elle produit un `Diagnostic`.

```text
lire fichiers ─► parse()   ─► Ast[] + Diagnostic[]
              ─► resolve() ─► Program + Diagnostic[]        (use, schéma par contexte, garanties effectives)
              ─► theme()   ─► Theme + Diagnostic[]          (généré ou importé)
              ─► compile() ─► { css, map } + Diagnostic[]
              ─► staticChecks() ─► Diagnostic[]
              ─► runChecks() ─► Diagnostic[]                (check et audit seulement)
              ─► report()  ─► texte | JSON, code de sortie
```

## 2. Types centraux (esquisse)

Les noms exacts sont libres ; la forme ne l'est pas.

```ts
interface Pos  { line: number; col: number }          // à partir de 1, col en points de code
interface Span { file: string; start: Pos; end: Pos } // file : relatif à la config, séparateur '/'

type Context = 'theme' | 'fonts' | 'theme-from' | 'policy' | 'defaults' | 'ensures' | 'page'
             | 'component' | 'part' | 'variant' | 'state' | 'target';

interface Declaration { keyword: string; args: Arg[]; span: Span }   // chaque Arg a aussi son Span
interface Block { kind: 'component' | 'part' | 'variant' | 'state' | 'target' | …; name?: string;
                  items: Item[]; span: Span }

interface Program {          // après resolve()
  mode: 'create' | 'integrate';
  theme: ThemeSource;        // paramètres ou import
  policy: Rule[];
  components: Component[];   // ordre de la source après développement des use
  targets: Target[];
  effectiveRules: Map<string /* composant */, Rule[]>;   // doc 03 §1
}

interface Diagnostic {       // doc 04 §5
  code: string; severity: 'error' | 'warning'; rule: string; message: string;
  source?: Pos & { file: string };
  component?: string; part?: string; variant?: string;
  where?: { pages: string[]; selector: string; viewports: number[]; schemes: string[] };
  occurrences?: number; measured?: number | string; expected?: string;
  fix: Fix[];
}
interface Fix { label: string; result?: string; edits: { file: string; range: { start: Pos; end: Pos }; newText: string }[] }
```

## 3. Le schéma, source unique

`src/schema/` décrit chaque mot-clé **par contexte**. Une entrée contient au minimum :

| Champ | Contenu | Utilisé par |
|---|---|---|
| `name` | le mot-clé | parseur, doc, skill |
| `contexts` | les contextes où il est admis, avec une signature par contexte | résolution (`VRN200`, `VRN209`) |
| `args` | arguments positionnels et clés, typés (`SPACE`, `SIZE`, `RADIUS`, `ROLE`, `SURFACE`, `LENGTH`, énumération…), facultatifs ou non, valeur par défaut | parseur, résolution (`VRN201`, `VRN202`), suggestions |
| `emit` | fonction qui produit les déclarations CSS (pour les mots-clés de style) | compilation |

Écart consigné ([D-067](decisions.md)) : `emit` n'est pas un champ du schéma. L'émission vit dans `src/compile/emit.ts`, aiguillée par le nom du mot-clé : elle dépend du thème et des préfixes, que le schéma ignore, et le schéma reste ainsi importable sans le compilateur (parseur, *skill*). Un test vérifie que chaque mot-clé de style a une émission.
| `summary` | une ligne **courte** en anglais (elle entre dans le budget de la *skill*, [D-049](decisions.md)) | doc, skill |
| `example` | un exemple court qui doit s'analyser (vérifié par un test) | doc, skill, tests |
| `since` | `0` ou `1` (`1` → `VRN105`) | parseur |

`src/schema/diagnostics.ts` contient le catalogue des codes (code, règle, gravité par défaut, gabarit du message). **Ne recopie jamais** une signature ou un code ailleurs : importe-les. Les noms réservés (doc 02 §4) se calculent à partir du schéma.

## 4. Stratégie de test

| Niveau | Quoi | Où |
|---|---|---|
| Unitaire | lexer (chaque lexème du doc 02 §3, CRLF, BOM, positions), parseur (reprise après erreur), résolution, générateur de thème, formats de rapport | `tests/unit/` |
| Propriété / exhaustif | matrice de contraste de J2 sur 240 thèmes | `tests/unit/theme` |
| Snapshot | CSS et `vernis.map.json` des exemples ; un test compile deux fois et compare les octets | `tests/snapshots/` |
| Données | chaque dossier de `fixtures/` (doc 06 §6) : code, position, code de sortie | `tests/fixtures.test.ts` |
| Rendu | vérificateur sur les fixtures de rendu et les exemples (Chromium) | `tests/render/` |
| Boucle fermée | appliquer la première correction (la raison d'un `relax` écrite à la place de `<reason>`), recompiler, revérifier ; listage des fixtures et outils communs dans `tests/fixtures.ts` | `tests/render/closed-loop*` |
| Processus | le CLI compilé, lancé par un lien comme le fait npm | `tests/unit/bin.test.ts` |

`npm run test:unit` ne lance jamais de navigateur, pour rester sous quelques secondes. Les tests de rendu passent leur temps à attendre Chromium : un navigateur partagé par fichier (`sharedBrowser`), quatre tests à la fois par fichier, trois fichiers à la fois. Un nouveau fichier de rendu long se découpe, plutôt que d'augmenter ces nombres : au-delà, la machine sature et les délais expirent ([D-072](decisions.md)).

## 5. Pièges connus

- **Couleur des surfaces** : redéfinir `--v-fg` ne suffit pas, `surface` doit aussi fixer `color` (doc 04 §2.5).
- **Contraste après arrondi** : vérifie les couleurs telles qu'émises (arrondies, ramenées dans le gamut), pas les valeurs de calcul.
- **Déterminisme** : pas de `Date`, pas de `Math.random`, pas d'itération sur un `Set`/`Map` dont l'ordre d'insertion dépend du système de fichiers ; trie les résultats de `fast-glob` ; chemins avec `/` ; sortie en LF ; version figée de Lightning CSS.
- **Windows** : les fichiers `.vrn` peuvent contenir des CRLF ; les colonnes ne doivent pas en être décalées. N'utilise pas `path.join` pour les chemins écrits dans la map ou le rapport (utilise `path.posix` après normalisation).
- **`raw`** : le contenu se lit sans interpréter `#` ; garde la position de chaque ligne pour relier une erreur de Lightning CSS à la bonne ligne du `.vrn`.
- **États et survol** : la souris de Chromium peut survoler un élément au chargement ; `atRest` (`src/check/visit.ts`) la sort de la page avant toute mesure au repos, **sans condition** : lire `:hover` d'abord crée une course, car Chromium peut appliquer le survol après la lecture ([D-075](decisions.md)).
- **Point d'entrée** : compare des chemins réels (`isMain`), sinon le CLI ne fait rien quand npm le lance par un lien.
- **axe-core** : les résultats `incomplete` sont des avertissements (`VRN501`), jamais des erreurs ; pense à émuler le mode sombre avant d'appeler axe.
- **Polices** : attends `document.fonts.ready` avant toute mesure, sinon les largeurs varient d'une exécution à l'autre.
- **Périmètre** : en intégration, un défaut du site existant ne doit pas faire échouer `check` (doc 03 §3.4).
- **`target`** : hors couche, en fin de fichier (doc 04 §3.2) ; une régression de J7 vient souvent de là.

## 6. Définition de « terminé » pour un jalon

- [ ] Les critères « terminé quand » du doc 06 §5 sont couverts par des tests, et ces tests sont verts (`npm test`).
- [ ] `npm run typecheck` est vert.
- [ ] Chaque diagnostic ajouté a un code du catalogue, une position, une mesure si elle s'applique et une correction applicable quand c'est possible.
- [ ] Toute décision prise en route est **reportée dans la spécification** et consignée dans `docs/decisions.md`.
- [ ] Les idées hors périmètre sont notées dans `docs/07-questions-ouvertes.md`, pas implémentées.
- [ ] Un commit unique, au message clair (`J3: compile AST to CSS with source map`).

## 7. Quand la spécification ne suffit pas

1. Cherche dans `decisions.md` : la question a peut-être déjà été tranchée.
2. Sinon, choisis l'option **la plus simple** qui respecte `01-principes.md` (l'ordre des principes départage).
3. Mets à jour le document de spécification concerné, puis ajoute une entrée `D-xxx` dans `decisions.md`.
4. Si le choix engage le produit (syntaxe visible par les agents, garantie nouvelle, rupture de compatibilité), note-le aussi dans `07-questions-ouvertes.md` pour que l'humain le revoie.
