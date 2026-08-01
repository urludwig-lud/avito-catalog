// Поиск дубликатов лотов. Работает и в Electron (window.DupDetector), и в Node (module.exports) —
// scripts/test-duplicates.js прогоняет именно этот код.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DupDetector = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  function normalizeTitle(s) {
    return (s || '').toLowerCase()
      .replace(/[^a-zа-яё0-9]/gi, '')
      .replace(/ё/g, 'е');
  }

  function levenshtein(a, b) {
    var m = a.length, n = b.length;
    var dp = [];
    for (var i = 0; i <= m; i++) { dp[i] = [i]; }
    for (var j = 0; j <= n; j++) { dp[0][j] = j; }
    for (var i = 1; i <= m; i++) {
      for (var j = 1; j <= n; j++) {
        dp[i][j] = a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
    return dp[m][n];
  }

  function fuzzyMatch(a, b) {
    var na = normalizeTitle(a);
    var nb = normalizeTitle(b);
    if (na === nb) return 1.0;
    var maxLen = Math.max(na.length, nb.length);
    if (maxLen === 0) return 1.0;
    return 1 - levenshtein(na, nb) / maxLen;
  }

  // Каталожный номер: отбрасываем мусор вида «ℹ️ О релизе», «ℹ️ ТЕХНИЧЕСКИЕ ДАННЫЕ»
  // (заголовки секций описания, а не номера). Логика согласована с discogs-matcher.js.
  function extractCatno(raw) {
    var s = String(raw || '').trim();
    if (!s || s.length < 3 || s.length > 25) return null;
    if (/[А-Яа-яЁё]/.test(s)) return null;               // кириллица = не кат. номер
    if (/[^\x20-\x7E]/.test(s)) return null;             // эмодзи/юникод-мусор
    if (!/\d/.test(s)) return null;                      // у кат. номера всегда есть цифры
    if (/^(ℹ️?|•|\*|техничес|о релизе)/i.test(s)) return null;
    return s;
  }
  function normCatno(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  // Разбиение названия лота на артиста и альбом: убираем форматный префикс (CD/Vinyl/LP…),
  // жанровое слово, хвосты в скобках, шумовые слова (japan/obi/press…), годы.
  // NB: \b в JS не работает для кириллицы — поэтому разбор токенами, а не \b-регэкспами.
  var FORMAT_WORDS = { cd: 1, dvd: 1, vinyl: 1, lp: 1, ep: 1, mc: 1, sacd: 1, 'винил': 1, 'пластинка': 1, 'кассета': 1, 'диск': 1 };
  var GENRE_WORDS = { rock: 1, pop: 1, jazz: 1, metal: 1, punk: 1, blues: 1, soul: 1, funk: 1, disco: 1, electronic: 1, rap: 1, classical: 1, classic: 1, prog: 1, hard: 1, heavy: 1, alternative: 1, indie: 1, folk: 1, country: 1, reggae: 1, soundtrack: 1, vocal: 1, 'рок': 1, 'поп': 1, 'джаз': 1, 'метал': 1, 'hip-hop': 1 };
  var TITLE_NOISE = { obi: 1, 'оби': 1, japan: 1, japanese: 1, press: 1, pressing: 1, reissue: 1, remaster: 1, remastered: 1, promo: 1, insert: 1, booklet: 1, sealed: 1, mint: 1 };

  function splitArtistAlbum(title) {
    var cleaned = String(title || '')
      .replace(/[«»„“”"]/g, ' ')
      .replace(/\(.*?\)|\[.*?\]/g, ' ');                  // скобки: (Japan, 1993), (Remastered)…
    var tokens = cleaned.toLowerCase().replace(/ё/g, 'е')
      .split(/\s+/)
      .map(function (t) { return t.replace(/^[^a-zа-я0-9–—-]+|[^a-zа-я0-9–—-]+$/gi, ''); })
      .filter(function (t) {
        if (!t) return false;
        if (t === '–' || t === '—' || t === '-') return true; // разделитель артист/альбом
        if (FORMAT_WORDS[t] || GENRE_WORDS[t] || TITLE_NOISE[t]) return false;
        if (t === 'с' || t === 'в' || t === 'у') return false; // предлоги («с оби» и т.п.)
        if (/^(19|20)\d{2}$/.test(t)) return false;            // годы
        if (/^\d+(руб|р)$/.test(t)) return false;              // цена
        return true;
      });
    var s = tokens.join(' ').replace(/\s{2,}/g, ' ').trim();
    var parts = s.split(/\s+[–—-]\s+|\s+[–—-]\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (parts.length >= 2) {
      return { artist: parts[0], album: parts.slice(1).join(' ') };
    }
    return { artist: '', album: s };
  }

  function words(s) {
    return String(s || '').toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/&/g, ' and ')                            // «&» = «and» (Miles Davis & Coltrane)
      .replace(/[^a-zа-я0-9\s]/gi, ' ')
      .split(/\s+/)
      .filter(Boolean);
  }
  function jaccard(a, b) {
    var sa = {}, sb = {};
    a.forEach(function (w) { sa[w] = 1; });
    b.forEach(function (w) { sb[w] = 1; });
    var inter = 0, union = 0, k;
    for (k in sa) { union++; if (sb[k]) inter++; }
    for (k in sb) { if (!sa[k]) union++; }
    return union === 0 ? 1 : inter / union;
  }

  // Разбор альбома на «ядро» и «номер издания» (римские/арабские цифры-суффиксы:
  // «Part I» vs «Part II», «Arabesque I» vs «II» — РАЗНЫЕ релизы, не дубликаты).
  var ROMAN = /^(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/;
  function coreAndEdition(album) {
    var core = [], ed = [];
    words(album).forEach(function (w) {
      if (ROMAN.test(w) || /^\d+$/.test(w)) ed.push(w);
      else core.push(w);
    });
    return { core: core.join(' '), edition: ed.sort().join(' ') };
  }

  // Нормализация для сравнения: слова без «and»/«&» (симметрично с обеих сторон:
  // «Miles Davis & John Coltrane» = «Miles Davis And John Coltrane»)
  function normFull(s) {
    return words(s).filter(function (w) { return w !== 'and'; }).join(' ');
  }

  function artistMatch(a, b) {
    var na = normFull(a), nb = normFull(b);
    if (!na || !nb) return false;
    if (na === nb) return true;
    if (na.length >= 4 && nb.length >= 4 && (na.indexOf(nb) !== -1 || nb.indexOf(na) !== -1)) return true;
    return fuzzyMatch(normFull(a), normFull(b)) >= 0.9;
  }

  // Слова-маркеры переизданий: различие только в них — это тот же релиз;
  // различие в других словах («complete», «real», «best»…) — другой альбом.
  var EDITION_NOISE = { japan: 1, japanese: 1, obi: 1, press: 1, pressing: 1, reissue: 1, remaster: 1, remastered: 1, promo: 1, ltd: 1, limited: 1, edition: 1, bonus: 1, track: 1, tracks: 1, disc: 1, cd: 1, vinyl: 1, lp: 1, ep: 1, single: 1 };

  function albumMatch(a, b) {
    var na = normFull(a), nb = normFull(b);
    if (!na || !nb) return { match: false, sim: 0 };
    if (na === nb) return { match: true, sim: 1 };
    var ca = coreAndEdition(a), cb = coreAndEdition(b);
    // одинаковое ядро, но разные номера частей/выпусков → разные альбомы
    if (ca.core === cb.core && ca.edition && cb.edition && ca.edition !== cb.edition) {
      return { match: false, sim: 0 };
    }
    // один альбом — подмножество слов другого: лишние слова должны быть
    // только шумом изданий, иначе это разные релизы («Birth Of The Cool»
    // vs «Complete Birth Of The Cool»)
    var wa = words(a), wb = words(b);
    var setA = {}, setB = {};
    wa.forEach(function (w) { setA[w] = 1; });
    wb.forEach(function (w) { setB[w] = 1; });
    var extra = [], w;
    for (w in setA) { if (!setB[w]) extra.push(w); }
    for (w in setB) { if (!setA[w]) extra.push(w); }
    var subset = extra.length > 0 && (extra.every(function (w) { return setA[w]; }) || extra.every(function (w) { return setB[w]; }));
    if (subset && !extra.every(function (w) { return EDITION_NOISE[w]; })) {
      return { match: false, sim: 0 };
    }
    var sim = fuzzyMatch(normFull(a), normFull(b));
    if (sim >= 0.85) return { match: true, sim: sim };
    var j = jaccard(wa, wb);
    if (j >= 0.8) return { match: true, sim: j };
    return { match: false, sim: Math.max(sim, j) };
  }

  // Возвращает { dup: bool, reason: string }.
  function areDuplicates(a, b, txtLinks) {
    txtLinks = txtLinks || {};
    var tA = txtLinks[a.id];
    var tB = txtLinks[b.id];

    // 1. Совпал валидный нормализованный каталожный номер
    var cA = tA && extractCatno(tA.catalogNumber);
    var cB = tB && extractCatno(tB.catalogNumber);
    if (cA && cB && normCatno(cA) === normCatno(cB)) {
      return { dup: true, reason: 'один кат. № ' + cA };
    }

    // 2. Полные нормализованные названия равны
    var nA = normalizeTitle(a.title), nB = normalizeTitle(b.title);
    if (nA && nA === nB) {
      return { dup: true, reason: 'одинаковые названия' };
    }

    // 3. Совпал артист И совпал альбом. Разный артист — НИКОГДА не дубликат.
    var pA = splitArtistAlbum(a.title), pB = splitArtistAlbum(b.title);
    if (pA.artist && pB.artist) {
      if (!artistMatch(pA.artist, pB.artist)) return { dup: false };
      var am = albumMatch(pA.album, pB.album);
      if (am.match) {
        return { dup: true, reason: 'похожие названия: ' + Math.round(am.sim * 100) + '%' };
      }
    }
    return { dup: false };
  }

  // Группы: массив массивов { p: product, reason: string|null } (у первого элемента reason = null).
  function findDuplicates(products, txtLinks) {
    var groups = [];
    var used = {};
    for (var i = 0; i < products.length; i++) {
      if (used[products[i].id]) continue;
      var group = [{ p: products[i], reason: null }];
      for (var j = i + 1; j < products.length; j++) {
        if (used[products[j].id]) continue;
        var r = areDuplicates(products[i], products[j], txtLinks);
        if (r.dup) {
          group.push({ p: products[j], reason: r.reason });
          used[products[j].id] = true;
        }
      }
      if (group.length > 1) {
        groups.push(group);
        used[products[i].id] = true;
      }
    }
    return groups;
  }

  return {
    normalizeTitle: normalizeTitle,
    levenshtein: levenshtein,
    fuzzyMatch: fuzzyMatch,
    extractCatno: extractCatno,
    splitArtistAlbum: splitArtistAlbum,
    areDuplicates: areDuplicates,
    findDuplicates: findDuplicates
  };
});
