import {
  catalogs,
  type Config,
  type MediaType,
  type ProviderMap,
} from '../src/config.js';
import { providers, summary, HttpError } from './tmdb.js';
import { nativeMeta } from './native-meta.js';
import { candidates } from './discovery.js';
export function manifest(c: Config, p: ProviderMap, origin: string) {
  return {
    id: 'pt.streamlane.catalogs',
    version: '1.2.0',
    name: 'Streamlane 1.2.0',
    description:
      'As tuas plataformas. Um só início. Catálogos TMDB com disponibilidade regional. Top 10 por popularidade, sem streams.',
    logo: `${origin}/logo.svg`,
    background: `${origin}/background.svg`,
    resources: ['catalog'],
    types: c.types,
    idPrefixes: ['tt'],
    catalogs: catalogs(c, p).map(({ id, type, name, extra }) => ({
      id,
      type,
      name,
      extra,
    })),
    behaviorHints: { configurable: true, configurationRequired: false },
  };
}
function baseMeta(d: any, type: MediaType, imdb: string) {
  return {
    id: imdb,
    type,
    name: d.title || d.name || d.original_title || d.original_name,
    poster: d.poster_path
      ? `https://image.tmdb.org/t/p/w500${d.poster_path}`
      : undefined,
    background: d.backdrop_path
      ? `https://image.tmdb.org/t/p/original${d.backdrop_path}`
      : undefined,
    description: d.overview || undefined,
    releaseInfo: (d.release_date || d.first_air_date || '').slice(0, 4),
    imdbRating: d.vote_average ? Number(d.vote_average).toFixed(1) : undefined,
    posterShape: 'poster',
  };
}
export async function catalog(
  c: Config,
  type: MediaType,
  id: string,
  skip: number,
  _origin: string,
) {
  void _origin; // Kept in the public function signature for older callers.
  const p = await providers(c.region),
    row =
      catalogs(c, p).find((x) => x.type === type && x.id === id) ||
      catalogs(
        {
          ...c,
          layout: 'complete',
          collections: [
            'popular',
            'premieres',
            'classics',
            'genre0',
            'genre1',
            'genre2',
            'genre3',
            'genre4',
          ],
        },
        p,
      ).find((x) => x.type === type && x.id === id);
  if (!row)
    throw new HttpError(
      404,
      'Catálogo indisponível nesta configuração ou região.',
    );
  if (skip % 100 !== 0 || skip > 400)
    throw new HttpError(400, 'skip deve ser 0, 100, 200, 300 ou 400.');
  if (row.mode === 'top' && skip) return { metas: [] };
  if (type === 'series' && row.mode === 'genre2') return { metas: [] }; // TMDB has no official horror TV genre.
  const wanted = row.mode === 'top' ? 10 : skip + 100;
  const eligible: any[] = [];
  const seen = new Set<number>();
  // Scan from the start to preserve offsets after removing items without IMDb IDs.
  // Bound discovery to 25 TMDB pages (500 candidates), weekly trends to 5 pages.
  const maxPages = row.mode === 'week' ? 5 : 25;
  for (let page = 1; page <= maxPages && eligible.length < wanted; page++) {
    const data = await candidates(c, type, row, p, page);
    const batch = await Promise.all(
      data.results.map(async (d: any) => {
        if (seen.has(d.id) || d.adult) return null;
        seen.add(d.id);
        try {
          const localized = await summary(type, d.id, c.language);
          const x = localized.external_ids || {};
          return /^tt\d+$/.test(x.imdb_id || '')
            ? {
                d: {
                  ...d,
                  overview: localized.overview,
                  title: localized.title || d.title,
                  name: localized.name || d.name,
                },
                imdb: x.imdb_id,
              }
            : null;
        } catch (e) {
          if (e instanceof HttpError && e.status === 404) return null;
          throw e;
        }
      }),
    );
    eligible.push(...batch.filter(Boolean));
    if (page >= data.total_pages) break;
  }
  return {
    metas: eligible.slice(skip, wanted).map(({ d, imdb }) => {
      const m = baseMeta(d, type, imdb);
      return m;
    }),
  };
}
// Keep legacy meta routes compatible without synthesizing video objects.
export async function meta(_c: Config, type: MediaType, id: string) {
  void _c;
  return nativeMeta(type, id);
}
