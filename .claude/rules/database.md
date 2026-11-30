---
paths:
  - "packages/db/**"
  - "**/*.prisma"
---
# Base SQLite (Prisma)

- Le schéma suit le recap, section « Schéma de la base relationnelle (V1) ». Toute table ou colonne en plus : la justifier au dev.
- Modifications du schéma uniquement par migration Prisma (`prisma migrate dev --name <nom-explicite>`), jamais à la main. Ne jamais lancer `migrate reset` sans l'accord du dev.
- Clés étrangères actives (`PRAGMA foreign_keys = ON`).
- Supports versionnés, jamais écrasés.
- Noms : modèles en anglais selon le glossaire.
- Le fichier `.db` n'est pas versionné ; les données fictives viennent du seed.
