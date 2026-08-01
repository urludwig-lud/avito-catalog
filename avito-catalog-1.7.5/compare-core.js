// === МЯГКОЕ СРАВНЕНИЕ КАТАЛОГОВ (Авито vs локальная папка) ===
// Чистые функции без Electron/fs — тестируемо (test-compare.js).
//
// Принцип: совпадение по ОСНОВНЫМ данным — исполнитель и альбом.
// Формат (CD/Vinyl), год, страна издания, OBI, каталожные номера,
// слова "remaster/limited/japan" и т.п. — НЕ учитываются.

const {
  splitArtistAlbum, relaxedWords, stripNoiseWords
} = require('./discogs-matcher');

// Все "токены" имени (слова от 2 символов, шум вырезан) — для фолбэков,
// когда splitArtistAlbum не смог выделить артиста (короткие имена: U2, 10cc).
function looseTokens(s) {
  return stripNoiseWords(s).split(/\s+/).filter(w => w.length >= 2);
}

// Значимые слова артиста и альбома из произвольного имени
// (splitArtistAlbum предварительно отрезает CD/Rock/скобки (Japan, 1993)/OBI…)
function artistAlbumWords(name) {
  const { artist, album } = splitArtistAlbum(name);
  return {
    artist: artist,
    album: album,
    artistW: relaxedWords(artist),
    albumW: relaxedWords(album)
  };
}

// Dice-коэффициент по словам: 2*|A∩B| / (|A|+|B|)
function dice(a, b) {
  if (a.length === 0 || b.length === 0) return 0;
  const hit = a.filter(w => b.includes(w)).length;
  return (2 * hit) / (a.length + b.length);
}

// Оценка совпадения имени папки и названия объявления: 0..1.
// >= COMPARE_THRESHOLD — считаем одним релизом.
//
// Логика:
// 1) Артист: если обе стороны смогли выделить значимые слова артиста —
//    нужно хотя бы одно общее слово ("pink" / "floyd"). Если выделить не
//    удалось (нет дефиса, короткое имя) — проверяем взаимное вхождение
//    токенов артиста в полный текст другой строки. Разный артист => 0.
// 2) Альбом: Dice по значимым словам альбома. Шум (japan/obi/годы/номера)
//    уже вырезан relaxedWords/stripNoiseWords.
function compareScore(folderName, productTitle) {
  const f = artistAlbumWords(folderName);
  const p = artistAlbumWords(productTitle);

  // --- Артист ---
  let artistOk;
  if (f.artistW.length > 0 && p.artistW.length > 0) {
    artistOk = f.artistW.some(w => p.artistW.includes(w));
  } else {
    const fHay = looseTokens(folderName);
    const pHay = looseTokens(productTitle);
    const fArt = looseTokens(f.artist);
    const pArt = looseTokens(p.artist);
    if (fArt.length > 0 && pArt.length > 0) {
      artistOk = fArt.some(w => pHay.includes(w)) && pArt.some(w => fHay.includes(w));
    } else {
      artistOk = true; // артиста не удалось выделить нигде — не блокируем
    }
  }
  if (!artistOk) return 0;

  // --- Альбом ---
  if (f.albumW.length > 0 && p.albumW.length > 0) {
    return dice(f.albumW, p.albumW);
  }
  // Альбом не выделился у одной из сторон — мягкий Dice по всем словам имени
  return dice(relaxedWords(folderName), relaxedWords(productTitle));
}

// Порог приёма мягкого совпадения
const COMPARE_THRESHOLD = 0.5;

// Сравнение списка имён папок с товарами Авито.
// products: [{ title, ... }]; folderNames: [string].
// Возвращает { found, missing, matchDetails }:
//   found / missing — массивы имён папок (как раньше);
//   matchDetails — [{ folder, product, score, mode: 'exact'|'loose' }] для UI.
function compareCatalogItems(products, folderNames) {
  // Точные ключи — прежнее строгое поведение (быстрый путь)
  const avitoExact = new Set();
  (products || []).forEach(p => {
    avitoExact.add(String(p.title || '').toLowerCase().replace(/[^a-zа-яё0-9]/gi, ''));
  });

  const found = [];
  const missing = [];
  const matchDetails = [];

  (folderNames || []).forEach(folder => {
    const exactKey = String(folder).toLowerCase().replace(/[^a-zа-яё0-9]/gi, '');
    if (avitoExact.has(exactKey)) {
      found.push(folder);
      matchDetails.push({ folder: folder, product: folder, score: 1, mode: 'exact' });
      return;
    }
    // Мягкий матч по исполнителю и альбому
    let best = null;
    let bestScore = 0;
    for (const p of (products || [])) {
      const sc = compareScore(folder, p.title || '');
      if (sc > bestScore) {
        bestScore = sc;
        best = p;
      }
    }
    if (best && bestScore >= COMPARE_THRESHOLD) {
      found.push(folder);
      matchDetails.push({
        folder: folder,
        product: best.title,
        score: Math.round(bestScore * 100) / 100,
        mode: 'loose'
      });
    } else {
      missing.push(folder);
    }
  });

  return { found: found, missing: missing, matchDetails: matchDetails };
}

module.exports = {
  COMPARE_THRESHOLD,
  looseTokens,
  artistAlbumWords,
  compareScore,
  compareCatalogItems
};
