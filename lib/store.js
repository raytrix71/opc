import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson, writeJson } from './blob.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_FILE = path.join(__dirname, '..', 'data', 'serbia.json');
const CONTRIB_KEY = 'contributions.json';

const LIMITS = {
  name: 60,
  region: 40,
  blurb: 200,
  title: 80,
  teaser: 160,
};

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}

/** Champ texte obligatoire, nettoyé et borné en longueur. */
function cleanField(value, field, { required = true } = {}) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!text) {
    if (required) throw new ValidationError(`Le champ "${field}" est obligatoire.`);
    return '';
  }
  if (text.length > LIMITS[field]) {
    throw new ValidationError(`Le champ "${field}" dépasse ${LIMITS[field]} caractères.`);
  }
  return text;
}

function slugify(text) {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'lieu';
}

/** Rend l'identifiant unique parmi ceux déjà pris. */
function uniqueId(base, taken) {
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

async function loadSeed() {
  return JSON.parse(await fs.readFile(SEED_FILE, 'utf-8'));
}

async function loadContributions() {
  return readJson(CONTRIB_KEY, { destinations: [], activities: {} });
}

/**
 * Liste complète : le catalogue versionné dans data/serbia.json, enrichi
 * des lieux et activités ajoutés par les visiteurs depuis l'app.
 */
export async function loadDestinations() {
  const [seed, contributions] = await Promise.all([loadSeed(), loadContributions()]);

  const merged = seed.map((destination) => ({
    ...destination,
    activities: [
      ...destination.activities,
      ...(contributions.activities[destination.id] || []),
    ],
  }));

  for (const destination of contributions.destinations) {
    merged.push({
      ...destination,
      activities: contributions.activities[destination.id] || [],
    });
  }

  return merged;
}

export async function findActivity(destinationId, activityId) {
  const destinations = await loadDestinations();
  const destination = destinations.find((d) => d.id === destinationId);
  const activity = destination?.activities.find((a) => a.id === activityId);
  return { destination, activity };
}

export async function addDestination({ name, region, blurb }) {
  const cleaned = {
    name: cleanField(name, 'name'),
    region: cleanField(region, 'region'),
    blurb: cleanField(blurb, 'blurb'),
  };

  const [existing, contributions] = await Promise.all([
    loadDestinations(),
    loadContributions(),
  ]);

  if (existing.some((d) => d.name.toLowerCase() === cleaned.name.toLowerCase())) {
    throw new ValidationError(`"${cleaned.name}" existe déjà dans la liste.`);
  }

  const destination = {
    id: uniqueId(slugify(cleaned.name), new Set(existing.map((d) => d.id))),
    ...cleaned,
    contributed: true,
    createdAt: new Date().toISOString(),
  };

  contributions.destinations.push(destination);
  await writeJson(CONTRIB_KEY, contributions);

  return { ...destination, activities: [] };
}

export async function addActivity(destinationId, { title, teaser }) {
  const cleaned = {
    title: cleanField(title, 'title'),
    teaser: cleanField(teaser, 'teaser'),
  };

  const [destinations, contributions] = await Promise.all([
    loadDestinations(),
    loadContributions(),
  ]);

  const destination = destinations.find((d) => d.id === destinationId);
  if (!destination) {
    const err = new ValidationError('Lieu inconnu.');
    err.status = 404;
    throw err;
  }

  if (destination.activities.some((a) => a.title.toLowerCase() === cleaned.title.toLowerCase())) {
    throw new ValidationError(`"${cleaned.title}" existe déjà pour ce lieu.`);
  }

  const activity = {
    id: uniqueId(slugify(cleaned.title), new Set(destination.activities.map((a) => a.id))),
    ...cleaned,
    contributed: true,
    createdAt: new Date().toISOString(),
  };

  contributions.activities[destinationId] = [
    ...(contributions.activities[destinationId] || []),
    activity,
  ];
  await writeJson(CONTRIB_KEY, contributions);

  return activity;
}
