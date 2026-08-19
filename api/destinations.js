import { loadDestinations } from '../lib/generate.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Méthode non autorisée' });
    return;
  }
  const destinations = await loadDestinations();
  res.status(200).json(destinations);
}
