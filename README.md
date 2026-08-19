# Serbie Travel

Application web mobile-first ultra légère (pas de framework front, pas de build) pour découvrir des destinations et activités en Serbie. Pour chaque activité, une fiche détaillée est générée à la demande par une IA qui fait une recherche web, puis mise en cache **côté serveur, partagée entre tous les utilisateurs** : la première personne qui ouvre une activité déclenche la génération, tout le monde ensuite reçoit la version déjà écrite.

## Fonctionnement

- `data/serbia.json` : liste des destinations serbes et de leurs activités (titre + court teaser), éditable à la main.
- Au tap sur une activité, le front appelle `POST /api/enrich`.
- L'API appelle Claude (Anthropic) avec l'outil `web_search` intégré pour rédiger une fiche de 150–250 mots (pourquoi y aller, quoi faire, conseils pratiques), avec les sources citées.
- Le résultat est stocké dans **Vercel Blob** (stockage objet persistant, cf. `lib/cache.js`) sous la clé `destinationId/activityId`, donc partagé par tous les visiteurs de l'app — pas de régénération à chaque ouverture, ni par personne. Un bouton "Régénérer" force une nouvelle génération pour tout le monde.
- Un service worker met en cache le shell de l'app (HTML/CSS/JS) pour un chargement quasi instantané sur mobile.

## Déploiement sur Vercel

Le repo est prêt pour un déploiement "zero-config" via le preset Express de Vercel :
- Vercel détecte `server.js` (Express) et le déploie comme fonction serverless unique, qui sert à la fois les fichiers statiques (`index.html`, `style.css`, `app.js`, `manifest.json`, `icon.svg`, `sw.js`) et les routes `/api/destinations` et `/api/enrich`.
- `vercel.json` fixe la durée max de cette fonction à 60s (la recherche web + rédaction IA peut prendre du temps).

Étapes :
1. Sur [vercel.com](https://vercel.com), **Add New → Project**, importer le repo GitHub `raytrix71/opc` (branche de production : `main`).
2. Dans **Settings → Environment Variables**, ajouter :
   - `ANTHROPIC_API_KEY` = ta clé API Anthropic (obligatoire, sinon `/api/enrich` renvoie une erreur claire)
   - `ANTHROPIC_MODEL` = `claude-sonnet-5` (optionnel, valeur par défaut)
3. **Storage → Create Database → Blob**, puis connecter ce store au projet. Vercel injecte automatiquement la variable `BLOB_READ_WRITE_TOKEN` — c'est ce qui active le cache partagé persistant (sans ça, l'app fonctionne mais régénère les fiches à chaque appel, faute de stockage disponible entre les instances serverless).
4. Redéployer une fois ces deux variables en place. Chaque `git push` sur `main` redéploie automatiquement ensuite.

Si le plan Vercel utilisé ne permet pas 60s de timeout, réduire `maxDuration` dans `vercel.json` (ex. `10`), au risque que les générations les plus lentes échouent.

## Installation locale (sans Vercel)

```bash
npm install
cp .env.example .env
# renseigner ANTHROPIC_API_KEY dans .env
npm start
```

L'app est servie sur `http://localhost:3000` via un petit serveur Express (`server.js`), qui réutilise la même logique que les fonctions Vercel (`lib/generate.js`, `lib/cache.js`).

Sans `BLOB_READ_WRITE_TOKEN` en local, le cache retombe automatiquement sur un fichier `data/cache.local.json` (non versionné) pour ne pas bloquer le développement. Pour tester avec le vrai store Blob en local, récupérer le token depuis Vercel (`vercel env pull`) et le mettre dans `.env`.

## Ajouter des destinations/activités

Éditer `data/serbia.json` en respectant la structure existante :

```json
{
  "id": "identifiant-unique",
  "name": "Nom affiché",
  "region": "Région",
  "blurb": "Courte description",
  "activities": [
    { "id": "id-activite", "title": "Titre", "teaser": "Courte accroche" }
  ]
}
```

## Notes techniques

- `lib/generate.js` : lecture des données + appel IA (Anthropic Messages API + `web_search`).
- `lib/cache.js` : cache partagé — Vercel Blob en production, fichier JSON local en dev sans store connecté.
- Aucune base de données classique — les destinations sont un fichier JSON statique versionné, les fiches générées vivent dans Vercel Blob (objet clé/valeur simple, adapté au filesystem éphémère des fonctions serverless).
- La génération IA nécessite une clé `ANTHROPIC_API_KEY` valide avec accès à l'outil de recherche web.
