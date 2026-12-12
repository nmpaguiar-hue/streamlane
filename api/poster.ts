import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import { prepare, cached, failure } from '../server/http.js';
// Older installations can still request decorated URLs. Serve the original image
// instead, so no SVG text rendering or missing server fonts are involved.
const schema = z
  .object({
    path: z.string().regex(/^\/[a-zA-Z0-9_-]+\.(jpg|png)$/),
    platform: z
      .enum([
        'netflix',
        'max',
        'disney',
        'apple',
        'prime',
        'sky',
        'filmin',
        'paramount',
      ])
      .optional(),
    rank: z.coerce.number().int().min(1).max(10).optional(),
    fresh: z.literal('1').optional(),
  })
  .strict();
export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (!prepare(req, res)) return;
    const q = schema.parse(req.query);
    cached(res, 900);
    res.redirect(302, `https://image.tmdb.org/t/p/w500${q.path}`);
  } catch (e) {
    failure(res, e);
  }
}
