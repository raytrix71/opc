# Serbie Travel

Application web mobile-first ultra légère (pas de framework front, pas de build) pour découvrir des destinations et activités en Serbie. Pour chaque activité, une fiche détaillée est générée à la demande par une IA qui fait une recherche web, puis mise en cache côté client pour ne pas être régénérée à chaque fois.

## Fonctionnement

- `data/serbia.json` : liste des destinations serbes et de leurs activités (titre + court teaser), éditable à la main.
- Au tap sur une activité, le front appelle `POST /api/enrich`.
- L'API appelle Claude (Anthropic) avec l'outil `web_search` intégré pour rédiger une fiche de 150–250 mots (pourquoi y aller, quoi faire, conseils pratiques), avec les sources citées.
- Le résultat est mis en cache dans le `localStorage` du navigateur (clé `destinationId/activityId`) pour ne pas relancer d'appel IA à chaque ouverture. Un bouton "Régénérer" force une nouvelle génération.
- Un service worker met en cache le shell de l'app (HTML/CSS/JS) pour un chargement quasi instantané sur mobile.

## Déploiement sur Vercel

Le repo est prêt pour un déploiement "zero-config" :
- `index.html`, `style.css`, `app.js`, `manifest.json`, `icon.svg`, `sw.js` à la racine → servis tels quels par Vercel.
- `api/destinations.js` et `api/enrich.js` → fonctions serverless Node.js.
- `vercel.json` fixe la durée max de la fonction `enrich` à 60s (la recherche web + rédaction peut prendre du temps).

Étapes :
1. Sur [vercel.com](https://vercel.com), **Add New → Project**, importer le repo GitHub `raytrix71/opc`.
2. Choisir la branche à déployer (`claude/serbia-travel-mobile-app-14z4n4`, ou `main` une fois mergée).
3. Dans **Settings → Environment Variables**, ajouter :
   - `ANTHROPIC_API_KEY` = ta clé API Anthropic (obligatoire)
   - `ANTHROPIC_MODEL` = `claude-sonnet-5` (optionnel, valeur par défaut)
4. Déployer. Chaque `git push` sur la branche redéploie automatiquement.

Si le plan Vercel utilisé ne permet pas 60s de timeout, réduire `maxDuration` dans `vercel.json` (ex. `10`), au risque que les générations les plus lentes échouent.

## Installation locale (sans Vercel)

```bash
npm install
cp .env.example .env
# renseigner ANTHROPIC_API_KEY dans .env
npm start
```

L'app est servie sur `http://localhost:3000` via un petit serveur Express (`server.js`), qui réutilise la même logique que les fonctions Vercel (`lib/generate.js`).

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

- `lib/generate.js` : logique partagée (lecture des données + appel IA), utilisée à la fois par `server.js` (dev local) et par `api/*.js` (Vercel).
- Aucune base de données — les destinations sont un fichier JSON statique, les fiches générées vivent dans le `localStorage` du navigateur (pas de persistance côté serveur, adapté au filesystem éphémère des fonctions serverless).
- La génération IA nécessite une clé `ANTHROPIC_API_KEY` valide avec accès à l'outil de recherche web.
