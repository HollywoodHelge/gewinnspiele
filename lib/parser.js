// Intelligenter Parser für deutsche Gewinnspiel-Foren, Reddit, News & RSS/Atom-Feeds (v1.5)

const IGNORED_EMAIL_PARTS = [
  'noreply', 'no-reply', 'donotreply', 'webmaster', 'datenschutz', 'privacy',
  'impressum', 'support@reddit', 'info@gewinn-portal', 'admin@', 'abuse@', 'example.com'
];

const FORUM_HOST_PARTS = [
  'reddit.com', 'redd.it', 'gewinn-portal.de', 'mydealz.de', 'dealdoktor.de',
  'monsterdealz.de', 'einfach-sparsam.de', 'sparbote.de', 'schnaeppchenfuchs.com',
  'news.google.com', 'w3.org', 'schema.org', 'googleusercontent.com',
  'gravatar.com', 'imgur.com', 'doubleclick.net', 'facebook.com/sharer', 'twitter.com/intent'
];

export function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&euro;/gi, '€')
    .replace(/&auml;/g, 'ä').replace(/&ouml;/g, 'ö').replace(/&uuml;/g, 'ü')
    .replace(/&Auml;/g, 'Ä').replace(/&Ouml;/g, 'Ö').replace(/&Uuml;/g, 'Ü')
    .replace(/&szlig;/g, 'ß')
    .replace(/&#8211;/g, '–').replace(/&#8212;/g, '—')
    .replace(/&#8220;|&#8221;|&#8222;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => {
      const code = parseInt(n, 10);
      return code >= 32 && code < 65535 ? String.fromCharCode(code) : ' ';
    });
}

export function stripHtmlToText(html) {
  return decodeHtmlEntities(html)
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractUrlsFromHtmlOrText(raw) {
  const decoded = decodeHtmlEntities(raw || '');
  const found = new Set();
  const hrefRe = /href=[\x22\x27](https?:\/\/[^\x22\x27\s<>]+)[\x22\x27]/gi;
  let m;
  while ((m = hrefRe.exec(decoded)) !== null) {
    found.add(m[1].replace(/[\x29,.;]+$/, ''));
  }
  const plainRe = /\bhttps?:\/\/[^\s<>\x22\x27\x29]+/gi;
  while ((m = plainRe.exec(decoded)) !== null) {
    found.add(m[0].replace(/[\x29,.;]+$/, ''));
  }
  return [...found];
}

export function pickDirectExternalUrl(urls, fallbackUrl) {
  for (const u of urls) {
    const low = u.toLowerCase();
    if (/\.(png|jpe?g|gif|webp|svg|css|js|ico|woff2?)(\?|$)/i.test(low)) continue;
    if (FORUM_HOST_PARTS.some(h => low.includes(h))) continue;
    return u;
  }
  return fallbackUrl;
}

export function extractEmails(raw) {
  const decoded = decodeHtmlEntities(raw || '');
  const matches = decoded.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
  const clean = [];
  const seen = new Set();
  for (const em of matches) {
    const low = em.toLowerCase();
    if (seen.has(low)) continue;
    if (IGNORED_EMAIL_PARTS.some(bad => low.includes(bad))) continue;
    if (/\.(png|jpg|jpeg|gif|webp|svg)$/i.test(low)) continue;
    seen.add(low);
    clean.push(em);
  }
  return clean;
}

export function extractSolution(text) {
  const s = String(text || '');
  const patterns = [
    { type: 'confirmed', re: /(?:lösungswort|lösung|antwort)\s*[:=\-]\s*[\x22\x27„»]?([A-ZÄÖÜa-zäöüß0-9][A-ZÄÖÜa-zäöüß0-9 \-]{1,42})[\x22\x27“«]?/i },
    { type: 'confirmed', re: /(?:^|\s|\n)L\s*[:=\-]\s*[\x22\x27„»]?([A-ZÄÖÜa-zäöüß0-9][A-ZÄÖÜa-zäöüß0-9 \-]{1,42})[\x22\x27“«]?/ },
    { type: 'suggestion', re: /(?:lösungsvorschlag|lv)\s*[:=\-]\s*[\x22\x27„»]?([A-ZÄÖÜa-zäöüß0-9][A-ZÄÖÜa-zäöüß0-9 \-]{1,42})[\x22\x27“«]?/i }
  ];
  for (const p of patterns) {
    const m = s.match(p.re);
    if (m && m[1]) {
      let val = m[1].split(/[\n\r|;•\x28]|(?:\s+(?:ess|teilnahmeschluss|gewinn|g:|e-?mail|betreff|http))/i)[0].trim();
      val = val.replace(/[.,!?]+$/, '').trim();
      if (val.length >= 2 && val.length <= 40 && !/^(ja|nein|siehe|folgt|unbekannt|noch|keine)$/i.test(val)) {
        return { word: val.toUpperCase(), confidence: p.type };
      }
    }
  }
  return { word: '', confidence: '' };
}

export function extractEmailSubject(text) {
  const s = String(text || '');
  const m = s.match(/(?:betreff|kennwort|stichwort)\s*[:=\-]\s*[\x22\x27„»]?([^\n\r|;]{2,60})[\x22\x27“«]?/i);
  if (!m || !m[1]) return '';
  return m[1].split(/(?:\s+(?:ess|lösung|lv:|e-?mail|http))/i)[0].replace(/[.,]+$/, '').trim();
}

export function extractEndDate(text) {
  const s = String(text || '');
  const now = new Date();
  const curYear = now.getFullYear();

  const explicitFull = s.match(/(?:ess|einsendeschluss|teilnahmeschluss|bis(?:\s+zum)?)\s*[:=\-]?\s*(\d{1,2})\.(\d{1,2})\.(202[6-9]|2[6-9])\b/i);
  if (explicitFull) {
    const d = String(explicitFull[1]).padStart(2, '0');
    const mo = String(explicitFull[2]).padStart(2, '0');
    const y = explicitFull[3].length === 2 ? `20${explicitFull[3]}` : explicitFull[3];
    return `${y}-${mo}-${d}`;
  }

  const explicitShort = s.match(/(?:ess|einsendeschluss|teilnahmeschluss|bis(?:\s+zum)?)\s*[:=\-]?\s*(\d{1,2})\.(\d{1,2})\.?(?!\d)/i);
  if (explicitShort) {
    const dNum = parseInt(explicitShort[1], 10);
    const mNum = parseInt(explicitShort[2], 10);
    if (dNum >= 1 && dNum <= 31 && mNum >= 1 && mNum <= 12) {
      let y = curYear;
      const cand = `${y}-${String(mNum).padStart(2, '0')}-${String(dNum).padStart(2, '0')}`;
      const todayIso = now.toISOString().slice(0, 10);
      if (cand < todayIso && (now.getMonth() + 1) >= 11 && mNum <= 3) y = curYear + 1;
      return `${y}-${String(mNum).padStart(2, '0')}-${String(dNum).padStart(2, '0')}`;
    }
  }

  const anyDate = s.match(/\b(\d{1,2})\.(\d{1,2})\.(202[6-8])\b/);
  if (anyDate) {
    const d = String(anyDate[1]).padStart(2, '0');
    const mo = String(anyDate[2]).padStart(2, '0');
    return `${anyDate[3]}-${mo}-${d}`;
  }

  return '';
}

export function extractEuroValue(text, fallback = 250) {
  const s = String(text || '');
  let best = 0;

  const multRe = /\b(\d{1,3})\s*[x×]\s*(\d{1,3}(?:\.\d{3})+|\d{2,5})\s*(?:€|Euro|EUR)/gi;
  let m;
  while ((m = multRe.exec(s)) !== null) {
    const total = parseInt(m[1], 10) * parseInt(m[2].replace(/\./g, ''), 10);
    if (Number.isFinite(total) && total >= 20 && total <= 500000 && total > best) best = total;
  }

  const singleRe = /(\d{1,3}(?:\.\d{3})+|\d{2,6})\s*(?:€|Euro|EUR)/gi;
  while ((m = singleRe.exec(s)) !== null) {
    const num = parseInt(m[1].replace(/\./g, ''), 10);
    if (Number.isFinite(num) && num >= 20 && num <= 500000 && num > best) best = num;
  }

  if (best > 0) return best;

  const low = s.toLowerCase();
  if (/\b(auto|pkw|elektroauto|e-auto|wohnwagen|wohnmobil|camper)\b/.test(low)) return 25000;
  if (/\b(kreuzfahrt|traumreise|malediven|karibik|e-bike|ebike|pedelec|motorrad)\b/.test(low)) return 2500;
  if (/\b(urlaub|kurztrip|hotel|wellness|thermomix|macbook|iphone|oled|fernseher|laptop|notebook)\b/.test(low)) return 1000;
  if (/\b(playstation|ps5|xbox|nintendo|switch|dyson|kaffeevollautomat|ipad|tablet|smartwatch|gop|musical)\b/.test(low)) return 500;

  return fallback;
}

export function isCrosswordItem(title, text, solutionObj) {
  const low = `${title} ${text}`.toLowerCase();
  if (/\b(kreuzwort|schwedenrätsel|schwedenraetsel|preisrätsel|preisraetsel|rätsel|raetsel|lösungswort|loesungswort|silbenrätsel)\b/i.test(low)) {
    return true;
  }
  if (solutionObj && solutionObj.word && /\b(zeitschrift|magazin|kw\s*\d+|ausgabe|heft|wochenrätsel|monatsrätsel)\b/i.test(low)) {
    return true;
  }
  return false;
}

export function inferCategory(title, text, fallback = 'Handel & Marken') {
  const low = `${title} ${text}`.toLowerCase();
  if (/\b(leserwahl|best cars|auto des jahres|motorrad|abstimmung)\b/i.test(low)) return 'Leserwahl/High-EV';
  if (/\b(gop|musical|varieté|variete|konzert|festival|eventim)\b/i.test(low)) return 'Events (übertragbar)';
  if (/\b(iphone|samsung|playstation|ps5|xbox|nintendo|laptop|rtx|gaming|tv|oled|kaffeevollautomat|thermomix|dyson|e-bike|technik)\b/i.test(low)) return 'Tech & Gaming';
  if (/\b(reise|urlaub|hotel|kreuzfahrt|wellness|flug|sylt|tirol|mallorca|malediven|wohnwagen|camper)\b/i.test(low)) return 'Reisen & Lifestyle';
  return fallback;
}

function extractXmlTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? decodeHtmlEntities(m[1]).trim() : '';
}

function extractAtomLink(block) {
  const alt = block.match(/<link[^>]*rel=[\x22\x27]alternate[\x22\x27][^>]*href=[\x22\x27]([^\x22\x27]+)[\x22\x27][^>]*\/?>/i);
  if (alt) return decodeHtmlEntities(alt[1]);
  const anyHref = block.match(/<link[^>]*href=[\x22\x27]([^\x22\x27]+)[\x22\x27][^>]*\/?>/i);
  if (anyHref) return decodeHtmlEntities(anyHref[1]);
  return extractXmlTag(block, 'link');
}

export function parseFeedXml(xml) {
  const str = String(xml || '');
  const items = [];

  const rssBlocks = str.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  if (rssBlocks.length > 0) {
    for (const block of rssBlocks.slice(0, 30)) {
      const title = stripHtmlToText(extractXmlTag(block, 'title'));
      const link = extractXmlTag(block, 'link') || extractAtomLink(block) || extractXmlTag(block, 'guid');
      const encoded = extractXmlTag(block, 'content:encoded');
      const desc = extractXmlTag(block, 'description');
      const pubDate = extractXmlTag(block, 'pubDate') || extractXmlTag(block, 'dc:date');
      const srcM = block.match(/<source(?:\s+[^>]*url=[\x22\x27]([^\x22\x27]+)[\x22\x27][^>]*)?>([\s\S]*?)<\/source>/i);
      const sourceUrl = srcM && srcM[1] ? decodeHtmlEntities(srcM[1]).trim() : '';
      const sourceName = srcM && srcM[2] ? stripHtmlToText(srcM[2]) : '';
      const rawHtml = encoded || desc || '';
      if (title && link) {
        items.push({ title, link, rawHtml, text: stripHtmlToText(rawHtml), pubDate, sourceUrl, sourceName });
      }
    }
    return items;
  }

  const atomBlocks = str.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
  for (const block of atomBlocks.slice(0, 30)) {
    const title = stripHtmlToText(extractXmlTag(block, 'title'));
    const link = extractAtomLink(block);
    const content = extractXmlTag(block, 'content') || extractXmlTag(block, 'summary');
    const pubDate = extractXmlTag(block, 'updated') || extractXmlTag(block, 'published');
    if (title && link) {
      items.push({ title, link, rawHtml: content, text: stripHtmlToText(content), pubDate });
    }
  }
  return items;
}
