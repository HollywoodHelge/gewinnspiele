// Zentrale Qualitäts-, Ablauf-, Zukunftsstart- & Deduplizierungs-Filter (v2.2)
export const MIN_VALUE_EUR = 50;

export const BLOCKED_DOMAINS = [
  "planet49",
  "toluna",
  "gewinnspiel-club",
  "gewinn-club",
  "gratis-gewinnen",
  "lead-factory",
  "leadgen",
  "sponsorenliste",
  "verbraucher-umfrage",
  "umfrage-preis",
  "gutschein-gewinner",
  "einkaufsgutschein-gratis",
  "gewinnspiel-deutschland",
  "preise-sichern",
  "my-prizes",
  "win-now",
  "super-chance",
  "club-gewinn",
  "bild.de",
  "autobild.de",
  "computerbild.de",
  "sportbild.de",
  "bildderfrau.de",
  "club.autobild",
  "vip-club.computerbild",
  "bz-berlin.de",
  "stadtwerke-",
  "sw-pritzwalk.de",
  "enwag.de",
  "celler-presse.de",
  "film-rezensionen.de",
  "moviebreak.de",
  "kino.de",
  "filmstarts.de",
  "cinema.de"
];

export const BLOCKED_KEYWORDS = [
  "01379",
  "0900",
  "sms-teilnahme",
  "kassenbon",
  "kaufbeleg",
  "aktienpaket-abo",
  "bestellung erforderlich",
  "nur für abonnenten",
  "nur für kunden",
  "zeitschriften-abo",
  "kundennummer",
  "kunden-nr",
  "vertragsnummer",
  "mitgliedsnummer",
  "mitglieder-nr",
  "heftcode",
  "heft-code",
  "produktcode",
  "aktionscode auf der packung",
  "club-mitgliedschaft",
  "vip-club",
  "auto bild club",
  "computer bild",
  "bild der frau",
  "login erforderlich",
  "registrierung erforderlich",
  "anmeldung erforderlich",
  "(mit reg.)",
  "(mit reg)",
  "(reg.)",
  "(reg)",
  "mit registrierung",
  "mit anmeldung",
  "nur für mitglieder",
  "account erforderlich",
  "kundenkonto erforderlich",
  "mit kundenkonto",
  "[tel]",
  "(tel)",
  "telefongewinnspiel",
  "telefon-gewinnspiel",
  "postkarten-gewinnspiel",
  "nur per telefon",
  "per anruf teilnehmen",
  "stadtwerke",
  "kundenmagazin",
  "kundenzeitschrift",
  "regionaler gutschein",
  "lokaler gutschein",
  "buchpaket",
  "bücherpaket",
  "wimmelbuch",
  "taschenbuch",
  "kinderbuch",
  "sachbuch",
  "hörbuch",
  "buch-verlosung",
  "buchverlosung",
  "buch- & wimmelbuch",
  "roman gewinnen",
  "zirkus",
  "circus",
  "roncalli",
  "flic flac",
  "dvd-paket",
  "blu-ray",
  "fanpaket",
  "kinoticket",
  "kinokarten",
  "kinofreikarten",
  "kinopremiere",
  "filmpremiere",
  "premiere mit cast",
  "freikarten für den zirkus",
  "nicht übertragbar",
  "personalisierte tickets",
  "personalisiertes ticket",
  "ausweispflicht beim einlass",
  "dürfen nicht im forum",
  "im forum eingetragen werden",
  "forenregeln",
  "willkommen im forum"
];

export const PRINT_ONLY_KEYWORDS = [
  "heftkauf",
  "im aktuellen heft",
  "heft 1&2",
  "heft 1/2",
  "printausgabe"
];

export const TRANSFERABLE_EVENT_HINTS = [
  'musical', 'gop', 'varieté', 'variete', 'konzert', 'festival', 'show-gutschein', 'eventim'
];

const TRACKING_PARAMS = new Set([
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
  'fbclid', 'gclid', 'dclid', 'msclkid', 'yclid', 'mc_cid', 'mc_eid', 'ref', 'ref_src', 'oc', 'si', 's'
]);

export function isExpiredDate(endDate, todayIso = new Date().toISOString().slice(0, 10)) {
  if (!endDate) return false;
  const s = String(endDate).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return s < todayIso;
}

export function extractFutureStartDate(text, todayIso = new Date().toISOString().slice(0, 10)) {
  const s = String(text || '');
  const m = s.match(/\b(?:start|startet|ab)\s*[:=\-]?\s*(?:am\s+)?(\d{1,2})\.(\d{1,2})\.(202[6-9]|2[6-9])\b/i);
  if (!m) return '';
  const y = m[3].length === 2 ? `20${m[3]}` : m[3];
  const iso = `${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
  return iso > todayIso ? iso : '';
}

export function isBlockedPublisher(title = '', sourceName = '', sourceUrl = '') {
  const srcUrlLow = String(sourceUrl || '').toLowerCase();
  if (srcUrlLow && BLOCKED_DOMAINS.some(bad => srcUrlLow.includes(bad))) return true;
  const srcLow = String(sourceName || '').trim().toLowerCase();
  if (srcLow && /^(?:bild|bild\.de|auto bild|computer bild|sport bild|bild der frau|b\.z\.|bz berlin)$/i.test(srcLow)) return true;
  const tLow = String(title || '').trim().toLowerCase();
  if (/(?:\s[-–—|]\s*(?:bild|bild\.de|auto bild|computer bild|sport bild|bild der frau|b\.z\.))$/.test(tLow)) return true;
  return false;
}

function stripNegations(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\b(?:kein|keine|keinen|keinem|ohne|nicht)\s+[a-zäöüß0-9\-\/]{2,28}/gi, ' ');
}

export function canonicalizeUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (s.toLowerCase().startsWith('mailto:')) return s.toLowerCase().split('?')[0];
  try {
    const u = new URL(s);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    const path = u.pathname.replace(/\/+$/, '').toLowerCase();
    const kept = [];
    for (const [k, v] of u.searchParams.entries()) {
      const kl = k.toLowerCase();
      if (TRACKING_PARAMS.has(kl) || kl.startsWith('utm_')) continue;
      kept.push([kl, v]);
    }
    kept.sort((a, b) => a[0].localeCompare(b[0]));
    const qs = kept.length ? '?' + kept.map(([k, v]) => `${k}=${v}`).join('&') : '';
    return `https://${host}${path}${qs}`;
  } catch {
    return s.replace(/\/+$/, '').toLowerCase();
  }
}

export function titleFingerprint(title) {
  const norm = String(title || '')
    .toLowerCase()
    .replace(/\s[-–—|]\s[^-–—|]{2,35}$/, '')
    .replace(/\b(?:ess|start|bis|einsendeschluss|teilnahmeschluss)\s*[:=\-]?\s*[\d.]+.*$/i, '')
    .replace(/\b\d{1,2}\.\d{1,2}\.(?:20\d{2}|\d{2})?\b/g, '')
    .replace(/[^a-z0-9äöüß]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return norm.length >= 14 ? norm.slice(0, 72) : '';
}

export function getDedupeKeys(item) {
  const keys = [];
  const u1 = canonicalizeUrl(item?.url || '');
  const u2 = canonicalizeUrl(item?.entryUrl || '');
  const u3 = canonicalizeUrl(item?.sourceThreadUrl || '');
  if (u1 && !u1.startsWith('mailto:') && u1 !== 'https://gewinn-portal.de') keys.push('u:' + u1);
  if (u2 && u2 !== u1 && !u2.startsWith('mailto:') && u2 !== 'https://gewinn-portal.de') keys.push('u:' + u2);
  if (u3 && u3 !== u1 && u3 !== u2) keys.push('t:' + u3);
  if (item?.entryEmail) {
    keys.push('m:' + String(item.entryEmail).trim().toLowerCase() + '|' + String(item.emailSubject || item.title || '').trim().toLowerCase().slice(0, 40));
  }
  const tf = titleFingerprint(item?.title || '');
  if (tf) keys.push('f:' + tf);
  return keys;
}

export function checkDealQuality(url, title = '', desc = '', value = 0, endDate = '', { hasCommunitySolution = false, entryEmail = '', sourceName = '', sourceUrl = '' } = {}) {
  const lowUrl = String(url || '').toLowerCase();
  const hasValidTarget = lowUrl.startsWith('http://') || lowUrl.startsWith('https://') || (Boolean(entryEmail) && lowUrl.startsWith('mailto:'));
  if (!hasValidTarget) {
    return { ok: false, reason: 'ungueltige_url' };
  }
  if (isExpiredDate(endDate)) {
    return { ok: false, reason: 'abgelaufen' };
  }
  if (extractFutureStartDate(`${title} ${desc}`)) {
    return { ok: false, reason: 'start_in_zukunft' };
  }
  if (BLOCKED_DOMAINS.some(bad => lowUrl.includes(bad))) {
    return { ok: false, reason: 'blocked_domain' };
  }
  if (isBlockedPublisher(title, sourceName, sourceUrl)) {
    return { ok: false, reason: 'blocked_publisher' };
  }
  const cleanedText = stripNegations(`${title} ${desc}`);
  if (BLOCKED_KEYWORDS.some(kw => cleanedText.includes(kw))) {
    return { ok: false, reason: 'blocked_keyword' };
  }
  if (!hasCommunitySolution && PRINT_ONLY_KEYWORDS.some(kw => cleanedText.includes(kw))) {
    return { ok: false, reason: 'print_only' };
  }
  if (/\b(buch|bücher|buecher|roman|ratgeberbuch)\b/i.test(cleanedText)) {
    return { ok: false, reason: 'blocked_books' };
  }
  if (Number(value) > 0 && Number(value) < MIN_VALUE_EUR) {
    return { ok: false, reason: 'low_value' };
  }
  const isEventTicket = TRANSFERABLE_EVENT_HINTS.some(k => cleanedText.includes(k));
  return { ok: true, isEventTicket };
}
