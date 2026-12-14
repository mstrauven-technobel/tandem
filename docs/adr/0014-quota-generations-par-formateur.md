# ADR-0014 — Quota de générations par formateur et plafond global (LLM10)

- **Statut :** accepté
- **Date :** 2026-12-14
- **Révision :** 2026-12-14, après la relecture de sécurité de l'incrément : toute erreur après les refus connus est comptée, et le plafond de l'API compte les générations en cours (voir [Révision du 2026-12-14](#révision-du-2026-12-14))

## Contexte

L'audit de sécurité fait avant la refacto du back relève un écart entre les règles et le code sur OWASP LLM10 (consommation non bornée).

- `llm.md` exige un « throttling par utilisateur ». Le recap (tableau LLM10, et « Placement dans l'architecture ») prévoit le `ThrottlerModule` de NestJS.
- L'[ADR-0001](0001-choix-sdk-llm.md) ne retient que `max_tokens`, 3 corrections au maximum et le plafond de dépense de la console Anthropic. Aucun ADR ne décide d'une limite de débit.
- Le code a un verrou par formateur (`GenerationLock`) : une génération à la fois. Il borne la **concurrence**, pas le **volume**.

Scénario retenu : un script local, avec un cookie de session valide, met lui-même l'en-tête `Origin` (seul un navigateur ne peut pas le falsifier). Il enchaîne des `POST /teaching-methods` sans fin. Chaque génération coûte jusqu'à 4 appels au LLM (1 proposition + 3 corrections), avec 16 000 tokens de sortie au plus par appel. De plus, `POST /session` est public en V1 ([ADR-0009](0009-identite-simulee-cookie-signe.md)) : le script peut ouvrir une session par formateur fictif et lancer une boucle par formateur, puisque le verrou est par formateur.

Ce qui limite déjà le risque : l'API n'écoute que sur 127.0.0.1, le contrôle de `Host` refuse le DNS rebinding, et le plafond de la console Anthropic arrête tout. Mais ce plafond arrête aussi tous les formateurs d'un coup, démo comprise.

Faits vérifiés le 14/12/2026 dans le dépôt (aucune bibliothèque en jeu) :

- Aucune dépendance `@nestjs/throttler` dans `package.json` ni dans `apps/api/package.json`.
- `TEACHING_METHOD_MAX_TOKENS` et `LESSON_PLAN_MAX_TOKENS` valent 16 000 ; `MAX_CORRECTIONS` vaut 3.
- Deux routes appellent le LLM : `POST /teaching-methods` et `POST /lesson-plans`. Elles partagent le même `GenerationLock`.
- En V1, toutes les requêtes viennent de 127.0.0.1 (`main.ts`). Or `@nestjs/throttler` identifie un client par son adresse IP par défaut (`getTracker`). Ce point vient de sa documentation et n'a pas été vérifié le 14/12/2026 : à confirmer si l'option B revient.

## Options

| Critère | **A. Quota par formateur dans `GenerationLock`** | B. `@nestjs/throttler` | C. Verrou + plafond de la console |
|---|---|---|---|
| Principe | Heure glissante : au plus N générations par formateur, et M pour toute l'API | Module standard de NestJS, décorateur `@Throttle` sur les deux routes | On garde l'existant et on corrige les règles |
| Clé de comptage | `trainerId` de la session | L'IP par défaut : un seul compteur pour tous en V1. Un *tracker* par `trainerId` est à écrire | — |
| Ce qui compte | Seulement une génération qui a atteint le LLM | Toute requête, refus métier et 400 compris | — |
| Formateurs fictifs multipliés | Bornés par le plafond global | Bornés seulement si l'on ajoute une deuxième limite | Non bornés avant le plafond de la console |
| Dépendance | Aucune | Une nouvelle | Aucune |
| Explicable au jury | Une classe, deux constantes | Configuration du module + *tracker* | Rien à expliquer, mais une règle non tenue |
| V3 (OIDC) | Inchangé : la clé reste le formateur | Inchangé | Insuffisant avec de vrais comptes |
| Coût | Quelques heures | Quelques heures + accord sur la dépendance | Nul |

## Décision

**Chaque formateur peut lancer au plus 20 générations par heure glissante, et toute l'API au plus 100 ; seules comptent les générations qui ont atteint le LLM ; le compteur vit en mémoire dans `GenerationLock`, et un dépassement est refusé en `429` avec le code fermé `GENERATION_QUOTA_REACHED`.**

## Justification

1. **La bonne clé est le formateur, pas l'IP.** En V1, tout vient de 127.0.0.1 : compter par IP mettrait tous les formateurs dans un même compteur. `@nestjs/throttler` demanderait donc du code en plus d'une dépendance en plus.
2. **Le plafond global ferme la faille de l'identité simulée.** Ouvrir une session par formateur fictif multiplie le quota par formateur, pas le plafond global. Avec l'OIDC (V3), le quota par formateur suffira et le plafond global restera un filet.
3. **On compte ce qui coûte.** Un refus métier (formation non enseignée, groupe introuvable, aucun extrait, supports indisponibles) ne touche pas au LLM : il ne doit pas épuiser le quota d'un formateur qui corrige sa demande.
4. **Au même endroit que le verrou.** Le verrou et le quota répondent à la même question (« ce formateur peut-il générer maintenant ? »). La refacto prévue (`GenerationLockInterceptor`) les déplacera ensemble.
5. **En mémoire, c'est suffisant en V1.** L'API est un seul processus. Un redémarrage remet les compteurs à zéro : au pire, une heure de quota en plus, ce qui reste sous le plafond de la console.
6. **Les valeurs sont une hypothèse.** Un formateur qui prépare une semaine de cours génère quelques fiches et un ou deux plans, et en relance certaines : 20 par heure laisse de la marge. 100 par heure pour toute l'API correspond à 5 formateurs à plein régime. À ajuster après mesure, sans nouvel ADR.

## Conséquences

**Positives**

- La règle LLM10 de `llm.md` et du recap est tenue, avec une clé adaptée à la V1.
- Le coût maximal d'une heure est connu : 100 générations × 4 appels au plus.
- Aucune nouvelle dépendance.

**Négatives et risques**

- **Compteur perdu au redémarrage.** Accepté en V1 (justification 5). Avec plusieurs instances de l'API (V3), il faudra un compteur partagé : nouvel ADR.
- **Un formateur peut être bloqué par les autres** quand le plafond global est atteint. Le message doit le dire sans accuser le formateur.
- ~~Une génération qui échoue après le LLM n'est pas comptée.~~ Corrigé par la [révision du 2026-12-14](#révision-du-2026-12-14) : le formateur pouvait provoquer cet échec.
- **Les valeurs peuvent gêner une démo** si elles sont trop basses : elles sont des constantes nommées, faciles à régler.
- Le support de cours ([ADR-0010](0010-generation-support-de-cours.md)) garde ses propres limites pour les chapitres de la file (12 au plus, un à la fois, un support en file par formateur). Seule la demande de sommaire, lancée par le formateur, passe par ce quota.

## Règles d'implémentation

- Deux constantes nommées et exportées : `MAX_GENERATIONS_PER_TRAINER_PER_HOUR = 20` et `MAX_GENERATIONS_PER_HOUR = 100`. Fenêtre glissante d'une heure : `QUOTA_WINDOW_MS = 60 * 60 * 1000`.
- Le quota vit dans `GenerationLock`, qui reçoit une horloge (`() => number`, `Date.now` dans l'API) pour que les tests fixent le temps, comme `SimulatedIdentityProvider`.
- Ordre des contrôles à l'entrée d'une génération : verrou d'abord (`GENERATION_IN_PROGRESS`), puis quota (`GENERATION_QUOTA_REACHED`). Un refus de quota ne prend pas le verrou.
- La clé est toujours le `trainerId` de la session (`@CurrentTrainer`), jamais une valeur du client.
- Une génération est comptée dans tous les cas, sauf un refus connu survenu avant le LLM : refus métier (`HttpException` levée par le contrôleur), `CourseMaterialsUnavailableError`, et un 400 du pipe, qui n'atteint pas le contrôleur (révision du 2026-12-14).
- Le plafond de l'API compte aussi les générations en cours : `enregistrées + en cours >= 100` refuse (révision du 2026-12-14).
- On garde les dates des générations de la dernière heure, et on retire les plus anciennes à chaque contrôle : la mémoire est bornée par les deux plafonds.
- Le refus est un `429` avec le seul code fermé `GENERATION_QUOTA_REACHED`, le même pour le quota du formateur et pour le plafond global. Aucun nombre ni aucune date dans la réponse.
- Le front ajoute le message dans `api-error-message.ts`, sans accuser le formateur : « Trop de générations en une heure. Réessayez plus tard. »
- Journal (A09) d'un refus de quota : l'id du formateur seulement.
- Tests à écrire : 20 générations passent et la 21e est refusée ; une génération redevient possible une heure après la plus ancienne ; un refus métier ou une indisponibilité des supports n'est pas compté ; une erreur du LLM est comptée ; le plafond global refuse un autre formateur ; la fiche et le plan partagent le même quota.

## Révision du 2026-12-14

La relecture de sécurité de l'incrément a trouvé un contournement du quota.

**Le problème.** Seuls `CREATED` et `LlmProviderError` étaient comptés. Une erreur levée **après** la boucle de correction, au moment d'enregistrer la génération, remontait en 500 sans être comptée. Or le formateur peut provoquer cette erreur quand il veut : il lance une fiche avec son groupe, puis supprime ce groupe (`DELETE /learner-groups/:groupId`) pendant l'appel au LLM. L'enregistrement échoue sur la clé étrangère `generations.group_id`, après jusqu'à 4 appels au LLM. En boucle, le quota ne se remplit jamais. L'hypothèse « c'est rare » ne tenait pas.

**La décision.** On compte tout, sauf ce qui est connu pour arriver avant le LLM : un refus métier (une `HttpException` levée par le contrôleur) et `CourseMaterialsUnavailableError`. Une erreur de base survenue avant le LLM est donc comptée aussi : c'est une erreur dans le sens prudent, et elle est rare, elle.

**Deux corrections de la même relecture.**

1. Le plafond de l'API compte aussi les générations en cours. Avant, si plusieurs formateurs démarraient en même temps à 99 générations, tous passaient. Le quota d'un formateur n'est pas concerné : le verrou ne lui laisse qu'une génération à la fois.
2. Un refus de quota écrit une ligne de journal à chaque requête : un script qui insiste fait grossir le journal, sans fuite (l'id seul). Accepté en V1.

## Liens

- [ADR-0001](0001-choix-sdk-llm.md) : limites de consommation existantes (`max_tokens`, corrections, plafond de la console)
- [ADR-0006](0006-parcours-generation.md) : parcours de génération et boucle de correction
- [ADR-0009](0009-identite-simulee-cookie-signe.md) : identité simulée, `POST /session` public
- [ADR-0010](0010-generation-support-de-cours.md) : limites propres au support de cours
- [OWASP Top 10 pour les applications LLM 2025](https://genai.owasp.org/llm-top-10/) : LLM10 (consommation non bornée)
