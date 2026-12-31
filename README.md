# Kër Plan

Dessine ta maison, connais son prix, avant de poser la première pierre.

L'application part d'un plan du catalogue, l'adapte au terrain, puis montre le plan,
la maquette 3D, une visite guidée et un devis en FCFA. Un espace admin gère les
clients, les formules, les paiements et les prix.

Technique : Next.js 16, React 19, Drizzle, Postgres (Neon), Three.js, Vercel Blob.

## Installation

Il faut Node 22, pnpm et, pour les tests, Docker.

```bash
pnpm install
```

Copie `.env.example` vers `.env.local`, puis remplis les variables :

- `DATABASE_URL` : adresse de la base Neon.
- `BLOB_READ_WRITE_TOKEN` : jeton Vercel Blob, pour l'image de fond des plans importés.

Prépare ensuite la base et lance l'application :

```bash
pnpm db:migrate
pnpm db:seed
pnpm dev
```

`db:migrate` et `db:seed` écrivent dans la base de `.env.local` : vérifie laquelle c'est avant
de les lancer. Le seed ajoute les prix de départ et un compte de test ; il ne sert pas en production.

L'application répond sur http://localhost:3000. Pour devenir admin, inscris-toi, puis :

```bash
pnpm admin:promouvoir <email>
```

## Tests

Les tests utilisent un Postgres jetable, sur cette machine. Ils ne lisent jamais `DATABASE_URL`.

```bash
pnpm db:test:up
pnpm test
pnpm db:test:down
```

Chaque lancement vide la base de test, rejoue toutes les migrations et remet les prix de départ.
Ne lance donc pas deux suites en même temps.

Pour une autre base locale, donne son adresse dans `TEST_DATABASE_URL`. Son nom doit finir par
`_test` : elle sera effacée.

Avant une PR, lance aussi `pnpm lint` et `pnpm build`, comme la CI.

## Changer la base de données

1. Modifie `src/db/schema.ts`.
2. Lance `pnpm db:generate` et relis le fichier SQL créé dans `drizzle/`.
3. Lance `pnpm test` : la migration est jouée sur la base de test.
4. Lance `pnpm db:migrate` sur la base de développement.

En production, applique les migrations avant de déployer le code qui en dépend.

## Repères

- `src/lib/cost-engine.ts` : calcul du devis.
- `src/lib/plan-vectoriel/` : import openPlan3D, métré, étages, meubles, maquette et visite.
- `src/db/` : schéma, prix de départ, scripts.
- `scripts/blender/meubles.py` : fabrique les meubles 3D de `public/meubles/`. Les commandes sont en tête du fichier.
- `docs/superpowers/specs/` : décisions de conception.
- `design-system/ker-plan/MASTER.md` : règles visuelles.
