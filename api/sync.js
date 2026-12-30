import { SEED_DEALS, SEED_CROSSWORDS } from '../lib/seed.js';
import { BLOCKED_DOMAINS, BLOCKED_KEYWORDS, checkDealQuality, getDedupeKeys } from '../lib/filters.js';
import { fetchCommunityPool, parseCustomSourcesParam } from '../lib/community.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const fresh = req.query?.fresh === '1';
  const customSources = parseCustomSourcesParam(req.query?.custom || '');
  const pool = await fetchCommunityPool(customSources);

  const seenAll = new Set();
  const deals = [];
  const crosswords = [];

  for (const cw of SEED_CROSSWORDS) {
    const q = checkDealQuality(cw.url, cw.title, cw.notes, cw.value || 250, cw.endDate || '', {
      hasCommunitySolution: Boolean(cw.solution),
      entryEmail: cw.entryEmail || ''
    });
    if (!q.ok) continue;
    const keys = getDedupeKeys(cw);
    if (keys.some(k => seenAll.has(k))) continue;
    keys.forEach(k => seenAll.add(k));
    crosswords.push({ ...cw, isLive: false });
  }

  for (const deal of SEED_DEALS) {
    const q = checkDealQuality(deal.url, deal.title, deal.notes, deal.value, deal.endDate);
    if (!q.ok) continue;
    const keys = getDedupeKeys(deal);
    if (keys.some(k => seenAll.has(k))) continue;
    keys.forEach(k => seenAll.add(k));
    deals.push({ ...deal, isEventTicket: Boolean(q.isEventTicket), isLive: false });
  }

  for (const item of pool.deals) {
    if (deals.length >= 140) break;
    const keys = getDedupeKeys(item);
    if (keys.some(k => seenAll.has(k))) continue;
    keys.forEach(k => seenAll.add(k));
    deals.push(item);
  }

  for (const item of pool.crosswords) {
    if (crosswords.length >= 100) break;
    const keys = getDedupeKeys(item);
    if (keys.some(k => seenAll.has(k))) continue;
    keys.forEach(k => seenAll.add(k));
    crosswords.push(item);
  }

  const liveFound = pool.deals.length + pool.crosswords.length;
  res.setHeader('Cache-Control', fresh || liveFound === 0 ? 'no-store' : 's-maxage=300, stale-while-revalidate=600');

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
