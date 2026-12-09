---
paths:
  - "apps/api/**"
  - "apps/mcp-server/**"
  - "tools/**"
---
# Sécurité et préservation des données

Référence complète : recap, sections « Règles de sécurité » et « Règles de préservation des données ».

## Frontières (OWASP 2021)

- **A01** : chaque requête qui lit des groupes ou des plans filtre par `trainerId` de l'utilisateur courant (guard + clause `where`). Ne jamais faire confiance à un `trainerId` venant du client.
- **A02** : secrets uniquement dans `.env` (hors Git) via `ConfigModule`. Ne jamais lire ni afficher `.env`.
- **A03** : chaque route valide son entrée par un pipe Zod. Prisma uniquement (pas de SQL brut concaténé).
- **A04** : agent et serveur MCP en lecture seule.
- **A05** : Helmet, CORS limité au front, filtre d'exception global sans détail technique.
- **CSRF** : requêtes `POST`, `PUT`, `PATCH`, `DELETE` refusées si `Origin` diffère du front (ADR-0009).
- **DNS rebinding** : requête refusée si le nom d'hôte de `Host` n'est pas local (ADR-0009, révision du 2026-12-08).
- **A09** : journaliser les actions sensibles, sans prompt ni donnée de profil.
- **A10** : aucune requête serveur vers une URL fournie par l'utilisateur en V1 (impression côté navigateur, import par URL en V2). Le futur `DocumentExporter` (V2) ne contactera que l'hôte fixe de son service.

## Données personnelles

- Profils : valeurs fermées (énumérations Zod), jamais de texte libre.
- Minorité de moins de 2 personnes → « autres » (secteurs) ou omise (soft skills) ; groupe de 5 apprenants minimum ; expérience en tranches.
- Identifiants générés par le serveur (UUID), jamais saisis. Prompts et vues du responsable construits en liste blanche (`toGroupPromptContext`, `toTrainerPromptContext`, `toTrainerSummary`).
- Toute nouvelle donnée personnelle (champ, table, log) : le signaler au dev avant de l'ajouter.
