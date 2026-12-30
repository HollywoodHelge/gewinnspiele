// Server-side Reader & Soft-Paywall / PDF / E-Mail / Lösungswort Extractor (v1.4)
import {
  decodeHtmlEntities,
  stripHtmlToText,
  extractUrlsFromHtmlOrText,
  extractEmails,
  extractSolution,
  extractEmailSubject,
  extractEndDate,
  extractEuroValue
} from '../lib/parser.js';

function isAllowedTargetUrl(raw) {
  try {
    const u = new URL(String(raw || '').trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const h = u.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) || /^169\.254\./.test(h) || h === '::1'
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function extractJsonLdText(html) {
  const blocks = html.match(/<script[^>]*type=[\x22\x27]application\/ld\+json[\x22\x27][^>]*>([\s\S]*?)<\/script>/gi) || [];
  const pieces = [];
  for (const b of blocks) {
    const inner = b.replace(/^<script[^>]*>/i, '').replace(/<\/script>$/i, '').trim();
    try {
      const parsed = JSON.parse(inner);
      const walk = (node) => {
        if (!node) return;
        if (Array.isArray(node)) { node.forEach(walk); return; }
        if (typeof node === 'object') {
          for (const k of ['headline', 'name', 'description', 'articleBody', 'text']) {
            if (typeof node[k] === 'string' && node[k].length > 15) pieces.push(node[k]);
          }
          for (const v of Object.values(node)) {
            if (typeof v === 'object') walk(v);
          }
        }
      };
      walk(parsed);
    } catch {}
  }
  return pieces.join('\n\n');
}

async function fetchWithReaderStrategies(url) {
  const strategies = [
    {
      label: 'Reader / Google Referer',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
        'Referer': 'https://www.google.de/',
        'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'de-DE,de;q=0.9'
      }
    },
    {
      label: 'Desktop Browser (Direct)',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Referer': 'https://www.google.de/',
        'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'de-DE,de;q=0.9'
      }
    }
  ];

  let lastErr = 'Abruf fehlgeschlagen';
  for (const s of strategies) {
    try {
      const res = await fetch(url, {
        headers: s.headers,
        redirect: 'follow',
        signal: AbortSignal.timeout(7000)
      });
      if (res.ok) {
        const html = await res.text();
        if (html && html.length > 200) {
          return { ok: true, strategy: s.label, finalUrl: res.url || url, html };
        }
      }
      lastErr = `HTTP ${res.status}`;
    } catch (e) {
      lastErr = e?.name === 'TimeoutError' ? 'Timeout' : 'Netzwerkfehler';
    }
  }
  return { ok: false, error: lastErr };
}

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  let targetUrl = '';
  if (req.method === 'GET') {
    targetUrl = String(req.query?.url || '').trim();
  } else {
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { body = {}; }
    }
    targetUrl = String(body?.url || '').trim();
  }

  if (!isAllowedTargetUrl(targetUrl)) {
    return res.status(400).json({ error: 'Bitte eine gültige öffentliche URL (https://...) angeben.' });
  }

  const fallbackLinks = {
    archive: `https://archive.ph/newest/${targetUrl}`,
    removePaywall: `https://www.removepaywall.com/search?url=${encodeURIComponent(targetUrl)}`,
    redditSearch: `https://www.reddit.com/search/?q=${encodeURIComponent(targetUrl)}`
  };

  const fetched = await fetchWithReaderStrategies(targetUrl);
  if (!fetched.ok) {
    return res.status(200).json({
      ok: false,
      error: `Direktabruf geblockt (${fetched.error}) — nutze die 1-Klick-Reader-Fallbacks (Archive / RemovePaywall) oder den Foren-Text-Parser.`,
      fallbackLinks
    });
  }

  const html = fetched.html;
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripHtmlToText(titleMatch[1]).slice(0, 140) : targetUrl;
  const jsonLdText = extractJsonLdText(html);
  const bodyText = stripHtmlToText(html);
  const fullText = `${title}\n${jsonLdText}\n${bodyText}`;

  const rawUrls = extractUrlsFromHtmlOrText(html);
  const relPdfRe = /href=[\x22\x27]([^\x22\x27]+\.pdf(?:\?[^\x22\x27]*)?)[\x22\x27]/gi;
  let pm;
  while ((pm = relPdfRe.exec(html)) !== null) {
    try { rawUrls.push(new URL(decodeHtmlEntities(pm[1]), fetched.finalUrl).href); } catch {}
  }

  const pdfLinks = [...new Set(rawUrls.filter(u => /\.pdf(\?|$)/i.test(u)))].slice(0, 8);
  const emails = extractEmails(html + '\n' + jsonLdText);
  const solution = extractSolution(fullText);
  const emailSubject = extractEmailSubject(fullText);
  const endDate = extractEndDate(fullText);
  const value = extractEuroValue(fullText, 250);

  const likelyHardPaywall = /(abo abschließen|jetzt abonnieren|plus-artikel|nur für abonnenten|weiterlesen mit)/i.test(bodyText)
    && jsonLdText.length < 300;

  return res.status(200).json({
    ok: true,
    strategy: fetched.strategy,
    finalUrl: fetched.finalUrl,
    title,
    pdfLinks,
    emails: emails.slice(0, 6),
    solution: solution.word,
    solutionConfidence: solution.confidence,
    emailSubject,
    endDate,
    value,
    likelyHardPaywall,
    textPreview: (jsonLdText.length > 250 ? jsonLdText : bodyText).slice(0, 1600),
    fallbackLinks
  });
}
