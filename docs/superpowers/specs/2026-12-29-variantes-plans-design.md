# Variantes de plans

Statut : approuvé et construit le 2026-12-29.

## Intention

Le propriétaire veut avoir plusieurs variantes d'un ou de plusieurs plans du
catalogue, et repartir d'un tracé existant pour le modifier. Il ne veut pas de
service d'IA payant pour l'instant : les fichiers `.openplan.json` sont générés
hors de l'application (par Claude à partir d'une image, ou dans openPlan3D), puis
importés.

## Buts

- Garder le fichier importé tel quel, image de fond comprise, et pouvoir le
  télécharger depuis la page du plan.
- Importer un fichier comme variante d'un plan existant, sous son propre nom.
- Voir les variantes d'un plan ensemble, et choisir l'une ou l'autre pour un projet.

## Hors portée

- Génération du tracé par l'application à partir d'une image.
- Modification des murs et des portes dans l'application.
- Remplacement d'un plan sur place, historique des versions.
- Comparaison de deux variantes côte à côte.

## Approches

1. **Nouveau plan sans lien** : rien à construire sauf le téléchargement, mais
   rien n'indique que deux plans sont des variantes de la même maison.
2. **Remplacer le tracé sur place** : pas de doublon, mais une seule version à la
   fois. Écartée : le propriétaire veut que les variantes coexistent.
3. **Plans liés (retenue)** : une variante est un plan normal du catalogue, avec un
   lien vers son plan d'origine. Projets, devis, 3D et visite marchent sans changement.

## Conception

- `plans_reference.variante_de_id` : nul pour un plan d'origine. Une variante de
  variante est rattachée au même plan d'origine : un seul niveau de groupe.
- Nouvelle table `plans_reference_fichiers` (un fichier par plan, supprimé avec
  lui). Table à part pour que la liste du catalogue ne charge pas les images.
- Import : champ « Nom » facultatif, qui l'emporte sur celui du fichier. Depuis la
  page d'un plan, « Ajouter une variante » ouvre le même formulaire, nom obligatoire.
- Une variante arrive « À relire » et doit être validée, comme tout plan.
- Page d'un plan : liste des autres variantes. Un client ne voit que les validées.
- Catalogue : une carte par variante, rangée après son plan d'origine, avec la
  mention « Variante de … ».
- Téléchargement réservé aux admins ; absent si le plan n'a pas de fichier.
- Supprimer un plan d'origine garde ses variantes : la plus ancienne devient
  l'origine du groupe.
- Projets existants : inchangés.

## Plans déjà importés

Leur fichier n'a pas été gardé. Pour les deux plans de la base dev (701, « Plan étage », et 496),
rattacher les fichiers de `~/Downloads` par un script, après avoir vérifié que
chaque fichier redonne bien le plan enregistré.

## Vérification

Tests sur la vraie base : fichier relu identique, variantes visibles par un admin
et par un client, suppression de l'origine. Puis parcours complet dans le navigateur.

## Déploiement

Une migration de plus (0006), à appliquer en production avant le code, après les
migrations en attente.
