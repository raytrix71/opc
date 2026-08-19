import { readJson, writeJson } from './blob.js';

function cacheKey(destinationId, activityId) {
  return `cache/${destinationId}__${activityId}.json`;
}

/** Fiche déjà rédigée pour cette activité, partagée par tous les visiteurs. */
export async function getCached(destinationId, activityId) {
  return readJson(cacheKey(destinationId, activityId), null);
}

export async function setCached(destinationId, activityId, data) {
  await writeJson(cacheKey(destinationId, activityId), data);
}
