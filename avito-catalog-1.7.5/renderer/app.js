let allProducts = [];
let filteredProducts = [];
let txtLinks = {};
let notes = {};
let settings = {};
let collection = { items: [], name: 'Моя подборка' };
let selectedForCompare = [];
let selectedItems = [];
let viewMode = 'grid';
let currentSort = '';
let currentProduct = null;
let galleryFiles = [];
let galleryIndex = 0;
let priceDrops = {};
let marketCache = {};

document.addEventListener('DOMContentLoaded', async function() {
  // Актуальная версия приложения в шапке
  if (window.api.getAppVersion) {
    window.api.getAppVersion().then(function(v) {
      if (!v) return;
      var verEl = document.getElementById('appVersion');
      if (verEl) verEl.textContent = 'v ' + v + ' — Avito Catalog';
      document.title = '© MIMO & Ludwig & Kimi v ' + v + ' — Avito Catalog';
    }).catch(function() {});
  }

  allProducts = await window.api.getProducts();

  // Scan for TXT files in product folders
  var scanResult = await window.api.scanTxtFiles();
  txtLinks = scanResult.links || {};
  if (scanResult.found > 0) {
    console.log('Auto-scanned TXT files: ' + scanResult.found);
  }

  // Merge with saved txt_links
  var savedLinks = await window.api.getTxtLinks();
  for (var k in savedLinks) {
    if (!txtLinks[k] || txtLinks[k].source === 'auto-scan') {
      txtLinks[k] = savedLinks[k];
    }
  }

  notes = await window.api.getNotes();
  collection = await window.api.getCollection();
  settings = await window.api.getSettings();
  priceDrops = await window.api.getPriceDrops();
  marketCache = await window.api.getMarketCache();
  filteredProducts = allProducts.slice();
  populateFilters();
  renderCatalog();
  updateCollCount();
  updateSelectedCount();
  updateCompareUI();
  loadSettingsUI();
  setupEvents();
  setupDiscogsEnrichment();

  // Команды из меню приложения (Файл → Бэкап / Восстановить)
  if (window.api.onMenu) {
    window.api.onMenu(function(action) {
      if (action === 'backup') document.getElementById('btnBackup').click();
      if (action === 'restore') document.getElementById('btnRestore').click();
    });
  }

  // Автоматическая проверка цен при запуске (если включена в настройках)
  if (settings.autoCheckPrices) {
    setTimeout(function() { runPriceCheck(true); }, 1500);
  }
});

function sanitize(s) { return (s||'').replace(/[\\/:*?"<>|]/g,'_').replace(/\s+/g,'_').substring(0,60); }
function parsePrice(s) { return parseInt((s||'').replace(/[^\d]/g,'')) || 0; }
function folderName(p) { return p.id + '_' + sanitize(p.title); }
function esc(s) { return (s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function hasTxt(id) { return txtLinks && txtLinks[id] && !txtLinks[id].error; }
function inColl(id) { return collection.items.indexOf(id) >= 0; }
function isSelected(id) { return selectedItems.indexOf(id) >= 0; }

function extractArtistAlbum(title) {
  var t = (title || '').trim();
  // Remove common prefixes: CD, Vinyl, LP, 2CD, Box Set, etc
  t = t.replace(/^(CD|Vinyl|LP|2CD|2LP|3CD|Box\s*Set|CDV|DVD|Blu[\-\s]*ray|Inyl)\s*[-_]?\s*/i, '');
  // Remove genre tags at start (case insensitive)
  t = t.replace(/^(jazz|rock|pop|blues|metal|classical|electronic|funk|soul|reggae|country|punk|hip[\-\s]*hop|alternative|indie|progressive|hard\s*rock|heavy\s*metal|power\s*metal|glam|disco|stage\s*&\s*screen|ost|soundtrack|progressive\s*rock|blues\s*rock|jazz\s*rock|hard|heavy)\s*[-_]?\s*/gi, '');
  // Split by – or - or — (artist – album)
  var parts = t.split(/\s*[–—]\s*/);
  if (parts.length < 2) parts = t.split(/\s+-\s+/);
  if (parts.length >= 2) {
    var artist = parts[0].trim();
    var album = parts[1].trim();
    // Remove trailing junk from album: (Japan), [OBI], 1995, etc
    album = album.replace(/\s*[\(\[][^\)\]]*[\)\]]/g, '');
    album = album.replace(/\s+\d{4}$/, '');
    album = album.replace(/\s+с\s+OBI$/i, '');
    album = album.replace(/\s+OBI$/i, '');
    return (artist + ' ' + album).trim();
  }
  // Fallback: just clean up the title
  t = t.replace(/\s*[\(\[][^\)\]]*[\)\]]/g, '');
  t = t.replace(/\s+\d{4}$/, '');
  t = t.replace(/\s+OBI$/i, '');
  t = t.replace(/\s+Япония.*$/i, '');
  t = t.replace(/\s+Japan.*$/i, '');
  t = t.replace(/\s+UK.*$/i, '');
  return t.trim();
}

function updateSelectedCount() {
  var el = document.getElementById('selectedCount');
  if (el) el.textContent = selectedItems.length;
  var btn = document.getElementById('btnExportSelected');
  if (btn) btn.disabled = selectedItems.length === 0;
  var el2 = document.getElementById('selectedCountPdf');
  if (el2) el2.textContent = selectedItems.length;
  var btn2 = document.getElementById('btnExportSelectedPdf');
  if (btn2) btn2.disabled = selectedItems.length === 0;
  var btn3 = document.getElementById('btnExportSelectedCsv');
  if (btn3) btn3.disabled = selectedItems.length === 0;
  var btn4 = document.getElementById('btnExportSelectedXlsx');
  if (btn4) btn4.disabled = selectedItems.length === 0;
}

function updateCollCount() {
  var el = document.getElementById('collCount');
  if (el) el.textContent = collection.items.length;
}

function updateCompareUI() {
  var el = document.getElementById('compareCount');
  if (el) el.textContent = selectedForCompare.length;
  var btn = document.getElementById('btnCompare');
  if (btn) btn.disabled = selectedForCompare.length < 2;
}

function populateFilters() {
  var fields = { filterCity:{}, filterYear:{}, filterGenre:{}, filterCountry:{}, filterLabel:{}, filterCondition:{}, filterFormat:{} };

  function extractGenre(t) {
    t = (t||'').toLowerCase();
    if (/\bhard\s*rock\b/.test(t)) return 'Hard Rock';
    if (/\bheavy\s*metal\b/.test(t)) return 'Heavy Metal';
    if (/\bpower\s*metal\b/.test(t)) return 'Power Metal';
    if (/\bprogressive\b/.test(t)) return 'Progressive Rock';
    if (/\bjazz\b/.test(t)) return 'Jazz';
    if (/\bclassical\b/.test(t)) return 'Classical';
    if (/\bblues\b/.test(t)) return 'Blues';
    if (/\bfolk\b/.test(t)) return 'Folk';
    if (/\bcountry\b/.test(t)) return 'Country';
    if (/\belectronic\b/.test(t)) return 'Electronic';
    if (/\bdisco\b/.test(t)) return 'Disco';
    if (/\breggae\b/.test(t)) return 'Reggae';
    if (/\bpop\b/.test(t)) return 'Pop';
    if (/\brock\b/.test(t)) return 'Rock';
    if (/\bmetal\b/.test(t)) return 'Metal';
    if (/\bpunk\b/.test(t)) return 'Punk';
    if (/\bfunk\b/.test(t)) return 'Funk';
    if (/\bsoul\b/.test(t)) return 'Soul';
    if (/\bstage\b/.test(t) || /\bscreen\b/.test(t)) return 'Soundtrack';
    return '';
  }

  function extractFormat(t) {
    t = (t||'').toLowerCase();
    if (/^cd[\s+]/.test(t) || /\bcd\b/.test(t)) return 'CD';
    if (/^vinyl/i.test(t) || /\blp\b/.test(t)) return 'Vinyl/LP';
    if (/\b2\s*cd\b/.test(t) || /\bbox\s*set\b/.test(t)) return 'Box Set';
    return '';
  }

  allProducts.forEach(function(p) {
    if (p.location) fields.filterCity[p.location] = 1;
    var txt = txtLinks[p.id];
    if (txt && !txt.error) {
      if (txt.genre) fields.filterGenre[txt.genre] = 1;
      if (txt.country) fields.filterCountry[txt.country] = 1;
      if (txt.label) fields.filterLabel[txt.label] = 1;
      if (txt.cdConditionGrade) fields.filterCondition[txt.cdConditionGrade] = 1;
      if (txt.format) fields.filterFormat[txt.format] = 1;
      if (txt.yearNum) { var d = Math.floor(txt.yearNum/10)*10; fields.filterYear[d+'s'] = 1; }
    } else {
      var g = extractGenre(p.title); if (g) fields.filterGenre[g] = 1;
      var f = extractFormat(p.title); if (f) fields.filterFormat[f] = 1;
      var ym = (p.title||'').match(/\((\d{4})\)/);
      if (ym) { var d2 = Math.floor(parseInt(ym[1])/10)*10; fields.filterYear[d2+'s'] = 1; }
    }
  });

  Object.keys(fields).forEach(function(id) {
    var sel = document.getElementById(id);
    if (!sel) return;
    var cur = sel.value;
    sel.innerHTML = '<option value="">Все</option>';
    Object.keys(fields[id]).sort().forEach(function(v) {
      var o = document.createElement('option'); o.value = v; o.textContent = v; sel.appendChild(o);
    });
    sel.value = cur;
  });
}

// ===== MARKET HELPERS =====
// Отношение цены Авито к рынку Discogs (null — нет валидной сверки)
function getMarketRatio(p) {
  var mc = marketCache[p.id];
  if (!mc || mc.notFound || mc.lowest == null || mc.currency !== 'RUB' || !(mc.lowest > 0)) return null;
  var avitoNum = parsePriceNumber(p.price);
  if (!(avitoNum > 0)) return null;
  return avitoNum / mc.lowest;
}
// Есть ли запись сверки с Discogs (релиз найден, даже если цены нет)
function hasMarketCheck(p) {
  var mc = marketCache[p.id];
  return !!(mc && !mc.notFound);
}

// ===== RENDER CATALOG =====
function renderCatalog(targetEl, products) {
  var el = targetEl || document.getElementById('catalog');
  var list = products || filteredProducts;
  if (el === document.getElementById('catalog')) {
    document.getElementById('count').textContent = list.length;
    // Счётчик «ниже рынка» по текущей выборке
    var belowCount = 0;
    list.forEach(function(p) { var r = getMarketRatio(p); if (r != null && r <= 0.9) belowCount++; });
    var bmEl = document.getElementById('belowMarketCount');
    if (bmEl) bmEl.textContent = 'ниже рынка: ' + belowCount;
  }
  if (!list.length) { el.innerHTML = '<div class="empty-state"><h3>Ничего не найдено</h3></div>'; return; }
  el.innerHTML = '';
  // Уникальный префикс id превью, чтобы каталог и подборка не конфликтовали
  var thumbPrefix = (el.id === 'collectionCatalog') ? 'cthumb-' : 'thumb-';

  for (var i = 0; i < list.length; i++) {
    var p = list[i];
    var fn = folderName(p);
    var card = document.createElement('div');
    card.className = 'card' + (isSelected(p.id) ? ' card-checked' : '');
    card.setAttribute('data-id', p.id);

    var pc = (p.photos && p.photos.length) ? p.photos.length : 0;
    var txt = txtLinks[p.id];
    var genre = (txt && txt.genre) ? txt.genre : '';
    var catalog = (txt && txt.catalogNumber) ? txt.catalogNumber : '';
    var tracklist = (txt && txt.tracklist) ? txt.tracklist : '';
    var drop = priceDrops[p.id];

    var tracklistHtml = '';
    if (tracklist) {
      var short = tracklist.substring(0, 120) + (tracklist.length > 120 ? '...' : '');
      tracklistHtml = '<div class="card-tracklist" title="' + esc(tracklist) + '"><span class="tracklist-icon">&#127925;</span> ' + esc(short) + '</div>';
    }

    // Бейдж сравнения с рынком Discogs
    var marketBadgeHtml = '';
    var mc = marketCache[p.id];
    if (mc && !mc.notFound && mc.lowest != null && mc.currency === 'RUB') {
      var avitoNum = parsePriceNumber(p.price);
      if (avitoNum > 0 && mc.lowest > 0) {
        var ratio = avitoNum / mc.lowest;
        var mcTitle = 'Рынок Discogs: от ' + mc.lowest.toLocaleString('ru-RU') + ' ₽, предложений: ' + mc.numForSale;
        var mcLink = '';
        var mcLinkCls = '';
        if (mc.releaseId) {
          mcLink = ' onclick="event.stopPropagation();event.preventDefault();window.api.openExternal(\'https://www.discogs.com/release/' + mc.releaseId + '\')"';
          mcLinkCls = ' linked';
          mcTitle += ' — клик: открыть релиз на Discogs';
        }
        if (ratio <= 0.9) {
          marketBadgeHtml = '<span class="card-market-badge below' + mcLinkCls + (drop ? ' with-drop' : '') + '" title="' + mcTitle + ' — здесь дешевле"' + mcLink + '>ниже рынка &minus;' + Math.round((1 - ratio) * 100) + '%</span>';
        } else if (ratio >= 1.1) {
          marketBadgeHtml = '<span class="card-market-badge above' + mcLinkCls + (drop ? ' with-drop' : '') + '" title="' + mcTitle + ' — здесь дороже"' + mcLink + '>выше рынка +' + Math.round((ratio - 1) * 100) + '%</span>';
        }
      }
    }

    // Подсветка выгодных лотов при сортировке «Сначала выгодные»
    var ratioDeal = getMarketRatio(p);
    if (currentSort === 'deal-asc' && ratioDeal != null && ratioDeal <= 0.9) card.classList.add('card-deal');

    card.innerHTML =
      '<div class="card-image" id="' + thumbPrefix + p.id + '">' +
        (hasTxt(p.id) ? '<span class="card-txt-badge">TXT</span>' : '') +
        (inColl(p.id) ? '<span class="card-coll-badge">&#10003;</span>' : '') +
        (drop ? '<span class="card-drop-badge" title="Было ' + drop.oldPrice.toLocaleString('ru-RU') + ' ₽">&#8600; ' + drop.newPrice.toLocaleString('ru-RU') + ' ₽</span>' : '') +
        marketBadgeHtml +
        '<input type="checkbox" class="card-checkbox" data-pid="' + p.id + '"' + (isSelected(p.id) ? ' checked' : '') + '>' +
        '<span class="no-photo">...</span>' +
        (pc > 1 ? '<span class="card-photo-count">' + pc + ' фото</span>' : '') +
      '</div>' +
      '<div class="card-body">' +
        '<div class="card-title">' + esc(p.title) + '</div>' +
        '<div class="card-price">' + esc(p.price) + '</div>' +
        (genre ? '<div class="card-genre">' + esc(genre) + '</div>' : '') +
        (catalog ? '<div class="card-catalog">' + esc(catalog) + '</div>' : '') +
        tracklistHtml +
        '<div class="card-meta"><span>' + esc(p.location) + '</span><span>' + esc(p.quantity) + '</span></div>' +
      '</div>';

    el.appendChild(card);
    loadThumb(p.id, fn, thumbPrefix + p.id);
  }
}

async function loadThumb(productId, fn, thumbId) {
  var files = await window.api.getFolderImages(fn);
  if (!files || !files.length) return;
  var imgPath = await window.api.getImage(fn, files[0]);
  if (!imgPath) return;
  var el = document.getElementById(thumbId || ('thumb-' + productId));
  if (!el) return;
  var badge = el.querySelector('.card-txt-badge');
  var coll = el.querySelector('.card-coll-badge');
  var dropB = el.querySelector('.card-drop-badge');
  var mkt = el.querySelector('.card-market-badge');
  var cb = el.querySelector('.card-checkbox');
  var pc = el.querySelector('.card-photo-count');
  el.innerHTML = '<img src="file:///' + String(imgPath).replace(/\\/g, '/') + '" alt="" loading="lazy">';
  if (badge) el.appendChild(badge);
  if (coll) el.appendChild(coll);
  if (dropB) el.appendChild(dropB);
  if (mkt) el.appendChild(mkt);
  if (cb) el.appendChild(cb);
  if (pc) el.appendChild(pc);
}

// ===== PRICE COMPARISON =====
function parsePriceNumber(s) {
  return parseInt((s || '').replace(/[^\d]/g, '')) || 0;
}

function parseDiscogsPrice(s) {
  if (!s) return 0;
  var num = parseFloat((s || '').replace(/[^\d.,]/g, '').replace(',', '.')) || 0;
  return num;
}

function showPriceComparison(avitoPriceStr, discogsResults) {
  var el = document.getElementById('priceCompare');
  if (!el) return;

  var avitoPrice = parsePriceNumber(avitoPriceStr);
  if (avitoPrice <= 0) { el.className = 'price-compare'; return; }

  // Collect valid Discogs prices
  var prices = [];
  discogsResults.forEach(function(r) {
    if (r.lowest_price) {
      var p = parseDiscogsPrice(r.lowest_price);
      if (p > 0) prices.push({ price: p, title: r.title, raw: r.lowest_price });
    }
  });

  if (prices.length === 0) {
    el.innerHTML = '<div class="price-compare-box neutral">' +
      '<div class="price-compare-icon">&#128176;</div>' +
      '<div class="price-compare-body">' +
      '<div class="price-compare-row"><span class="price-compare-label">Avito:</span><span class="price-compare-val">' + esc(avitoPriceStr) + '</span></div>' +
      '<div class="price-compare-row"><span class="price-compare-label">Discogs:</span><span class="price-compare-val">нет в продаже</span></div>' +
      '</div></div>';
    el.className = 'price-compare visible';
    return;
  }

  var minPrice = Math.min.apply(null, prices.map(function(p){return p.price;}));
  var avgPrice = prices.reduce(function(s,p){return s+p.price;}, 0) / prices.length;
  var eurToRub = 95; // approximate rate
  var discogsRub = Math.round(minPrice * eurToRub);
  var ratio = avitoPrice / discogsRub;
  var isGood = ratio < 1.2;
  var isBad = ratio > 2.0;
  var verdictClass = isGood ? 'good' : (isBad ? 'bad' : '');
  var verdictText = '';
  if (isGood) verdictText = 'Хорошая цена! ';
  else if (isBad) verdictText = 'Переплата ×' + ratio.toFixed(1) + ' ';
  else verdictText = 'Переплата ×' + ratio.toFixed(1) + ' ';
  verdictText += '(курс €1≈' + eurToRub + '₽)';

  var html = '<div class="price-compare-box ' + (isGood ? 'good' : (isBad ? 'bad' : 'neutral')) + '">';
  html += '<div class="price-compare-icon">' + (isGood ? '&#128994;' : (isBad ? '&#128308;' : '&#128992;')) + '</div>';
  html += '<div class="price-compare-body">';
  html += '<div class="price-compare-row"><span class="price-compare-label">Avito:</span><span class="price-compare-val">' + esc(avitoPriceStr) + '</span></div>';
  html += '<div class="price-compare-row"><span class="price-compare-label">Discogs min:</span><span class="price-compare-val">€' + minPrice.toFixed(2) + ' (~' + discogsRub + '₽)</span></div>';
  if (prices.length > 1) {
    var avgRub = Math.round(avgPrice * eurToRub);
    html += '<div class="price-compare-row"><span class="price-compare-label">Discogs avg:</span><span class="price-compare-val">€' + avgPrice.toFixed(2) + ' (~' + avgRub + '₽)</span></div>';
  }
  html += '<div class="price-compare-verdict ' + verdictClass + '">' + verdictText + '</div>';
  html += '</div></div>';
  el.innerHTML = html;
  el.className = 'price-compare visible';
}

// ===== DETAIL MODAL =====
async function openDetail(product) {
  currentProduct = product;
  var fn = folderName(product);
  document.getElementById('detailTitle').textContent = product.title;

  // Search button dropdown
  var searchBtn = document.getElementById('btnSearchTitle');
  searchBtn.onclick = function(e) {
    e.stopPropagation();
    var old = document.querySelector('.search-dropdown-menu');
    if (old) { old.remove(); return; }

    var title = product.title;
    var query = extractArtistAlbum(title);

    var dropdown = document.createElement('div');
    dropdown.className = 'search-dropdown-menu';
    dropdown.innerHTML =
      '<input class="search-dropdown-input" id="searchTitleInput" value="' + esc(query) + '">' +
      '<div class="search-dropdown-item" data-where="meshok">&#128279; Мешок</div>' +
      '<div class="search-dropdown-item" data-where="dasteroe">&#128279; Дастерео</div>' +
      '<div class="search-dropdown-item" data-where="google">&#128270; Google</div>' +
      '<div class="search-dropdown-item" data-where="yandex">&#128270; Яндекс</div>' +
      '<div class="search-dropdown-item" data-where="discogs">&#127925; Discogs</div>';

    searchBtn.parentElement.style.position = 'relative';
    searchBtn.parentElement.appendChild(dropdown);

    var urls = {
      meshok: 'https://meshok.net/listing?text=',
      dasteroe: 'https://dastereo.ru/search?q=',
      google: 'https://www.google.com/search?q=',
      yandex: 'https://yandex.ru/search/?text=',
      discogs: 'https://www.discogs.com/search/?q='
    };

    var items = dropdown.querySelectorAll('.search-dropdown-item');
    for (var i = 0; i < items.length; i++) {
      items[i].addEventListener('click', function(ev) {
        ev.stopPropagation();
        var where = this.getAttribute('data-where');
        var q = document.getElementById('searchTitleInput').value;
        var url = urls[where] + encodeURIComponent(q);
        if (where === 'google') url += '+купить';
        if (where === 'discogs') url += '&type=release';
        window.api.openExternal(url);
        dropdown.remove();
      });
    }

    var closeDD = function(ev) {
      if (!dropdown.contains(ev.target) && ev.target !== searchBtn) {
        dropdown.remove();
        document.removeEventListener('click', closeDD);
      }
    };
    setTimeout(function() { document.addEventListener('click', closeDD); }, 10);
  };
  document.getElementById('detailPrice').textContent = product.price;
  document.getElementById('priceCompare').className = 'price-compare';
  document.getElementById('priceCompare').innerHTML = '';
  document.getElementById('priceAnalysisContent').innerHTML = '<div style="color:var(--text-secondary);font-size:11px;">Нажми "Обновить" для поиска цен на Avito, Мешке, Дастерео</div>';
  document.getElementById('detailQty').textContent = product.quantity || '—';
  document.getElementById('detailStatus').textContent = product.status || '—';
  document.getElementById('detailLocation').textContent = product.location || '—';
  document.getElementById('detailDays').textContent = product.daysOnAvito || '—';

  // Чипы ключевых данных релиза (из привязанного TXT)
  var chipsEl = document.getElementById('detailChips');
  chipsEl.innerHTML = '';
  var txtChips = txtLinks[product.id];
  if (txtChips) {
    var chipDefs = [
      ['Год', txtChips.yearNum || txtChips.year],
      ['Страна', txtChips.country],
      ['Лейбл', txtChips.label],
      ['Формат', txtChips.format],
      ['Состояние', txtChips.cdCondition],
      ['Кат. №', txtChips.catalogNumber],
      ['Штрихкод', txtChips.barcode],
      ['OBI', txtChips.obi ? 'есть' : '']
    ];
    chipDefs.forEach(function(c) {
      if (c[1]) {
        var chip = document.createElement('span');
        chip.className = 'detail-chip';
        chip.innerHTML = c[0] + ': <b>' + esc(String(c[1])) + '</b>';
        chipsEl.appendChild(chip);
      }
    });
  }

  // Collection button
  var collBtn = document.getElementById('btnToggleCollection');
  collBtn.className = 'btn-icon' + (inColl(product.id) ? ' active' : '');
  collBtn.onclick = async function() {
    if (inColl(product.id)) {
      await window.api.removeFromCollection(product.id);
      collection.items = collection.items.filter(function(id) { return id !== product.id; });
    } else {
      await window.api.addToCollection(product.id);
      collection.items.push(product.id);
    }
    collBtn.className = 'btn-icon' + (inColl(product.id) ? ' active' : '');
    updateCollCount();
  };

  // Compare button
  var cmpBtn = document.getElementById('btnCompareAdd');
  cmpBtn.className = 'btn-icon' + (selectedForCompare.indexOf(product.id) >= 0 ? ' active' : '');
  cmpBtn.onclick = function() { toggleCompare(product.id); };

  // Edit metadata
  document.getElementById('btnEditMeta').onclick = function(e) {
    e.stopPropagation();
    var titleEl = document.getElementById('detailTitle');
    var priceEl = document.getElementById('detailPrice');
    var isEditing = this.classList.contains('active');

    if (!isEditing) {
      this.classList.add('active');
      this.innerHTML = '&#10003;';

      // Title
      titleEl.contentEditable = true;
      titleEl.style.border = '1px solid var(--accent)';
      titleEl.style.padding = '4px';
      titleEl.style.borderRadius = '4px';

      // Price
      priceEl.contentEditable = true;
      priceEl.style.border = '1px solid var(--accent)';
      priceEl.style.padding = '4px';
      priceEl.style.borderRadius = '4px';
    } else {
      this.classList.remove('active');
      this.innerHTML = '&#9998;';

      titleEl.contentEditable = false;
      titleEl.style.border = '';
      titleEl.style.padding = '';
      titleEl.style.borderRadius = '';

      priceEl.contentEditable = false;
      priceEl.style.border = '';
      priceEl.style.padding = '';
      priceEl.style.borderRadius = '';

      // Save changes
      var newTitle = titleEl.textContent.trim();
      var newPrice = priceEl.textContent.trim();

      if (newTitle !== product.title) {
        window.api.saveMetadata(product.id, 'title', newTitle);
        product.title = newTitle;
      }
      if (newPrice !== product.price) {
        window.api.saveMetadata(product.id, 'price', newPrice);
        product.price = newPrice;
      }

      renderCatalog();
    }
  };

  // Gallery
  galleryFiles = await window.api.getFolderImages(fn);
  galleryIndex = 0;
  await showGalleryImage();
  await renderThumbs();

  // TXT
  updateTxtSection(product.id);

  // Notes
  document.getElementById('noteText').value = notes[product.id] || '';

  // Avito listing generator
  document.getElementById('btnGenListing').onclick = function() {
    var t = txtLinks[product.id];
    var lines = [];
    lines.push(product.title);
    lines.push('');
    var meta = [];
    if (t && t.year) meta.push('Год: ' + t.year);
    if (t && t.country) meta.push('Страна: ' + t.country);
    if (t && t.label) meta.push('Лейбл: ' + t.label);
    if (t && t.format) meta.push('Формат: ' + t.format);
    if (t && t.genre) meta.push('Жанр: ' + t.genre);
    if (t && t.cdCondition) meta.push('Состояние диска: ' + t.cdCondition);
    if (t && t.caseCondition) meta.push('Кейс: ' + t.caseCondition);
    if (t && t.graphicsCondition) meta.push('Полиграфия: ' + t.graphicsCondition);
    if (t && t.obi) meta.push('OBI: Есть');
    if (t && t.catalogNumber) meta.push('Каталожный номер: ' + t.catalogNumber);
    if (t && t.barcode) meta.push('Штрихкод: ' + t.barcode);
    if (meta.length) {
      lines.push(meta.join(' | '));
      lines.push('');
    }
    if (t && t.musicians) {
      lines.push('Музыканты: ' + t.musicians);
      lines.push('');
    }
    if (t && t.tracklist) {
      lines.push('Трек-лист:');
      lines.push(t.tracklist);
      lines.push('');
    }
    if (t && t.recording) {
      lines.push('Запись: ' + t.recording);
      lines.push('');
    }
    var qtyNum = parseInt(product.quantity) || 0;
    if (qtyNum > 1) {
      lines.push('Количество: ' + qtyNum + ' шт.');
      lines.push('');
    }
    lines.push('Отправка: СДЭК, Почта России, Boxberry');
    lines.push('Оплата: Сбербанк, Тинькофф, ЮMoney');

    var listingText = lines.join('\n');

    // Show in a proper modal
    showListingModal(listingText);
  };

  // Avito link
  document.getElementById('openAvito').onclick = function() {
    // Generate and copy description
    var t = txtLinks[product.id];
    var lines = [];
    lines.push(product.title);
    lines.push('');
    var meta = [];
    if (t && t.year) meta.push('Год: ' + t.year);
    if (t && t.country) meta.push('Страна: ' + t.country);
    if (t && t.label) meta.push('Лейбл: ' + t.label);
    if (t && t.format) meta.push('Формат: ' + t.format);
    if (t && t.genre) meta.push('Жанр: ' + t.genre);
    if (t && t.cdCondition) meta.push('Состояние диска: ' + t.cdCondition);
    if (t && t.caseCondition) meta.push('Кейс: ' + t.caseCondition);
    if (t && t.graphicsCondition) meta.push('Полиграфия: ' + t.graphicsCondition);
    if (t && t.obi) meta.push('OBI: Есть');
    if (t && t.catalogNumber) meta.push('Каталожный номер: ' + t.catalogNumber);
    if (meta.length) { lines.push(meta.join(' | ')); lines.push(''); }
    if (t && t.tracklist) { lines.push('Трек-лист:'); lines.push(t.tracklist); lines.push(''); }
    lines.push('Отправка: СДЭК, Почта России, Boxberry');
    lines.push('Оплата: Сбербанк, Тинькофф, ЮMoney');
    var desc = lines.join('\n');
    navigator.clipboard.writeText(desc).catch(function(){});

    if (product.url) window.api.openExternal(product.url);
  };

  // Discogs
  var discogsInput = document.getElementById('discogsQuery');
  var txt = txtLinks[product.id];
  discogsInput.value = (txt && txt.catalogNumber) ? txt.catalogNumber : product.title;
  document.getElementById('openDiscogs').onclick = async function() {
    var q = discogsInput.value.trim();
    if (!q) return;

    this.textContent = '...';
    this.disabled = true;

    var results = await window.api.discogsSearch(q);

    this.textContent = 'Discogs →';
    this.disabled = false;

    if (results && results.error) {
      alert('Ошибка Discogs: ' + results.error);
      return;
    }

    if (results && results.length > 0) {
      var msg = 'Найдено на Discogs:\n\n';
      results.forEach(function(r, i) {
        msg += (i + 1) + '. ' + r.title + '\n';
        if (r.year) msg += '   Год: ' + r.year + '\n';
        if (r.label) msg += '   Лейбл: ' + r.label + '\n';
        if (r.country) msg += '   Страна: ' + r.country + '\n';
        if (r.format) msg += '   Формат: ' + r.format + '\n';
        if (r.genre) msg += '   Жанр: ' + r.genre + '\n';
        msg += '   Цена: ' + (r.lowest_price || 'нет в продаже') + '\n';
        msg += '\n';
      });
      msg += 'Открыть Discogs для деталей?';
      if (confirm(msg)) {
        window.api.openExternal('https://www.discogs.com/search/?q=' + encodeURIComponent(q) + '&type=release');
      }

      // Also write prices into TXT section
      var txtContentEl = document.getElementById('txtContent');
      var pricesHtml = '<div class="txt-row"><span class="txt-label">Discogs цены:</span></div>';
      results.forEach(function(r, i) {
        var price = r.lowest_price || '—';
        pricesHtml += '<div class="discogs-price-item">';
        pricesHtml += '<span class="discogs-price-title">' + esc(r.title) + '</span>';
        pricesHtml += ' <span class="discogs-price-value">' + esc(price) + '</span>';
        pricesHtml += '</div>';
      });
      txtContentEl.insertAdjacentHTML('beforeend', pricesHtml);

      // Show price comparison widget
      showPriceComparison(product.price, results);
    } else {
      if (confirm('Ничего не найдено на Discogs. Открыть поиск в браузере?')) {
        window.api.openExternal('https://www.discogs.com/search/?q=' + encodeURIComponent(q) + '&type=release');
      }
    }
  };

  // Загружаем историю цен
  loadPriceHistory(product.id);

  // Кнопка добавления текущей цены
  document.getElementById('btnAddPrice').onclick = async function() {
    var priceNum = parsePrice(product.price);
    if (priceNum > 0) {
      await window.api.addPriceHistory(product.id, priceNum, 'manual');
      loadPriceHistory(product.id);
      alert('Цена ' + product.price + ' добавлена в историю');
    }
  };

  // Кнопка проверки актуальной цены на Avito для этого товара
  document.getElementById('btnCheckPriceSingle').onclick = async function() {
    var btn = this;
    if (!product.url) { alert('У товара нет ссылки на Avito'); return; }
    btn.disabled = true;
    btn.textContent = '...';
    var result = await window.api.checkPriceSingle(product.id);
    btn.disabled = false;
    btn.innerHTML = '&#8635; Обновить';
    if (!result || !result.success) {
      alert('Не удалось проверить цену: ' + ((result && result.error) || 'ошибка'));
      return;
    }
    if (result.changed) {
      product.price = result.newPriceFmt;
      document.getElementById('detailPrice').textContent = result.newPriceFmt;
      renderCatalog();
      alert(result.direction === 'down'
        ? 'Цена снизилась: ' + result.oldPriceFmt + ' → ' + result.newPriceFmt
        : 'Цена выросла: ' + result.oldPriceFmt + ' → ' + result.newPriceFmt);
    } else {
      alert('Цена не изменилась: ' + result.newPriceFmt);
    }
    loadPriceHistory(product.id);
  };

  // Анализ цен по площадкам
  document.getElementById('btnSearchPrices').onclick = async function() {
    var query = extractArtistAlbum(product.title);
    var el = document.getElementById('priceAnalysisContent');
    el.innerHTML = '<div style="color:var(--text-secondary);text-align:center;padding:10px;">Поиск цен: ' + esc(query) + '...</div>';

    var result = await window.api.searchAllPrices(query, product.price);
    if (result && result.error) {
      el.innerHTML = '<div style="color:var(--danger);font-size:11px;">Ошибка: ' + esc(result.error) + '</div>';
      return;
    }

    var html = '';

    // Avito
    html += '<div class="price-analysis-row">';
    html += '<span class="price-analysis-source">Avito</span>';
    html += '<span class="price-analysis-val">' + (result.avito.price ? result.avito.price + ' ₽' : '—') + '</span>';
    html += '</div>';

    // Мешок
    html += '<div class="price-analysis-row">';
    html += '<span class="price-analysis-source">Мешок</span>';
    html += '<span class="price-analysis-val" style="color:#94a3b8;">вручную</span>';
    html += '</div>';
    html += '<div class="price-search-link">';
    html += '<a class="price-search-btn" href="#" onclick="event.preventDefault();window.api.openExternal(\'' + (result.meshok.searchUrl || '') + '\')">&#128279; Найти</a>';
    html += '<input type="number" class="price-manual-input" id="priceMeshok" placeholder="Цена ₽">';
    html += '</div>';

    // Дастерео
    html += '<div class="price-analysis-row">';
    html += '<span class="price-analysis-source">Дастерео</span>';
    html += '<span class="price-analysis-val" style="color:#94a3b8;">вручную</span>';
    html += '</div>';
    html += '<div class="price-search-link">';
    html += '<a class="price-search-btn" href="#" onclick="event.preventDefault();window.api.openExternal(\'' + (result.dasteroe.searchUrl || '') + '\')">&#128279; Найти</a>';
    html += '<input type="number" class="price-manual-input" id="priceDasteroe" placeholder="Цена ₽">';
    html += '</div>';

    // Поиск в интернете
    html += '<div class="price-analysis-row" style="margin-top:6px;">';
    html += '<span class="price-analysis-source">Интернет</span>';
    html += '<div class="price-internet-links">';
    html += '<a class="price-search-btn" href="#" onclick="event.preventDefault();window.api.openExternal(\'' + (result.yula ? result.yula.searchUrl : '') + '\')">Юла</a>';
    html += '<a class="price-search-btn" href="#" onclick="event.preventDefault();window.api.openExternal(\'' + (result.google.searchUrl || '') + '\')">Google</a>';
    html += '<a class="price-search-btn" href="#" onclick="event.preventDefault();window.api.openExternal(\'' + (result.yandex.searchUrl || '') + '\')">Яндекс</a>';
    html += '</div>';
    html += '</div>';

    // Discogs маркетплейс (автоматически)
    html += '<div class="price-analysis-row" style="margin-top:6px;">';
    html += '<span class="price-analysis-source">Discogs</span>';
    html += '<span class="price-analysis-val" id="discogsStats" style="color:#94a3b8;">поиск...</span>';
    html += '</div>';
    html += '<div class="price-search-link" id="discogsSugg" style="font-size:11px;color:var(--text-secondary);"></div>';

    // Ссылка на релиз Discogs из рыночного кэша
    var mcRel = marketCache[product.id];
    if (mcRel && mcRel.releaseId) {
      html += '<div class="price-search-link">';
      html += '<a class="price-search-btn" href="#" onclick="event.preventDefault();window.api.openExternal(\'https://www.discogs.com/release/' + mcRel.releaseId + '\')">Открыть релиз на Discogs &#8599;</a>';
      if (mcRel.relaxed) html += '<span class="discogs-match-hint">найдено приблизительно</span>';
      html += '</div>';
    } else {
      html += '<div class="price-search-link"><span class="discogs-match-hint">точное совпадение не найдено</span></div>';
    }

    // Рекомендованная средняя
    html += '<div class="price-recommended">';
    html += '<div class="price-recommended-label">Рекомендованная цена (средняя)</div>';
    html += '<div class="price-recommended-val" id="recommendedPrice">' + result.recommended + ' ₽</div>';
    html += '<div class="price-recommended-hint">Среднее по Avito + введённым ценам</div>';
    html += '</div>';

    el.innerHTML = html;

    // Add listeners for manual price inputs
    var recalcRecommended = function() {
      var prices = [];
      var av = parseInt((result.avito.price || 0));
      if (av > 0) prices.push(av);
      var m = parseInt(document.getElementById('priceMeshok').value) || 0;
      if (m > 0) prices.push(m);
      var d = parseInt(document.getElementById('priceDasteroe').value) || 0;
      if (d > 0) prices.push(d);
      var avg = prices.length > 0 ? Math.round(prices.reduce(function(s,p){return s+p;},0) / prices.length) : 0;
      document.getElementById('recommendedPrice').textContent = avg + ' ₽';
    };
    document.getElementById('priceMeshok').addEventListener('input', recalcRecommended);
    document.getElementById('priceDasteroe').addEventListener('input', recalcRecommended);

    // Автоматические рыночные цены с Discogs
    (async function() {
      var stEl = document.getElementById('discogsStats');
      try {
        var t = txtLinks[product.id] || {};
        var st = await window.api.discogsPriceStats({
          query: query,
          barcode: t.barcode || '',
          catalogNumber: t.catalogNumber || ''
        });
        if (!st || st.error) {
          stEl.textContent = (st && st.error) ? st.error : 'нет данных';
          return;
        }
        var txt = st.lowestPrice
          ? 'от ' + st.lowestPrice.value + ' ' + (st.lowestPrice.currency === 'RUB' ? '₽' : st.lowestPrice.currency) + ' · предложений: ' + st.numForSale
          : (st.numForSale ? 'предложений: ' + st.numForSale : 'сейчас не продаётся');
        stEl.innerHTML = '<a href="#" style="color:#4caf50;" title="' + esc(st.title) + '" onclick="event.preventDefault();window.api.openExternal(\'' + st.url + '\')">' + esc(txt) + ' &#128279;</a>';
        if (st.suggestions && st.suggestions.length) {
          var parts = st.suggestions.slice(0, 4).map(function(s) {
            return s.condition.replace(/\s*\([^)]*\)\s*/g, '') + ': $' + s.value;
          });
          document.getElementById('discogsSugg').textContent = 'Ориентир по состоянию: ' + parts.join(' · ');
        }
      } catch (e) {
        stEl.textContent = 'ошибка запроса';
      }
    })();
  };

  // AI analysis — автообновление при каждом открытии карточки
  // (счётчик запросов защищает от подстановки результата предыдущего просмотра)
  window.__aiReqSeq = (window.__aiReqSeq || 0) + 1;
  var aiReqId = window.__aiReqSeq;
  var runAiAnalysis = async function() {
    var t = txtLinks[product.id] || {};
    var el = document.getElementById('aiAnalysisContent');
    el.innerHTML = '<div style="color:var(--text-secondary);text-align:center;padding:10px;">&#129302; Анализирую...</div>';

    var payload = {
      title: product.title,
      price: product.price,
      year: t.year || '',
      genre: t.genre || '',
      country: t.country || '',
      label: t.label || '',
      cdCondition: t.cdCondition || '',
      catalogNumber: t.catalogNumber || '',
      obi: t.obi || false
    };

    // Рыночный контекст из кэша Discogs (если лот свёрстан с рынком)
    var mcAi = marketCache[product.id];
    if (mcAi) {
      payload.marketLowest = mcAi.lowest;
      payload.marketNumForSale = mcAi.numForSale;
      payload.marketRelaxed = !!mcAi.relaxed;
      if (mcAi.lowest && product.price) {
        payload.marketDeltaPct = Math.round((product.price / mcAi.lowest - 1) * 100);
      }
      if (mcAi.releaseId) {
        payload.marketUrl = 'https://www.discogs.com/release/' + mcAi.releaseId;
      }
    }

    var result = await window.api.aiAnalyzePrice(payload);

    if (aiReqId !== window.__aiReqSeq) return; // карточка уже сменилась — ответ устарел
    if (result && result.error) {
      el.innerHTML = '<div style="color:var(--danger);font-size:11px;">' + esc(result.error) + '</div>';
    } else if (result && result.analysis) {
      el.innerHTML = '<div class="ai-analysis-text">' + esc(result.analysis).replace(/\n/g, '<br>') + '</div>';
    }
  };
  document.getElementById('btnAiAnalyze').onclick = runAiAnalysis;

  // Автозапуск анализа при открытии карточки (если настроен AI-ключ)
  if (settings && (settings.aiKey || settings.geminiApiKey || settings.openaiKey)) {
    runAiAnalysis();
  } else {
    document.getElementById('aiAnalysisContent').innerHTML = '<div style="color:var(--text-secondary);font-size:11px;padding:6px;">AI-ключ не задан в настройках — автоматический анализ недоступен.</div>';
  }

  document.getElementById('modal').classList.remove('hidden');
}

async function loadPriceHistory(productId) {
  var history = await window.api.getPriceHistory(productId);
  var el = document.getElementById('priceHistoryContent');
  var statsEl = document.getElementById('priceHistoryStats');
  var canvas = document.getElementById('priceChart');

  if (!history || history.length === 0) {
    el.innerHTML = '<div style="color:var(--text-secondary);font-size:11px;">Нет данных. Нажми "+" чтобы добавить текущую цену.</div>';
    statsEl.innerHTML = '';
    canvas.classList.remove('visible');
    return;
  }

  // Сводка: мин / макс / средняя / тренд
  var prices = history.map(function(h) { return h.price; });
  var min = Math.min.apply(null, prices);
  var max = Math.max.apply(null, prices);
  var avg = Math.round(prices.reduce(function(s, p) { return s + p; }, 0) / prices.length);
  var first = prices[0];
  var last = prices[prices.length - 1];
  var trendHtml = '';
  if (prices.length >= 2 && first > 0) {
    var diffPct = Math.round((last - first) / first * 100);
    if (diffPct < 0) trendHtml = '<span class="phs-trend down">&#8600; ' + diffPct + '%</span>';
    else if (diffPct > 0) trendHtml = '<span class="phs-trend up">&#8599; +' + diffPct + '%</span>';
    else trendHtml = '<span class="phs-trend flat">0%</span>';
  }
  statsEl.innerHTML =
    '<span class="phs-item">мин <b>' + min.toLocaleString('ru-RU') + '</b></span>' +
    '<span class="phs-item">макс <b>' + max.toLocaleString('ru-RU') + '</b></span>' +
    '<span class="phs-item">средняя <b>' + avg.toLocaleString('ru-RU') + '</b></span>' +
    trendHtml;

  // Список с пометками источника
  var srcNames = { avito: 'авто', manual: 'вручную' };
  var html = '';
  history.slice(-10).reverse().forEach(function(h) {
    var date = new Date(h.date).toLocaleDateString('ru-RU');
    var src = h.source ? '<span class="price-history-src">' + (srcNames[h.source] || h.source) + '</span>' : '';
    html += '<div class="price-history-row"><span class="price-history-date">' + date + src + '</span><span class="price-history-value">' + h.price + ' &#8381;</span></div>';
  });
  el.innerHTML = html;

  // График (+ линия рынка Discogs, если есть сверка)
  if (history.length >= 2) {
    canvas.classList.add('visible');
    var mc = marketCache[productId];
    var marketLine = (mc && !mc.notFound && mc.lowest != null && mc.currency === 'RUB') ? mc.lowest : null;
    drawPriceChart(canvas, history, marketLine);
  } else {
    canvas.classList.remove('visible');
  }
}

function drawPriceChart(canvas, history, marketLine) {
  var ctx = canvas.getContext('2d');
  var w = canvas.width = canvas.offsetWidth * 2;
  var h = canvas.height = 200;
  ctx.clearRect(0, 0, w, h);

  var data = history.slice(-20);
  var prices = data.map(function(d) { return d.price; });
  var allVals = prices.slice();
  if (marketLine) allVals.push(marketLine);
  var min = Math.min.apply(null, allVals);
  var max = Math.max.apply(null, allVals);
  var range = max - min || 1;
  var pad = 30;
  var chartW = w - pad * 2;
  var chartH = h - pad * 2;

  // Grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (var i = 0; i <= 4; i++) {
    var y = pad + (chartH / 4) * i;
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(w - pad, y);
    ctx.stroke();
    var val = Math.round(max - (range / 4) * i);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.font = '16px sans-serif';
    ctx.fillText(val, 2, y + 5);
  }

  // Line
  var gradient = ctx.createLinearGradient(0, pad, 0, h - pad);
  gradient.addColorStop(0, 'rgba(0,212,170,0.4)');
  gradient.addColorStop(1, 'rgba(0,212,170,0.0)');

  ctx.beginPath();
  data.forEach(function(d, i) {
    var x = pad + (chartW / (data.length - 1)) * i;
    var y = pad + chartH - ((d.price - min) / range) * chartH;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = '#00d4aa';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Fill area
  var lastX = pad + chartW;
  var lastY = pad + chartH - ((prices[prices.length - 1] - min) / range) * chartH;
  ctx.lineTo(lastX, pad + chartH);
  ctx.lineTo(pad, pad + chartH);
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();

  // Dots
  data.forEach(function(d, i) {
    var x = pad + (chartW / (data.length - 1)) * i;
    var y = pad + chartH - ((d.price - min) / range) * chartH;
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#00d4aa';
    ctx.fill();
    ctx.strokeStyle = '#0f0f1a';
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  // Пунктирная линия рынка Discogs
  if (marketLine) {
    var my = pad + chartH - ((marketLine - min) / range) * chartH;
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = 'rgba(255,165,0,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, my);
    ctx.lineTo(w - pad, my);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,165,0,0.95)';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('рынок ' + marketLine.toLocaleString('ru-RU') + ' ₽', pad + 6, my - 6);
  }
}

function updateTxtSection(productId) {
  var section = document.getElementById('txtSection');
  var content = document.getElementById('txtContent');
  var attach = document.getElementById('txtAttach');
  var openSection = document.getElementById('txtOpenSection');
  var data = txtLinks[productId];

  if (data && !data.error) {
    section.classList.remove('hidden');
    attach.classList.add('hidden');
    openSection.classList.remove('hidden');
    document.getElementById('btnOpenTxt').onclick = async function() {
      var r = await window.api.openTxtFile(productId);
      if (!r.success) alert(r.message);
    };
    var fields = [
      {l:'Год',k:'year'},{l:'Страна',k:'country'},{l:'Лейбл',k:'label'},
      {l:'Формат',k:'format'},{l:'Студия',k:'studio'},{l:'Режиссёр',k:'engineers'},
      {l:'Музыканты',k:'musicians'},{l:'Запись',k:'recording',long:true},
      {l:'Трек-лист',k:'tracklist',long:true},{l:'Издатель',k:'publisher'},
      {l:'Каталог',k:'catalogNumber'},{l:'Штрихкод',k:'barcode'},
      {l:'CD',k:'cdCondition'},{l:'Полиграфия',k:'graphicsCondition'},
      {l:'Кейс',k:'caseCondition'},{l:'OBI',k:'obi'},
      {l:'Дисков',k:'discs'},{l:'Ценность',k:'collectibility',long:true},
      {l:'Редкость',k:'rarity',long:true}
    ];
    var html = '';
    fields.forEach(function(f) {
      var val = data[f.k];
      if (f.k === 'obi') val = val ? 'Да' : '';
      if (f.k === 'discs') val = val > 1 ? val + ' диска' : '';
      if (!val) return;
      if (f.long) {
        html += '<div class="txt-row"><span class="txt-label">' + f.l + ':</span></div>';
        html += '<div class="txt-value-long">' + esc(val) + '</div>';
      } else {
        html += '<div class="txt-row"><span class="txt-label">' + f.l + ':</span><span class="txt-value">' + esc(val) + '</span></div>';
      }
    });
    content.innerHTML = html || '<div style="color:var(--text-secondary)">Нет данных</div>';
  } else {
    section.classList.add('hidden');
    attach.classList.remove('hidden');
    openSection.classList.add('hidden');
  }
}

async function showGalleryImage() {
  var img = document.getElementById('galleryImage');
  if (!galleryFiles.length) { img.src = ''; img.alt = 'Нет фото'; updateCounter(); return; }
  var fn = folderName(currentProduct);
  var imgPath = await window.api.getImage(fn, galleryFiles[galleryIndex]);
  if (imgPath) { img.src = 'file:///' + String(imgPath).replace(/\\/g, '/'); img.alt = ''; }
  updateCounter();
}

function updateCounter() {
  document.getElementById('galleryCounter').textContent =
    galleryFiles.length ? (galleryIndex+1) + ' / ' + galleryFiles.length : '0 / 0';
}

async function renderThumbs() {
  var el = document.getElementById('galleryThumbs');
  el.innerHTML = '';
  var fn = folderName(currentProduct);
  for (var i = 0; i < galleryFiles.length; i++) {
    var div = document.createElement('div');
    div.className = 'gallery-thumb' + (i === galleryIndex ? ' active' : '');
    var imgPath = await window.api.getImage(fn, galleryFiles[i]);
    if (imgPath) div.innerHTML = '<img src="file:///' + String(imgPath).replace(/\\/g, '/') + '">';
    div.onclick = (function(idx) { return function() { goTo(idx); }; })(i);
    el.appendChild(div);
  }
}

async function goTo(idx) {
  if (idx < 0 || idx >= galleryFiles.length) return;
  galleryIndex = idx;
  await showGalleryImage();
  await renderThumbs();
}

function toggleCompare(id) {
  var idx = selectedForCompare.indexOf(id);
  if (idx >= 0) selectedForCompare.splice(idx, 1);
  else if (selectedForCompare.length < 4) selectedForCompare.push(id);
  updateCompareUI();
  var cmpBtn = document.getElementById('btnCompareAdd');
  if (cmpBtn && currentProduct && currentProduct.id === id) {
    cmpBtn.className = 'btn-icon' + (selectedForCompare.indexOf(id) >= 0 ? ' active' : '');
  }
}

// ===== COLLECTION =====
function renderCollection() {
  var items = collection.items.map(function(id) {
    return allProducts.find(function(p) { return p.id === id; });
  }).filter(Boolean);
  renderCatalog(document.getElementById('collectionCatalog'), items);
}

function showView(name) {
  document.querySelectorAll('.view').forEach(function(v) { v.classList.remove('active'); });
  document.getElementById('view-' + name).classList.add('active');
  document.querySelectorAll('.nav-btn[data-view]').forEach(function(b) {
    b.classList.toggle('active', b.getAttribute('data-view') === name);
  });
  if (name === 'collection') renderCollection();
  if (name === 'stats') showStats();
}

// ===== STATS =====
async function showStats() {
  var stats = await window.api.getStatistics();
  var el = document.getElementById('statsContent');
  function bar(label, count, max) {
    var pct = max > 0 ? (count / max * 100) : 0;
    return '<div class="stat-row"><span class="stat-label">' + label + '</span><span class="stat-value">' + count + '</span></div>' +
      '<div class="stat-bar"><div class="stat-bar-fill" style="width:' + pct + '%"></div></div>';
  }
  function card(title, data) {
    var max = Math.max.apply(null, Object.values(data).concat([1]));
    var html = '<div class="stat-card"><h3>' + title + '</h3>';
    Object.keys(data).sort(function(a,b){return data[b]-data[a];}).slice(0,15).forEach(function(k){html+=bar(k,data[k],max);});
    return html + '</div>';
  }
  var topHtml = '<div class="stat-card"><h3>&#127942; Топ-10 дорогих</h3>';
  stats.topExpensive.forEach(function(item, i) {
    topHtml += '<div class="stat-row"><span class="stat-label">' + (i+1) + '. ' + item.title.substring(0,40) + '</span><span class="stat-value" style="color:var(--accent);">' + item.price + ' &#8381;</span></div>';
  });
  topHtml += '</div>';

  var valueCard = '';
  if (stats.valueHistory && stats.valueHistory.length) {
    valueCard = '<div class="stat-card stat-card-wide"><h3>&#128176; Стоимость коллекции по дням</h3>' +
      '<canvas id="valueChart" class="value-chart"></canvas></div>';
  }

  el.innerHTML = '<div class="stats-grid">' + valueCard +
    '<div class="stat-card"><h3>&#128200; Общая информация</h3>' +
    '<div class="stat-row"><span class="stat-label">Всего товаров</span><span class="stat-value">' + stats.total + '</span></div>' +
    '<div class="stat-row"><span class="stat-label">С TXT-данными</span><span class="stat-value">' + stats.withTxt + '</span></div>' +
    '<div class="stat-row"><span class="stat-label">С OBI</span><span class="stat-value">' + stats.obiCount + '</span></div>' +
    '<div class="stat-row"><span class="stat-label">Средняя цена</span><span class="stat-value">' + stats.avgPrice + ' &#8381;</span></div>' +
    '<div class="stat-row"><span class="stat-label">Общая стоимость</span><span class="stat-value" style="color:var(--accent);font-size:16px;font-weight:700;">' + stats.totalValue.toLocaleString('ru-RU') + ' &#8381;</span></div>' +
    '<div class="stat-row"><span class="stat-label">Оценка (Discogs)</span><span class="stat-value">~' + Math.round(stats.totalValue * 0.7).toLocaleString('ru-RU') + ' &#8381;</span></div>' +
    '</div>' + topHtml +
    card('Жанры', stats.byGenre) + card('Десятилетия', stats.byYear) + card('Страны', stats.byCountry) +
    card('Города', stats.byCity) + card('Состояние CD', stats.byCondition) + card('Формат', stats.byFormat) +
    card('Лейблы', stats.byLabel) + '</div>';

  if (stats.valueHistory && stats.valueHistory.length) {
    drawValueChart(document.getElementById('valueChart'), stats.valueHistory);
  }
}

// График суммарной стоимости коллекции по дням
function drawValueChart(canvas, history) {
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  var w = canvas.width = (canvas.offsetWidth || 600) * 2;
  var h = canvas.height = 320;
  ctx.clearRect(0, 0, w, h);

  var data = history.slice(-90);
  var values = data.map(function(d) { return d.total; });
  var min = Math.min.apply(null, values);
  var max = Math.max.apply(null, values);
  var range = max - min || 1;
  var pad = 50;
  var chartW = w - pad * 2;
  var chartH = h - pad * 2;
  var n = data.length;

  function px(i) { return n === 1 ? pad + chartW / 2 : pad + (chartW / (n - 1)) * i; }
  function py(v) { return pad + chartH - ((v - min) / range) * chartH; }

  // Сетка и подписи значений
  ctx.lineWidth = 1;
  ctx.font = '18px sans-serif';
  for (var i = 0; i <= 4; i++) {
    var y = pad + (chartH / 4) * i;
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(w - pad, y); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    var val = Math.round(max - (range / 4) * i);
    ctx.fillText(val.toLocaleString('ru-RU') + ' ₽', 4, y + 6);
  }

  // Линия и заливка
  var grad = ctx.createLinearGradient(0, pad, 0, h - pad);
  grad.addColorStop(0, 'rgba(167,139,250,0.35)');
  grad.addColorStop(1, 'rgba(167,139,250,0)');

  ctx.beginPath();
  data.forEach(function(d, i) { if (i === 0) ctx.moveTo(px(i), py(d.total)); else ctx.lineTo(px(i), py(d.total)); });
  ctx.strokeStyle = '#a78bfa';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.lineTo(px(n - 1), pad + chartH);
  ctx.lineTo(px(0), pad + chartH);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Точки
  data.forEach(function(d, i) {
    ctx.beginPath(); ctx.arc(px(i), py(d.total), 4, 0, Math.PI * 2);
    ctx.fillStyle = '#a78bfa'; ctx.fill();
    ctx.strokeStyle = '#0f0f1a'; ctx.lineWidth = 2; ctx.stroke();
  });

  // Даты по краям
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.font = '16px sans-serif';
  ctx.fillText(data[0].date, pad, h - 14);
  var lastDate = data[n - 1].date;
  ctx.fillText(lastDate, w - pad - ctx.measureText(lastDate).width, h - 14);
}

// ===== FILTERS =====
function getSearchHistory() {
  try { return JSON.parse(localStorage.getItem('searchHistory') || '[]'); } catch(e) { return []; }
}

function saveSearchQuery(q) {
  if (!q) return;
  var history = getSearchHistory();
  history = history.filter(function(h) { return h !== q; });
  history.unshift(q);
  if (history.length > 20) history = history.slice(0, 20);
  localStorage.setItem('searchHistory', JSON.stringify(history));
}

function showSearchHistory() {
  var history = getSearchHistory();
  if (!history.length) return;
  var existing = document.getElementById('searchDropdown');
  if (existing) existing.remove();

  var dropdown = document.createElement('div');
  dropdown.id = 'searchDropdown';
  dropdown.className = 'search-dropdown';

  history.forEach(function(q) {
    var item = document.createElement('div');
    item.className = 'search-history-item';
    item.textContent = q;
    item.onclick = function() {
      document.getElementById('search').value = q;
      dropdown.remove();
      applyFilters();
    };
    dropdown.appendChild(item);
  });

  var clearBtn = document.createElement('div');
  clearBtn.className = 'search-history-item search-history-clear';
  clearBtn.textContent = 'Очистить историю';
  clearBtn.onclick = function() {
    localStorage.removeItem('searchHistory');
    dropdown.remove();
  };
  dropdown.appendChild(clearBtn);

  document.querySelector('.search-box').appendChild(dropdown);
}

function applyFilters() {
  var q = document.getElementById('search').value.toLowerCase().trim();
  if (q) saveSearchQuery(q);
  var pf = parseInt(document.getElementById('priceFrom').value) || 0;
  var pt = parseInt(document.getElementById('priceTo').value) || 999999999;
  var city = document.getElementById('filterCity').value;
  var mp = parseInt(document.getElementById('filterPhotos').value) || 0;
  var year = document.getElementById('filterYear').value;
  var genre = document.getElementById('filterGenre').value;
  var country = document.getElementById('filterCountry').value;
  var label = document.getElementById('filterLabel').value;
  var cond = document.getElementById('filterCondition').value;
  var obi = document.getElementById('filterObi').value;
  var fmt = document.getElementById('filterFormat').value;
  var txtF = document.getElementById('filterTxt').value;
  var posF = document.getElementById('filterPosition').value;
  var marketF = document.getElementById('filterMarket').value;

  filteredProducts = allProducts.filter(function(p) {
    if (q && (p.title||'').toLowerCase().indexOf(q) < 0) return false;
    var price = parsePrice(p.price);
    if (price < pf || price > pt) return false;
    if (city && p.location !== city) return false;
    if (mp > 0 && (!p.photos || p.photos.length < mp)) return false;
    if (posF) {
      var pos = parseInt(p.position) || 0;
      if (pos <= 0) return false;
      if (posF === '201+') {
        if (pos < 201) return false;
      } else {
        var pr = posF.split('-');
        if (pos < parseInt(pr[0]) || pos > parseInt(pr[1])) return false;
      }
    }

    var txt = txtLinks[p.id];
    if (txt && !txt.error) {
      if (genre && txt.genre !== genre) return false;
      if (country && txt.country !== country) return false;
      if (label && txt.label !== label) return false;
      if (cond && txt.cdConditionGrade !== cond) return false;
      if (fmt && txt.format !== fmt) return false;
      if (obi === 'yes' && !txt.obi) return false;
      if (obi === 'no' && txt.obi) return false;
      if (year && txt.yearNum) { if (Math.floor(txt.yearNum/10)*10+'s' !== year) return false; }
      else if (year) return false;
    } else {
      if (genre) { var t=(p.title||'').toLowerCase(); var gm={'Hard Rock':'hard rock','Heavy Metal':'heavy metal','Power Metal':'power metal','Progressive Rock':'progressive','Jazz':'jazz','Classical':'classical','Blues':'blues','Folk':'folk','Country':'country','Electronic':'electronic','Disco':'disco','Reggae':'reggae','Pop':'pop','Rock':'rock','Metal':'metal','Punk':'punk','Funk':'funk','Soul':'soul','Soundtrack':'stage|screen'}; if(!new RegExp(gm[genre]||genre,'i').test(t)) return false; }
      if (fmt) { var t2=(p.title||'').toLowerCase(); if(fmt==='CD'&&!/\bcd\b/.test(t2))return false; if(fmt==='Vinyl/LP'&&!/\bvinyl\b|\blp\b/.test(t2))return false; if(fmt==='Box Set'&&!/\bbox\s*set\b|\b2\s*cd\b/.test(t2))return false; }
      if (year) { var ym=(p.title||'').match(/\((\d{4})\)/); if(ym){if(Math.floor(parseInt(ym[1])/10)*10+'s'!==year)return false;}else return false; }
    }
    if (txtF === 'yes' && !hasTxt(p.id)) return false;
    if (txtF === 'no' && hasTxt(p.id)) return false;
    if (marketF) {
      var ratioM = getMarketRatio(p);
      if (marketF === 'below' && !(ratioM != null && ratioM <= 0.9)) return false;
      if (marketF === 'above' && !(ratioM != null && ratioM >= 1.1)) return false;
      if (marketF === 'market' && !(ratioM != null && ratioM > 0.9 && ratioM < 1.1)) return false;
      if (marketF === 'checked' && !hasMarketCheck(p)) return false;
      if (marketF === 'unchecked' && hasMarketCheck(p)) return false;
    }
    return true;
  });

  // Сортировка
  if (currentSort) {
    var parts = currentSort.split('-');
    var field = parts[0];
    var dir = parts[1];
    filteredProducts.sort(function(a, b) {
      var va, vb;
      if (field === 'title') {
        va = (a.title || '').toLowerCase();
        vb = (b.title || '').toLowerCase();
        return dir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      } else if (field === 'price') {
        va = parsePrice(a.price);
        vb = parsePrice(b.price);
        return dir === 'asc' ? va - vb : vb - va;
      } else if (field === 'photos') {
        va = (a.photos || []).length;
        vb = (b.photos || []).length;
        return dir === 'asc' ? va - vb : vb - va;
      } else if (field === 'deal') {
        // «Сначала выгодные»: по возрастанию отношения цена_авито/рынок, без сверки — в конец
        va = getMarketRatio(a);
        vb = getMarketRatio(b);
        if (va == null && vb == null) return 0;
        if (va == null) return 1;
        if (vb == null) return -1;
        return va - vb;
      }
      return 0;
    });
  }

  renderCatalog();
}

// ===== SETTINGS =====
function loadSettingsUI() {
  document.getElementById('settingTxtFolder').value = settings.txtFolder || '';
  document.getElementById('settingAutoCopy').checked = settings.autoCopyTxt || false;
  document.getElementById('settingDiscogsToken').value = settings.discogsToken || '';
  document.getElementById('settingErrorLogFolder').value = settings.errorLogFolder || '';
  document.getElementById('settingAiProvider').value = settings.aiProvider || 'gemini';
  document.getElementById('settingAiKey').value = settings.aiKey || '';
  document.getElementById('settingAiModel').value = settings.aiModel || 'gemini-3.5-flash';
  document.getElementById('settingAiRelay').value = settings.aiRelayUrl || '';
  document.getElementById('settingAutoCheckPrices').checked = settings.autoCheckPrices || false;
  // Поле ключа по умолчанию видимое; кнопка-глаз переключает видимость
  var aiKeyInput = document.getElementById('settingAiKey');
  var btnToggleKey = document.getElementById('btnToggleAiKey');
  if (btnToggleKey && !btnToggleKey.dataset.bound) {
    btnToggleKey.dataset.bound = '1';
    btnToggleKey.onclick = function() {
      var show = aiKeyInput.type === 'password';
      aiKeyInput.type = show ? 'text' : 'password';
      btnToggleKey.style.opacity = show ? '1' : '0.6';
    };
  }
  toggleAiModelRow();
  refreshAiModelList();
}

// Варианты моделей по провайдерам (зеркало списков в main.js)
var OPENROUTER_OPTIONS = [
  { id: 'google/gemma-4-31b-it:free',             label: 'Gemma 4 31B — 140+ языков, бесплатно' },
  { id: 'qwen/qwen3-next-80b-a3b-instruct:free',  label: 'Qwen3 Next 80B — сильная, бесплатно' },
  { id: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B — стабильная, бесплатно' },
  { id: 'nvidia/nemotron-3-super-120b-a12b:free', label: 'Nemotron 3 Super 120B — контекст 1M, бесплатно' },
  { id: 'openai/gpt-oss-120b:free',               label: 'GPT-OSS 120B — reasoning, бесплатно' },
  { id: 'openrouter/free',                        label: 'OpenRouter Auto — сам выберет свободную' }
];

var GEMINI_OPTIONS_HTML = null; // статичные варианты Gemini, запоминаются при первом вызове

function toggleAiModelRow() {
  var provider = document.getElementById('settingAiProvider').value;
  var isGemini = provider === 'gemini';
  var isOpenRouter = provider === 'openrouter';
  var sel = document.getElementById('settingAiModel');
  if (!GEMINI_OPTIONS_HTML) GEMINI_OPTIONS_HTML = sel.innerHTML;
  // Строка выбора модели видна для Gemini и OpenRouter
  document.getElementById('settingAiModelRow').style.display = (isGemini || isOpenRouter) ? 'flex' : 'none';
  // Релей — только для Gemini
  document.getElementById('settingAiRelayRow').style.display = isGemini ? '' : 'none';
  document.getElementById('settingAiRelayDesc').style.display = isGemini ? '' : 'none';
  // Переключаем варианты моделей под провайдера
  if (isOpenRouter) {
    var current = settings.aiModelOpenRouter || OPENROUTER_OPTIONS[0].id;
    sel.innerHTML = '';
    OPENROUTER_OPTIONS.forEach(function(o) {
      var opt = document.createElement('option');
      opt.value = o.id;
      opt.textContent = o.label;
      sel.appendChild(opt);
    });
    sel.value = current;
    if (sel.value !== current) sel.value = OPENROUTER_OPTIONS[0].id;
  } else if (isGemini) {
    sel.innerHTML = GEMINI_OPTIONS_HTML;
    sel.value = settings.aiModel || 'gemini-3.5-flash';
  }
}

// Сохраняет выбранную модель в поле настроек соответствующего провайдера
function stashAiModelSelection(settingsObj) {
  var provider = document.getElementById('settingAiProvider').value;
  var val = document.getElementById('settingAiModel').value;
  if (provider === 'openrouter') settingsObj.aiModelOpenRouter = val;
  else settingsObj.aiModel = val;
}

// Ранжирование моделей Gemini: сначала новое поколение, внутри — flash → flash-lite → pro
function rankGeminiModel(id) {
  var m = String(id).match(/gemini-(\d+(?:\.\d+)?)/i);
  var gen = m ? parseFloat(m[1]) : 0;
  var type = 3;
  if (/flash/i.test(id)) type = /lite/i.test(id) ? 1 : 0;
  else if (/pro/i.test(id)) type = 2;
  return { gen: gen, type: type };
}
function sortGeminiModels(models) {
  return models.slice().sort(function(a, b) {
    var A = rankGeminiModel(a.id), B = rankGeminiModel(b.id);
    if (B.gen !== A.gen) return B.gen - A.gen;
    return A.type - B.type;
  });
}

// Подтягивает с сервера Google список моделей, доступных вашему ключу,
// и заменяет статичный список живым (отсортированным: новые сверху).
// Если сохранённой модели нет — выбирает первую рабочую.
async function refreshAiModelList() {
  try {
    var provider = document.getElementById('settingAiProvider').value;
    if (provider === 'openrouter') {
      // OpenRouter: курируемый список бесплатных моделей (живой запрос не нужен)
      var orSel = document.getElementById('settingAiModel');
      var orCurrent = settings.aiModelOpenRouter || OPENROUTER_OPTIONS[0].id;
      orSel.innerHTML = '';
      OPENROUTER_OPTIONS.forEach(function(o) {
        var opt = document.createElement('option');
        opt.value = o.id;
        opt.textContent = o.label;
        orSel.appendChild(opt);
      });
      orSel.value = orCurrent;
      return true;
    }
    if (provider !== 'gemini') return false;
    if (!document.getElementById('settingAiKey').value) return false;
    var result = await window.api.listAiModels();
    if (!result || !result.models || !result.models.length) return false;
    var models = sortGeminiModels(result.models);
    var sel = document.getElementById('settingAiModel');
    // Приоритет — модель из настроек (туда попадает автозамена из checkAiKey)
    var current = settings.aiModel || sel.value || 'gemini-3.5-flash';
    sel.innerHTML = '';
    models.forEach(function(m) {
      var o = document.createElement('option');
      o.value = m.id;
      o.textContent = m.displayName + ' (' + m.id + ')';
      sel.appendChild(o);
    });
    var found = models.some(function(m) { return m.id === current; });
    sel.value = found ? current : models[0].id;
    if (!found) {
      settings.aiModel = sel.value;
      await window.api.saveSettings(settings);
    }
    return true;
  } catch (e) { return false; /* тихо: остаются статичные варианты */ }
}

// ===== EVENTS =====
function setupEvents() {
  // Context menu — right click with selection anywhere in the app
  document.addEventListener('contextmenu', function(e) {
    var sel = window.getSelection();
    var text = sel ? sel.toString().trim() : '';

    var old = document.getElementById('ctxMenu');
    if (old) old.remove();
    if (!text) return;
    e.preventDefault();

    var menu = document.createElement('div');
    menu.id = 'ctxMenu';
    menu.className = 'ctx-menu';
    menu.style.left = e.clientX + 'px';
    menu.style.top = e.clientY + 'px';
    menu.style.position = 'fixed';

    menu.innerHTML =
      '<div class="ctx-menu-item" data-ctx="copy">&#128203; Копировать: ' + text.substring(0, 30) + '</div>' +
      '<div class="ctx-menu-sep"></div>' +
      '<div class="ctx-menu-item" data-ctx="avito">&#128270; Найти на Авито</div>' +
      '<div class="ctx-menu-item" data-ctx="meshok">&#128270; Найти на Мешке</div>' +
      '<div class="ctx-menu-item" data-ctx="google">&#128270; Найти в Google</div>' +
      '<div class="ctx-menu-sep"></div>' +
      '<div class="ctx-menu-item" data-ctx="discogs">&#127925; Найти на Discogs</div>';

    document.body.appendChild(menu);

    // Закрываем только СВОЁ меню: при следующем правом клике новое меню
    // уже создано, и старый обработчик не должен его снести
    var myMenu = menu;
    var closeMenu = function() {
      var cur = document.getElementById('ctxMenu');
      if (cur && cur === myMenu) cur.remove();
    };

    var items = menu.querySelectorAll('.ctx-menu-item');
    for (var i = 0; i < items.length; i++) {
      items[i].addEventListener('click', (function(item) {
        return function(ev) {
          ev.stopPropagation();
          var act = item.getAttribute('data-ctx');
          if (act === 'copy') {
            navigator.clipboard.writeText(text).catch(function() {});
          } else if (act === 'avito') {
            window.api.openExternal('https://www.avito.ru/all?q=' + encodeURIComponent(text));
          } else if (act === 'meshok') {
            window.api.openExternal('https://meshok.net/listing?q=' + encodeURIComponent(text));
          } else if (act === 'google') {
            window.api.openExternal('https://www.google.com/search?q=' + encodeURIComponent(text + ' купить'));
          } else if (act === 'discogs') {
            window.api.openExternal('https://www.discogs.com/search/?q=' + encodeURIComponent(text) + '&type=release');
          }
          closeMenu();
        };
      })(items[i]));
    }

    document.addEventListener('click', closeMenu, { once: true });
    document.addEventListener('contextmenu', closeMenu, { once: true });
  });

  // Всплывающее окно с данными TXT при наведении на бейдж TXT на карточке
  var txtPopupEl = null;
  var txtPopupHideTimer = null;

  function hideTxtPopup() {
    if (txtPopupHideTimer) { clearTimeout(txtPopupHideTimer); txtPopupHideTimer = null; }
    if (txtPopupEl) { txtPopupEl.remove(); txtPopupEl = null; }
  }

  function scheduleHideTxtPopup() {
    if (txtPopupHideTimer) clearTimeout(txtPopupHideTimer);
    txtPopupHideTimer = setTimeout(hideTxtPopup, 200);
  }

  function buildTxtPopupHtml(t) {
    var rows = '';
    function row(l, v) {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        rows += '<div class="txt-popup-row"><span>' + l + '</span><b>' + esc(String(v)) + '</b></div>';
      }
    }
    row('Год', t.year || t.yearNum);
    row('Страна', t.country);
    row('Лейбл', t.label);
    row('Формат', t.format);
    row('Жанр', t.genre);
    row('Состояние CD', t.cdCondition);
    row('Полиграфия', t.graphicsCondition);
    row('Кейс', t.caseCondition);
    row('Каталожный №', t.catalogNumber);
    row('Штрихкод', t.barcode);
    row('OBI', t.obi ? 'есть' : '');
    row('Дисков', t.discs > 1 ? t.discs : '');
    row('Издатель', t.publisher);
    row('Редкость', t.rarity);
    var html = rows;
    if (t.musicians) {
      var mu = String(t.musicians);
      if (mu.length > 200) mu = mu.substring(0, 200) + '…';
      html += '<div class="txt-popup-long"><span>Музыканты:</span> ' + esc(mu) + '</div>';
    }
    if (t.tracklist) {
      var tr = String(t.tracklist);
      if (tr.length > 400) tr = tr.substring(0, 400) + '…';
      html += '<div class="txt-popup-long"><span>Трек-лист:</span><br>' + esc(tr) + '</div>';
    }
    // Если структурированных полей нет — показываем сырой текст txt
    if (!html && t.raw) {
      var rawText = String(t.raw).trim();
      if (rawText.length > 900) rawText = rawText.substring(0, 900) + '…';
      html = '<div class="txt-popup-long">' + esc(rawText).replace(/\r?\n/g, '<br>') + '</div>';
    }
    return html || '<div class="txt-popup-row">Нет данных</div>';
  }

  function showTxtPopup(badge, t) {
    hideTxtPopup();
    // HTML формируется «на лету» из актуальных данных TXT
    var el = document.createElement('div');
    el.className = 'txt-popup';
    el.innerHTML = buildTxtPopupHtml(t);
    document.body.appendChild(el);
    txtPopupEl = el;

    // Позиция рядом с бейджем, размеры пропорциональные (em), с учётом краёв окна
    var rect = badge.getBoundingClientRect();
    var pw = el.offsetWidth;
    var ph = el.offsetHeight;
    var left = rect.left;
    var top = rect.bottom + 6;
    if (left + pw > window.innerWidth - 8) left = Math.max(8, window.innerWidth - pw - 8);
    if (top + ph > window.innerHeight - 8) top = Math.max(8, rect.top - ph - 6);
    el.style.left = left + 'px';
    el.style.top = top + 'px';

    el.addEventListener('mouseenter', function() {
      if (txtPopupHideTimer) { clearTimeout(txtPopupHideTimer); txtPopupHideTimer = null; }
    });
    el.addEventListener('mouseleave', scheduleHideTxtPopup);
  }

  document.addEventListener('mouseover', function(e) {
    var badge = e.target && e.target.closest ? e.target.closest('.card-txt-badge') : null;
    if (!badge) return;
    var card = badge.closest('.card');
    if (!card) return;
    var id = card.getAttribute('data-id');
    var t = txtLinks[id];
    if (!t || t.error) return;
    showTxtPopup(badge, t);
  });
  document.addEventListener('mouseout', function(e) {
    var badge = e.target && e.target.closest ? e.target.closest('.card-txt-badge') : null;
    if (badge) scheduleHideTxtPopup();
  });

  // Navigation
  document.querySelectorAll('.nav-btn[data-view]').forEach(function(btn) {
    btn.addEventListener('click', function() { showView(btn.getAttribute('data-view')); });
  });

  // Drag & Drop TXT-файлов + клики + чекбоксы — общие обработчики
  // для основного каталога и подборки
  function attachCatalogHandlers(container) {
    if (!container) return;

    container.addEventListener('dragover', function(e) {
      e.preventDefault();
      var card = e.target.closest('.card');
      if (card) card.style.outline = '2px solid var(--accent)';
    });

    container.addEventListener('dragleave', function(e) {
      var card = e.target.closest('.card');
      if (card) card.style.outline = '';
    });

    container.addEventListener('drop', async function(e) {
      e.preventDefault();
      var card = e.target.closest('.card');
      if (card) card.style.outline = '';
      if (!card) return;

      var pid = card.getAttribute('data-id');
      var files = e.dataTransfer.files;
      if (!files.length) return;

      for (var i = 0; i < files.length; i++) {
        var file = files[i];
        if (!/\.txt$/i.test(file.name)) continue;

        // Читаем файл
        var text = await file.text();
        var data = await window.api.parseTxtAdvanced(''); // Заглушка — парсим из текста
        data.title = text.split('\n')[0] || file.name;
        data.raw = text;

        // Сохраняем привязку
        txtLinks[pid] = data;
        await window.api.saveTxtLink(pid, data);

        // Копируем файл в папку товара
        var prod = allProducts.find(function(p) { return p.id === pid; });
        if (prod) {
          var fn = folderName(prod);
          // Файл уже в памяти, сохраняем через IPC
          await window.api.saveTxtFileToFolder(fn, file.name, text);
        }

        alert('TXT "' + file.name + '" привязан к товару');
      }

      populateFilters();
      renderCatalog();
      renderCollection();
    });

    // Delegated checkbox handler
    container.addEventListener('change', function(e) {
      if (e.target.classList.contains('card-checkbox')) {
        var pid = e.target.getAttribute('data-pid');
        if (e.target.checked) {
          if (selectedItems.indexOf(pid) < 0) selectedItems.push(pid);
        } else {
          selectedItems = selectedItems.filter(function(id) { return id !== pid; });
        }
        updateSelectedCount();
        e.target.closest('.card').classList.toggle('card-checked', e.target.checked);
      }
    });

    // Delegated card click
    container.addEventListener('click', function(e) {
      if (e.target.classList.contains('card-checkbox')) return;
      var card = e.target.closest('.card');
      if (!card) return;
      var pid = card.getAttribute('data-id');
      var prod = allProducts.find(function(p) { return p.id === pid; });
      if (!prod) return;
      if (e.shiftKey) { toggleCompare(prod.id); }
      else { openDetail(prod); }
    });
  }

  attachCatalogHandlers(document.getElementById('catalog'));
  attachCatalogHandlers(document.getElementById('collectionCatalog'));

  // Search & filters
  var t;
  document.getElementById('search').addEventListener('input', function() { clearTimeout(t); t = setTimeout(applyFilters, 200); });
  document.getElementById('search').addEventListener('focus', showSearchHistory);
  document.getElementById('search').addEventListener('blur', function() { setTimeout(function() { var dd = document.getElementById('searchDropdown'); if (dd) dd.remove(); }, 200); });
  ['priceFrom','priceTo','filterCity','filterPhotos','filterYear','filterGenre','filterCountry','filterLabel','filterCondition','filterObi','filterFormat','filterTxt','filterPosition','filterMarket'].forEach(function(id) {
    var el = document.getElementById(id);
    if (el) el.addEventListener(el.tagName==='SELECT'?'change':'input', applyFilters);
  });

  document.getElementById('btnToggleFilters').addEventListener('click', function() {
    document.getElementById('filtersPanel').classList.toggle('hidden');
  });

  // Сортировка
  document.getElementById('sortBy').addEventListener('change', function() {
    currentSort = this.value;
    applyFilters();
  });

  // Переключение вида
  document.getElementById('btnViewToggle').addEventListener('click', function() {
    viewMode = viewMode === 'grid' ? 'list' : 'grid';
    this.textContent = viewMode === 'grid' ? '☰' : '⊞';
    this.title = viewMode === 'grid' ? 'Вид: список' : 'Вид: сетка';
    var catalog = document.getElementById('catalog');
    catalog.classList.toggle('list-view', viewMode === 'list');
  });

  // Переключение темы
  var themeMode = localStorage.getItem('themeMode') || 'auto';
  var savedTheme = localStorage.getItem('theme') || 'dark';

  function getThemeByTime() {
    var h = new Date().getHours();
    return (h >= 7 && h < 21) ? 'light' : 'dark';
  }

  function applyTheme(theme) {
    if (theme === 'light') {
      document.body.classList.add('light-theme');
      document.getElementById('btnTheme').innerHTML = '&#9790; Тёмная тема';
    } else {
      document.body.classList.remove('light-theme');
      document.getElementById('btnTheme').innerHTML = '&#9788; Светлая тема';
    }
  }

  function getThemeLabel() {
    var labels = { auto: 'Авто (' + (getThemeByTime() === 'light' ? 'светлая' : 'тёмная') + ')', light: 'Светлая', dark: 'Тёмная' };
    return labels[themeMode] || labels.auto;
  }

  function updateThemeBtn() {
    document.getElementById('btnTheme').innerHTML = '&#9788; Тема: ' + getThemeLabel();
  }

  // Initial apply
  if (themeMode === 'auto') {
    applyTheme(getThemeByTime());
  } else {
    applyTheme(savedTheme);
  }
  updateThemeBtn();

  // Auto-check every minute
  setInterval(function() {
    if (themeMode === 'auto') {
      applyTheme(getThemeByTime());
      updateThemeBtn();
    }
  }, 60000);

  // Cycle: auto → light → dark → auto
  document.getElementById('btnTheme').addEventListener('click', function() {
    if (themeMode === 'auto') {
      themeMode = 'light';
    } else if (themeMode === 'light') {
      themeMode = 'dark';
    } else {
      themeMode = 'auto';
    }
    localStorage.setItem('themeMode', themeMode);
    localStorage.setItem('theme', themeMode === 'auto' ? getThemeByTime() : themeMode);

    if (themeMode === 'auto') {
      applyTheme(getThemeByTime());
    } else {
      applyTheme(themeMode);
    }
    updateThemeBtn();
  });

  // Выбрать все / снять все
  document.getElementById('btnSelectAll').addEventListener('click', function() {
    if (selectedItems.length === filteredProducts.length) {
      selectedItems = [];
    } else {
      selectedItems = filteredProducts.map(function(p) { return p.id; });
    }
    updateSelectedCount();
    renderCatalog();
  });

  // Поиск дубликатов
  document.getElementById('btnFindDuplicates').addEventListener('click', function() {
    var groups = findDuplicates();
    if (groups.length === 0) {
      alert('Дубликаты не найдены');
      return;
    }
    showDuplicatesModal(groups);
  });

  // Быстрая выборка «Без TXT» (переключатель: повторный клик снимает фильтр)
  document.getElementById('btnNoTxt').addEventListener('click', function() {
    var sel = document.getElementById('filterTxt');
    var btn = this;
    if (sel.value === 'no') {
      sel.value = '';
      btn.classList.remove('active');
    } else {
      sel.value = 'no';
      btn.classList.add('active');
    }
    applyFilters();
  });

  document.getElementById('resetFilters').addEventListener('click', function() {
    ['search','priceFrom','priceTo'].forEach(function(id){document.getElementById(id).value='';});
    ['filterCity','filterPhotos','filterYear','filterGenre','filterCountry','filterLabel','filterCondition','filterObi','filterFormat','filterTxt','filterPosition','filterMarket','sortBy'].forEach(function(id){document.getElementById(id).value='';});
    currentSort = '';
    var btnNoTxt = document.getElementById('btnNoTxt');
    if (btnNoTxt) btnNoTxt.classList.remove('active');
    filteredProducts = allProducts.slice();
    renderCatalog();
  });

  // Compare
  document.getElementById('btnCompare').addEventListener('click', function() {
    if (selectedForCompare.length < 2) return;
    showCompareModal();
  });

  // Compare catalogs
  document.getElementById('btnCompareCatalogs').addEventListener('click', function() {
    showCompareCatalogsModal();
  });

  // Barcode scanner
  document.getElementById('btnBarcodeScan').addEventListener('click', function() {
    startBarcodeScan();
  });

  // Discogs toolbar — search by selected item or open search
  document.getElementById('btnToolbarDiscogs').addEventListener('click', function() {
    if (currentProduct) {
      var txt = txtLinks[currentProduct.id];
      var q = (txt && txt.catalogNumber) ? txt.catalogNumber : currentProduct.title;
      window.api.openExternal('https://www.discogs.com/search/?q=' + encodeURIComponent(q) + '&type=release');
    } else {
      window.api.openExternal('https://www.discogs.com/search/?type=release');
    }
  });

  // Export selected
  document.getElementById('btnExportSelected').addEventListener('click', async function() {
    if (!selectedItems.length) { alert('Выбери товары галочками'); return; }
    try {
      var result = await window.api.exportPhotos(selectedItems.slice());
      if (result && result.message) alert(result.message);
    } catch(e) { alert('Ошибка: ' + e.message); }
  });

  // Export selected PDF
  document.getElementById('btnExportSelectedPdf').addEventListener('click', async function() {
    if (!selectedItems.length) { alert('Выбери товары галочками'); return; }
    try {
      var result = await window.api.exportPdf(selectedItems.slice());
      if (result && result.message) alert(result.message);
    } catch(e) { alert('Ошибка: ' + e.message); }
  });

  // Export selected CSV
  document.getElementById('btnExportSelectedCsv').addEventListener('click', async function() {
    if (!selectedItems.length) { alert('Выбери товары галочками'); return; }
    try {
      var result = await window.api.exportExcel(selectedItems.slice());
      if (result && result.message) alert(result.message);
    } catch(e) { alert('Ошибка: ' + e.message); }
  });

  // Export selected XLSX (настоящий Excel)
  document.getElementById('btnExportSelectedXlsx').addEventListener('click', async function() {
    if (!selectedItems.length) { alert('Выбери товары галочками'); return; }
    try {
      var result = await window.api.exportXlsx(selectedItems.slice());
      if (result && result.message) alert(result.message);
    } catch(e) { alert('Ошибка: ' + e.message); }
  });

  // Скачивание фото прямо из приложения (для выбранных или всех товаров)
  document.getElementById('btnDownloadPhotos').addEventListener('click', async function() {
    var ids = selectedItems.length ? selectedItems.slice() : null;
    var scope = ids ? ('выбранных товаров: ' + ids.length) : 'ВСЕХ товаров каталога';
    if (!confirm('Скачать фото для ' + scope + '?\n\nУже скачанные фото будут пропущены.')) return;

    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);z-index:9999;display:flex;align-items:center;justify-content:center;';
    overlay.innerHTML = '<div style="background:var(--bg-secondary);border:1px solid var(--accent);border-radius:12px;padding:30px 40px;text-align:center;min-width:380px;">' +
      '<div style="font-size:16px;font-weight:600;color:var(--accent);margin-bottom:12px;">&#128229; Скачивание фото</div>' +
      '<div id="dlProgress" style="font-size:13px;color:var(--text-secondary);margin-bottom:8px;">Подготовка...</div>' +
      '<div style="height:6px;background:var(--bg-primary);border-radius:3px;overflow:hidden;margin-bottom:10px;"><div id="dlBar" style="height:100%;background:var(--accent);width:0%;transition:width 0.3s;border-radius:3px;"></div></div>' +
      '<div id="dlStats" style="font-size:11px;color:var(--text-secondary);"></div></div>';
    document.body.appendChild(overlay);

    var offProgress = window.api.onDownloadProgress ? window.api.onDownloadProgress(function(d) {
      var pr = document.getElementById('dlProgress');
      var bar = document.getElementById('dlBar');
      var st = document.getElementById('dlStats');
      if (pr) pr.textContent = d.current + '/' + d.total + ': ' + d.title;
      if (bar && d.total) bar.style.width = Math.round(d.current / d.total * 100) + '%';
      if (st) st.textContent = 'Скачано: ' + d.downloaded + ' | Пропущено: ' + d.skipped + ' | Ошибок: ' + d.failed;
    }) : null;

    try {
      var result = await window.api.downloadPhotos(ids);
      if (offProgress) offProgress();
      overlay.remove();
      if (result && result.success) {
        alert('Скачивание завершено!\n\nСкачано: ' + result.downloaded + '\nПропущено (уже были): ' + result.skipped + '\nОшибок: ' + result.failed);
        renderCatalog();
      } else {
        alert('Ошибка: ' + ((result && result.error) || 'неизвестна'));
      }
    } catch (e) {
      if (offProgress) offProgress();
      overlay.remove();
      alert('Ошибка: ' + e.message);
    }
  });

  // Collection actions
  document.getElementById('btnCollExportPhotos').addEventListener('click', async function() {
    if (!collection.items.length) return;
    await window.api.exportPhotos(collection.items);
  });
  document.getElementById('btnCollExportExcel').addEventListener('click', async function() {
    var ids = collection.items.length ? collection.items : selectedForCompare;
    if (!ids.length) { alert('Подборка пуста'); return; }
    await window.api.exportExcel(ids);
  });
  document.getElementById('btnCollExportPdf').addEventListener('click', async function() {
    var ids = collection.items.length ? collection.items : selectedForCompare;
    if (!ids.length) { alert('Подборка пуста'); return; }
    var result = await window.api.exportPdf(ids);
    if (result && result.message) alert(result.message);
  });
  document.getElementById('btnCollCatalogPdf').addEventListener('click', async function() {
    if (!collection.items.length) { alert('Подборка пуста'); return; }
    this.disabled = true;
    var oldText = this.innerHTML;
    this.innerHTML = '&#9203; Генерация каталога...';
    try {
      var result = await window.api.exportCatalogPdf(collection.items.slice());
      if (result && result.message) alert(result.message);
    } catch (e) {
      alert('Ошибка: ' + e.message);
    } finally {
      this.disabled = false;
      this.innerHTML = oldText;
    }
  });
  document.getElementById('btnCollExportDiscogs').addEventListener('click', async function() {
    var ids = collection.items;
    if (!ids.length) { alert('Подборка пуста'); return; }
    if (!confirm('Экспортировать ' + ids.length + ' товаров в Discogs?\n\nСоздастся папка "Avito Import" в твоей коллекции.')) return;
    var result = await window.api.exportToDiscogs(ids);
    if (result && result.error) {
      alert('Ошибка: ' + result.error);
    } else if (result && result.success) {
      alert('Экспорт завершён!\n\nДобавлено: ' + result.added + '\nПропущено (нет release_id): ' + result.skipped + '\nОшибок: ' + result.errors + '\n\nПапка: ' + result.folder);
    }
  });
  document.getElementById('btnCollPrint').addEventListener('click', function() {
    window.print();
  });
  document.getElementById('btnCollClear').addEventListener('click', async function() {
    if (!confirm('Очистить подборку?')) return;
    collection.items = [];
    await window.api.saveCollection(collection);
    updateCollCount();
    renderCollection();
  });

  // Проверка цен на Avito (ручной запуск)
  document.getElementById('btnCheckPrices').addEventListener('click', function() { runPriceCheck(false); });

  // Массовая сверка с рыночными ценами Discogs
  document.getElementById('btnUpdateMarket').addEventListener('click', async function() {
    if (!confirm('Сверить цены всего каталога с рынком Discogs?\n\nДля каждого товара будет найден релиз и минимальная цена продажи. Скорость ~1 товар в 2 сек (лимит Discogs).')) return;

    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);z-index:9999;display:flex;align-items:center;justify-content:center;';
    overlay.innerHTML = '<div style="background:var(--bg-secondary);border:1px solid var(--accent);border-radius:12px;padding:30px 40px;text-align:center;min-width:380px;">' +
      '<div style="font-size:16px;font-weight:600;color:var(--accent);margin-bottom:12px;">&#127757; Сверка с рынком Discogs</div>' +
      '<div id="mcProgress" style="font-size:13px;color:var(--text-secondary);margin-bottom:8px;">Подготовка...</div>' +
      '<div style="height:6px;background:var(--bg-primary);border-radius:3px;overflow:hidden;margin-bottom:10px;"><div id="mcBar" style="height:100%;background:var(--accent);width:0%;transition:width 0.3s;border-radius:3px;"></div></div>' +
      '<div id="mcStats" style="font-size:11px;color:var(--text-secondary);"></div></div>';
    document.body.appendChild(overlay);

    var offProgress = window.api.onMarketProgress ? window.api.onMarketProgress(function(d) {
      var pr = document.getElementById('mcProgress');
      var bar = document.getElementById('mcBar');
      var st = document.getElementById('mcStats');
      if (pr) pr.textContent = d.current + '/' + d.total + ': ' + d.title;
      if (bar && d.total) bar.style.width = Math.round(d.current / d.total * 100) + '%';
      if (st) st.textContent = 'Найдено: ' + d.updated + ' | Не найдено/ошибок: ' + d.failed;
    }) : null;

    try {
      var result = await window.api.updateMarketPrices();
      if (offProgress) offProgress();
      overlay.remove();

      if (!result || !result.success) {
        alert('Ошибка: ' + ((result && result.error) || 'неизвестна'));
        return;
      }

      marketCache = await window.api.getMarketCache();
      applyFilters();

      var msg = 'Сверка с рынком завершена\n\n';
      msg += 'Найдено рыночных цен: ' + result.updated + ' из ' + result.total + '\n';
      if (result.failed) msg += 'Не найдено / ошибок: ' + result.failed + '\n';
      if (result.aborted) msg += '\n⚠ Discogs ограничил запросы — сверка остановлена досрочно. Результаты сохранены, можно продолжить позже.';
      msg += '\n\nБейджи «ниже/выше рынка» уже на карточках.';
      alert(msg);
    } catch (e) {
      if (offProgress) offProgress();
      overlay.remove();
      alert('Ошибка: ' + e.message);
    }
  });

  // Refresh
  document.getElementById('btnRefresh').addEventListener('click', async function() {
    allProducts = await window.api.getProducts();
    txtLinks = await window.api.getTxtLinks();
    notes = await window.api.getNotes();
    collection = await window.api.getCollection();
    filteredProducts = allProducts.slice();
    populateFilters(); renderCatalog(); updateCollCount();
  });

  // Import JSON
  document.getElementById('btnImport').addEventListener('click', async function() {
    var result = await window.api.importData();
    if (result.success) {
      allProducts = await window.api.getProducts();
      filteredProducts = allProducts.slice();
      if (settings.autoCopyTxt && settings.txtFolder) {
        var cr = await window.api.autoCopyTxtOnImport(allProducts);
        if (cr && cr.copied > 0) result.message += '\n' + cr.message;
      }
      populateFilters(); renderCatalog();
      alert(result.message);
    } else if (result.message !== 'Отменено') alert(result.message);
  });

  // Import CSV/Excel
  document.getElementById('btnImportCsv').addEventListener('click', async function() {
    var result = await window.api.importCsvExcel();
    if (result && result.canceled) return;
    if (result && result.error) {
      alert('Ошибка: ' + result.error);
    } else if (result && result.success) {
      allProducts = await window.api.getProducts();
      filteredProducts = allProducts.slice();
      populateFilters(); renderCatalog();
      alert('Импортировано: ' + result.imported + ' товаров\nВсего в каталоге: ' + result.total);
    }
  });

  // Import TXT folder
  document.getElementById('btnImportTxt').addEventListener('click', async function() {
    var results = await window.api.importTxtFolder();
    if (!results || !results.length) return;
    var added = 0;
    for (var i = 0; i < results.length; i++) {
      var r = results[i];
      if (r.error || !r.data || !r.data.title) continue;
      var txtTitle = r.data.title.toLowerCase().replace(/[^a-zа-я0-9]/gi, '');
      for (var j = 0; j < allProducts.length; j++) {
        var pt = allProducts[j].title.toLowerCase().replace(/[^a-zа-я0-9]/gi, '');
        if (pt === txtTitle || pt.indexOf(txtTitle) >= 0 || txtTitle.indexOf(pt) >= 0) {
          if (!hasTxt(allProducts[j].id)) {
            txtLinks[allProducts[j].id] = r.data;
            await window.api.saveTxtLink(allProducts[j].id, r.data);
            added++;
          }
          break;
        }
      }
    }
    populateFilters(); renderCatalog();
    alert('TXT: ' + results.length + ', привязано: ' + added);
  });

  // Auto-link TXT
  document.getElementById('btnAutoLink').addEventListener('click', async function() {
    if (!confirm('Выбери папку с TXT. Система сравнит названия и привяжет.')) return;
    var result = await window.api.autoLinkTxt();
    if (result && result.success) {
      txtLinks = await window.api.getTxtLinks();
      populateFilters(); renderCatalog();
      alert(result.message);
    } else if (result && result.message !== 'Отменено') alert(result.message);
  });

  // Attach TXT
  document.getElementById('btnAttachTxt').addEventListener('click', async function() {
    if (!currentProduct) return;
    var txtPath = await window.api.selectTxt();
    if (!txtPath) return;
    var data = await window.api.parseTxtAdvanced(txtPath);
    if (data.error) { alert('Ошибка: ' + data.error); return; }
    txtLinks[currentProduct.id] = data;
    await window.api.saveTxtLink(currentProduct.id, data);
    populateFilters(); updateTxtSection(currentProduct.id); renderCatalog();
  });

  // Remove TXT
  document.getElementById('btnRemoveTxt').addEventListener('click', async function() {
    if (!currentProduct || !confirm('Удалить привязку?')) return;
    delete txtLinks[currentProduct.id];
    await window.api.removeTxtLink(currentProduct.id);
    updateTxtSection(currentProduct.id); renderCatalog();
  });

  // Save note
  document.getElementById('btnSaveNote').addEventListener('click', async function() {
    if (!currentProduct) return;
    notes[currentProduct.id] = document.getElementById('noteText').value;
    await window.api.saveNote(currentProduct.id, notes[currentProduct.id]);
    alert('Заметка сохранена');
  });

  // Settings
  document.getElementById('btnSelectTxtFolder').addEventListener('click', async function() {
    var folder = await window.api.selectTxtFolder();
    if (folder) { document.getElementById('settingTxtFolder').value = folder; settings.txtFolder = folder; }
  });
  document.getElementById('btnSelectErrorLogFolder').addEventListener('click', async function() {
    var folder = await window.api.selectFolder();
    if (folder) { document.getElementById('settingErrorLogFolder').value = folder; settings.errorLogFolder = folder; }
  });
  document.getElementById('btnSaveSettings').addEventListener('click', async function() {
    settings.txtFolder = document.getElementById('settingTxtFolder').value;
    settings.autoCopyTxt = document.getElementById('settingAutoCopy').checked;
    settings.discogsToken = document.getElementById('settingDiscogsToken').value;
    settings.errorLogFolder = document.getElementById('settingErrorLogFolder').value;
    settings.aiProvider = document.getElementById('settingAiProvider').value;
    settings.aiKey = document.getElementById('settingAiKey').value;
    stashAiModelSelection(settings);
    settings.aiRelayUrl = document.getElementById('settingAiRelay').value.trim();
    settings.autoCheckPrices = document.getElementById('settingAutoCheckPrices').checked;
    await window.api.saveSettings(settings);
    document.getElementById('settingsStatus').textContent = 'Сохранено';
    setTimeout(function(){document.getElementById('settingsStatus').textContent='';},2000);
  });

  // AI: переключение провайдера и проверка ключа
  document.getElementById('settingAiProvider').addEventListener('change', function() {
    toggleAiModelRow();
    document.getElementById('aiCheckStatus').textContent = '';
  });
  // Кнопка «🔄 Модели ключа»: полный живой список от Google
  document.getElementById('btnRefreshAiModels').addEventListener('click', async function() {
    var status = document.getElementById('aiCheckStatus');
    settings.aiKey = document.getElementById('settingAiKey').value;
    settings.aiRelayUrl = document.getElementById('settingAiRelay').value.trim();
    if (!settings.aiKey) {
      status.style.color = '#f0883e';
      status.textContent = 'Сначала вставь API-ключ выше.';
      return;
    }
    await window.api.saveSettings(settings);
    status.style.color = '';
    status.textContent = 'Запрашиваю список у Google...';
    var ok = await refreshAiModelList();
    var cnt = document.getElementById('settingAiModel').options.length;
    if (ok) {
      status.style.color = '#3fb950';
      status.textContent = 'Живой список: ' + cnt + ' моделей доступно ключу';
    } else {
      status.style.color = '#f0883e';
      status.textContent = 'Google не отдал список (проверь ключ/сеть). Показан встроенный список: ' + cnt;
    }
  });
  document.getElementById('btnCheckAiKey').addEventListener('click', async function() {
    var status = document.getElementById('aiCheckStatus');
    // Сначала сохраняем введённые значения, чтобы проверка шла по ним
    settings.aiProvider = document.getElementById('settingAiProvider').value;
    settings.aiKey = document.getElementById('settingAiKey').value;
    stashAiModelSelection(settings);
    settings.aiRelayUrl = document.getElementById('settingAiRelay').value.trim();
    await window.api.saveSettings(settings);
    status.style.color = '';
    status.textContent = 'Проверяю...';
    var result = await window.api.checkAiKey();
    if (result && result.ok) {
      status.style.color = '#4caf50';
      status.textContent = result.message;
      // Если приложение автоматически заменило модель — отражаем это в настройках
      if (result.model) {
        if (settings.aiProvider === 'openrouter') settings.aiModelOpenRouter = result.model;
        else settings.aiModel = result.model;
        await window.api.saveSettings(settings);
      }
      refreshAiModelList();
    } else {
      status.style.color = '#ff6b6b';
      status.textContent = (result && result.error) ? result.error : 'Неизвестная ошибка';
    }
  });

  // Бэкап
  document.getElementById('btnBackup').addEventListener('click', async function() {
    var result = await window.api.backupData();
    if (result && result.message) alert(result.message);
  });
  document.getElementById('btnRestore').addEventListener('click', async function() {
    if (!confirm('Восстановить данные из бэкапа? Текущие данные будут заменены!')) return;
    var result = await window.api.restoreData();
    if (result && result.success) {
      allProducts = await window.api.getProducts();
      txtLinks = await window.api.getTxtLinks();
      notes = await window.api.getNotes();
      collection = await window.api.getCollection();
      settings = await window.api.getSettings();
      filteredProducts = allProducts.slice();
      populateFilters();
      renderCatalog();
      loadSettingsUI();
      alert(result.message);
    } else if (result && result.message) {
      alert(result.message);
    }
  });

  // Modal close
  document.getElementById('modal').addEventListener('click', function(e) {
    if (e.target === this || e.target.classList.contains('modal-overlay')) closeModal();
  });
  document.getElementById('compareModal').addEventListener('click', function(e) {
    if (e.target === this || e.target.classList.contains('modal-overlay')) this.classList.add('hidden');
  });
  document.getElementById('barcodeModal').addEventListener('click', function(e) {
    if (e.target === this || e.target.classList.contains('modal-overlay')) {
      this.classList.add('hidden');
      stopBarcodeScan();
    }
  });
  document.querySelector('.modal-close').addEventListener('click', closeModal);
  document.querySelector('.gallery-prev').addEventListener('click', function() { goTo(galleryIndex - 1); });
  document.querySelector('.gallery-next').addEventListener('click', function() { goTo(galleryIndex + 1); });
  document.addEventListener('keydown', function(e) {
    // Модальное окно деталей
    if (!document.getElementById('modal').classList.contains('hidden')) {
      var tag = e.target.tagName;
      var typing = tag === 'INPUT' || tag === 'TEXTAREA' || e.target.contentEditable === 'true';
      if (e.key === 'Escape') closeModal();
      if (!typing) {
        if (e.key === 'ArrowLeft') goTo(galleryIndex - 1);
        if (e.key === 'ArrowRight') goTo(galleryIndex + 1);
      }
      return;
    }

    // Сканер штрихкодов
    if (!document.getElementById('barcodeModal').classList.contains('hidden')) {
      if (e.key === 'Escape') {
        document.getElementById('barcodeModal').classList.add('hidden');
        stopBarcodeScan();
      }
      return;
    }

    // Модальное окно сравнения
    if (!document.getElementById('compareModal').classList.contains('hidden')) {
      if (e.key === 'Escape') document.getElementById('compareModal').classList.add('hidden');
      return;
    }

    // Глобальные шорткаты (только когда нет модалок)
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.contentEditable === 'true') return;

    if (e.key === 'f' || e.key === 'F') {
      document.getElementById('search').focus();
      e.preventDefault();
    }
    if (e.key === 'a' || e.key === 'A') {
      document.getElementById('btnSelectAll').click();
      e.preventDefault();
    }
    if (e.key === 'e' || e.key === 'E') {
      if (selectedItems.length > 0) document.getElementById('btnExportSelected').click();
      e.preventDefault();
    }
    if (e.key === 'p' || e.key === 'P') {
      showView('catalog');
      e.preventDefault();
    }
    if (e.key === '1') showView('catalog');
    if (e.key === '2') showView('collection');
    if (e.key === '3') showView('stats');
    if (e.key === '4') showView('settings');
  });
}

// ===== ПРОВЕРКА ЦЕН НА AVITO =====
async function runPriceCheck(isAuto) {
  if (!isAuto) {
    if (!confirm('Проверить актуальные цены на Avito для всего каталога?\n\nИстория цен обновится автоматически. Это может занять несколько минут.')) return;
  }

  var overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);z-index:9999;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = '<div style="background:var(--bg-secondary);border:1px solid var(--accent);border-radius:12px;padding:30px 40px;text-align:center;min-width:380px;">' +
    '<div style="font-size:16px;font-weight:600;color:var(--accent);margin-bottom:12px;">&#128201; Проверка цен</div>' +
    '<div id="pcProgress" style="font-size:13px;color:var(--text-secondary);margin-bottom:8px;">Подготовка...</div>' +
    '<div style="height:6px;background:var(--bg-primary);border-radius:3px;overflow:hidden;margin-bottom:10px;"><div id="pcBar" style="height:100%;background:var(--accent);width:0%;transition:width 0.3s;border-radius:3px;"></div></div>' +
    '<div id="pcStats" style="font-size:11px;color:var(--text-secondary);"></div></div>';
  document.body.appendChild(overlay);

  var offProgress = window.api.onPriceCheckProgress ? window.api.onPriceCheckProgress(function(d) {
    var pr = document.getElementById('pcProgress');
    var bar = document.getElementById('pcBar');
    var st = document.getElementById('pcStats');
    if (pr) pr.textContent = d.current + '/' + d.total + ': ' + d.title;
    if (bar && d.total) bar.style.width = Math.round(d.current / d.total * 100) + '%';
    if (st) st.textContent = 'Проверено: ' + d.checked + ' | Изменилось: ' + d.changed + ' | Ошибок: ' + d.errors;
  }) : null;

  try {
    var result = await window.api.checkPrices();
    if (offProgress) offProgress();
    overlay.remove();

    if (!result || !result.success) {
      if (!isAuto) alert('Ошибка: ' + ((result && result.error) || 'неизвестна'));
      return;
    }

    // Обновляем каталог и бейджи снижения
    if (result.changed > 0) {
      allProducts = await window.api.getProducts();
      priceDrops = await window.api.getPriceDrops();
      applyFilters();
    } else {
      priceDrops = await window.api.getPriceDrops();
      renderCatalog();
    }

    // В авто-режиме показываем отчёт только если есть изменения или блокировка
    if (isAuto && result.changed === 0 && !result.aborted) return;

    var msg = 'Проверка цен завершена\n\n';
    msg += 'Проверено: ' + result.checked + ' из ' + result.total + '\n';
    msg += 'Цена изменилась: ' + result.changed + '\n';
    if (result.drops.length) {
      msg += '\nПОДЕШЕВЕЛИ (' + result.drops.length + '):\n';
      result.drops.slice(0, 10).forEach(function(d) {
        msg += '↓ ' + d.title.substring(0, 40) + ': ' + d.oldPrice + ' → ' + d.newPrice + ' ₽\n';
      });
    }
    if (result.raises.length) msg += '\nПодорожали: ' + result.raises.length + '\n';
    if (result.errors) msg += '\nОшибок запросов: ' + result.errors + '\n';
    if (result.aborted) msg += '\n⚠ Проверка остановлена досрочно. Если Avito показывает капчу — при следующем запуске откроется окно Avito: пройдите проверку «я не робот» один раз, дальше проверка пойдёт сама (сессия запоминается).';
    alert(msg);
  } catch (e) {
    if (offProgress) offProgress();
    overlay.remove();
    if (!isAuto) alert('Ошибка: ' + e.message);
  }
}

function showCompareModal() {
  var modal = document.getElementById('compareModal');
  var el = document.getElementById('compareContent');
  var title = modal.querySelector('h2');
  if (title) title.innerHTML = '&#9878; Сравнение релизов';
  var products = selectedForCompare.map(function(id) { return allProducts.find(function(p){return p.id===id;}); }).filter(Boolean);
  var rows = [
    {l:'Цена',fn:function(p){return p.price}},{l:'Город',fn:function(p){return p.location}},
    {l:'Кол-во',fn:function(p){return p.quantity}},{l:'Жанр',fn:function(p){var t=txtLinks[p.id];return t?t.genre:''}},
    {l:'Год',fn:function(p){var t=txtLinks[p.id];return t?t.year:''}},{l:'Страна',fn:function(p){var t=txtLinks[p.id];return t?t.country:''}},
    {l:'Лейбл',fn:function(p){var t=txtLinks[p.id];return t?t.label:''}},{l:'Состояние',fn:function(p){var t=txtLinks[p.id];return t?t.cdCondition:''}},
    {l:'OBI',fn:function(p){var t=txtLinks[p.id];return t&&t.obi?'Да':'Нет'}},{l:'Каталог',fn:function(p){var t=txtLinks[p.id];return t?t.catalogNumber:''}}
  ];
  var html = '<table class="compare-table"><tr><th></th>';
  products.forEach(function(p){html+='<th>'+esc(p.title)+'</th>';});
  html += '</tr>';
  rows.forEach(function(r){html+='<tr><td class="compare-label">'+r.l+'</td>';products.forEach(function(p){html+='<td>'+esc(r.fn(p))+'</td>';});html+='</tr>';});
  html += '</table>';
  el.innerHTML = html;
  modal.classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modal').classList.add('hidden');
}

function showListingModal(text) {
  var existing = document.getElementById('listingModal');
  if (existing) existing.remove();

  var overlay = document.createElement('div');
  overlay.id = 'listingModal';
  overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.7);z-index:10000;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(4px);';

  var box = document.createElement('div');
  box.style.cssText = 'background:#1a1a2e;border:1px solid var(--border);border-radius:12px;width:520px;max-height:80vh;display:flex;flex-direction:column;box-shadow:0 16px 48px rgba(0,0,0,0.5);';

  box.innerHTML =
    '<div style="padding:14px 18px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;">' +
      '<span style="font-size:14px;font-weight:600;color:var(--accent);">&#128221; Описание для Avito</span>' +
      '<button id="closeListingModal" style="background:none;border:none;color:var(--text-secondary);font-size:20px;cursor:pointer;padding:4px 8px;">&times;</button>' +
    '</div>' +
    '<textarea id="listingTextArea" style="flex:1;margin:12px 16px;padding:12px;border:1px solid var(--border);border-radius:6px;background:var(--bg-primary);color:var(--text-primary);font-size:12px;font-family:inherit;resize:none;min-height:250px;line-height:1.5;">' + esc(text) + '</textarea>' +
    '<div style="padding:10px 16px;border-top:1px solid var(--border);display:flex;gap:8px;justify-content:flex-end;">' +
      '<button id="copyListingBtn" class="btn-action btn-accent">&#128203; Копировать</button>' +
      '<button id="closeListingBtn" class="btn-action">Закрыть</button>' +
    '</div>';

  overlay.appendChild(box);
  document.body.appendChild(overlay);

  document.getElementById('closeListingModal').onclick = function() { overlay.remove(); };
  document.getElementById('closeListingBtn').onclick = function() { overlay.remove(); };
  overlay.onclick = function(e) { if (e.target === overlay) overlay.remove(); };

  document.getElementById('copyListingBtn').onclick = function() {
    var ta = document.getElementById('listingTextArea');
    ta.select();
    navigator.clipboard.writeText(ta.value).then(function() {
      document.getElementById('copyListingBtn').innerHTML = '&#10004; Скопировано!';
      setTimeout(function() {
        document.getElementById('copyListingBtn').innerHTML = '&#128203; Копировать';
      }, 2000);
    }).catch(function() {
      document.execCommand('copy');
      document.getElementById('copyListingBtn').innerHTML = '&#10004; Скопировано!';
      setTimeout(function() {
        document.getElementById('copyListingBtn').innerHTML = '&#128203; Копировать';
      }, 2000);
    });
  };

  document.getElementById('listingTextArea').focus();
  document.getElementById('listingTextArea').select();
}

// ===== COMPARE CATALOGS =====
async function showCompareCatalogsModal() {
  var sourceFolder = await window.api.selectFolder();
  if (!sourceFolder) return;

  var overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);z-index:9999;display:flex;align-items:center;justify-content:center;';
  var box = document.createElement('div');
  box.style.cssText = 'background:var(--bg-secondary);border:1px solid var(--accent);border-radius:12px;padding:30px 40px;text-align:center;min-width:350px;';
  box.innerHTML = '<div style="font-size:16px;font-weight:600;color:var(--accent);margin-bottom:12px;">&#128269; Сравнение каталогов</div>' +
    '<div id="compareProgress" style="font-size:13px;color:var(--text-secondary);">Анализ папки...</div>';
  overlay.appendChild(box);
  document.body.appendChild(overlay);

  var result = await window.api.compareCatalogs(sourceFolder);
  document.body.removeChild(overlay);

  if (result && result.error) {
    alert('Ошибка: ' + result.error);
    return;
  }

  // Show results in compare modal
  var modal = document.getElementById('compareModal');
  var el = document.getElementById('compareContent');
  var title = modal.querySelector('h2');
  if (title) title.innerHTML = '&#128194; Сравнение каталогов';

  var html = '<div class="catalog-compare-result">';
  html += '<div class="compare-stats">';
  html += '<div class="compare-stat"><span class="compare-stat-num">' + result.total + '</span><span class="compare-stat-label">В локальной папке</span></div>';
  html += '<div class="compare-stat good"><span class="compare-stat-num">' + result.found + '</span><span class="compare-stat-label">Есть на Авито</span></div>';
  html += '<div class="compare-stat bad"><span class="compare-stat-num">' + result.missing + '</span><span class="compare-stat-label">Нет на Авито</span></div>';
  html += '</div>';

  // Мягкие совпадения (по исполнителю и альбому) — показываем, с чем совпало
  var looseMatches = (result.matchDetails || []).filter(function(d) { return d.mode === 'loose'; });
  if (looseMatches.length > 0) {
    html += '<div class="compare-missing-header" style="color:var(--accent);">&#127919; Совпадения по исполнителю и альбому (' + looseMatches.length + '):</div>';
    html += '<div class="compare-missing-list">';
    looseMatches.forEach(function(d) {
      html += '<div class="compare-missing-item" style="color:var(--text-secondary);">' +
        esc(d.folder) + ' &rarr; <b style="color:var(--text-primary);">' + esc(d.product) + '</b>' +
        ' <span style="opacity:0.7;">(' + Math.round(d.score * 100) + '%)</span></div>';
    });
    html += '</div>';
  }

  if (result.missingItems && result.missingItems.length > 0) {
    html += '<div class="compare-missing-header">&#9888; Отсутствуют на Авито (' + result.missingItems.length + '):</div>';
    html += '<div class="compare-missing-toolbar">' +
      '<label class="compare-missing-all"><input type="checkbox" id="chkMissingAll" checked> выбрать все</label>' +
      '<span class="compare-missing-selnum">Выбрано: <b id="missingSelCount">' + result.missingItems.length + '</b></span>' +
      '</div>';
    html += '<div class="compare-missing-list">';
    result.missingItems.forEach(function(item, idx) {
      html += '<label class="compare-missing-item compare-missing-item-check">' +
        '<input type="checkbox" class="chk-missing" data-idx="' + idx + '" checked>' +
        '<span class="compare-missing-name">' + esc(item) + '</span>' +
        '</label>';
    });
    html += '</div>';
    html += '<button id="btnCopyMissing" class="btn-action btn-accent" style="margin-top:12px;">&#128193; Копировать выбранные (<span id="copySelNum">' + result.missingItems.length + '</span>) в папку</button>';
    html += '<div id="copyResult" style="margin-top:8px;font-size:12px;"></div>';
  } else {
    html += '<div style="padding:20px;color:var(--accent);font-size:14px;">&#10004; Все товары из локальной папки есть на Авито!</div>';
  }

  html += '</div>';
  el.innerHTML = html;
  modal.classList.remove('hidden');

  // Copy button handler
  if (result.missingItems && result.missingItems.length > 0) {
    // Выбор папок для копирования: галочки + «выбрать все»
    var chkAll = document.getElementById('chkMissingAll');
    var boxes = Array.prototype.slice.call(document.querySelectorAll('.chk-missing'));
    function refreshSelCount() {
      var n = boxes.filter(function(b) { return b.checked; }).length;
      document.getElementById('missingSelCount').textContent = n;
      document.getElementById('copySelNum').textContent = n;
      chkAll.checked = (n === boxes.length);
    }
    chkAll.onchange = function() {
      boxes.forEach(function(b) { b.checked = chkAll.checked; });
      refreshSelCount();
    };
    boxes.forEach(function(b) { b.onchange = refreshSelCount; });

    document.getElementById('btnCopyMissing').onclick = async function() {
      // Копируем только отмеченные папки
      var itemsToCopy = result.missingItems.filter(function(_, i) { return boxes[i].checked; });
      if (itemsToCopy.length === 0) {
        alert('Не выбрано ни одной папки для копирования.');
        return;
      }
      var outputFolder = await window.api.selectFolder();
      if (!outputFolder) return;
      this.textContent = 'Копирование...';
      this.disabled = true;

      // Прогресс-бар копирования
      document.getElementById('copyResult').innerHTML =
        '<div class="copy-progress-wrap">' +
        '<div class="copy-progress-track"><div id="copyProgressBar" class="copy-progress-bar"></div></div>' +
        '<div id="copyProgressText" class="copy-progress-text">Подготовка...</div></div>';

      var unsubscribe = window.api.onCopyProgress(function(p) {
        var bar = document.getElementById('copyProgressBar');
        var txt = document.getElementById('copyProgressText');
        if (!bar || !txt) return;
        var pct = p.total > 0 ? Math.round(p.current / p.total * 100) : 0;
        bar.style.width = pct + '%';
        txt.textContent = p.done
          ? 'Завершено: ' + p.current + ' файлов'
          : (p.current + ' / ' + p.total + ' файлов' + (p.name ? ' — ' + p.name : ''));
      });

      var copyResult;
      try {
        copyResult = await window.api.copyMissingToFolder(sourceFolder, itemsToCopy, outputFolder);
      } finally {
        if (unsubscribe) unsubscribe();
      }

      if (copyResult && copyResult.success) {
        document.getElementById('copyResult').innerHTML = '&#10004; Скопировано: ' + copyResult.copied + ' папок (' + copyResult.filesCopied + ' файлов)';
        this.textContent = '&#10004; Готово';
      } else {
        document.getElementById('copyResult').innerHTML = '&#10008; Ошибка: ' + ((copyResult && copyResult.error) || 'неизвестна');
        this.textContent = 'Повторить';
        this.disabled = false;
      }
    };
  }
}

// ===== SMART DUPLICATE DETECTION =====
// Логика вынесена в renderer/dup-detector.js (window.DupDetector) — тот же модуль
// прогоняет scripts/test-duplicates.js. Дубликатом считается ТОЛЬКО:
// а) совпал валидный каталожный номер; б) совпал артист И альбом; в) названия равны.
// Разный артист — никогда не дубликат.
function findDuplicates() {
  return DupDetector.findDuplicates(allProducts, txtLinks);
}

function showDuplicatesModal(groups) {
  var modal = document.getElementById('compareModal');
  var el = document.getElementById('compareContent');
  var html = '<div class="duplicates-list">';

  groups.forEach(function(group, gi) {
    html += '<div class="dup-group">';
    html += '<div class="dup-group-header">Дубликат #' + (gi + 1) + ' (' + group.length + ' шт.)</div>';
    group.forEach(function(item) {
      var p = item.p;
      var t = txtLinks[p.id];
      html += '<div class="dup-item" data-id="' + p.id + '">';
      if (p.photos && p.photos[0]) {
        html += '<img class="dup-img" src="' + p.photos[0] + '">';
      }
      html += '<div class="dup-info">';
      html += '<div class="dup-title">' + esc(p.title) + '</div>';
      html += '<div class="dup-meta">' + esc(p.price) + ' · ' + esc(p.location || '') + '</div>';
      // Год и кат. № из TXT для визуальной сверки
      var facts = [];
      if (t && t.year) facts.push('Год: ' + esc(t.year));
      if (t && t.catalogNumber) facts.push('Кат: ' + esc(t.catalogNumber));
      if (facts.length) html += '<div class="dup-meta">' + facts.join(' · ') + '</div>';
      // Причина попадания в группу («один кат. №» / «похожие названия: 92%» / «одинаковые названия»)
      if (item.reason) html += '<div class="dup-meta" style="color:var(--accent);">&#128205; Причина: ' + esc(item.reason) + '</div>';
      html += '</div>';
      html += '<button class="btn-small btn-danger dup-delete-btn" data-id="' + p.id + '">Удалить</button>';
      html += '</div>';
    });
    html += '</div>';
  });

  html += '</div>';
  el.innerHTML = html;

  // Реальное удаление товара из каталога (папка с фото остаётся на диске)
  el.querySelectorAll('.dup-delete-btn').forEach(function(btn) {
    btn.addEventListener('click', async function() {
      var pid = btn.getAttribute('data-id');
      if (!confirm('Удалить товар из каталога?\n\nЗапись, заметка, привязка TXT и история цен будут удалены.\nПапка с фото останется на диске.')) return;
      var res = await window.api.deleteProducts([pid]);
      if (res && res.success) {
        allProducts = allProducts.filter(function(p){return p.id!==pid;});
        filteredProducts = filteredProducts.filter(function(p){return p.id!==pid;});
        delete txtLinks[pid];
        delete notes[pid];
        collection.items = collection.items.filter(function(id){return id!==pid;});
        selectedItems = selectedItems.filter(function(id){return id!==pid;});
        selectedForCompare = selectedForCompare.filter(function(id){return id!==pid;});
        var item = btn.closest('.dup-item');
        if (item) item.remove();
        updateCollCount();
        updateSelectedCount();
        updateCompareUI();
        renderCatalog();
      } else {
        alert('Ошибка удаления: ' + ((res && res.error) || 'неизвестна'));
      }
    });
  });

  var title = modal.querySelector('h2');
  if (title) title.innerHTML = '&#128269; Найдено групп дубликатов: ' + groups.length;
  modal.classList.remove('hidden');
}

// ===== BATCH DISCOGS ENRICHMENT =====
function getNoTxtCandidates(pool) {
  return pool.filter(function(p) {
    return !txtLinks[p.id] || txtLinks[p.id].error;
  });
}

function setupDiscogsEnrichment() {
  document.getElementById('btnEnrichDiscogs').onclick = function() {
    // Контекстные кандидаты: при активном фильтре — только видимая выборка
    var hasFilter = filteredProducts.length < allProducts.length;
    var pool = hasFilter ? filteredProducts : allProducts;
    var candidates = getNoTxtCandidates(pool);
    if (candidates.length === 0) {
      alert(hasFilter ? 'В текущей выборке все с TXT' : 'Все товары уже обогащены данными!');
      return;
    }
    var msg = hasFilter
      ? 'Обогатить по текущей выборке: ' + candidates.length + ' из ' + filteredProducts.length + ' видимых лотов?'
      : 'Обогатить ' + candidates.length + ' товаров данными с Discogs?';
    if (!confirm(msg + '\n\nЭто займёт время (~2-3 сек на товар).\nУже обогащенные будут пропущены.')) return;
    runBatchEnrichment(candidates);
  };

  var btnFiltered = document.getElementById('btnEnrichFiltered');
  if (btnFiltered) btnFiltered.onclick = function() {
    var candidates = getNoTxtCandidates(filteredProducts);
    if (candidates.length === 0) {
      alert('В текущей выборке все с TXT');
      return;
    }
    if (!confirm('Обогатить выборку: ' + candidates.length + ' из ' + filteredProducts.length + ' видимых лотов без TXT?\n\nЭто займёт время (~2-3 сек на товар).')) return;
    runBatchEnrichment(candidates);
  };
}

async function runBatchEnrichment(products) {
  var total = products.length;
  var done = 0;
  var updated = 0;
  var notFound = 0;
  var errors = 0;
  var cancelled = false;

  // Create progress overlay
  var overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);z-index:9999;display:flex;align-items:center;justify-content:center;';
  var box = document.createElement('div');
  box.style.cssText = 'background:var(--bg-secondary);border:1px solid var(--accent);border-radius:12px;padding:30px 40px;text-align:center;min-width:350px;';
  box.innerHTML = '<div style="font-size:16px;font-weight:600;color:var(--accent);margin-bottom:12px;">&#127925; Обогащение Discogs</div>' +
    '<div id="enrichProgress" style="font-size:13px;color:var(--text-secondary);margin-bottom:8px;">Подготовка...</div>' +
    '<div style="height:6px;background:var(--bg-primary);border-radius:3px;overflow:hidden;margin-bottom:10px;"><div id="enrichBar" style="height:100%;background:var(--accent);width:0%;transition:width 0.3s;border-radius:3px;"></div></div>' +
    '<div id="enrichStats" style="font-size:11px;color:var(--text-secondary);margin-bottom:12px;"></div>' +
    '<button id="enrichCancel" class="btn-action" style="min-width:120px;">Отмена</button>';
  overlay.appendChild(box);
  document.body.appendChild(overlay);

  document.getElementById('enrichCancel').onclick = function() {
    cancelled = true;
    this.disabled = true;
    this.textContent = 'Отмена...';
  };

  for (var i = 0; i < total; i++) {
    if (cancelled) break;
    var p = products[i];

    document.getElementById('enrichProgress').textContent = (i + 1) + '/' + total + ': ' + p.title.substring(0, 40) + '...';
    document.getElementById('enrichBar').style.width = Math.round((i / total) * 100) + '%';

    try {
      var fields = await enrichOneProduct(p);
      if (fields) {
        if (!txtLinks[p.id]) txtLinks[p.id] = {};
        var t = txtLinks[p.id];
        if (fields.year) { t.year = String(fields.year); var yn = parseInt(fields.year); if (yn) t.yearNum = yn; }
        if (fields.country) t.country = fields.country;
        if (fields.label) t.label = fields.label;
        if (fields.format) t.format = fields.format;
        if (fields.genre) t.genre = fields.genre;
        if (fields.catalogNumber) t.catalogNumber = fields.catalogNumber;
        if (fields.barcode) t.barcode = fields.barcode;
        if (fields.discogsPrice) t.discogsPrice = fields.discogsPrice;
        if (fields.releaseId) t.discogsReleaseId = fields.releaseId;
        if (fields.releaseUrl) { t.discogsReleaseUrl = fields.releaseUrl; t.discogsUri = fields.releaseUrl; }
        if (fields.matchStrategy) t.matchStrategy = fields.matchStrategy;
        if (fields.relaxed) t.relaxed = true;
        t.source = 'discogs-enrich';
        updated++;
      } else {
        notFound++;
      }
    } catch(e) {
      errors++;
    }
    done++;
    document.getElementById('enrichStats').textContent = 'Найдено: ' + updated + ' | Не найдено: ' + notFound + ' | Ошибок: ' + errors;
  }

  document.getElementById('enrichBar').style.width = cancelled ? Math.round((done / total) * 100) + '%' : '100%';
  document.getElementById('enrichProgress').textContent = cancelled ? 'Отменено' : 'Готово!';
  document.getElementById('enrichCancel').style.display = 'none';

  // Save to backend (в том числе то, что успели до отмены)
  await window.api.saveTxtLinks(txtLinks);

  setTimeout(function() {
    document.body.removeChild(overlay);
    renderCatalog();
    if (typeof updateSelectedCount === 'function') updateSelectedCount();
    if (typeof updateCollCount === 'function') updateCollCount();
    if (typeof updateCompareUI === 'function') updateCompareUI();
    alert('Обогащение ' + (cancelled ? 'отменено' : 'завершено') + '!\nНайдено: ' + updated + '\nНе найдено: ' + notFound + '\nОшибок: ' + errors + (cancelled ? '\nОбработано: ' + done + ' из ' + total : ''));
  }, 1200);
}

// Обогащение одного лота: сначала новый API discogsEnrichOne,
// при ошибке/undefined (старая версия main) — fallback на discogsSearch.
async function enrichOneProduct(p) {
  if (typeof window.api.discogsEnrichOne === 'function') {
    var res;
    try {
      res = await window.api.discogsEnrichOne({ id: p.id, title: p.title });
    } catch(e) {
      res = undefined; // старая версия main без IPC-обработчика — fallback ниже
    }
    if (res && res.found && res.fields) return res.fields;
    if (res && res.found === false && !res.error) return null; // современный API: релевантного релиза нет
    // undefined или res.error — переходим на старый путь
  }
  var q = (txtLinks[p.id] && txtLinks[p.id].catalogNumber) || p.title;
  var results = await window.api.discogsSearch(q);
  if (results && !results.error && results.length > 0) {
    var best = results[0];
    return {
      year: best.year,
      country: best.country,
      label: best.label,
      format: best.format,
      genre: best.genre,
      discogsPrice: best.lowest_price,
      releaseUrl: best.uri
    };
  }
  return null;
}

// ===== BARCODE SCANNER =====
var barcodeStream = null;
var barcodeDetector = null;
var barcodeScanInterval = null;
var lastBarcode = '';

function startBarcodeScan() {
  document.getElementById('barcodeModal').classList.remove('hidden');
  document.getElementById('barcodeStatus').textContent = 'Запуск камеры...';
  document.getElementById('barcodeResult').innerHTML = '';
  document.getElementById('btnBarcodeSearch').disabled = true;
  lastBarcode = '';

  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
    .then(function(stream) {
      barcodeStream = stream;
      var video = document.getElementById('barcodeVideo');
      video.srcObject = stream;
      document.getElementById('barcodeStatus').textContent = 'Наведи камеру на штрихкод';

      // Use BarcodeDetector API if available
      if ('BarcodeDetector' in window) {
        BarcodeDetector.getSupportedFormats().then(function(formats) {
          barcodeDetector = new BarcodeDetector({ formats: formats });
          barcodeScanInterval = setInterval(scanBarcode, 500);
        });
      } else {
        // Fallback: manual input
        document.getElementById('barcodeStatus').innerHTML =
          'BarcodeDetector недоступен. Введи штрихкод вручную:' +
          '<br><input id="barcodeManualInput" class="search-dropdown-input" style="margin-top:8px;width:200px;" placeholder="Штрихкод...">' +
          '<br><button id="btnManualBarcode" class="btn-action btn-accent" style="margin-top:8px;">Найти</button>';
        setTimeout(function() {
          var btn = document.getElementById('btnManualBarcode');
          if (btn) {
            btn.addEventListener('click', function() {
              var val = document.getElementById('barcodeManualInput').value.trim();
              if (val) showBarcodeResult(val);
            });
          }
        }, 100);
      }
    })
    .catch(function(err) {
      document.getElementById('barcodeStatus').textContent = 'Ошибка камеры: ' + err.message;
    });
}

function scanBarcode() {
  if (!barcodeDetector) return;
  var video = document.getElementById('barcodeVideo');
  if (video.readyState < 2) return;

  barcodeDetector.detect(video).then(function(barcodes) {
    if (barcodes.length > 0) {
      var code = barcodes[0].rawValue;
      if (code !== lastBarcode) {
        lastBarcode = code;
        showBarcodeResult(code);
      }
    }
  }).catch(function() {});
}

async function showBarcodeResult(code) {
  document.getElementById('barcodeStatus').textContent = 'Найден: ' + code + ' — ищу на Discogs...';
  var resultEl = document.getElementById('barcodeResult');
  var searchBtn = document.getElementById('btnBarcodeSearch');
  resultEl.innerHTML = '';
  searchBtn.disabled = true;

  var release = null;
  try {
    var results = await window.api.discogsSearch(code);
    if (results && !results.error && results.length) release = results[0];
  } catch (e) {}

  if (!release) {
    document.getElementById('barcodeStatus').textContent = 'Найден: ' + code + ' — на Discogs не найден';
    searchBtn.disabled = false;
    searchBtn.textContent = 'Открыть поиск в браузере';
    searchBtn.onclick = function() {
      window.api.openExternal('https://www.discogs.com/search/?q=' + encodeURIComponent(code) + '&type=release');
    };
    return;
  }

  document.getElementById('barcodeStatus').textContent = 'Найден: ' + code;
  resultEl.innerHTML =
    '<div style="padding:10px;background:rgba(0,212,170,0.08);border:1px solid rgba(0,212,170,0.25);border-radius:8px;text-align:left;">' +
    '<div style="font-weight:600;color:#f1f5f9;margin-bottom:6px;">' + esc(release.title || '') + '</div>' +
    '<div style="font-size:12px;color:var(--text-secondary);line-height:1.7;">' +
    (release.year ? 'Год: ' + esc(String(release.year)) + '<br>' : '') +
    (release.label ? 'Лейбл: ' + esc(release.label) + '<br>' : '') +
    (release.country ? 'Страна: ' + esc(release.country) + '<br>' : '') +
    (release.format ? 'Формат: ' + esc(release.format) + '<br>' : '') +
    (release.genre ? 'Жанр: ' + esc(release.genre) + '<br>' : '') +
    'Цена Discogs: <span style="color:var(--accent);">' + esc(release.lowest_price || 'нет в продаже') + '</span>' +
    '</div></div>';

  // Если открыта карточка товара — предлагаем применить данные к ней
  if (currentProduct) {
    searchBtn.disabled = false;
    searchBtn.textContent = 'Применить к товару';
    searchBtn.onclick = async function() {
      var pid = currentProduct.id;
      if (!txtLinks[pid]) txtLinks[pid] = {};
      var t = txtLinks[pid];
      if (release.year) { t.year = String(release.year); var yn = parseInt(release.year); if (yn) t.yearNum = yn; }
      if (release.country) t.country = release.country;
      if (release.label) t.label = release.label;
      if (release.format) t.format = release.format;
      if (release.genre) t.genre = release.genre;
      if (release.lowest_price) t.discogsPrice = release.lowest_price;
      if (release.uri) t.discogsUri = release.uri;
      t.barcode = code;
      t.source = 'barcode-discogs';
      await window.api.saveTxtLink(pid, t);
      stopBarcodeScan();
      document.getElementById('barcodeModal').classList.add('hidden');
      populateFilters();
      renderCatalog();
      if (!document.getElementById('modal').classList.contains('hidden')) updateTxtSection(pid);
      alert('Данные релиза применены к товару:\n' + currentProduct.title);
    };
  } else {
    searchBtn.disabled = false;
    searchBtn.textContent = 'Открыть на Discogs';
    searchBtn.onclick = function() {
      window.api.openExternal('https://www.discogs.com/search/?q=' + encodeURIComponent(code) + '&type=release');
    };
  }
}

function stopBarcodeScan() {
  if (barcodeScanInterval) {
    clearInterval(barcodeScanInterval);
    barcodeScanInterval = null;
  }
  if (barcodeStream) {
    barcodeStream.getTracks().forEach(function(t) { t.stop(); });
    barcodeStream = null;
  }
  barcodeDetector = null;
  var video = document.getElementById('barcodeVideo');
  if (video) video.srcObject = null;
}
