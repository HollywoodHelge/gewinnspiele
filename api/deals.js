import { SEED_DEALS } from '../lib/seed.js';
import { BLOCKED_DOMAINS, BLOCKED_KEYWORDS, checkDealQuality } from '../lib/filters.js';
import { fetchCommunityPool, parseCustomSourcesParam } from '../lib/community.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const customSources = parseCustomSourcesParam(req.query?.custom || '');
  const pool = await fetchCommunityPool(customSources);

  const seenUrls = new Set();
  const merged = [];

  for (const deal of SEED_DEALS) {
    const q = checkDealQuality(deal.url, deal.title, deal.notes, deal.value, deal.endDate);
    if (!q.ok) continue;
    const norm = deal.url.replace(/\/+$/, '').toLowerCase();
    if (seenUrls.has(norm)) continue;
    seenUrls.add(norm);
    merged.push({ ...deal, isEventTicket: Boolean(q.isEventTicket), isLive: false });
  }

  for (const item of pool.deals) {
    if (merged.length >= 120) break;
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
    blacklistRules: BLOCKED_DOMAINS.length + BLOCKED_KEYWORDS.length,
    deals: merged
  });
}
