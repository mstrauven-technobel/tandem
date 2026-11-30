# Tandem

**Copilote pédagogique pour formateurs.**

Tandem propose aux formateurs des méthodes pédagogiques et des plans de cours adaptés à leur groupe et à leur propre profil, sans que les supports confidentiels ne quittent l'organisation.

> *AI copilot for trainers: suggests teaching methods and validated lesson plans tailored to the group and the trainer, grounded in confidential course materials.*

Projet personnel réalisé dans le cadre de la formation « Développer avec l'IA » (Technobel).
**Statut :** analyse et conception terminées, développement de la V1 à venir.

---

## Le problème

- Des groupes très hétérogènes : reconversions, jeunes diplômés, autodidactes.
- Des formateurs experts de leur matière, souvent externes, pas forcément pédagogues.
- Un public majoritairement passif.
- Des supports de cours confidentiels, qui ne peuvent pas être soumis à une IA grand public.

## La solution

- **Proposer une méthode** adaptée à une notion et à un groupe (jeu de rôle, quiz, binômes…).
- **Générer un plan de cours** qui respecte vraiment les contraintes de temps, vérifiées par du code.
- **Signaler les prérequis manquants** avant la séance.
- **Répondre aux questions libres** du formateur, en s'appuyant sur les supports.

L'outil tient compte du **groupe** (profil agrégé) et du **formateur** (préférences, aisance avec chaque méthode). Le formateur garde toujours le dernier mot.

## Fonctionnement

```mermaid
flowchart LR
    F[Formateur] --> R{Routage}
    R -- Méthode ou plan --> W[Workflow<br/>profils, RAG, génération JSON,<br/>validation par le code]
    R -- Question libre --> A[Agent<br/>le LLM choisit ses outils]
    W --> O[Aperçu et PDF]
    A --> O
```

- **Workflow** quand le chemin est connu : fiable, économe, testable. Le plan généré est validé par du code déterministe ; en cas d'erreur, le LLM corrige (3 essais maximum).
- **Agent** quand il ne l'est pas : le LLM choisit lui-même ses outils (function calling).

## Technologies et notions

| Notion | Dans Tandem |
|---|---|
| **LLM** | Claude, via l'API Anthropic (modèle choisi après tests, Opus 5.5 au maximum) : génération des méthodes et des plans |
| **SDK** | SDK officiel Anthropic (`@anthropic-ai/sdk`) : sorties structurées, tool runner, streaming ; fournisseur remplaçable grâce au port `LlmProvider` |
| **RAG** | Réponses fondées sur les extraits des supports de cours |
| **Base vectorielle** | ChromaDB, avec des embeddings multilingues calculés localement |
| **MCP** | Serveur `course-materials` : les supports, utilisables par l'application et par Claude Desktop |
| **Function calling** | Outils de l'agent (`search_course_materials`, `get_group_profile`…) |
| **Agent et workflow** | Solution hybride selon que le chemin est connu ou non |
| **Sortie structurée** | Plans en JSON validés par Zod et par des règles métier |

**Stack :** TypeScript · Angular (Angular Material) · NestJS · SDK Anthropic · SDK MCP · ChromaDB · SQLite (Prisma) · Zod · Puppeteer · Docker

## Architecture de la V1

```mermaid
flowchart LR
    UI[Front Angular] -- REST --> API[API NestJS<br/>routage, workflows, agent,<br/>validation, export PDF]
    API -- MCP Streamable HTTP --> MCP[Serveur MCP<br/>course-materials]
    CD[Claude Desktop] -- MCP stdio --> MCP
    MCP --> CHROMA[(ChromaDB)]
    MCP --> SQL[(SQLite)]
    API --> CHROMA
    API --> SQL
    API -- extraits uniquement --> LLM[API Anthropic<br/>Claude]
```

Monolithe modulaire NestJS en architecture hexagonale : le LLM, les sources de profil et l'identité sont remplaçables sans toucher aux règles métier.

## Données et confidentialité

- **V1 : données fictives uniquement**, générées selon un canevas strict.
- Profils de groupe **agrégés** (secteur, tranche d'expérience, compétences, soft skills) : aucun profil nominatif d'apprenant.
- Embeddings calculés localement ; seuls les extraits nécessaires sont envoyés au LLM.
- Hors sélection et évaluation des personnes (AI Act : risque minimal).

## Feuille de route

| Version | Contenu |
|---|---|
| **V1** | Méthodes, plans validés, profils formateur et groupe, prérequis, aperçu et PDF, serveur MCP. Données fictives |
| **V2** | Import de supports libres (PDF, PPTX, DOCX) normalisés, résultats de test et CV (extraction locale), historique, activités de groupe pour les coachs |
| **V3** | Données réelles : LLM local ou sous contrat selon la confidentialité, PostgreSQL, SSO, cloisonnement par organisation |

## Documentation

| Document | Contenu |
|---|---|
| [Récapitulatif du projet](docs/recap-copilote-pedagogique.md) | Besoin métier, existant, présentation technique, données et RGPD, cas d'application, flux, architecture, règles, technologies, hypothèses, versions |
| [Fiche conformité](docs/fiche-conformite.md) | Données personnelles, questions RGPD, services externes, niveau AI Act, rôles, questions au client |
| [One-page (PDF)](docs/tandem-onepage.pdf) | Présentation du projet sur une page |
| [One-page métier (PDF)](docs/tandem-onepage-metier.pdf) | Présentation pour un client, sans jargon technique : constat, idée, exemple, bénéfices |
| [One-page (HTML)](docs/tandem-onepage.html) | Source du one-page |
| [Guide d'entretien formateur (Word)](docs/guide-entretien-formateur.docx) | Questions pour valider les hypothèses auprès d'un formateur |
