import { SEED_DEALS, SEED_CROSSWORDS } from '../lib/seed.js';
import { BLOCKED_DOMAINS, BLOCKED_KEYWORDS, checkDealQuality } from '../lib/filters.js';
import { fetchCommunityPool, parseCustomSourcesParam } from '../lib/community.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const fresh = req.query?.fresh === '1';
  const customSources = parseCustomSourcesParam(req.query?.custom || '');
  const pool = await fetchCommunityPool(customSources);

  const seenDeals = new Set();
  const deals = [];
  for (const deal of SEED_DEALS) {
    const q = checkDealQuality(deal.url, deal.title, deal.notes, deal.value, deal.endDate);
    if (!q.ok) continue;
    const norm = deal.url.replace(/\/+$/, '').toLowerCase();
    if (seenDeals.has(norm)) continue;
    seenDeals.add(norm);
    deals.push({ ...deal, isEventTicket: Boolean(q.isEventTicket), isLive: false });
  }
  for (const item of pool.deals) {
    if (deals.length >= 140) break;
    const norm = item.url.replace(/\/+$/, '').toLowerCase();
    if (seenDeals.has(norm)) continue;
    seenDeals.add(norm);
    deals.push(item);
  }

  const seenCw = new Set();
  const crosswords = [];
  for (const cw of SEED_CROSSWORDS) {
    const q = checkDealQuality(cw.url, cw.title, cw.notes, cw.value || 250, cw.endDate || '', {
      hasCommunitySolution: Boolean(cw.solution),
      entryEmail: cw.entryEmail || ''
    });
    if (!q.ok) continue;
    const norm = cw.url.replace(/\/+$/, '').toLowerCase();
    if (seenCw.has(norm)) continue;
    seenCw.add(norm);
    crosswords.push({ ...cw, isLive: false });
  }
  for (const item of pool.crosswords) {
    if (crosswords.length >= 100) break;
    const norm = item.url.replace(/\/+$/, '').toLowerCase();
    if (seenCw.has(norm)) continue;
    seenCw.add(norm);
    crosswords.push(item);
  }

  const liveFound = pool.deals.length + pool.crosswords.length;
  if (fresh || liveFound === 0) {
    res.setHeader('Cache-Control', 'no-store');
  } else {
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  }

  return res.status(200).json({
    updatedAt: new Date().toISOString(),
    liveFound,
    dealsTotal: deals.length,
    crosswordsTotal: crosswords.length,
    sources: pool.sources,
    blacklistRules: BLOCKED_DOMAINS.length + BLOCKED_KEYWORDS.length,
    deals,
    crosswords
  });
}
