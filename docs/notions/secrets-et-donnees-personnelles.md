# Secrets et données personnelles

> Ce que Tandem ne doit jamais laisser fuiter : ses clés (API Anthropic, secret de session, jeton MCP) et ce qui permettrait de reconnaître un apprenant ou un formateur. Le principe : **ne pas collecter ce dont on n'a pas besoin**, puis **ne laisser sortir que ce qui est listé**, vers le LLM, les logs ou une autre vue. Les textes non fiables (PDF, supports) relèvent d'une autre notion : la [prompt injection](prompt-injection.md).

## 1. Pourquoi

Tandem manipule deux choses sensibles.

| Quoi | Risque si ça fuit |
|---|---|
| **Secrets** : `ANTHROPIC_API_KEY`, `SESSION_SECRET`, `MCP_SERVER_TOKEN` | Une clé Anthropic publiée sur GitHub est utilisée par d'autres, à nos frais. Un secret de session connu permet de se faire passer pour n'importe quel formateur |
| **Données personnelles** : le profil d'un groupe d'apprenants, les préférences d'un formateur | Un apprenant reconnaissable (« la seule ex-comptable du groupe »), des données envoyées à un fournisseur de LLM, gardées sans limite de temps (RGPD : minimisation, limitation de la conservation) |

Le risque propre à une application IA : **tout ce qui entre dans un prompt sort de la machine** et part chez le fournisseur du LLM. C'est le risque LLM02 du [Top 10 OWASP pour les LLM](https://genai.owasp.org/llm-top-10/) (divulgation d'informations sensibles). Un champ ajouté au profil par mégarde finirait dans le prompt si le code envoyait « tout le profil ».

## 2. À quoi elle sert dans l'app

| Moment | Ce qui est protégé | Comment |
|---|---|---|
| Démarrage de l'API | Les secrets | Lus dans `.env` (hors Git), vérifiés par Zod : l'API refuse de démarrer sans eux |
| Création d'un groupe | Les apprenants | Profil agrégé en valeurs fermées, minorités regroupées, 5 apprenants minimum |
| Génération d'une fiche | Groupe et formateur | Prompt construit en liste blanche : ni nom, ni identifiant |
| Import d'un PDF | Les personnes citées dans le PDF | Le formateur atteste qu'il n'y en a pas, sinon l'import est refusé |
| Fin de session | Le profil du groupe | Purge automatique 3 mois après la fin de la session |
| Erreurs et logs | Tout le reste | Ni message d'erreur, ni prompt, ni valeur de profil : des types, des codes, des comptes |
| Appels entre processus | Le jeton MCP | Jeton porteur, serveur MCP sur `127.0.0.1` uniquement |

## 3. Comment ça marche

### Les secrets

1. **Un seul endroit : `.env`, ignoré par Git.** Le dépôt ne contient que `.env.example`, avec des valeurs vides et la commande pour générer un secret (`crypto.randomBytes(32)`).
2. **Vérifiés au démarrage** par un schéma Zod (`AppConfigSchema`). Pas de valeur par défaut pour un secret : un secret oublié arrête l'API au lieu de la faire tourner avec un secret connu. Longueur minimale de 32 caractères pour le secret de session et le jeton MCP.
3. **Jamais côté front, jamais dans le code.** La clé Anthropic n'est lue que par l'API, et seul l'adaptateur Anthropic l'utilise.
4. **Le jeton MCP ne part que vers `127.0.0.1`** : le schéma refuse une autre adresse pour `MCP_SERVER_URL`. Le serveur compare le jeton en temps constant (`timingSafeEqual`), pour qu'on ne puisse pas le deviner caractère par caractère en mesurant le temps de réponse.
5. **Le cookie de session est signé et `httpOnly`** : le JavaScript du front ne peut pas le lire, donc une faille XSS ne peut pas le voler ([ADR-0009](../adr/0009-identite-simulee-cookie-signe.md)).

### Les données personnelles

1. **Agréger, jamais individualiser.** Un profil de groupe ne décrit aucun apprenant : il compte. « 4 apprenants venus du commerce », pas « Julie, ex-comptable ».
2. **Valeurs fermées seulement.** Secteurs, soft skills, tranches d'expérience sont des énumérations Zod. Aucun champ de texte libre : on ne peut pas y taper un nom.
3. **Pas de minorité reconnaissable.** Un secteur à moins de 2 apprenants doit être compté dans `OTHER`. Une soft skill déclarée par moins de 2 apprenants est retirée. Un groupe a au moins 5 apprenants. L'expérience est donnée en tranches (`0-2`, `3-5`, `6-10`, `11+`). Ces règles sont dans le schéma Zod : un profil qui les viole est refusé.
4. **Listes blanches vers chaque lecteur.** `toGroupPromptContext`, `toTrainerPromptContext` et `toTrainerSummary` recopient champ par champ ce qui est permis. Un champ ajouté plus tard au profil n'atteint **personne par défaut**. Le prompt ne reçoit ni l'identifiant du groupe, ni le nom ou l'identifiant du formateur.
5. **Isolation entre formateurs.** Chaque lecture de groupe filtre par le `trainerId` de la session (`where: { id: groupId, trainerId }`), jamais par un identifiant envoyé par le client.
6. **Durée limitée.** Le profil est gardé jusqu'à la fin de la session plus 3 mois (`PROFILE_RETENTION_MONTHS`), puis purgé. La purge tourne au démarrage puis toutes les heures. Le formateur peut aussi supprimer le groupe plus tôt.
7. **PDF importés.** Le formulaire exige la case « ce PDF ne contient pas de données personnelles » (`containsNoPersonalData`). Sans elle, l'import est refusé. L'attestation n'est pas enregistrée : elle conditionne l'import.
8. **Des logs sans contenu.** Les logs donnent des nombres (tokens, coût, groupes purgés), des types d'erreur et des codes fermés. Jamais un prompt, une réponse du LLM ou un message d'erreur Prisma (qui recopie ses arguments). Vers le client, une erreur n'est qu'un statut HTTP et un code fermé.

## 4. Bibliothèque choisie et pourquoi

| Brique | Rôle | Pourquoi |
|---|---|---|
| `@nestjs/config` + Zod | Lire `.env` et le vérifier au démarrage | Même outil de validation que partout ailleurs ; une erreur de configuration se voit tout de suite ([ADR-0008](../adr/0008-socle-nestjs.md)) |
| `cookie-parser` | Cookie de session signé (HMAC-SHA256) | Maintenu par l'équipe d'Express, sans état côté serveur ([ADR-0009](../adr/0009-identite-simulee-cookie-signe.md)) |
| `node:crypto` | `timingSafeEqual` pour le jeton MCP | Intégré à Node, aucune dépendance |
| Zod (schémas du profil) | Valeurs fermées et seuils de minorité | Les règles RGPD sont dans le schéma partagé : front et API appliquent les mêmes ([ADR-0003](../adr/0003-sources-profil-groupe.md)) |

Alternatives écartées :

| Option | Pourquoi pas |
|---|---|
| Coffre de secrets (Vault, gestionnaire du cloud) | Surdimensionné pour une V1 locale ; le `.env` hors Git suffit. À revoir au déploiement |
| Anonymiser les noms avant le prompt (détection d'entités) | Inutile : il n'y a aucun nom à retirer, puisqu'aucun n'est collecté. Ne pas collecter vaut mieux que masquer |
| Profil par apprenant, agrégé au moment du prompt | Les données individuelles existeraient en base : plus de risque, sans gain pour le formateur |
| Envoyer l'objet complet au prompt et retirer les champs sensibles | Liste noire : un nouveau champ part par défaut. La liste blanche fait l'inverse |

## 5. Exemple concret et simple

Une formatrice crée le groupe d'une session Dev de 12 apprenants.

**Ce qu'elle saisit** (raccourci) :

```json
{
  "trainingCode": "DEV",
  "size": 12,
  "backgrounds": [
    { "sector": "COMMERCE_SALES", "count": 5 },
    { "sector": "NO_EXPERIENCE", "count": 6 },
    { "sector": "ACCOUNTING_FINANCE", "count": 1 }
  ],
  "experience": [{ "range": "0-2", "count": 8 }, { "range": "3-5", "count": 4 }]
}
```

**Étape 1, contrôle Zod** : refusé. La seule apprenante venue de la comptabilité serait reconnaissable :

> `ACCOUNTING_FINANCE has fewer than 2 learners: count them in OTHER`

Elle corrige en `{ "sector": "OTHER", "count": 1 }` : accepté, car `OTHER` regroupe justement les minorités.

**Étape 2, enregistrement** : le groupe reçoit un UUID généré par le serveur, le `trainerId` de la session et sa date de fin, par exemple le 2027-03-31. Il sera purgé après le 30/06/2027.

**Étape 3, génération d'une fiche** : le prompt reçoit, par `toGroupPromptContext`, uniquement `trainingCode`, `size`, `backgrounds`, `experience`, `competencies`, `softSkills`, `participation`. Pas l'identifiant du groupe. Pour la formatrice, `toTrainerPromptContext` donne ses formations, ses durées préférées, son aisance par méthode et ses méthodes exclues : ni son nom ni son identifiant.

**Étape 4, log de l'appel** : `claude-haiku-5-5 (medium, end_turn): tokens in=… out=…, estimated cost=$…`. Aucun mot du profil.

## 6. Schéma

```mermaid
flowchart LR
    subgraph Machine["Machine locale"]
        ENV[".env (hors Git)<br/>clé API, secret de session, jeton MCP"] --> CFG["Zod au démarrage<br/>secret absent = API arrêtée"]
        F["Formatrice"] -- "profil agrégé<br/>valeurs fermées" --> Z{"Zod : minorités,<br/>5 apprenants min."}
        Z -- refus --> F
        Z --> DB[("SQLite<br/>filtré par trainerId<br/>purge fin + 3 mois")]
        DB --> WL["Listes blanches<br/>toGroupPromptContext<br/>toTrainerPromptContext"]
        API["API"] -- "jeton, 127.0.0.1" --> MCP["Serveur MCP"]
        LOG["Logs : nombres,<br/>types, codes"]
    end
    WL -- "ni nom, ni identifiant" --> LLM["API Anthropic"]
    CFG --> API
    API --> LOG
```

## 7. Dans le code

| Fichier | Rôle |
|---|---|
| [app-config.ts](../../apps/api/src/config/app-config.ts) | Schéma Zod de la configuration : secrets obligatoires, longueurs minimales, MCP sur `127.0.0.1` |
| [.env.example](../../apps/api/.env.example) | Les variables attendues, sans valeur, et la commande pour générer un secret |
| [http-server.ts](../../apps/mcp-server/src/http-server.ts) | Jeton porteur comparé en temps constant |
| [session-cookie.ts](../../apps/api/src/identity/session-cookie.ts) | Cookie signé, `httpOnly`, `sameSite: 'strict'` |
| [group-profile.ts](../../packages/schemas/src/group-profile.ts) | Valeurs fermées, `MINORITY_THRESHOLD`, `MIN_GROUP_SIZE`, `PROFILE_RETENTION_MONTHS`, `toGroupPromptContext` |
| [trainer.ts](../../packages/schemas/src/trainer.ts) | `toTrainerPromptContext`, `toTrainerSummary` |
| [learner-groups.service.ts](../../apps/api/src/learner-groups/learner-groups.service.ts) | Filtre par `trainerId`, purge horaire |
| [reference-documents.controller.ts](../../apps/api/src/course-materials/presentation/reference-documents.controller.ts) | Attestation `containsNoPersonalData` à l'import |
| [all-exceptions.filter.ts](../../apps/api/src/http/all-exceptions.filter.ts) | Erreurs sans message vers le client et dans les logs |

**Questions probables du jury :**

- *Où est la clé Anthropic ?* — Dans `apps/api/.env`, ignoré par Git, lu une fois au démarrage et vérifié par Zod. Le front ne la voit jamais. Le `.env.example` versionné n'a que des valeurs vides.
- *Envoyez-vous des données personnelles à Anthropic ?* — Non : un profil agrégé en valeurs fermées, sans nom ni identifiant, passé par une liste blanche. Le nom du formateur n'est jamais envoyé.
- *Pourquoi une liste blanche plutôt que retirer les champs sensibles ?* — Avec une liste noire, un champ ajouté demain part par défaut. Avec une liste blanche, il ne part nulle part tant qu'on ne l'a pas ajouté exprès.
- *Un apprenant peut-il être reconnu dans un profil ?* — Le schéma l'empêche : pas de secteur à 1 apprenant hors `OTHER`, pas de soft skill sous 2, pas de groupe sous 5, expérience en tranches.
- *Combien de temps gardez-vous les profils ?* — Jusqu'à la fin de la session plus 3 mois, puis une purge automatique, vérifiée toutes les heures. Le formateur peut supprimer avant.

## 8. Limites

- **Les données de la V1 sont fictives** et l'identité est simulée (choix d'un formateur, pas de mot de passe). L'authentification réelle (OIDC) arrive en V3.
- **L'attestation du PDF est déclarative** : Tandem ne détecte pas un nom ou une adresse dans un PDF. Il croit le formateur.
- **Un cookie volé reste valable jusqu'à son expiration** : pas de révocation côté serveur (choix de l'ADR-0009).
- **Le `.env` est en clair sur la machine** : quiconque accède au poste lit les secrets. Pas de coffre, pas de rotation automatique. À revoir au déploiement (Docker, cloud).
- **Le fournisseur du LLM reste un tiers** : même sans donnée personnelle, les supports et les préférences partent chez Anthropic. Le choix du fournisseur de la V3 dépendra du contrat de Technobel ([ADR-0001](../adr/0001-choix-sdk-llm.md)).
- **Le seuil de minorité ne protège pas contre tout recoupement** : quelqu'un qui connaît le groupe peut encore deviner. Le seuil de 2 limite le risque, il ne l'annule pas.
