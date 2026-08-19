# Serbie Travel

Application web mobile-first ultra légère (pas de framework front, pas de build) pour découvrir des lieux et activités en Serbie.

Deux idées :
- **N'importe qui peut enrichir le catalogue** depuis l'app : ajouter un lieu, ou ajouter une activité à un lieu existant. Les ajouts sont partagés avec tous les visiteurs.
- **Chaque activité peut être détaillée automatiquement** : l'app cherche de la documentation libre (Wikivoyage, Wikipedia) et en tire une fiche pratique, mise en cache et partagée.

## Ce qui est gratuit

La **recherche documentaire ne coûte rien et ne demande aucune clé** : Wikivoyage (guide de voyage collaboratif) et Wikipedia exposent une API publique ouverte. C'est la source de toutes les fiches.

Seule la **rédaction** par un modèle est optionnelle et configurable :

| Configuration | Coût | Résultat |
|---|---|---|
| Aucune clé | Gratuit | Le résumé encyclopédique est affiché tel quel — déjà utile |
| `GROQ_API_KEY` | Palier gratuit ([console.groq.com](https://console.groq.com/keys)) | Fiche rédigée |
| `GEMINI_API_KEY` | Palier gratuit ([aistudio.google.com](https://aistudio.google.com/apikey)) | Fiche rédigée |
| `ANTHROPIC_API_KEY` | Payant | Fiche rédigée, meilleure qualité |

La première clé trouvée est utilisée, dans l'ordre du tableau (Anthropic en priorité s'il est configuré). Le modèle est surchargeable via `GROQ_MODEL`, `GEMINI_MODEL`, `ANTHROPIC_MODEL`.

À noter : l'ancienne version utilisait l'outil `web_search` d'Anthropic, facturé en plus des tokens. Il a été remplacé par les APIs Wikimedia, gratuites.

## Fonctionnement

- `data/serbia.json` : catalogue de départ, versionné dans le repo.
- Les ajouts des visiteurs vont dans **Vercel Blob** (`contributions.json`) et sont fusionnés avec le catalogue à chaque lecture. Ils portent un badge « ajouté » dans l'interface.
- Au tap sur une activité, `POST /api/enrich` cherche d'abord une fiche déjà rédigée dans Vercel Blob. Sinon il interroge Wikivoyage/Wikipedia, fait rédiger la fiche, puis la stocke — la première personne qui ouvre une activité paie l'attente, tout le monde ensuite reçoit la version prête.
- Un service worker met en cache le shell de l'app pour un chargement quasi instantané.

### Routes

| Méthode | Route | Rôle |
|---|---|---|
| `GET` | `/api/destinations` | Catalogue complet (base + contributions) |
| `POST` | `/api/destinations` | Ajouter un lieu (`name`, `region`, `blurb`) |
| `POST` | `/api/destinations/:id/activities` | Ajouter une activité (`title`, `teaser`) |
| `POST` | `/api/enrich` | Fiche détaillée (`destinationId`, `activityId`, `refresh`) |

## Déploiement sur Vercel

Vercel détecte `server.js` (preset Express) et le déploie comme fonction serverless unique, qui sert le statique et les routes `/api/*`. `vercel.json` porte le `maxDuration` à 60s pour laisser le temps à la recherche et à la rédaction.

1. **Add New → Project**, importer `raytrix71/opc` (branche de production : `main`).
2. **Storage → Create Database → Blob**, connecter le store au projet. Vercel injecte `BLOB_READ_WRITE_TOKEN` : c'est **indispensable**, c'est lui qui rend les contributions et les fiches persistantes et partagées.
3. *(Optionnel)* **Settings → Environment Variables** : une clé de rédaction (`GROQ_API_KEY` pour rester gratuit).
4. Redéployer. Chaque `git push` sur `main` redéploie ensuite automatiquement.

## Installation locale

```bash
npm install
cp .env.example .env   # tout est optionnel
npm start
```

Sur `http://localhost:3000`. Sans `BLOB_READ_WRITE_TOKEN`, contributions et fiches sont écrites dans `data/local-store/` (non versionné) pour ne pas bloquer le développement.

## Limites connues

- **Pas de modération.** N'importe qui peut ajouter un lieu ou une activité : les champs sont nettoyés, bornés en longueur et dédoublonnés, mais rien n'empêche un contenu indésirable. Pour un usage public large, il faudrait au minimum une limitation par IP et une possibilité de supprimer une entrée.
- **Écriture concurrente.** Les contributions vivent dans un seul objet JSON relu-modifié-réécrit. Deux ajouts dans la même seconde peuvent se télescoper, l'un écrasant l'autre. Acceptable à cette échelle, à revoir si le trafic monte.
- Aucune suppression ni édition depuis l'app : il faut passer par le store Blob ou `data/serbia.json`.

## Structure

| Fichier | Rôle |
|---|---|
| `server.js` | Serveur Express : statique + API |
| `lib/store.js` | Catalogue et contributions, validation des ajouts |
| `lib/research.js` | Recherche documentaire gratuite (Wikivoyage, Wikipedia) |
| `lib/generate.js` | Rédaction, multi-fournisseurs, avec repli sans IA |
| `lib/cache.js` | Fiches déjà rédigées |
| `lib/blob.js` | Stockage JSON partagé (Vercel Blob ou disque local) |
| `index.html`, `app.js`, `style.css` | Front mobile-first, sans dépendance |
