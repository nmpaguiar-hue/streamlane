import type { MediaType } from '../src/config.js';
import { HttpError } from './tmdb.js';
const cache = new Map<string, { until: number; value: Promise<any> }>();
/** Compatibility for previously installed manifests advertising our meta route.
 * Preserve the official response exactly, including playback hints and episodes.
 * Fresh installations advertise catalog only and use the user's native providers.
 */
export async function nativeMeta(type: MediaType, rawId: string) {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawId);
  } catch {
    throw new HttpError(400, 'ID IMDb inválido');
  }
  const match = /^(tt\d{5,12})(?::\d{1,4}:\d{1,4})?$/.exec(decoded);
  if (!match || (type === 'movie' && decoded !== match[1]))
    throw new HttpError(400, 'ID IMDb inválido');
  const id = match[1],
    key = `${type}:${id}`,
    old = cache.get(key);
  if (old && old.until > Date.now()) return old.value;
  const value = (async () => {
    const response = await fetch(
      `https://v3-cinemeta.strem.io/meta/${type}/${id}.json`,
      { signal: AbortSignal.timeout(15000) },
    );
    if (!response.ok)
      throw new HttpError(
        response.status === 404 ? 404 : 502,
        'Não foi possível carregar a ficha nativa do Stremio.',
      );
    const data = await response.json();
    if (data.meta?.id !== id || data.meta?.type !== type)
      throw new HttpError(
        404,
        'Título não encontrado na ficha nativa do Stremio.',
      );
    return data;
  })();
  if (cache.size >= 200) cache.delete(cache.keys().next().value!);
  cache.set(key, { until: Date.now() + 300000, value });
  value.catch(() => cache.delete(key));
  return value;
}
