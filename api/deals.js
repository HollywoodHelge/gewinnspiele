import { SEED_DEALS } from '../lib/seed.js';
import { BLOCKED_DOMAINS, BLOCKED_KEYWORDS, checkDealQuality } from '../lib/filters.js';

// Nur seriöse High-Value-RSS-Quellen (keine Buch-/DVD-Kleinkram-Feeds, keine BILD-Clubs)
const LIVE_RSS_SOURCES = [
  {
    name: 'GAME7DAYS (Tech & Gaming)',
    url: 'https://game7days.de/category/gewinnspiele/feed/',
    category: 'Tech & Gaming',
    defaultValue: 200,
    ev: 'hoch'
  }
];

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#8211;/g, '–')
    .replace(/&#8212;/g, '—')
    .replace(/&#8220;|&#8221;|&#8222;/g, '"')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]) : '';
}

function extractEuroValue(text, fallback = 150) {
  const m = String(text || '').match(/(\d{1,3}(?:\.\d{3})+|\d{2,6})\s*(?:€|Euro|EUR)/i);
  if (!m) return fallback;
  const num = parseInt(m[1].replace(/\./g, ''), 10);
  return Number.isFinite(num) && num >= 10 && num <= 500000 ? num : fallback;
}

function extractEndDate(text) {
  const s = String(text || '');
  const m = s.match(/\b(\d{1,2})\.(\d{1,2})\.(202[6-8])\b/);
  if (m) {
    const d = String(m[1]).padStart(2, '0');
    const mo = String(m[2]).padStart(2, '0');
    return `${m[3]}-${mo}-${d}`;
  }
  return '';
}

async function fetchRssSource(src) {
  try {
    const res = await fetch(src.url, {
      headers: {
        'User-Agent': 'GewinnspielCockpit/1.3 (+private-aggregator)',
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8'
      },
      signal: AbortSignal.timeout(5500)
    });
    if (!res.ok) return { source: src.name, ok: false, count: 0, filteredOut: 0, items: [] };
    const xml = await res.text();
    const itemBlocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
    const todayIso = new Date().toISOString().slice(0, 10);
    const items = [];
    let filteredOut = 0;

    for (const block of itemBlocks.slice(0, 25)) {
      const title = extractTag(block, 'title');
      const link = extractTag(block, 'link');
      const desc = extractTag(block, 'description');
      const pubDate = extractTag(block, 'pubDate');
      if (!title || !link) continue;

      if (pubDate) {
        const parsed = Date.parse(pubDate);
        if (Number.isFinite(parsed)) {
          const ageDays = (Date.now() - parsed) / (1000 * 60 * 60 * 24);
          if (ageDays > 45) continue;
        }
      }

      const endDate = extractEndDate(`${title} ${desc}`);
      if (endDate && endDate < todayIso) continue;

      const value = extractEuroValue(`${title} ${desc}`, src.defaultValue);
      const q = checkDealQuality(link, title, desc, value, endDate);
      if (!q.ok) {
        filteredOut++;
        continue;
      }

      const idHash = Buffer.from(link).toString('base64url').slice(0, 14);
      items.push({
        id: `rss_${idHash}`,
        title: title.slice(0, 120),
        host: src.name,
        url: link,
        category: src.category,
        value,
        endDate: endDate || '',
        effort: 'schnell',
        ev: value >= 300 ? 'hoch' : src.ev,
        notes: desc ? desc.slice(0, 170) : `Live-Fund aus ${src.name}`,
        isEventTicket: Boolean(q.isEventTicket),
        isLive: true
      });
    }
    return { source: src.name, ok: true, count: items.length, filteredOut, items };
  } catch {
    return { source: src.name, ok: false, count: 0, filteredOut: 0, items: [] };
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const results = await Promise.all(LIVE_RSS_SOURCES.map(fetchRssSource));

  const seenUrls = new Set();
  const merged = [];

  for (const deal of SEED_DEALS) {
    if (deal.endDate && deal.endDate < todayIso) continue;
    const q = checkDealQuality(deal.url, deal.title, deal.notes, deal.value, deal.endDate);
    if (!q.ok) continue;
    const norm = deal.url.replace(/\/+$/, '').toLowerCase();
    if (seenUrls.has(norm)) continue;
    seenUrls.add(norm);
    merged.push({ ...deal, isEventTicket: Boolean(q.isEventTicket), isLive: false });
  }

  for (const r of results) {
    for (const item of r.items) {
      if (merged.length >= 100) break;
      const norm = item.url.replace(/\/+$/, '').toLowerCase();
      if (seenUrls.has(norm)) continue;
      seenUrls.add(norm);
      merged.push(item);
    }
  }

  res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
  return res.status(200).json({
    updatedAt: new Date().toISOString(),
    total: merged.length,
    sources: results.map(r => ({ name: r.source, ok: r.ok, count: r.count, filteredOut: r.filteredOut })),
    blacklistRules: BLOCKED_DOMAINS.length + BLOCKED_KEYWORDS.length,
    deals: merged
  });
}
