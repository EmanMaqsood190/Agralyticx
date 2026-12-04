// server/routes/market.js  (NEW FILE)
// Live mandi rates come from the Punjab Government's AMIS website (amis.pk).
// The browser can't call amis.pk directly (CORS), so this route fetches it
// on the server, parses it, and caches the result for 30 minutes.

const express = require('express');
const fs = require('fs');
const path = require('path');
const router = express.Router();

const AMIS_URL = 'http://www.amis.pk/ViewPrices.aspx';
const CACHE_MS = 30 * 60 * 1000; // 30 minutes

// AMIS city ids (from amis.pk/DistrictCities.aspx)
const CITY_IDS = {
  Lahore: 1, Faisalabad: 2, Gujranwala: 3, Okara: 4, Sargodha: 5,
  Rawalpindi: 6, Multan: 7, 'Rahim Yar Khan': 8, Bhakkar: 9, Kasur: 11,
  Sahiwal: 13, Vehari: 14, Burewala: 15, Layyah: 16, Gujrat: 17,
  Khanewal: 18, Muzaffargarh: 19, Bahawalpur: 20, 'Toba Tek Singh': 21,
  Bahawalnagar: 27, Lodhran: 28, Pakpattan: 26, Jhang: 64,
  Sheikhupura: 78, Sialkot: 57, 'Dera Ghazi Khan': 36, Chakwal: 59,
  Jhelum: 60, Mianwali: 62, Narowal: 58, Hafizabad: 104, Chiniot: 81,
  'Nankana Sahib': 70, 'Mandi Bahauddin': 41, Khushab: 131, Rajanpur: 63,
  Attock: 99, Kamoke: 80, Wazirabad: 105, Daska: 43, Gojra: 44,
  Kamalia: 45, Jaranwala: 25, Chistian: 30, Mailsi: 32,
};

// Spelling variants people may type / select
const ALIASES = {
  dgkhan: 'Dera Ghazi Khan',
  ttsingh: 'Toba Tek Singh',
  nankana: 'Nankana Sahib',
  shaikhupura: 'Sheikhupura',
  rahimyarkhan: 'Rahim Yar Khan',
  hasanabdal: 'Attock',
};

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
const NORMALIZED = {};
Object.keys(CITY_IDS).forEach((name) => { NORMALIZED[norm(name)] = name; });

function resolveCity(input) {
  const key = norm(input);
  if (NORMALIZED[key]) return NORMALIZED[key];
  if (ALIASES[key]) return ALIASES[key];
  return null;
}

// AMIS groups commodities as Grains / Vegetables / Fruits. We map by id.
const GRAIN_IDS = new Set([
  1,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,29,49,50,51,52,53,57,58,
  63,65,66,67,70,72,99,112,113,116,117,118,122,127,138,142,143,144,145,125,
]);
const VEG_IDS = new Set([
  21,22,23,24,25,26,27,28,30,31,32,33,34,35,36,37,38,64,68,73,74,84,85,102,
  103,105,106,107,108,109,114,115,123,126,129,130,134,135,136,137,
]);
const categoryOf = (id) =>
  GRAIN_IDS.has(id) ? 'Grains & Crops' : VEG_IDS.has(id) ? 'Vegetables' : 'Fruits';

const stripTags = (s) =>
  String(s)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const toNum = (t) => {
  const n = Number(String(t).replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
};

// Parses one AMIS city page (all commodities for that city, one day).
function parseCityPage(html) {
  const dateMatch = html.match(/Dated:\s*(\d{2}-\d{2}-\d{4})/i);
  const parts = html.split(/ViewPrices\.aspx\?searchType=0(?:&amp;|&)commodityId=/i);
  const items = [];
  const unavailable = [];
  const seen = new Set();

  for (let i = 1; i < parts.length; i++) {
    const m = parts[i].match(/^(\d+)[^>]*>([\s\S]*?)<\/a>([\s\S]*)$/);
    if (!m) continue;
    const id = Number(m[1]);
    if (seen.has(id)) continue;
    seen.add(id);

    const name = stripTags(m[2]);
    const rest = stripTags(m[3]).replace(/^Graph\s*/i, '');
    const tokens = rest.split(' ').slice(0, 4); // Min Max FQP Quantity
    const min = toNum(tokens[0]);
    const max = toNum(tokens[1]);
    const fqp = toNum(tokens[2]);

    if (min === null && max === null && fqp === null) {
      unavailable.push({ id, name });
      continue;
    }

    const lo = min ?? fqp ?? max;
    const hi = max ?? fqp ?? min;
    const mid = fqp ?? Math.round((lo + hi) / 2);

    // Most items are Rs per 100 kg. Fruit by count has its own unit.
    let unit = '100 kg';
    let factor = 1;
    if (/\(DOZEN\)/i.test(name)) unit = 'dozen';
    else if (/\(100\s*Pcs\)/i.test(name)) unit = '100 pcs';
    else factor = 0.4; // convert to per 40 kg (maund), the unit farmers use

    items.push({
      id,
      name,
      category: categoryOf(id),
      unit: factor === 0.4 ? '40 kg (Maund)' : unit,
      minPrice: Math.round(lo * factor),
      maxPrice: Math.round(hi * factor),
      modalPrice: Math.round(mid * factor),
    });
  }

  return { date: dateMatch ? dateMatch[1] : null, items, unavailable };
}

const cache = new Map(); // cityId -> { at, data }
const inflight = new Map(); // cityId -> Promise (avoid duplicate fetches)

// ---------------------------------------------------------------------------
// "Last known rate" memory.
// Many commodities have no rate on a given day. We remember every rate we have
// seen (with the date AMIS published it) so such items show their most recent
// rate, clearly dated. When AMIS publishes a new rate, it replaces the old one.
// ---------------------------------------------------------------------------
const STORE_FILE =
  process.env.MARKET_STORE_FILE || path.join(__dirname, '..', 'data', 'lastRates.json');
const LOOKBACK_DAYS = 7; // how many past days to ask AMIS for, once per city per day
const MAX_AGE_DAYS = 30; // older remembered rates are not shown
const UA = 'Mozilla/5.0 (Agralyticx market service)';

let store = null;
function loadStore() {
  if (store) return store;
  try {
    store = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
  } catch {
    store = {};
  }
  if (!store.rates) store.rates = {};
  if (!store.lookback) store.lookback = {};
  return store;
}
function saveStore() {
  try {
    fs.mkdirSync(path.dirname(STORE_FILE), { recursive: true });
    const tmp = STORE_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(store));
    fs.renameSync(tmp, STORE_FILE);
  } catch (err) {
    console.warn('Could not save last-rates memory:', err.message);
  }
}

// AMIS dates look like 10-10-2026 (DD-MM-YYYY)
const DATE_RE = /^(\d{2})-(\d{2})-(\d{4})$/;
const toUtc = (d) => {
  const m = DATE_RE.exec(d || '');
  return m ? Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : null;
};
const formatDate = (ms) => {
  const d = new Date(ms);
  return `${String(d.getUTCDate()).padStart(2, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${d.getUTCFullYear()}`;
};
// ASP.NET calendar posts "days since 2000-01-01" as the event argument
const calendarArg = (ms) => String(Math.round((ms - Date.UTC(2000, 0, 1)) / 86400000));

function hiddenField(html, name) {
  const tag = html.match(new RegExp(`<input[^>]*name=["']${name}["'][^>]*>`, 'i'));
  if (!tag) return '';
  const v = tag[0].match(/value=["']([^"']*)["']/i);
  return v
    ? v[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'")
    : '';
}

function cookieFrom(res) {
  try {
    if (typeof res.headers.getSetCookie === 'function') {
      return res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    }
  } catch { /* ignore */ }
  return '';
}

// Ask AMIS for the same city page on earlier dates (the page's own calendar).
// A past page is accepted ONLY if AMIS reports exactly the date we asked for,
// so a wrongly-dated rate can never be stored.
async function lookBack(pageUrl, html, cookie, todayDate) {
  const fields = {
    __VIEWSTATE: hiddenField(html, '__VIEWSTATE'),
    __VIEWSTATEGENERATOR: hiddenField(html, '__VIEWSTATEGENERATOR'),
    __EVENTVALIDATION: hiddenField(html, '__EVENTVALIDATION'),
  };
  const todayMs = toUtc(todayDate);
  if (!fields.__VIEWSTATE || todayMs === null) return [];

  const days = Array.from({ length: LOOKBACK_DAYS }, (_, i) => todayMs - (i + 1) * 86400000);
  return Promise.all(
    days.map(async (ms) => {
      try {
        const body = new URLSearchParams({
          ...fields,
          __EVENTTARGET: 'ctl00$cphPage$Calendar1',
          __EVENTARGUMENT: calendarArg(ms),
        });
        const res = await fetch(pageUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': UA,
            ...(cookie ? { Cookie: cookie } : {}),
          },
          body,
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) return null;
        const parsed = parseCityPage(await res.text());
        return parsed.date === formatDate(ms) ? parsed : null;
      } catch {
        return null;
      }
    })
  ); // newest day first
}

async function fetchCity(cityName) {
  const id = CITY_IDS[cityName];
  const pageUrl = `${AMIS_URL}?searchType=1&commodityId=${id}`;
  const res = await fetch(pageUrl, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`AMIS responded with ${res.status}`);
  const html = await res.text();
  const parsed = parseCityPage(html);
  if (parsed.items.length === 0 && parsed.unavailable.length === 0) {
    throw new Error('Could not read AMIS page (layout may have changed)');
  }

  const st = loadStore();
  const remembered = (st.rates[id] = st.rates[id] || {});
  const todayMs = toUtc(parsed.date);
  let changed = false;

  // 1) Remember every rate published today (newer always replaces older)
  if (todayMs !== null) {
    for (const it of parsed.items) {
      const old = remembered[it.id];
      if (!old || todayMs >= (toUtc(old.date) || 0)) {
        remembered[it.id] = { ...it, date: parsed.date };
        changed = true;
      }
    }
  }

  // 2) Items with no remembered rate: ask AMIS for earlier days (once per city per day)
  const fresh = (e) => e && todayMs !== null && todayMs - (toUtc(e.date) || 0) <= MAX_AGE_DAYS * 86400000;
  const missing = parsed.unavailable.filter((u) => !fresh(remembered[u.id]));
  if (missing.length > 0 && parsed.date && st.lookback[id] !== parsed.date) {
    st.lookback[id] = parsed.date;
    changed = true;
    const pages = await lookBack(pageUrl, html, cookieFrom(res), parsed.date);
    for (const page of pages) {
      if (!page) continue;
      for (const it of page.items) {
        if (missing.some((m) => m.id === it.id) && !fresh(remembered[it.id])) {
          remembered[it.id] = { ...it, date: page.date };
        }
      }
    }
  }
  if (changed) saveStore();

  // 3) Build the answer: today's rates first, then last-known rates (dated)
  const items = parsed.items.map((it) => ({ ...it, rateDate: parsed.date, isOld: false }));
  const noRecentRate = [];
  for (const u of parsed.unavailable) {
    const old = remembered[u.id];
    if (fresh(old)) {
      items.push({
        id: u.id,
        name: old.name,
        category: old.category,
        unit: old.unit,
        minPrice: old.minPrice,
        maxPrice: old.maxPrice,
        modalPrice: old.modalPrice,
        rateDate: old.date,
        isOld: true,
      });
    } else {
      noRecentRate.push(u);
    }
  }

  return {
    city: cityName,
    supported: true,
    source: 'Punjab Agriculture Marketing Information Service (amis.pk)',
    ratesDate: parsed.date,
    fetchedAt: new Date().toISOString(),
    items,
    unavailable: noRecentRate,
  };
}

async function loadCity(cityName) {
  const id = CITY_IDS[cityName];
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < CACHE_MS) return { ...hit.data, stale: false };

  if (!inflight.has(id)) {
    inflight.set(
      id,
      fetchCity(cityName).finally(() => inflight.delete(id))
    );
  }
  try {
    const data = await inflight.get(id);
    cache.set(id, { at: Date.now(), data });
    return { ...data, stale: false };
  } catch (err) {
    if (hit) return { ...hit.data, stale: true }; // serve last good copy
    throw err;
  }
}

// GET /api/market/cities
router.get('/cities', (req, res) => {
  res.json({ cities: Object.keys(CITY_IDS).sort() });
});

// GET /api/market/rates?city=Lahore
router.get('/rates', async (req, res) => {
  const requested = req.query.city || 'Lahore';
  const cityName = resolveCity(requested);

  if (!cityName) {
    return res.json({
      city: requested,
      supported: false,
      message:
        'Live mandi rates are currently available for Punjab markets only. Please choose a Punjab city.',
      items: [],
      unavailable: [],
    });
  }

  try {
    res.json(await loadCity(cityName));
  } catch (err) {
    console.error('Market rates error:', err.message);
    res.status(502).json({ error: 'Could not load live market rates right now.' });
  }
});


// Approximate city-centre coordinates, used by /nearest (current location).
const CITY_COORDS = {
  Lahore: [31.5497, 74.3436], Faisalabad: [31.4504, 73.1350], Gujranwala: [32.1877, 74.1945],
  Okara: [30.8138, 73.4534], Sargodha: [32.0836, 72.6711], Rawalpindi: [33.5651, 73.0169],
  Multan: [30.1575, 71.5249], 'Rahim Yar Khan': [28.4212, 70.2989], Bhakkar: [31.6258, 71.0654],
  Kasur: [31.1187, 74.4467], Sahiwal: [30.6682, 73.1114], Vehari: [30.0453, 72.3489],
  Burewala: [30.1628, 72.6490], Layyah: [30.9693, 70.9428], Gujrat: [32.5731, 74.0789],
  Khanewal: [30.3017, 71.9321], Muzaffargarh: [30.0703, 71.1933], Bahawalpur: [29.3956, 71.6836],
  'Toba Tek Singh': [30.9709, 72.4826], Bahawalnagar: [29.9987, 73.2536], Lodhran: [29.5393, 71.6324],
  Pakpattan: [30.3436, 73.3894], Jhang: [31.2681, 72.3181], Sheikhupura: [31.7167, 73.9850],
  Sialkot: [32.4945, 74.5229], 'Dera Ghazi Khan': [30.0489, 70.6403], Chakwal: [32.9328, 72.8630],
  Jhelum: [32.9425, 73.7257], Mianwali: [32.5839, 71.5370], Narowal: [32.1010, 74.8730],
  Hafizabad: [32.0709, 73.6880], Chiniot: [31.7167, 72.9833], 'Nankana Sahib': [31.4503, 73.7066],
  'Mandi Bahauddin': [32.5861, 73.4917], Khushab: [32.2954, 72.3489], Rajanpur: [29.1044, 70.3302],
  Attock: [33.7660, 72.3609], Kamoke: [31.9753, 74.2234], Wazirabad: [32.4432, 74.1200],
  Daska: [32.3243, 74.3503], Gojra: [31.1489, 72.6828], Kamalia: [30.7260, 72.6444],
  Jaranwala: [31.3337, 73.4170], Chistian: [29.7954, 72.8577], Mailsi: [29.8008, 72.1748],
};
const MAX_NEAREST_KM = 150; // farther than this = no Punjab market near the user

function distanceKm(lat1, lon1, lat2, lon2) {
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

// GET /api/market/nearest?lat=31.5&lon=74.3
router.get('/nearest', (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return res.status(400).json({ error: 'lat and lon are required numbers.' });
  }
  let best = null;
  for (const [name, [clat, clon]] of Object.entries(CITY_COORDS)) {
    const d = distanceKm(lat, lon, clat, clon);
    if (!best || d < best.distanceKm) best = { city: name, distanceKm: Math.round(d) };
  }
  if (!best || best.distanceKm > MAX_NEAREST_KM) {
    return res.json({
      city: null,
      message: 'No Punjab mandi market found near your location.',
    });
  }
  res.json(best);
});

module.exports = router;
module.exports.parseCityPage = parseCityPage; // exported for testing