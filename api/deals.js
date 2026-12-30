import { SEED_DEALS } from '../lib/seed.js';

const SPAM_DOMAIN_BLACKLIST = [
  'planet49', 'toluna', 'gewinnspiel-club', 'gewinn-club', 'gratis-gewinnen',
  'lead-factory', 'leadgen', 'sponsorenliste', 'verbraucher-umfrage', 'umfrage-preis',
  'gutschein-gewinner', 'einkaufsgutschein-gratis', 'gewinnspiel-deutschland',
  'preise-sichern', 'my-prizes', 'win-now', 'super-chance', 'club-gewinn'
];

const SPAM_KEYWORDS = [
  '01379', '0900', 'sms-teilnahme', 'kassenbon', 'kaufbeleg', 'aktienpaket-abo',
  'bestellung erforderlich', 'nur für abonnenten', 'nur für kunden', 'zeitschriften-abo'
];

const LIVE_RSS_SOURCES = [
  {
    name: 'Film-Rezensionen.de',
    url: 'https://www.film-rezensionen.de/category/gewinnspiele/feed/',
    category: 'Regional & Kultur',
    defaultValue: 60,
    ev: 'mittel'
  },
  {
    name: 'Celler Presse (Regional)',
    url: 'https://celler-presse.de/category/verlosungen/feed/',
    category: 'Regional & Kultur',
    defaultValue: 40,
    ev: 'hoch'
  },
  {
    name: 'GAME7DAYS (Tech & Gaming)',
    url: 'https://game7days.de/category/gewinnspiele/feed/',
    category: 'Tech & Gaming',
    defaultValue: 200,
    ev: 'hoch'
  },
  {
    name: 'Moviebreak',
    url: 'https://www.moviebreak.de/rss/gewinnspiele',
    category: 'Regional & Kultur',
    defaultValue: 50,
    ev: 'mittel'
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

function extractEuroValue(text, fallback = 100) {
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

function isSafeAndClean(url, title, desc) {
  const lowUrl = String(url || '').toLowerCase();
  const lowText = `${title} ${desc}`.toLowerCase();
  if (!lowUrl.startsWith('http://') && !lowUrl.startsWith('https://')) return false;
  if (SPAM_DOMAIN_BLACKLIST.some(bad => lowUrl.includes(bad))) return false;
  if (SPAM_KEYWORDS.some(kw => lowText.includes(kw))) return false;
  return true;
}

async function fetchRssSource(src) {
  try {
    const res = await fetch(src.url, {
      headers: {
        'User-Agent': 'GewinnspielCockpit/1.0 (+private-aggregator)',
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8'
      },
      signal: AbortSignal.timeout(5500)
    });
    if (!res.ok) return { source: src.name, ok: false, count: 0, items: [] };
    const xml = await res.text();
    const itemBlocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
    const todayIso = new Date().toISOString().slice(0, 10);
    const items = [];

    for (const block of itemBlocks.slice(0, 20)) {
      const title = extractTag(block, 'title');
      const link = extractTag(block, 'link');
      const desc = extractTag(block, 'description');
      const pubDate = extractTag(block, 'pubDate');
      if (!title || !link) continue;
      if (!isSafeAndClean(link, title, desc)) continue;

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
        isLive: true
      });
    }
    return { source: src.name, ok: true, count: items.length, items };
  } catch {
    return { source: src.name, ok: false, count: 0, items: [] };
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
    const norm = deal.url.replace(/\/+$/, '').toLowerCase();
    if (seenUrls.has(norm)) continue;
    seenUrls.add(norm);
    merged.push({ ...deal, isLive: false });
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
    sources: results.map(r => ({ name: r.source, ok: r.ok, count: r.count })),
    blacklistCount: SPAM_DOMAIN_BLACKLIST.length,
    deals: merged
  });
}
