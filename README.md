# Serbie Travel

Application web mobile-first ultra légère (pas de framework front, pas de build) pour découvrir des destinations et activités en Serbie. Pour chaque activité, une fiche détaillée est générée à la demande par une IA qui fait une recherche web, puis mise en cache pour ne pas être régénérée à chaque fois.

## Fonctionnement

- `data/serbia.json` : liste des destinations serbes et de leurs activités (titre + court teaser), éditable à la main.
- Au tap sur une activité, le front appelle `POST /api/enrich`.
- Le serveur appelle l'API Claude (Anthropic) avec l'outil `web_search` intégré pour rédiger une fiche de 150–250 mots (pourquoi y aller, quoi faire, conseils pratiques), avec les sources citées.
- Le résultat est mis en cache dans `data/cache.json` (clé `destinationId/activityId`) pour ne pas relancer d'appel IA à chaque ouverture. Un bouton "Régénérer" force une nouvelle génération.
- Un service worker met en cache le shell de l'app (HTML/CSS/JS) pour un chargement quasi instantané sur mobile, y compris hors ligne pour les fiches déjà consultées.

## Installation

```bash
npm install
cp .env.example .env
# renseigner ANTHROPIC_API_KEY dans .env
npm start
```

L'app est servie sur `http://localhost:3000`.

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

- Backend : Node.js + Express (`server.js`), aucune base de données — tout est fichier JSON.
- Frontend : HTML/CSS/JS vanilla dans `public/`, pensé mobile-first.
- La génération IA nécessite une clé `ANTHROPIC_API_KEY` valide avec accès à l'outil de recherche web.
