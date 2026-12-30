// Zentrale Qualitäts- & Anti-Spam-Filter (v1.1)
// Blockiert: Datenbroker, BILD/Club-Login-Zwang, Heftkauf-Pflicht, Bücher, Zirkus & nicht übertragbare Low-Value-Tickets.

export const BLOCKED_DOMAINS = [
  // Datenbroker / Leadgen / Abo-Fallen
  'planet49', 'toluna', 'gewinnspiel-club', 'gewinn-club', 'gratis-gewinnen',
  'lead-factory', 'leadgen', 'sponsorenliste', 'verbraucher-umfrage', 'umfrage-preis',
  'gutschein-gewinner', 'einkaufsgutschein-gratis', 'gewinnspiel-deutschland',
  'preise-sichern', 'my-prizes', 'win-now', 'super-chance', 'club-gewinn',
  // BILD-Familie & Club-Login-Zwang
  'bild.de', 'autobild.de', 'computerbild.de', 'sportbild.de', 'bildderfrau.de',
  'club.autobild', 'vip-club.computerbild', 'bz-berlin.de',
  // Heftkauf-lastige Seiten / lokale Buch-Kleinkram-Feeds
  'celler-presse.de', 'film-rezensionen.de', 'moviebreak.de'
];

export const BLOCKED_KEYWORDS = [
  // Kostenpflichtige Hotlines / Kaufpflicht / Heftkauf / Login-Zwang
  '01379', '0900', 'sms-teilnahme', 'kassenbon', 'kaufbeleg', 'aktienpaket-abo',
  'bestellung erforderlich', 'nur für abonnenten', 'nur für kunden', 'zeitschriften-abo',
  'heftkauf', 'heftcode', 'heft-code', 'im aktuellen heft', 'heft 1&2', 'heft 1/2',
  'printausgabe', 'club-mitgliedschaft', 'vip-club', 'auto bild club', 'computer bild',
  'bild der frau', 'login erforderlich', 'registrierung erforderlich', 'anmeldung erforderlich',
  // Bücher, Zirkus & Low-Resale-Kleinkram
  'buchpaket', 'bücherpaket', 'wimmelbuch', 'taschenbuch', 'kinderbuch', 'sachbuch',
  'hörbuch', 'buch-verlosung', 'buchverlosung', 'buch- & wimmelbuch', 'roman gewinnen',
  'zirkus', 'circus', 'roncalli', 'flic flac', 'dvd-paket', 'blu-ray', 'fanpaket',
  'kinoticket', 'kinokarten', 'freikarten für den zirkus',
  // Nicht übertragbare / personalisierte Tickets
  'nicht übertragbar', 'personalisierte tickets', 'personalisiertes ticket', 'ausweispflicht beim einlass'
];

// Hochwertige Event-Keywords (erlaubt, solange übertragbar — z. B. GOP, Musicals, Konzerte)
export const TRANSFERABLE_EVENT_HINTS = [
  'musical', 'gop', 'varieté', 'variete', 'konzert', 'festival', 'show-gutschein', 'eventim'
];

export function checkDealQuality(url, title = '', desc = '', value = 100) {
  const lowUrl = String(url || '').toLowerCase();
  const lowText = `${title} ${desc}`.toLowerCase();
  if (!lowUrl.startsWith('http://') && !lowUrl.startsWith('https://')) {
    return { ok: false, reason: 'ungueltige_url' };
  }
  if (BLOCKED_DOMAINS.some(bad => lowUrl.includes(bad))) {
    return { ok: false, reason: 'blocked_domain' };
  }
  if (BLOCKED_KEYWORDS.some(kw => lowText.includes(kw))) {
    return { ok: false, reason: 'blocked_keyword' };
  }
  // Extra check for generic "buch" / "bücher" as standalone word
  if (/\b(buch|bücher|buecher|roman|ratgeberbuch)\b/i.test(lowText)) {
    return { ok: false, reason: 'blocked_books' };
  }
  // Minimum value threshold for live deals so low-value junk stays out
  if (Number(value) > 0 && Number(value) < 100) {
    return { ok: false, reason: 'low_value' };
  }
  const isEventTicket = TRANSFERABLE_EVENT_HINTS.some(k => lowText.includes(k));
  return { ok: true, isEventTicket };
}
