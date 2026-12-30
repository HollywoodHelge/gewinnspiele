// Hochverfügbarer Live-Aggregator: Live-Radar, Foren, Deal-Communities & Tech-Feeds (v1.5)
import { checkDealQuality, getDedupeKeys } from './filters.js';
import {
  parseFeedXml,
  extractUrlsFromHtmlOrText,
  pickDirectExternalUrl,
  extractEmails,
  extractSolution,
  extractEmailSubject,
  extractEndDate,
  extractEuroValue,
  isCrosswordItem,
  inferCategory
} from './parser.js';

export const COMMUNITY_SOURCES = [
  {
    id: 'gnews_gewinnspiel',
    name: 'Live-Radar: Neue Gewinnspiele (DE)',
    type: 'radar',
    url: 'https://news.google.com/rss/search?q=%22Gewinnspiel%22+%28%22verlosen%22+OR+%22gewinnen%22%29+when:14d&hl=de&gl=DE&ceid=DE:de',
    defaultValue: 300,
    ev: 'hoch',
    mustMentionSweepstake: true
  },
  {
    id: 'gnews_kreuzwort',
    name: 'Live-Radar: Kreuzwort- & Preisrätsel',
    type: 'radar',
    url: 'https://news.google.com/rss/search?q=%28%22Kreuzwortr%C3%A4tsel%22+OR+%22Preisr%C3%A4tsel%22%29+%22gewinnen%22+when:30d&hl=de&gl=DE&ceid=DE:de',
    defaultValue: 250,
    ev: 'hoch',
    mustMentionSweepstake: true,
    forceCrossword: true
  },
  {
    id: 'gewinn_portal_all',
    name: 'Gewinn-Portal Forum (Aktuell)',
    type: 'forum',
    url: 'https://www.gewinn-portal.de/forum/index.php?board-feed/',
    defaultValue: 300,
    ev: 'hoch',
    mustMentionSweepstake: false
  },
  {
    id: 'gewinn_portal_raetsel',
    name: 'Gewinn-Portal (Rätsel & Zeitschriften)',
    type: 'forum',
    url: 'https://www.gewinn-portal.de/forum/index.php?board-feed/25/',
    defaultValue: 350,
    ev: 'hoch',
    mustMentionSweepstake: false
  },
  {
    id: 'einfach_sparsam_gw',
    name: 'Einfach-Sparsam (Gewinnspiele)',
    type: 'community',
    url: 'https://www.einfach-sparsam.de/gewinnspiele/feed',
    defaultValue: 300,
    ev: 'hoch',
    mustMentionSweepstake: false
  },
  {
    id: 'dealdoktor_gw',
    name: 'DealDoktor (Gewinnspiele)',
    type: 'community',
    url: 'https://www.dealdoktor.de/tag/gewinnspiel/feed/',
    defaultValue: 300,
    ev: 'hoch',
    mustMentionSweepstake: false
  },
  {
    id: 'monsterdealz_gw',
    name: 'MonsterDealz (Gewinnspiele)',
    type: 'community',
    url: 'https://www.monsterdealz.de/tag/gewinnspiel/feed/',
    defaultValue: 300,
    ev: 'mittel',
    mustMentionSweepstake: false
  },
  {
    id: 'sparbote_gw',
    name: 'Sparbote (Gewinnspiele)',
    type: 'community',
    url: 'https://www.sparbote.de/tag/gewinnspiel/feed/',
    defaultValue: 250,
    ev: 'mittel',
    mustMentionSweepstake: false
  },
  {
    id: 'mydealz_gewinnspiel',
    name: 'mydealz (Community-Gewinnspiele)',
    type: 'community',
    url: 'https://www.mydealz.de/rss/tag/gewinnspiel',
    defaultValue: 300,
    ev: 'hoch',
    mustMentionSweepstake: false
  },
  {
    id: 'game7days_gw',
    name: 'GAME7DAYS (Tech & Gaming)',
    type: 'editorial',
    url: 'https://game7days.de/category/gewinnspiele/feed/',
    defaultValue: 250,
    ev: 'hoch',
    mustMentionSweepstake: false
  },
  {
    id: 'chinagadgets_gw',
    name: 'China-Gadgets (Tech-Verlosungen)',
    type: 'editorial',
    url: 'https://www.china-gadgets.de/tag/gewinnspiel/feed/',
    defaultValue: 300,
    ev: 'hoch',
    mustMentionSweepstake: false
  },
  {
    id: 'reddit_gewinnspiele',
    name: 'Reddit r/gewinnspiele',
    type: 'reddit',
    url: 'https://www.reddit.com/r/gewinnspiele/new.rss',
    defaultValue: 250,
    ev: 'hoch',
    mustMentionSweepstake: false
  }
];

function isSafeCustomFeedUrl(u) {
  try {
    const parsed = new URL(String(u || '').trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const h = parsed.hostname.toLowerCase();
    if (h === 'localhost' || h.endsWith('.local') || /^(\d{1,3}\.){3}\d{1,3}$/.test(h)) return false;
    return true;
  } catch {
    return false;
  }
}

export function parseCustomSourcesParam(rawParam) {
  if (!rawParam) return [];
  const raw = String(rawParam).trim();
  let list = [];
  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {}
  } else {
    list = raw.split(',').map(s => s.trim()).filter(Boolean);
  }
  const out = [];
  for (const item of list.slice(0, 8)) {
    const url = typeof item === 'string' ? item : item?.url;
    if (!isSafeCustomFeedUrl(url)) continue;
    let hostName = 'Custom Feed';
    try { hostName = new URL(url).hostname.replace(/^www\./, ''); } catch {}
    out.push({
      id: 'custom_' + Buffer.from(url).toString('base64url').slice(0, 10),
      name: (typeof item === 'object' && item?.name) ? String(item.name).slice(0, 40) : `Custom (${hostName})`,
      type: 'custom',
      url,
      defaultValue: 250,
      ev: 'hoch',
      mustMentionSweepstake: false
    });
  }
  return out;
}

async function fetchSingleSource(src) {
  const ua = src.type === 'reddit'
    ? 'web:gewinnspiel-cockpit:v1.5 (by /u/private_aggregator)'
    : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  try {
    const res = await fetch(src.url, {
      headers: {
        'User-Agent': ua,
        'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        'Accept-Language': 'de-DE,de;q=0.9,en;q=0.7'
      },
      signal: AbortSignal.timeout(5500)
    });
    if (!res.ok) {
      return {
        id: src.id, name: src.name, type: src.type, url: src.url,
        ok: false, status: res.status, rawCount: 0, deals: [], crosswords: [], filteredOut: 0, reasons: {}
      };
    }

    const xml = await res.text();
    const entries = parseFeedXml(xml);
    const deals = [];
    const crosswords = [];
    let filteredOut = 0;
    const reasons = {};

    for (const entry of entries) {
      if (entry.pubDate) {
        const ts = Date.parse(entry.pubDate);
        if (Number.isFinite(ts) && (Date.now() - ts) / (1000 * 60 * 60 * 24) > 35) {
          continue;
        }
      }

      const combinedText = `${entry.title}\n${entry.text}`;
      if (src.mustMentionSweepstake && !/(gewinnspiel|verlosung|verlosen|gewinnen|lösungswort|rätsel|raetsel|ess\s*:)/i.test(combinedText)) {
        continue;
      }

      const urls = extractUrlsFromHtmlOrText(entry.rawHtml || entry.text);
      const directUrl = pickDirectExternalUrl(urls, entry.link);
      const pdfUrl = urls.find(u => /\.pdf(\?|$)/i.test(u)) || '';
      const emails = extractEmails(entry.rawHtml || entry.text);
      const entryEmail = emails[0] || '';
      const emailSubject = extractEmailSubject(combinedText);
      const solObj = extractSolution(combinedText);
      const endDate = extractEndDate(combinedText);
      const value = extractEuroValue(combinedText, src.defaultValue);
      const hasCommunitySolution = Boolean(solObj.word);

      const q = checkDealQuality(directUrl, entry.title, entry.text, value, endDate, {
        hasCommunitySolution,
        entryEmail,
        sourceName: entry.sourceName || '',
        sourceUrl: entry.sourceUrl || ''
      });
      if (!q.ok) {
        filteredOut++;
        reasons[q.reason] = (reasons[q.reason] || 0) + 1;
        continue;
      }

      const idHash = Buffer.from(`${directUrl}|${entry.title}`).toString('base64url').slice(0, 14);
      const isCw = Boolean(src.forceCrossword) || isCrosswordItem(entry.title, entry.text, solObj);
      const snippet = entry.text.replace(/\s+/g, ' ').trim().slice(0, 180);

      if (isCw) {
        crosswords.push({
          id: `cw_live_${idHash}`,
          title: entry.title.slice(0, 120),
          host: src.name,
          url: pdfUrl || directUrl,
          entryUrl: directUrl,
          sourceThreadUrl: entry.link !== directUrl ? entry.link : '',
          entryEmail,
          emailSubject,
          endDate: endDate || '',
          cadence: endDate ? 'Einmalig' : 'Live',
          prize: snippet || `Fund aus ${src.name}`,
          value,
          solution: solObj.word || '',
          solutionConfidence: solObj.confidence || '',
          status: 'open',
          isLive: true,
          isCommunity: src.type === 'forum' || src.type === 'community' || src.type === 'reddit',
          notes: solObj.word
            ? `${solObj.confidence === 'suggestion' ? 'Community-LV' : 'Community-Lösung'} automatisch erkannt.`
            : `Live aus ${src.name}`
        });
      } else {
        deals.push({
          id: `deal_live_${idHash}`,
          title: entry.title.slice(0, 120),
          host: src.name,
          url: directUrl,
          sourceThreadUrl: entry.link !== directUrl ? entry.link : '',
          entryEmail,
          emailSubject,
          solution: solObj.word || '',
          solutionConfidence: solObj.confidence || '',
          category: inferCategory(entry.title, entry.text),
          value,
          endDate: endDate || '',
          effort: 'schnell',
          ev: value >= 400 || hasCommunitySolution ? 'hoch' : src.ev,
          notes: snippet || `Live-Fund aus ${src.name}`,
          isEventTicket: Boolean(q.isEventTicket),
          isLive: true,
          isCommunity: src.type === 'forum' || src.type === 'community' || src.type === 'reddit'
        });
      }
    }

    return {
      id: src.id,
      name: src.name,
      type: src.type,
      url: src.url,
      ok: true,
      status: res.status,
      rawCount: entries.length,
      deals,
      crosswords,
      filteredOut,
      reasons
    };
  } catch {
    return {
      id: src.id, name: src.name, type: src.type, url: src.url,
      ok: false, status: 0, rawCount: 0, deals: [], crosswords: [], filteredOut: 0, reasons: {}
    };
  }
}

export async function fetchCommunityPool(customSources = []) {
  const allSources = [...COMMUNITY_SOURCES, ...customSources];
  const results = await Promise.all(allSources.map(fetchSingleSource));

  const seenAll = new Set();
  const deals = [];
  const crosswords = [];

  for (const r of results) {
    for (const d of r.deals) {
      const keys = getDedupeKeys(d);
      if (keys.some(k => seenAll.has(k))) continue;
      keys.forEach(k => seenAll.add(k));
      deals.push(d);
    }
    for (const c of r.crosswords) {
      const keys = getDedupeKeys(c);
      if (keys.some(k => seenAll.has(k))) continue;
      keys.forEach(k => seenAll.add(k));
      crosswords.push(c);
    }
  }

  return {
    deals,
    crosswords,
    sources: results.map(r => ({
      id: r.id,
      name: r.name,
      type: r.type,
      url: r.url,
      ok: r.ok,
      status: r.status,
      rawCount: r.rawCount,
      dealsCount: r.deals.length,
      crosswordsCount: r.crosswords.length,
      filteredOut: r.filteredOut,
      reasons: r.reasons
    }))
  };
}
