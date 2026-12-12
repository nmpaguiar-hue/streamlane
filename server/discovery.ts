import type { Catalog, Config, MediaType, ProviderMap } from '../src/config.js';
import { tmdb, media, discoverParams, dateAgo } from './tmdb.js';
export function providerIds(
  c: Config,
  p: ProviderMap,
  type: MediaType,
  platform?: string,
) {
  if (platform) return p[platform]?.[type] ? [p[platform][type]!.id] : [];
  return (c.platforms.length ? c.platforms : Object.keys(p)).flatMap((k) =>
    p[k]?.[type] ? [p[k][type]!.id] : [],
  );
}
export function interleave(pools: any[][]) {
  const seen = new Set<number>(),
    out: any[] = [];
  let index = 0;
  while (pools.some((p) => index < p.length)) {
    // New releases, popular picks and well-rated titles each get a visible place.
    for (const pool of pools) {
      const item = pool[index];
      if (item && !seen.has(item.id)) {
        seen.add(item.id);
        out.push(item);
      }
    }
    index++;
  }
  return out;
}
export async function candidates(
  c: Config,
  type: MediaType,
  row: Catalog,
  p: ProviderMap,
  page: number,
) {
  const ids = providerIds(c, p, type, row.platform);
  if (!ids.length) return { results: [], total_pages: 0 };
  if (row.mode === 'selection') {
    const pools = await Promise.all(
      ['popular', 'new', 'rated'].map(async (mode) =>
        tmdb(
          `discover/${media(type)}`,
          { ...discoverParams(c, type, mode, ids), page },
          3600,
        ),
      ),
    );
    return {
      results: interleave(pools.map((x) => x.results)),
      total_pages: Math.max(...pools.map((x) => x.total_pages)),
    };
  }
  if (row.mode === 'week') {
    const data = await tmdb(
      `trending/${media(type)}/week`,
      { language: c.language, page },
      3600,
    );
    const results = await Promise.all(
      data.results.map(async (d: any) => {
        if (
          d.adult ||
          (d.release_date || d.first_air_date || '9999') > dateAgo(0)
        )
          return null;
        const offers = (
          await tmdb(`${media(type)}/${d.id}/watch/providers`, {}, 21600)
        ).results[c.region];
        return ['flatrate', 'free', 'ads']
          .flatMap((k) => offers?.[k] || [])
          .some((o: any) => ids.includes(o.provider_id))
          ? d
          : null;
      }),
    );
    return { ...data, results: results.filter(Boolean) };
  }
  const params = discoverParams(c, type, row.mode, ids);
  return params
    ? tmdb(
        `discover/${media(type)}`,
        { ...params, page },
        row.mode === 'top' ? 900 : 3600,
      )
    : { results: [], total_pages: 0 };
}
