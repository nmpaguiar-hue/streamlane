import type { VercelRequest, VercelResponse } from '@vercel/node';
import { decode, catalogs } from '../src/config.js';
import { providers } from '../server/tmdb.js';
import { candidates } from '../server/discovery.js';
import { prepare, cached, failure, single } from '../server/http.js';
export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (!prepare(req, res)) return;
    const c = decode(single(req.query.config)),
      p = await providers(c.region);
    const rows = catalogs(c, p);
    const selected = single(req.query.catalog);
    const row = rows.find((r) => `${r.type}:${r.id}` === selected) || rows[0];
    if (!row) return res.json({ name: 'Sem catálogos disponíveis', items: [] });
    const data = await candidates(c, row.type, row, p, 1);
    cached(res, 900);
    res.json({
      name: row.name,
      items: data.results
        .filter((x: any) => x.poster_path)
        .slice(0, 8)
        .map((x: any) => ({
          id: x.id,
          title: x.title || x.name,
          poster: `https://image.tmdb.org/t/p/w500${x.poster_path}`,
          year: (x.release_date || x.first_air_date || '').slice(0, 4),
          rating: x.vote_average,
        })),
    });
  } catch (e) {
    failure(res, e);
  }
}
