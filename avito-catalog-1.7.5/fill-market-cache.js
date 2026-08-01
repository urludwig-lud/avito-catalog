// Фоновая сверка каталога с Discogs: заполняет market_cache.json.
// Запуск:  node fill-market-cache.js            — проверить все без свежего кэша
//          node fill-market-cache.js --limit 50 — не более 50 лотов за запуск
//          node fill-market-cache.js --relaxed  — ослабленный поиск: ТОЛЬКО записи без releaseId
//          node fill-market-cache.js --cascade  — единый каскад стратегий (barcode→catno→strict→
//          relaxed→artist+2слова→label+year): ТОЛЬКО записи без releaseId, strategy → matchStrategy
// Скрипт инкрементальный: записи моложе 7 дней пропускаются,
// кэш сохраняется после КАЖДОГО лота (прерывание безопасно).
const https = require('https');
const fs = require('fs');
const path = require('path');

// Единый источник логики сопоставления — общий модуль с main.js и enrich-core.js
const {
  extractBarcode, extractCatno, splitArtistAlbum, significantWords,
  isPlausibleMatch, stripNoiseWords, relaxedWords, isPlausibleMatchRelaxed
} = require('./discogs-matcher');

const DATA_DIR = path.join(__dirname, 'avito_export');
const SETTINGS_PATH = fs.existsSync(path.join(__dirname, 'settings.json'))
  ? path.join(__dirname, 'settings.json')
  : path.join(__dirname, '..', 'settings.json');
const CACHE_PATH = path.join(DATA_DIR, 'market_cache.json');
const TTL_MS = 7 * 24 * 3600 * 1000;

const limitIdx = process.argv.indexOf('--limit');
const LIMIT = limitIdx > -1 ? parseInt(process.argv[limitIdx + 1]) || 0 : 0;
const RELAXED = process.argv.includes('--relaxed');
const CASCADE = process.argv.includes('--cascade');

const settings = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf-8'));
const token = settings.discogsToken || '';
if (!token) { console.log('Токен Discogs не найден в settings.json'); process.exit(1); }

const products = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'products.json'), 'utf-8'));
let txtLinks = {};
try { txtLinks = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'txt_links.json'), 'utf-8')); } catch (e) {}
let cache = {};
try { cache = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf-8')); } catch (e) {}

function apiGet(url) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request({
      hostname: u.hostname, path: u.pathname + u.search, method: 'GET',
      headers: { 'Authorization': 'Discogs token=' + token, 'User-Agent': 'AvitoCatalog/1.0' }
    }, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        let j = null;
        try { j = JSON.parse(d); } catch (e) {}
        resolve({ status: res.statusCode, data: j });
      });
    });
    req.on('error', reject);
    req.setTimeout(20000, () => req.destroy(new Error('timeout')));
    req.end();
  });
}

// Курс USD→RUB от ЦБ РФ (Discogs не отдаёт цены в RUB — конвертируем сами)
function getUsdRate() {
  return new Promise((resolve) => {
    https.get('https://www.cbr-xml-daily.ru/daily_json.js', res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try {
          const j = JSON.parse(d);
          const v = j && j.Valute && j.Valute.USD && j.Valute.USD.Value;
          if (v > 0) return resolve(v);
        } catch (e) {}
        resolve(90); // запасной курс, если ЦБ недоступен
      });
    }).on('error', () => resolve(90));
  });
}

// === Ослабленный поиск (--relaxed) ===
// albumThreshold: 0.4 — основной relaxed-проход, 0.5 — фолбэк по артисту + 2 словам
async function findDiscogsReleaseRelaxed(productTitle) {
  const { artist, album } = splitArtistAlbum(productTitle);
  const tries = [];
  // Проход 1: очищенный от шума запрос, порог 40%
  const q1 = stripNoiseWords((artist + ' ' + album).replace(/\b(usa|uk|europe|russia|ussr|germany|france|eu)\b/giu, ' ')).replace(/\s{2,}/g, ' ').trim();
  if (q1) tries.push({ q: q1, thr: 0.4 });
  // Проход 2 (фолбэк): артист + первые 2 значимых слова альбома, порог 50%
  const q2 = (stripNoiseWords(artist) + ' ' + relaxedWords(album).slice(0, 2).join(' ')).replace(/\s{2,}/g, ' ').trim();
  if (q2 && q2 !== q1) tries.push({ q: q2, thr: 0.5 });
  for (let i = 0; i < tries.length; i++) {
    if (i > 0) await new Promise(r => setTimeout(r, 1100));
    const sr = await apiGet('https://api.discogs.com/database/search?q=' + encodeURIComponent(tries[i].q) + '&type=release&per_page=3');
    if (sr.status === 200 && sr.data && sr.data.results) {
      for (const r of sr.data.results.slice(0, 3)) {
        if (isPlausibleMatchRelaxed(productTitle, r.title, tries[i].thr)) return r;
      }
    }
  }
  return null;
}

async function findDiscogsRelease(productTitle, rawBarcode, rawCatno) {
  const attempts = [];
  const bc = extractBarcode(rawBarcode);
  if (bc) attempts.push('barcode=' + encodeURIComponent(bc));
  const cat = extractCatno(rawCatno);
  if (cat) attempts.push('catno=' + encodeURIComponent(cat));
  const { artist, album } = splitArtistAlbum(productTitle);
  let q = (artist + ' ' + album).replace(/\b(japan|usa|uk|europe|russia|ussr|germany|france|eu)\b/giu, ' ').replace(/\s{2,}/g, ' ').trim();
  if (q) attempts.push('q=' + encodeURIComponent(q));

  for (let ai = 0; ai < attempts.length; ai++) {
    const sr = await apiGet('https://api.discogs.com/database/search?' + attempts[ai] + '&type=release&per_page=3');
    if (sr.status === 200 && sr.data && sr.data.results && sr.data.results.length > 0) {
      for (const r of sr.data.results.slice(0, 3)) {
        if (isPlausibleMatch(productTitle, r.title)) return r;
      }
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

// === Каскад стратегий (--cascade) ===
// Единый конвейер «до последнего признака»: каждая следующая стратегия
// запускается, только если предыдущие не дали результата.
let lastApiAt = 0;
async function apiGetThrottled(url) {
  const wait = 1100 - (Date.now() - lastApiAt);
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  lastApiAt = Date.now();
  return apiGet(url);
}

// Разбор сырого текста txt-описания лота: штрихкод, каталожный номер, лейбл, год
function parseTxtInfo(raw) {
  const info = { barcode: null, catno: null, label: null, year: null };
  if (!raw) return info;
  let m = raw.match(/штрихкод[^\n]{0,70}?(\d[\d\s.\-]{8,20}\d)/i) || raw.match(/barcode[^\n]{0,50}?(\d[\d\s.\-]{8,20}\d)/i);
  if (m) info.barcode = extractBarcode(m[1]);
  m = raw.match(/каталожн[а-яё]*\s+номер[а-яё]*[^:\n]{0,30}:\s*([^\n(,.;]{3,25})/i);
  if (m) {
    const cand = extractCatno(m[1].split('/')[0].trim().replace(/[.\s]+$/g, ''));
    if (cand) info.catno = cand;
  }
  m = raw.match(/лейбл[:\s]+([^\n•]{2,60})/i);
  if (m) info.label = m[1].replace(/[.\s]+$/g, '').trim();
  m = raw.match(/год издания[^\d]{0,40}((?:19|20)\d{2})/i);
  if (!m) {
    const line = raw.split(/\r?\n/).find(l => /дата выпуска|дата прессинга|выпущен|℗|©/i.test(l) && /(?:19|20)\d{2}/.test(l));
    if (line) m = line.match(/((?:19|20)\d{2})/);
  }
  if (m) info.year = parseInt(m[1]);
  return info;
}

// Каскад: (1) barcode (2) catno (3) strict 60% (4) relaxed 40%
//         (5) артист + 2 значимых слова 50% (6) лейбл+год+формат, год ±2
async function findDiscogsReleaseCascade(productTitle, rawTxt) {
  const txt = parseTxtInfo(rawTxt);
  const { artist, album } = splitArtistAlbum(productTitle);
  const albumW = significantWords(album);
  const artistW = significantWords(artist);
  const anyAlbumWord = (title) => {
    const hay = String(title || '').toLowerCase();
    const hit = (w) => new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(hay);
    return albumW.length > 0 ? albumW.some(hit) : artistW.some(hit);
  };
  const trySearch = async (param, accept) => {
    const sr = await apiGetThrottled('https://api.discogs.com/database/search?' + param + '&type=release&per_page=3');
    if (sr.status === 200 && sr.data && sr.data.results) {
      for (const r of sr.data.results.slice(0, 3)) if (accept(r)) return r;
    }
    return null;
  };
  // 1. Штрихкод из txt — проверка ≥1 слова альбома
  if (txt.barcode) {
    const r = await trySearch('barcode=' + encodeURIComponent(txt.barcode), x => anyAlbumWord(x.title));
    if (r) return { r, strategy: 'barcode' };
  }
  // 2. Каталожный номер из txt — тот же критерий (пробуем вариант с дефисом/пробелом)
  if (txt.catno) {
    const variants = [txt.catno];
    if (/\s/.test(txt.catno)) variants.push(txt.catno.replace(/\s+/g, '-'));
    else if (/-/.test(txt.catno)) variants.push(txt.catno.replace(/-/g, ' '));
    for (const v of variants) {
      const r = await trySearch('catno=' + encodeURIComponent(v), x => anyAlbumWord(x.title));
      if (r) return { r, strategy: 'catno' };
    }
  }
  // 3. Строгий artist+album (60% слов альбома + слово артиста)
  const qStrict = (artist + ' ' + album).replace(/\b(japan|usa|uk|europe|russia|ussr|germany|france|eu)\b/giu, ' ').replace(/\s{2,}/g, ' ').trim();
  if (qStrict) {
    const r = await trySearch('q=' + encodeURIComponent(qStrict), x => isPlausibleMatch(productTitle, x.title));
    if (r) return { r, strategy: 'strict' };
  }
  // 4. Relaxed: чистка шумовых слов, порог 40%
  const q1 = stripNoiseWords((artist + ' ' + album).replace(/\b(usa|uk|europe|russia|ussr|germany|france|eu)\b/giu, ' ')).replace(/\s{2,}/g, ' ').trim();
  if (q1) {
    const r = await trySearch('q=' + encodeURIComponent(q1), x => isPlausibleMatchRelaxed(productTitle, x.title, 0.4));
    if (r) return { r, strategy: 'relaxed' };
  }
  // 5. Артист + первые 2 значимых слова альбома, порог 50%
  // (без значимых слов альбома стратегия вырождается в «любой релиз артиста» — пропускаем)
  const q2 = (stripNoiseWords(artist) + ' ' + relaxedWords(album).slice(0, 2).join(' ')).replace(/\s{2,}/g, ' ').trim();
  if (q2 && q2 !== q1 && relaxedWords(album).length > 0) {
    const r = await trySearch('q=' + encodeURIComponent(q2), x => isPlausibleMatchRelaxed(productTitle, x.title, 0.5));
    if (r) return { r, strategy: 'artist2' };
  }
  // 6. Лейбл + год + формат из txt: свободный поиск, порог 40% + год ±2
  if (txt.label && txt.year) {
    const label1 = txt.label.split(/[\/,]/)[0].trim();
    const q3 = (stripNoiseWords(artist) + ' ' + relaxedWords(album).slice(0, 3).join(' ') + ' ' + label1).replace(/\s{2,}/g, ' ').trim();
    if (q3) {
      const r = await trySearch('q=' + encodeURIComponent(q3), x => {
        if (!isPlausibleMatchRelaxed(productTitle, x.title, 0.4)) return false;
        if (x.year) return Math.abs(parseInt(x.year) - txt.year) <= 2;
        const lab = (Array.isArray(x.label) ? x.label.join(' ') : (x.label || '')).toLowerCase();
        return lab.includes(label1.toLowerCase());
      });
      if (r) return { r, strategy: 'labelYear' };
    }
  }
  return null;
}

function saveCache() {
  try { fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2), 'utf-8'); } catch (e) {}
}

(async () => {
  const now = Date.now();
  const usdRate = await getUsdRate();
  console.log('Курс ЦБ: 1 USD =', usdRate, 'RUB');
  const stale = (RELAXED || CASCADE)
    ? products.filter(p => !(cache[p.id] && cache[p.id].releaseId))
    : products.filter(p => {
      const c = cache[p.id];
      return !(c && c.updated && (now - new Date(c.updated).getTime()) < TTL_MS);
    });
  console.log('Всего лотов:', products.length, CASCADE ? '| без releaseId (каскад):' : RELAXED ? '| без releaseId (relaxed):' : '| без свежего кэша:', stale.length, LIMIT ? ('| за этот запуск: ' + Math.min(LIMIT, stale.length)) : '');

  let done = 0, updated = 0, notFound = 0, errors = 0;
  for (const p of stale) {
    if (LIMIT && done >= LIMIT) break;
    done++;
    const t = txtLinks[p.id] || {};
    try {
      let found = null, relaxedHit = false, strategy = null;
      if (CASCADE) {
        const hit = await findDiscogsReleaseCascade(p.title, t.raw);
        if (hit) {
          found = hit.r;
          strategy = hit.strategy;
          relaxedHit = ['relaxed', 'artist2', 'labelYear'].includes(strategy);
        }
      } else if (RELAXED) {
        // Строгий поиск для этих уже провалился — сразу ослабленный
        found = await findDiscogsReleaseRelaxed(p.title);
        relaxedHit = !!found;
      } else {
        found = await findDiscogsRelease(p.title, t.barcode, t.catalogNumber);
      }
      if (found) {
        if (RELAXED) await new Promise(r => setTimeout(r, 1100));
        const stats = CASCADE
          ? await apiGetThrottled('https://api.discogs.com/marketplace/stats/' + found.id + '?curr_abbr=USD')
          : await apiGet('https://api.discogs.com/marketplace/stats/' + found.id + '?curr_abbr=USD');
        if (stats.status === 200 && stats.data) {
          const usd = (stats.data.lowest_price && stats.data.lowest_price.value != null) ? stats.data.lowest_price.value : null;
          cache[p.id] = {
            releaseId: found.id,
            title: found.title,
            lowest: usd != null ? Math.round(usd * usdRate) : null,
            currency: 'RUB',
            lowestUSD: usd,
            numForSale: stats.data.num_for_sale || 0,
            updated: new Date().toISOString(),
            ...(strategy ? { matchStrategy: strategy } : {}),
            ...(relaxedHit ? { relaxed: true } : {})
          };
          updated++;
          console.log('[' + done + '/' + stale.length + '] ✔' + (strategy ? ' [' + strategy + ']' : relaxedHit ? ' [relaxed]' : ''), (p.title || '').slice(0, 45), '→', (found.title || '').slice(0, 40), '| от', cache[p.id].lowest, '₽');
        } else {
          errors++;
          console.log('[' + done + '/' + stale.length + '] ✘ stats HTTP', stats.status, '|', (p.title || '').slice(0, 45));
        }
      } else {
        cache[p.id] = { notFound: true, updated: new Date().toISOString() };
        notFound++;
        console.log('[' + done + '/' + stale.length + '] — не найден:', (p.title || '').slice(0, 45));
      }
    } catch (e) {
      errors++;
      console.log('[' + done + '/' + stale.length + '] ✘ ошибка:', e.message);
    }
    saveCache(); // сохраняем после каждого лота
    await new Promise(r => setTimeout(r, 1100)); // лимит Discogs ~60 запросов/мин
  }

  const remaining = stale.length - done;
  console.log('\nГотово за запуск:', done, '| обновлено:', updated, '| не найдено:', notFound, '| ошибок:', errors, '| осталось:', remaining);
})();
