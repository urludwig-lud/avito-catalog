// enrich-core.js — ядро обогащения лота через Discogs (БЕЗ Electron).
// Используется и из main.js (IPC discogs-enrich-one), и из scripts/test-enrich-one.js.
// Содержит единственный источник истины для каскадного поиска:
//   discogsApiRequest / findDiscogsRelease / findDiscogsReleaseCascade / enrichOne.
// Все запросы к Discogs API идут через троттлинг: не чаще одного в MIN_PAUSE_MS мс.

const https = require('https');

const MIN_PAUSE_MS = 1100; // лимит Discogs ~60 запросов/мин

// Чистые функции матчинга (без сети) — общий модуль с main.js
const {
  extractBarcode, extractCatno, splitArtistAlbum, significantWords,
  isPlausibleMatch, stripNoiseWords, relaxedWords, isPlausibleMatchRelaxed,
  acceptByWords, acceptById
} = require('./discogs-matcher');

// --- Троттлинг: гарантирует >= MIN_PAUSE_MS между запросами к API ---
let lastRequestAt = 0;
async function throttleApi() {
  const wait = Math.max(0, MIN_PAUSE_MS - (Date.now() - lastRequestAt));
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  lastRequestAt = Date.now();
}

function discogsApiRequestRaw(method, url, token, body) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const opts = {
      hostname: urlObj.hostname,
      path: urlObj.pathname + urlObj.search,
      method: method,
      headers: {
        'Authorization': 'Discogs token=' + token,
        'Content-Type': 'application/json',
        'User-Agent': 'AvitoCatalog/1.0'
      }
    };
    const req = https.request(opts, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, data: data });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

// GET с троттлингом (>=1100 мс) и одним ретраем при 429
async function apiGet(url, token) {
  await throttleApi();
  let res = await discogsApiRequestRaw('GET', url, token);
  if (res.status === 429) {
    await new Promise(r => setTimeout(r, 5000));
    await throttleApi();
    res = await discogsApiRequestRaw('GET', url, token);
  }
  return res;
}

// Нетроттлированный вариант для совместимости с существующими хендлерами main.js
function discogsApiRequest(method, url, token, body) {
  return discogsApiRequestRaw(method, url, token, body);
}

// СТРОГИЙ поиск релиза на Discogs с валидацией: barcode → catno → q,
// топ-3 результата, принимаем первый правдоподобный; мусорные попытки пропускаем
async function findDiscogsRelease(productTitle, rawBarcode, rawCatno, token) {
  const attempts = [];
  const bc = extractBarcode(rawBarcode);
  if (bc) attempts.push('barcode=' + encodeURIComponent(bc));
  const cat = extractCatno(rawCatno);
  if (cat) attempts.push('catno=' + encodeURIComponent(cat));

  const { artist, album } = splitArtistAlbum(productTitle);
  let q = (artist + ' ' + album).replace(/\b(japan|usa|uk|europe|russia|ussr|germany|france|eu)\b/giu, ' ').replace(/\s{2,}/g, ' ').trim();
  if (q) attempts.push('q=' + encodeURIComponent(q));

  for (let ai = 0; ai < attempts.length; ai++) {
    const sr = await discogsApiRequestRaw('GET', 'https://api.discogs.com/database/search?' + attempts[ai] + '&type=release&per_page=3', token);
    if (sr.status === 200 && sr.data && sr.data.results && sr.data.results.length > 0) {
      for (const r of sr.data.results.slice(0, 3)) {
        if (isPlausibleMatch(productTitle, r.title)) return r;
      }
      // Штрихкод точен, но в данных бывают ошибки/переиздания: принимаем первый
      // результат, только если в нём есть слово из названия АЛЬБОМА
      if (ai === 0 && bc) {
        const albumW = significantWords(album);
        const artistW = significantWords(artist);
        const hay0 = String(sr.data.results[0].title || '').toLowerCase();
        const ok = albumW.length > 0 ? albumW.some(w => hay0.includes(w)) : artistW.some(w => hay0.includes(w));
        if (ok) return sr.data.results[0];
      }
    }
    if (ai < attempts.length - 1) await new Promise(r => setTimeout(r, 600));
  }
  return null;
}

// === КАСКАДНЫЙ ПОИСК: strict → relaxed → barcode → catno → fuzzy2 ===
// Возвращает { release, strategy } или null.
// strategy: 'strict' | 'relaxed' | 'barcode' | 'catno' | 'fuzzy2'
async function findDiscogsReleaseCascade(productTitle, rawBarcode, rawCatno, token) {
  // 1. Строгий поиск (прежнее поведение)
  const strictHit = await findDiscogsRelease(productTitle, rawBarcode, rawCatno, token);
  if (strictHit) return { release: strictHit, strategy: 'strict' };

  const { artist, album } = splitArtistAlbum(productTitle);
  let searchesDone = 0;
  const pause = () => new Promise(r => setTimeout(r, 700)); // между этапами каскада
  // Поиск с одной повторной попыткой при 429 (rate limit Discogs)
  const search = async (query) => {
    if (!query) return null;
    if (searchesDone > 0) await pause();
    searchesDone++;
    let sr = await discogsApiRequestRaw('GET', 'https://api.discogs.com/database/search?' + query + '&type=release&per_page=3', token);
    if (sr.status === 429) {
      await new Promise(r => setTimeout(r, 5000));
      sr = await discogsApiRequestRaw('GET', 'https://api.discogs.com/database/search?' + query + '&type=release&per_page=3', token);
    }
    return (sr.status === 200 && sr.data && sr.data.results) ? sr.data.results.slice(0, 3) : [];
  };

  // 2. Relaxed-запрос: без japan/obi/press/…/promo и слов с 3+ цифрами, порог 40%
  const q1 = stripNoiseWords((artist + ' ' + album).replace(/\b(usa|uk|europe|russia|ussr|germany|france|eu)\b/giu, ' ')).replace(/\s{2,}/g, ' ').trim();
  let results = await search(q1 ? 'q=' + encodeURIComponent(q1) : null);
  let hit = results && acceptByWords(productTitle, results, 0.4);
  if (hit) return { release: hit, strategy: 'relaxed' };

  // 3. Штрихкод из txt-данных лота (txt_links.json → t.barcode / raw текст)
  const bc = extractBarcode(rawBarcode);
  results = await search(bc ? 'barcode=' + encodeURIComponent(bc) : null);
  hit = results && acceptById(productTitle, results);
  if (hit) return { release: hit, strategy: 'barcode' };

  // 4. Каталожный номер
  const cat = extractCatno(rawCatno);
  results = await search(cat ? 'catno=' + encodeURIComponent(cat) : null);
  hit = results && acceptById(productTitle, results);
  if (hit) return { release: hit, strategy: 'catno' };

  // 5. «Артист + первые 2 значимых слова альбома», порог 50%
  const q2 = (stripNoiseWords(artist) + ' ' + relaxedWords(album).slice(0, 2).join(' ')).replace(/\s{2,}/g, ' ').trim();
  results = await search(q2 && q2 !== q1 ? 'q=' + encodeURIComponent(q2) : null);
  hit = results && acceptByWords(productTitle, results, 0.5);
  if (hit) return { release: hit, strategy: 'fuzzy2' };

  return null;
}

// === ОБОГАЩЕНИЕ ОДНОГО ЛОТА (ядро IPC discogs-enrich-one) ===
// Вход: { id, title, txtLink, token }
//   id      — id лота из products.json (для справки; txtLink уже извлечён вызывающей стороной)
//   title   — название лота
//   txtLink — запись из avito_export/txt_links.json по этому id (может быть null/undefined)
//   token   — Discogs token из settings.json
// Выход: { found: false, error? } или
//   { found: true, fields: { year, country, label, format, genre, styles,
//       catalogNumber, barcode, releaseId, releaseUrl, matchStrategy, relaxed } }
// Паузы: >= MIN_PAUSE_MS (1100 мс) между любыми запросами к API внутри вызова.
async function enrichOne({ id, title, txtLink, token }) {
  if (!token) return { found: false, error: 'Токен Discogs не задан' };
  if (!title) return { found: false, error: 'Не передано название лота' };

  const t = txtLink || {};
  // Штрихкод: распарсенное поле txt_links.json, иначе — сырой текст лота
  const rawBc = t.barcode || (t.raw && extractBarcode(t.raw) ? t.raw : '');
  const rawCatno = t.catalogNumber || '';

  // Каскадный поиск релиза (каждый запрос внутри — через троттлинг >=1100 мс)
  const casc = await findDiscogsReleaseCascadeThrottled(title, rawBc, rawCatno, token);
  if (!casc) return { found: false };

  // Детали релиза: GET /releases/{id}
  const rel = await apiGet('https://api.discogs.com/releases/' + casc.release.id, token);
  if (rel.status !== 200 || !rel.data || !rel.data.id) return { found: false };
  const d = rel.data;

  const label0 = Array.isArray(d.labels) && d.labels.length ? d.labels[0] : {};
  const format0 = Array.isArray(d.formats) && d.formats.length ? d.formats[0] : {};
  const barcodeEntry = Array.isArray(d.identifiers)
    ? d.identifiers.find(i => String(i.type || '').toLowerCase() === 'barcode')
    : null;

  return {
    found: true,
    fields: {
      year: d.year || (d.released ? Number(String(d.released).slice(0, 4)) || '' : ''),
      country: d.country || '',
      label: label0.name || '',
      format: format0.name || '',
      genre: Array.isArray(d.genres) && d.genres.length ? d.genres[0] : '',
      styles: Array.isArray(d.styles) ? d.styles : [],
      catalogNumber: (label0.catno && label0.catno !== 'none') ? label0.catno : '',
      barcode: barcodeEntry ? String(barcodeEntry.value || '').replace(/\s+/g, '') : '',
      releaseId: d.id,
      releaseUrl: 'https://www.discogs.com/release/' + d.id,
      matchStrategy: casc.strategy,
      relaxed: casc.strategy === 'relaxed' || casc.strategy === 'fuzzy2'
    }
  };
}

// Каскад, в котором каждый сетевой запрос идёт через троттлинг (>=1100 мс).
// Отличается от findDiscogsReleaseCascade только тем, что поисковые вызовы — через apiGet.
async function findDiscogsReleaseCascadeThrottled(productTitle, rawBarcode, rawCatno, token) {
  // 1. Строгий поиск
  const attempts = [];
  const bc0 = extractBarcode(rawBarcode);
  if (bc0) attempts.push('barcode=' + encodeURIComponent(bc0));
  const cat0 = extractCatno(rawCatno);
  if (cat0) attempts.push('catno=' + encodeURIComponent(cat0));
  const { artist, album } = splitArtistAlbum(productTitle);
  let q0 = (artist + ' ' + album).replace(/\b(japan|usa|uk|europe|russia|ussr|germany|france|eu)\b/giu, ' ').replace(/\s{2,}/g, ' ').trim();
  if (q0) attempts.push('q=' + encodeURIComponent(q0));

  for (let ai = 0; ai < attempts.length; ai++) {
    const sr = await apiGet('https://api.discogs.com/database/search?' + attempts[ai] + '&type=release&per_page=3', token);
    if (sr.status === 200 && sr.data && sr.data.results && sr.data.results.length > 0) {
      for (const r of sr.data.results.slice(0, 3)) {
        if (isPlausibleMatch(productTitle, r.title)) return { release: r, strategy: 'strict' };
      }
      if (ai === 0 && bc0) {
        const albumW = significantWords(album);
        const artistW = significantWords(artist);
        const hay0 = String(sr.data.results[0].title || '').toLowerCase();
        const ok = albumW.length > 0 ? albumW.some(w => hay0.includes(w)) : artistW.some(w => hay0.includes(w));
        if (ok) return { release: sr.data.results[0], strategy: 'strict' };
      }
    }
  }

  // 2..5. Ослабленные стратегии
  const search = async (query) => {
    if (!query) return null;
    const sr = await apiGet('https://api.discogs.com/database/search?' + query + '&type=release&per_page=3', token);
    return (sr.status === 200 && sr.data && sr.data.results) ? sr.data.results.slice(0, 3) : [];
  };

  const q1 = stripNoiseWords((artist + ' ' + album).replace(/\b(usa|uk|europe|russia|ussr|germany|france|eu)\b/giu, ' ')).replace(/\s{2,}/g, ' ').trim();
  let results = await search(q1 ? 'q=' + encodeURIComponent(q1) : null);
  let hit = results && acceptByWords(productTitle, results, 0.4);
  if (hit) return { release: hit, strategy: 'relaxed' };

  const bc = extractBarcode(rawBarcode);
  results = await search(bc ? 'barcode=' + encodeURIComponent(bc) : null);
  hit = results && acceptById(productTitle, results);
  if (hit) return { release: hit, strategy: 'barcode' };

  const cat = extractCatno(rawCatno);
  results = await search(cat ? 'catno=' + encodeURIComponent(cat) : null);
  hit = results && acceptById(productTitle, results);
  if (hit) return { release: hit, strategy: 'catno' };

  const q2 = (stripNoiseWords(artist) + ' ' + relaxedWords(album).slice(0, 2).join(' ')).replace(/\s{2,}/g, ' ').trim();
  results = await search(q2 && q2 !== q1 ? 'q=' + encodeURIComponent(q2) : null);
  hit = results && acceptByWords(productTitle, results, 0.5);
  if (hit) return { release: hit, strategy: 'fuzzy2' };

  return null;
}

module.exports = {
  MIN_PAUSE_MS,
  discogsApiRequest,
  findDiscogsRelease,
  findDiscogsReleaseCascade,
  enrichOne
};
