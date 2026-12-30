import { SEED_CROSSWORDS } from '../lib/seed.js';
import { checkDealQuality } from '../lib/filters.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const clean = SEED_CROSSWORDS.filter(cw => checkDealQuality(cw.url, cw.title, cw.notes, cw.value || 200).ok);

  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=7200');
  return res.status(200).json({
    updatedAt: new Date().toISOString(),
    total: clean.length,
    crosswords: clean
  });
}
