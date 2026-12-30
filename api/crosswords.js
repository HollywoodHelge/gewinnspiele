import { SEED_CROSSWORDS } from '../lib/seed.js';
import { checkDealQuality } from '../lib/filters.js';
import { fetchCommunityPool, parseCustomSourcesParam } from '../lib/community.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const customSources = parseCustomSourcesParam(req.query?.custom || '');
  const pool = await fetchCommunityPool(customSources);

  const seenUrls = new Set();
  const merged = [];

  for (const cw of SEED_CROSSWORDS) {
    const q = checkDealQuality(cw.url, cw.title, cw.notes, cw.value || 250, cw.endDate || '', {
      hasCommunitySolution: Boolean(cw.solution)
    });
    if (!q.ok) continue;
    const norm = cw.url.replace(/\/+$/, '').toLowerCase();
    if (seenUrls.has(norm)) continue;
    seenUrls.add(norm);
    merged.push({ ...cw, isLive: false });
  }

  for (const item of pool.crosswords) {
    if (merged.length >= 80) break;
    const norm = item.url.replace(/\/+$/, '').toLowerCase();
    if (seenUrls.has(norm)) continue;
    seenUrls.add(norm);
    merged.push(item);
  }

  res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=1800');
  return res.status(200).json({
    updatedAt: new Date().toISOString(),
    total: merged.length,
    sources: pool.sources,
    crosswords: merged
  });
}
