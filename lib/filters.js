// Zentrale Qualitäts-, Ablauf- & Community-Filter (v1.5 — negationssicher)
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
  "moviebreak.de"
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
  "freikarten für den zirkus",
  "nicht übertragbar",
  "personalisierte tickets",
  "personalisiertes ticket",
  "ausweispflicht beim einlass"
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

export function isExpiredDate(endDate, todayIso = new Date().toISOString().slice(0, 10)) {
  if (!endDate) return false;
  const s = String(endDate).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return s < todayIso;
}

function stripNegations(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\b(?:kein|keine|keinen|keinem|ohne|nicht)\s+[a-zäöüß0-9\-\/]{2,28}/gi, ' ');
}

export function checkDealQuality(url, title = '', desc = '', value = 0, endDate = '', { hasCommunitySolution = false, entryEmail = '' } = {}) {
  const lowUrl = String(url || '').toLowerCase();
  const hasValidTarget = lowUrl.startsWith('http://') || lowUrl.startsWith('https://') || (Boolean(entryEmail) && lowUrl.startsWith('mailto:'));
  if (!hasValidTarget) {
    return { ok: false, reason: 'ungueltige_url' };
  }
  if (isExpiredDate(endDate)) {
    return { ok: false, reason: 'abgelaufen' };
  }
  if (BLOCKED_DOMAINS.some(bad => lowUrl.includes(bad))) {
    return { ok: false, reason: 'blocked_domain' };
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
