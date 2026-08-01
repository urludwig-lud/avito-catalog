// === СОПОСТАВЛЕНИЕ РЕЛИЗОВ DISCOGS (чистые функции, без сети) ===
// Используется main.js (Electron) и smoke-тестом scripts/smoke-test-matcher.js.

// Из "сырой" строки штрихкода (мусор вида "• 🔢 SID-код матрицы: IFPI L274")
// вытаскиваем реальный EAN/UPC: 10–14 цифр подряд
function extractBarcode(raw) {
  const s = String(raw || '');
  const m = s.replace(/[\s.\-]/g, '').match(/\d{10,14}/);
  return m ? m[0] : null;
}

// Каталожный номер: отбрасываем строки с эмодзи/кириллицей/без цифр
function extractCatno(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length < 3 || s.length > 25) return null;
  if (/[А-Яа-яЁё]/.test(s)) return null;                 // кириллица = не кат. номер
  if (/[^\x20-\x7E]/.test(s)) return null;               // эмодзи/юникод-мусор
  if (!/\d/.test(s)) return null;                        // у кат. номера всегда есть цифры
  if (/^(ℹ️?|•|\*|техничес|о релизе)/i.test(s)) return null;
  return s;
}

// Разбиваем название объявления на артиста и альбом
function splitArtistAlbum(title) {
  let s = String(title || '')
    .replace(/\b(cd|dvd|vinyl|lp|ep|mc|кассета|винил|пластинка|диск|sacd|blu-?ray|mini-?lp|picture\s*disc)\b/giu, ' ')
    .replace(/\b(rock|pop|jazz|metal|punk|blues|soul|funk|disco|electronic|hip-?hop|rap|classical|prog|hard|heavy|alternative|indie|folk|country|reggae|soundtrack|рок|поп|джаз|метал)\w*\b/giu, ' ')
    .replace(/\b(obi|оби|insert|booklet|гильзы|постер)\b/giu, ' ')
    .replace(/\b(новый|новое|новая|sealed|mint|продам|фирменн\w*|лицензи\w*|редкость|коллекционн\w*)\b/giu, ' ')
    .replace(/\(.*?\)/g, ' ')                             // скобки: (Japan, 1993), (Remastered)…
    .replace(/\s{2,}/g, ' ')
    .trim();
  // Типичный формат: "Artist – Album" или "Artist - Album"
  const parts = s.split(/\s+[–—]\s+|\s+-\s+/).map(x => x.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return { artist: parts[0], album: parts.slice(1).join(' ') };
  }
  return { artist: '', album: s };
}

// Значимые слова (≥4 символов, без стоп-слов)
function significantWords(s) {
  const stop = new Set(['the', 'and', 'with', 'from', 'live', 'best', 'greatest', 'hits', 'deluxe', 'edition', 'remaster', 'remastered', 'original', 'album', 'vol', 'volume']);
  return String(s || '').toLowerCase()
    .replace(/[^a-zа-яё0-9\s]/gi, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 4 && !stop.has(w));
}

// Проверка правдоподобия (СТРОГАЯ): найденный релиз должен содержать ≥60% слов
// альбома и хотя бы одно слово артиста (если артист известен)
function isPlausibleMatch(productTitle, foundTitle) {
  const { artist, album } = splitArtistAlbum(productTitle);
  const hay = String(foundTitle || '').toLowerCase();
  const albumWords = significantWords(album);
  const artistWords = significantWords(artist);

  if (albumWords.length > 0) {
    const hit = albumWords.filter(w => hay.includes(w)).length;
    if (hit / albumWords.length < 0.6) return false;
  }
  if (artistWords.length > 0) {
    const aHit = artistWords.filter(w => hay.includes(w)).length;
    if (aHit === 0) return false;
  }
  return albumWords.length > 0 || artistWords.length > 0;
}

// === RELAXED-МАТЧИНГ (каскад) ===

// Шумовые слова изданий: japan/obi/press/… + слова с 3+ цифрами (кат. номера, годы)
const NOISE_WORDS = new Set(['japan', 'obi', 'press', 'pressing', 'first', 'ltd', 'limited', 'edition', 'reissue', 'remaster', 'remastered', 'promo', 'wpcr', 'vicp', 'crc']);
function stripNoiseWords(s) {
  return String(s || '').toLowerCase()
    .replace(/[^a-zа-яё0-9\s]/gi, ' ')
    .split(/\s+/)
    .filter(w => w && !NOISE_WORDS.has(w) && !/\d{3,}/.test(w))
    .join(' ');
}
function relaxedWords(s) {
  return significantWords(stripNoiseWords(s));
}

// Ослабленная проверка: слово артиста обязательно, доля слов альбома >= albumThreshold.
// Пороги каскада: 0.4 (relaxed-запрос), 0.5 (артист + 2 слова). НИЖЕ НЕ ОСЛАБЛЯТЬ.
function isPlausibleMatchRelaxed(productTitle, foundTitle, albumThreshold) {
  const { artist, album } = splitArtistAlbum(productTitle);
  const hay = stripNoiseWords(foundTitle);
  const albumWords = relaxedWords(album);
  const artistWords = relaxedWords(artist);
  if (artistWords.length > 0) {
    const aHit = artistWords.filter(w => hay.includes(w)).length;
    if (aHit === 0) return false; // слово артиста обязательно
  }
  if (albumWords.length > 0) {
    const hit = albumWords.filter(w => hay.includes(w)).length;
    if (hit / albumWords.length < albumThreshold) return false;
  }
  return albumWords.length > 0 || artistWords.length > 0;
}

// Приём результатов текстового запроса: первый, прошедший relaxed-проверку с порогом
function acceptByWords(productTitle, results, albumThreshold) {
  for (const r of (results || [])) {
    if (isPlausibleMatchRelaxed(productTitle, r.title, albumThreshold)) return r;
  }
  return null;
}

// Приём результатов по идентификатору (штрихкод/кат. номер): сначала relaxed-проверка
// (40%), иначе — первый результат, только если в нём есть слово из названия АЛЬБОМА
// (совпадения одного артиста мало — у Offspring штрихкод вёл на Splinter)
function acceptById(productTitle, results) {
  if (!results || results.length === 0) return null;
  const relaxedHit = acceptByWords(productTitle, results, 0.4);
  if (relaxedHit) return relaxedHit;
  const { artist, album } = splitArtistAlbum(productTitle);
  const albumW = relaxedWords(album);
  const artistW = relaxedWords(artist);
  const hay0 = stripNoiseWords(results[0].title);
  const ok = albumW.length > 0 ? albumW.some(w => hay0.includes(w)) : artistW.some(w => hay0.includes(w));
  return ok ? results[0] : null;
}

module.exports = {
  extractBarcode,
  extractCatno,
  splitArtistAlbum,
  significantWords,
  isPlausibleMatch,
  NOISE_WORDS,
  stripNoiseWords,
  relaxedWords,
  isPlausibleMatchRelaxed,
  acceptByWords,
  acceptById
};
