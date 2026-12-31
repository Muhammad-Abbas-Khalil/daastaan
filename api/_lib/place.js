// Shared by search and photo search: turns the AI's answer into a mark for the map.
import { AppError } from './gemini.js';
import { getArticle } from './wikipedia.js';
import { POWERS } from './powers.js';

const KINDS = ['fort', 'sacred', 'city', 'monument', 'painting'];
export const powerNames = POWERS.map(p => p.name);

export function checkPlace(d) {
  if (!d.found) return d;
  if (!d.name || !(Math.abs(d.lat) <= 90 && Math.abs(d.lng) <= 180)) throw new Error('no usable location');
  if (!KINDS.includes(d.kind)) d.kind = 'monument';
  return d;
}

export async function toMark(d, notFound) {
  if (!d.found) throw new AppError(404, notFound);
  // Trust Wikipedia's coordinates over the AI's. (Articles about paintings have none.)
  const article = await getArticle(d.wiki, 200);
  if (article && d.kind !== 'painting' && article.lat != null) Object.assign(d, { lat: article.lat, lng: article.lng });
  return {
    name: d.name, kind: d.kind, artist: d.artist || undefined, year: d.year, where: d.where,
    lat: d.lat, lng: d.lng, wiki: article?.title || '', power: POWERS.find(p => p.name === d.power)?.id || '',
  };
}
