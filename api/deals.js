import { SEED_DEALS } from '../lib/seed.js';
import { BLOCKED_DOMAINS, BLOCKED_KEYWORDS, checkDealQuality, getDedupeKeys } from '../lib/filters.js';
import { fetchCommunityPool, parseCustomSourcesParam } from '../lib/community.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const fresh = req.query?.fresh === '1';
  const customSources = parseCustomSourcesParam(req.query?.custom || '');
  const pool = await fetchCommunityPool(customSources);

  const seen = new Set();
  const merged = [];
  for (const deal of SEED_DEALS) {
    const q = checkDealQuality(deal.url, deal.title, deal.notes, deal.value, deal.endDate);
    if (!q.ok) continue;
    const keys = getDedupeKeys(deal);
    if (keys.some(k => seen.has(k))) continue;
    keys.forEach(k => seen.add(k));
    merged.push({ ...deal, isEventTicket: Boolean(q.isEventTicket), isLive: false });
  }
  for (const item of pool.deals) {
    if (merged.length >= 140) break;
    const keys = getDedupeKeys(item);
    if (keys.some(k => seen.has(k))) continue;
    keys.forEach(k => seen.add(k));
    merged.push(item);
  }
  res.setHeader('Cache-Control', fresh || pool.deals.length === 0 ? 'no-store' : 's-maxage=300, stale-while-revalidate=600');
  return res.status(200).json({
    updatedAt: new Date().toISOString(),
    total: merged.length,
    sources: pool.sources,
    blacklistRules: BLOCKED_DOMAINS.length + BLOCKED_KEYWORDS.length,
    deals: merged
  });
}
