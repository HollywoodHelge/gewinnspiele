import { SEED_CROSSWORDS } from '../lib/seed.js';
import { checkDealQuality, getDedupeKeys } from '../lib/filters.js';
import { fetchCommunityPool, parseCustomSourcesParam } from '../lib/community.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const fresh = req.query?.fresh === '1';
  const customSources = parseCustomSourcesParam(req.query?.custom || '');
  const pool = await fetchCommunityPool(customSources);

  const seen = new Set();
  const merged = [];
  for (const cw of SEED_CROSSWORDS) {
    const q = checkDealQuality(cw.url, cw.title, cw.notes, cw.value || 250, cw.endDate || '', {
      hasCommunitySolution: Boolean(cw.solution),
      entryEmail: cw.entryEmail || ''
    });
    if (!q.ok) continue;
    const keys = getDedupeKeys(cw);
    if (keys.some(k => seen.has(k))) continue;
    keys.forEach(k => seen.add(k));
    merged.push({ ...cw, isLive: false });
  }
  for (const item of pool.crosswords) {
    if (merged.length >= 100) break;
    const keys = getDedupeKeys(item);
    if (keys.some(k => seen.has(k))) continue;
    keys.forEach(k => seen.add(k));
    merged.push(item);
  }
  res.setHeader('Cache-Control', fresh || pool.crosswords.length === 0 ? 'no-store' : 's-maxage=300, stale-while-revalidate=600');
  return res.status(200).json({
    updatedAt: new Date().toISOString(),
    total: merged.length,
    sources: pool.sources,
    crosswords: merged
  });
}
