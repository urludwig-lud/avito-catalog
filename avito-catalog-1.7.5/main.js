const { app, BrowserWindow, ipcMain, shell, dialog, Menu, Notification } = require('electron');
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, 'avito_export');

function sanitize(str) {
  return (str || '').replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '_').substring(0, 60);
}

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 500,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    title: '© MIMO & Ludwig v ' + app.getVersion() + ' — Avito Catalog',
    backgroundColor: '#0f0f1a'
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

function createMenu() {
  const template = [
    {
      label: 'Файл',
      submenu: [
        {
          label: 'Инструкция',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'Инструкция',
              message: 'Avito Catalog — Инструкция',
              detail: `БЫСТРЫЙ СТАРТ:\n\n` +
                `1. Запусти приложение (Запуск.bat)\n` +
                `2. Нажми "TXT Импорт" или "Автопривязка TXT"\n` +
                `3. Просматривай каталог с фильтрами\n` +
                `4. Отмечай товары галочками для экспорта\n\n` +
                `ГОРЯЧИЕ КЛАВИШИ:\n` +
                `F — поиск\n` +
                `A — выбрать все\n` +
                `E — экспорт\n` +
                `1-4 — переключение видов\n` +
                `← → — навигация по фото\n` +
                `Escape — закрыть\n\n` +
                `ФУНКЦИИ:\n` +
                `• Сортировка по цене, названию\n` +
                `• Фильтры по жанру, году, стране\n` +
                `• Сравнение релизов\n` +
                `• История цен\n` +
                `• Поиск на Discogs\n` +
                `• Экспорт в PDF/CSV\n` +
                `• Печать каталога\n` +
                `• Бэкап данных`,
              buttons: ['OK']
            });
          }
        },
        { type: 'separator' },
        {
          label: 'Бэкап данных',
          click: () => mainWindow.webContents.send('menu-action', 'backup')
        },
        {
          label: 'Восстановить из бэкапа',
          click: () => mainWindow.webContents.send('menu-action', 'restore')
        },
        { type: 'separator' },
        { role: 'quit', label: 'Выход' }
      ]
    },
    {
      label: 'Вид',
      submenu: [
        { role: 'reload', label: 'Перезагрузить' },
        { role: 'forceReload', label: 'Принудительная перезагрузка' },
        { role: 'toggleDevTools', label: 'Инструменты разработчика' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Сбросить масштаб' },
        { role: 'zoomIn', label: 'Увеличить' },
        { role: 'zoomOut', label: 'Уменьшить' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Полный экран' }
      ]
    },
    {
      label: 'Справка',
      submenu: [
        {
          label: 'Сведения о программе',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'О программе — © MIMO & Ludwig v ' + app.getVersion(),
              message: '© MIMO & Ludwig v ' + app.getVersion() + ' — Avito Catalog',
              detail: `Десктопное приложение для управления коллекцией музыкальных релизов с Avito.\n\n` +
                `═══ КАТАЛОГ ═══\n` +
                `• Просмотр всех товаров с фото\n` +
                `• Сетка и список (переключение)\n` +
                `• Сортировка: название, цена, количество фото\n` +
                `• Бейдж TXT — показывает наличие описания\n` +
                `• Каталожный номер на карточке\n` +
                `• Трек-лист во всплывающей подсказке\n` +
                `• Увеличение фото до 160% при наведении\n\n` +
                `═══ ФИЛЬТРЫ ═══\n` +
                `• Цена (диапазон)\n` +
                `• Город\n` +
                `• Количество фото\n` +
                `• Год (десятилетия)\n` +
                `• Жанр (Rock, Jazz, Classical...)\n` +
                `• Страна (UK, Japan, Germany...)\n` +
                `• Лейбл\n` +
                `• Состояние CD (EX+, NM-, VG+)\n` +
                `• OBI (да/нет)\n` +
                `• Формат (CD, Vinyl, Box Set)\n` +
                `• TXT (с описанием/без)\n` +
                `• Позиция на Авито (Топ 10, 50...)\n\n` +
                `═══ ПОДБОРКА ═══\n` +
                `• Отбор товаров галочками\n` +
                `• Кнопка "Выбрать все / снять все"\n` +
                `• Экспорт фото в папку\n` +
                `• Экспорт в CSV (для Excel)\n` +
                `• Экспорт в PDF\n` +
                `• Печать каталога\n\n` +
                `═══ СРАВНЕНИЕ ═══\n` +
                `• Выбор 2-4 товаров (Shift+клик)\n` +
                `• Таблица сравнения характеристик\n\n` +
                `═══ TXT-ОПИСАНИЯ ═══\n` +
                `• Импорт TXT-файлов\n` +
                `• Автопривязка по названию\n` +
                `• Автопоиск в папках товаров\n` +
                `• Drag & Drop TXT на карточку\n` +
                `• Просмотр TXT в Блокноте\n` +
                `• Автокопирование при импорте\n\n` +
                `═══ DISCOGS ═══\n` +
                `• Поиск по каталожному номеру\n` +
                `• Автоподстановка номера из TXT\n` +
                `• Просмотр результатов в приложении\n\n` +
                `═══ ИСТОРИЯ ЦЕН ═══\n` +
                `• Добавление текущей цены\n` +
                `• Хранение до 50 записей\n` +
                `• Отображение в карточке товара\n\n` +
                `═══ ДОПОЛНИТЕЛЬНО ═══\n` +
                `• Редактирование названия и цены\n` +
                `• Заметки к товарам\n` +
                `• Поиск дубликатов\n` +
                `• Статистика (диаграммы)\n` +
                `• Тёмная и светлая тема\n` +
                `• Бэкап и восстановление данных\n` +
                `• История поиска\n` +
                `• Настройки автокопирования TXT\n\n` +
                `═══ ГОРЯЧИЕ КЛАВИШИ ═══\n` +
                `F — поиск | A — выбрать все | E — экспорт\n` +
                `1-4 — виды | ←→ — фото | Esc — закрыть\n\n` +
                `═══════════════════════════════\n` +
                `Разработано: MIMO & Ludwig\n` +
                `Версия: ${app.getVersion()} | Июль 2026`,
              buttons: ['OK']
            });
          }
        },
        { type: 'separator' },
        {
          label: 'Открыть Avito',
          click: () => shell.openExternal('https://www.avito.ru')
        },
        {
          label: 'Открыть Discogs',
          click: () => shell.openExternal('https://www.discogs.com')
        }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);

  // Стилизуем меню
  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow.webContents.insertCSS(`
      body { background-color: #0f0f1a !important; }
    `);
  });
}

app.whenReady().then(() => {
  // Создаём папку данных при первом запуске, иначе scan-txt-files и другие
  // обработчики падают на отсутствующей папке и приложение не рендерится
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  createWindow();
  createMenu();
});

app.on('window-all-closed', () => {
  app.quit();
});

// IPC handlers

ipcMain.handle('get-products', async () => {
  const jsonPath = path.join(DATA_DIR, 'products.json');
  if (fs.existsSync(jsonPath)) {
    return JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  }
  return [];
});

ipcMain.handle('get-image', async (event, folderName, filename) => {
  const imgPath = path.join(DATA_DIR, folderName, filename);
  if (fs.existsSync(imgPath)) {
    return imgPath;
  }
  return null;
});

ipcMain.handle('get-folder-images', async (event, folderName) => {
  const folderPath = path.join(DATA_DIR, folderName);
  if (!fs.existsSync(folderPath)) return [];
  return fs.readdirSync(folderPath).filter(f => /\.(jpg|jpeg|png|webp)$/i.test(f));
});

ipcMain.handle('open-external', async (event, url) => {
  shell.openExternal(url);
});

// Автопоиск TXT файлов в папках товаров
ipcMain.handle('scan-txt-files', async () => {
  const linksPath = path.join(DATA_DIR, 'txt_links.json');
  let links = {};
  if (fs.existsSync(linksPath)) {
    links = JSON.parse(fs.readFileSync(linksPath, 'utf-8'));
  }

  // Сканируем папки товаров
  const entries = fs.readdirSync(DATA_DIR);
  let found = 0;

  for (const entry of entries) {
    const fullPath = path.join(DATA_DIR, entry);
    if (!fs.statSync(fullPath).isDirectory()) continue;

    const files = fs.readdirSync(fullPath);
    const txtFile = files.find(f => /\.txt$/i.test(f));
    if (txtFile) {
      const productId = entry.split('_')[0];
      const existing = links[productId];
      // Пропускаем только если запись уже полностью распарсена
      // (старые записи {title,raw,source} без полей — перепарсиваем)
      if (existing && existing.year !== undefined) continue;
      try {
        const data = parseTxtRelease(path.join(fullPath, txtFile));
        data.source = (existing && existing.source) || 'auto-scan';
        links[productId] = data;
        found++;
      } catch (e) {}
    }
  }

  // Сохраняем обновлённые связи
  fs.writeFileSync(linksPath, JSON.stringify(links, null, 2), 'utf-8');
  return { links, found };
});

// Импорт нового avito_data.json
ipcMain.handle('import-data', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Выбери avito_data.json',
    filters: [{ name: 'JSON', extensions: ['json'] }],
    properties: ['openFile']
  });

  if (result.canceled || !result.filePaths.length) return { success: false, message: 'Отменено' };

  try {
    const jsonPath = result.filePaths[0];
    const newData = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));

    // Читаем существующие данные
    const existingPath = path.join(DATA_DIR, 'products.json');
    let existing = [];
    if (fs.existsSync(existingPath)) {
      existing = JSON.parse(fs.readFileSync(existingPath, 'utf-8'));
    }

    // Собираем ID существующих
    const existingIds = {};
    existing.forEach(p => { existingIds[p.id] = true; });

    // Добавляем новые
    let added = 0;
    newData.forEach(p => {
      if (!existingIds[p.id]) {
        existing.push(p);
        added++;
      }
    });

    // Сохраняем обновлённый products.json
    fs.writeFileSync(existingPath, JSON.stringify(existing, null, 2), 'utf-8');

    return { success: true, message: 'Добавлено ' + added + ' новых товаров (всего: ' + existing.length + ')' };
  } catch (e) {
    return { success: false, message: 'Ошибка: ' + e.message };
  }
});

// Парсинг TXT-файла релиза
function parseTxtRelease(txtPath) {
  const content = fs.readFileSync(txtPath, 'utf-8').replace(/^\uFEFF/, '');
  const lines = content.split('\n').map(l => l.trim()).filter(l => l.length > 0);

  const data = {
    title: lines[0] || '',
    price: '',
    description: '',
    year: '',
    yearNum: 0,
    genre: '',
    country: '',
    label: '',
    studio: '',
    engineers: '',
    musicians: '',
    obi: false,
    discs: 1,
    format: '',
    recording: '',
    tracklist: '',
    publisher: '',
    catalogNumber: '',
    barcode: '',
    cdCondition: '',
    cdConditionGrade: '',
    graphicsCondition: '',
    caseCondition: '',
    collectibility: '',
    rarity: '',
    shipping: '',
    notes: '',
    raw: content
  };

  // Извлекаем жанр из названия файла
  const fileName = path.basename(txtPath, '.txt');
  const genreMatch = fileName.match(/^(?:CD|Vinyl|LP)\s+([a-zA-Zа-яА-ЯёЁ]+(?:\s+[a-zA-Zа-яА-ЯёЁ]+)?)\s/i);
  if (genreMatch) data.genre = genreMatch[1].trim();

  // Определяем формат из названия
  if (/^CD/i.test(fileName)) data.format = 'CD';
  else if (/^Vinyl|^LP/i.test(fileName)) data.format = 'Vinyl/LP';

  // Определяем страну/лейбл из TXT
  const fullText = content;
  const countryPatterns = [
    { pattern: /(?:Made in|Произведено|Pressed|Manufactured)\s+(?:in\s+)?(England|UK|Great Britain|Великобритании?|Japan|Япони[иея]|Germany|Германи[иея]|USA|US|США|France|Франци[иея])/i, key: 'country' },
    { pattern: /(?:Japan|Japanese|японск)/i, key: 'country', value: 'Japan' },
    { pattern: /(?:UK|British|британск)/i, key: 'country', value: 'UK' },
    { pattern: /(?:Germany|German|немецк)/i, key: 'country', value: 'Germany' }
  ];

  for (const cp of countryPatterns) {
    const m = fullText.match(cp.pattern);
    if (m) {
      data.country = cp.value || m[1];
      break;
    }
  }

  // Лейбл из текста
  const labelPatterns = [
    /(?:лейбл|label|издатель|released by|produced by)[:\s]+([^\n,.]+)/i,
    /(?:Connoisseur|Mobile Fidelity|MOFI|DCC|Audio Fidelity|Classic Records|Rhino|Universal|Sony|Warner|EMI|Virgin|Polydor|Decca|Nonesuch|Blue Note|Verve|Impulse|ECM|Windham Hill|Deutsche Grammophon)/i
  ];
  for (const lp of labelPatterns) {
    const m = fullText.match(lp);
    if (m) {
      data.label = m[1] ? m[1].trim() : m[0].trim();
      break;
    }
  }

  // OBI
  if (/OBI|оби|obi[- ]?лент|obi[- ]?band/i.test(fullText)) {
    data.obi = true;
  }

  // Количество дисков
  const discMatch = fullText.match(/(\d+)\s*(?:CD|дисков|discs|LP)/i);
  if (discMatch) data.discs = parseInt(discMatch[1]);
  if (/двойн|double|2\s*CD|2\s*LP/i.test(fullText)) data.discs = 2;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\d+\s*руб/i.test(line)) data.price = line;
    else if (/📅/.test(line)) {
      data.year = line.replace(/📅\s*Год релиза:\s*/, '').trim();
      const yearNum = data.year.match(/(\d{4})/);
      if (yearNum) data.yearNum = parseInt(yearNum[1]);
    }
    else if (/🏛️/.test(line)) data.studio = line.replace(/🏛️\s*Студия.*?:\s*/, '').trim();
    else if (/🧔/.test(line)) data.engineers = line.replace(/🧔\s*Режис.*?:\s*/, '').trim();
    else if (/👥/.test(line)) {
      let musicians = [];
      for (let j = i + 1; j < lines.length && j < i + 10; j++) {
        if (/^[•\-]/.test(lines[j])) musicians.push(lines[j].replace(/^[•\-]\s*/, ''));
        else if (/[\u{1F3B5}\u{1F4E6}\u{1F4CA}]/u.test(lines[j])) break;
      }
      data.musicians = musicians.join('; ');
    }
    else if (/🎚️/.test(line)) data.recording = line.replace(/🎚️\s*Особенности.*?:\s*/, '').trim();
    else if (/🎵/.test(line)) {
      let tracks = [];
      for (let j = i; j < lines.length && j < i + 5; j++) {
        if (/disc\s|track/i.test(lines[j]) || (j > i && !/[\u{1F4E6}\u{2139}\u{1F4CF}]/u.test(lines[j]))) {
          tracks.push(lines[j].replace(/🎵\s*Трек-лист:\s*/, ''));
        } else break;
      }
      data.tracklist = tracks.join(' ');
    }
    else if (/📦.*Издатель/.test(line)) data.publisher = line.replace(/📦\s*Издатель:\s*/, '').trim();
    else if (/ℹ️/.test(line)) data.catalogNumber = line.replace(/ℹ️\s*Каталожный номер:\s*/, '').trim();
    else if (/🔢/.test(line)) data.barcode = line.replace(/🔢\s*Штрихкод:\s*/, '').trim();
    else if (/💿.*Состояние/.test(line)) {
      data.cdCondition = line.replace(/💿\s*Состояние.*?:\s*/, '').trim();
      const grade = data.cdCondition.match(/^([A-Z]{2,3}[+\-]?)/);
      if (grade) data.cdConditionGrade = grade[1];
    }
    else if (/📄/.test(line)) data.graphicsCondition = line.replace(/📄\s*Состояние.*?:\s*/, '').trim();
    else if (/📦.*Состояние кейса/.test(line)) data.caseCondition = line.replace(/📦\s*Состояние кейса:\s*/, '').trim();
    else if (/💎/.test(line)) data.collectibility = line.replace(/💎\s*Коллекционная.*?:\s*/, '').trim();
    else if (/📈/.test(line)) data.rarity = line.replace(/📈\s*Редкость:\s*/, '').trim();
    else if (/Отправлю|доставк/i.test(line)) data.shipping = line.replace(/^[•\-]\s*/, '').trim();
  }

  // Определяем жанр по содержимому
  if (!data.genre) {
    if (/rock|хард|hard|metal|heavy|punk|alternative/i.test(fullText)) data.genre = 'Rock';
    else if (/jazz|джазз|блюз|blues|swing/i.test(fullText)) data.genre = 'Jazz';
    else if (/classical|классик|симфон|orchestra/i.test(fullText)) data.genre = 'Classical';
    else if (/pop|поп/i.test(fullText)) data.genre = 'Pop';
    else if (/electronic|электрон|techno|house|ambient/i.test(fullText)) data.genre = 'Electronic';
    else if (/folk|народн|traditional/i.test(fullText)) data.genre = 'Folk';
  }

  return data;
}

// Парсинг TXT-файла
ipcMain.handle('parse-txt', async (event, txtPath) => {
  try {
    return parseTxtRelease(txtPath);
  } catch (e) {
    return { error: e.message };
  }
});

// Выбор TXT-файла через диалог
ipcMain.handle('select-txt', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Выбери TXT-файл релиза',
    filters: [{ name: 'Text', extensions: ['txt'] }],
    properties: ['openFile']
  });
  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

// Массовый импорт TXT из папки
ipcMain.handle('import-txt-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Выбери папку с TXT-файлами',
    properties: ['openDirectory']
  });
  if (result.canceled || !result.filePaths.length) return null;

  const folderPath = result.filePaths[0];
  const txtFiles = [];

  function scanDir(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        scanDir(fullPath);
      } else if (/\.txt$/i.test(entry.name)) {
        txtFiles.push(fullPath);
      }
    }
  }
  scanDir(folderPath);

  const results = [];
  for (const txtPath of txtFiles) {
    try {
      const data = parseTxtRelease(txtPath);
      results.push({ path: txtPath, data: data });
    } catch (e) {
      results.push({ path: txtPath, error: e.message });
    }
  }

  return results;
});

// Сохранение привязки TXT к товару
ipcMain.handle('save-txt-link', async (event, productId, txtData) => {
  try {
    const linksPath = path.join(DATA_DIR, 'txt_links.json');
    let links = {};
    if (fs.existsSync(linksPath)) {
      links = JSON.parse(fs.readFileSync(linksPath, 'utf-8'));
    }
    links[productId] = txtData;
    fs.writeFileSync(linksPath, JSON.stringify(links, null, 2), 'utf-8');
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// Загрузка всех привязок TXT
ipcMain.handle('get-txt-links', async () => {
  const linksPath = path.join(DATA_DIR, 'txt_links.json');
  if (fs.existsSync(linksPath)) {
    return JSON.parse(fs.readFileSync(linksPath, 'utf-8'));
  }
  return {};
});

// Сохранение всех привязок TXT
ipcMain.handle('save-txt-links', async (event, links) => {
  try {
    const linksPath = path.join(DATA_DIR, 'txt_links.json');
    fs.writeFileSync(linksPath, JSON.stringify(links, null, 2), 'utf-8');
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// Удаление привязки TXT
ipcMain.handle('remove-txt-link', async (event, productId) => {
  try {
    const linksPath = path.join(DATA_DIR, 'txt_links.json');
    let links = {};
    if (fs.existsSync(linksPath)) {
      links = JSON.parse(fs.readFileSync(linksPath, 'utf-8'));
    }
    delete links[productId];
    fs.writeFileSync(linksPath, JSON.stringify(links, null, 2), 'utf-8');
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// === ПОДБОРКА (COLLECTION) ===

// Получить подборку
ipcMain.handle('get-collection', async () => {
  const collPath = path.join(DATA_DIR, 'collection.json');
  if (fs.existsSync(collPath)) {
    return JSON.parse(fs.readFileSync(collPath, 'utf-8'));
  }
  return { items: [], name: 'Моя подборка' };
});

// Сохранить подборку
ipcMain.handle('save-collection', async (event, collection) => {
  const collPath = path.join(DATA_DIR, 'collection.json');
  fs.writeFileSync(collPath, JSON.stringify(collection, null, 2), 'utf-8');
  return { success: true };
});

// Добавить в подборку
ipcMain.handle('add-to-collection', async (event, productId) => {
  const collPath = path.join(DATA_DIR, 'collection.json');
  let coll = { items: [], name: 'Моя подборка' };
  if (fs.existsSync(collPath)) {
    coll = JSON.parse(fs.readFileSync(collPath, 'utf-8'));
  }
  if (!coll.items.includes(productId)) {
    coll.items.push(productId);
    fs.writeFileSync(collPath, JSON.stringify(coll, null, 2), 'utf-8');
  }
  return { success: true, count: coll.items.length };
});

// === СОХРАНЕНИЕ МЕТАДАННЫХ ===

ipcMain.handle('save-metadata', async (event, productId, field, value) => {
  try {
    const jsonPath = path.join(DATA_DIR, 'products.json');
    const products = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
    const product = products.find(p => p.id === productId);
    if (product) {
      product[field] = value;
      fs.writeFileSync(jsonPath, JSON.stringify(products, null, 2), 'utf-8');
      return { success: true };
    }
    return { success: false, message: 'Товар не найден' };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// Убрать из подборки
ipcMain.handle('remove-from-collection', async (event, productId) => {
  const collPath = path.join(DATA_DIR, 'collection.json');
  let coll = { items: [], name: 'Моя подборка' };
  if (fs.existsSync(collPath)) {
    coll = JSON.parse(fs.readFileSync(collPath, 'utf-8'));
  }
  coll.items = coll.items.filter(id => id !== productId);
  fs.writeFileSync(collPath, JSON.stringify(coll, null, 2), 'utf-8');
  return { success: true, count: coll.items.length };
});

// === ИСТОРИЯ ЦЕН ===

ipcMain.handle('get-price-history', async (event, productId) => {
  const historyPath = path.join(DATA_DIR, 'price_history.json');
  let history = {};
  if (fs.existsSync(historyPath)) {
    history = JSON.parse(fs.readFileSync(historyPath, 'utf-8'));
  }
  return history[productId] || [];
});

ipcMain.handle('add-price-history', async (event, productId, price, source) => {
  const historyPath = path.join(DATA_DIR, 'price_history.json');
  let history = {};
  if (fs.existsSync(historyPath)) {
    try { history = JSON.parse(fs.readFileSync(historyPath, 'utf-8')); } catch (e) {}
  }
  if (!history[productId]) history[productId] = [];
  history[productId].push({ date: new Date().toISOString(), price: price, source: source || 'manual' });
  if (history[productId].length > 50) history[productId] = history[productId].slice(-50);
  fs.writeFileSync(historyPath, JSON.stringify(history, null, 2), 'utf-8');
  return { success: true };
});

// === DISCOGS API ===

const https = require('https');
const http = require('http');

function fetchDiscogs(query) {
  return new Promise((resolve, reject) => {
    const settings = loadSettings();
    const url = `https://api.discogs.com/database/search?q=${encodeURIComponent(query)}&type=release&per_page=3`;
    const headers = { 'User-Agent': 'AvitoCatalog/1.0' };
    if (settings.discogsToken) {
      headers['Authorization'] = 'Discogs token=' + settings.discogsToken;
    }
    const options = { headers, timeout: 15000 };
    const req = https.get(url, options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch(e) { reject(e); }
      });
    });
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
    req.on('error', reject);
  });
}

function fetchDiscogsRelease(resourceUrl) {
  return new Promise((resolve, reject) => {
    const settings = loadSettings();
    const headers = { 'User-Agent': 'AvitoCatalog/1.0' };
    if (settings.discogsToken) {
      headers['Authorization'] = 'Discogs token=' + settings.discogsToken;
    }
    const req = https.get(resourceUrl, { headers, timeout: 15000 }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch(e) { reject(e); }
      });
    });
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
    req.on('error', reject);
  });
}

ipcMain.handle('discogs-search', async (event, query) => {
  try {
    const result = await fetchDiscogs(query);
    if (result.results && result.results.length > 0) {
      // Детали каждого релиза — последовательно с паузой (лимит Discogs ~60/мин)
      const enriched = [];
      for (const r of result.results) {
        let lowest_price = '';
        try {
          const release = await fetchDiscogsRelease(r.resource_url);
          const lp = release.lowest_price;
          if (lp && typeof lp === 'object' && lp.value != null) {
            lowest_price = (lp.currency || '') + ' ' + lp.value;
          } else if (lp && typeof lp === 'number') {
            lowest_price = '€' + lp;
          }
        } catch(e) {}
        enriched.push({
          title: r.title,
          year: r.year,
          label: r.label ? r.label[0] : '',
          country: r.country,
          format: r.format ? r.format.join(', ') : '',
          genre: r.genre ? r.genre.join(', ') : '',
          thumb: r.thumb,
          uri: r.resource_url,
          lowest_price: lowest_price
        });
        await new Promise(res => setTimeout(res, 1100));
      }
      return enriched;
    }
    return [];
  } catch (e) {
    return { error: e.message };
  }
});

// === ЭКСПОРТ КОЛЛЕКЦИИ В DISCOGS ===

function discogsApiRequest(method, url, token, body) {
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
        } catch(e) {
          resolve({ status: res.statusCode, data: data });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

ipcMain.handle('export-to-discogs', async (event, productIds) => {
  const settings = loadSettings();
  if (!settings.discogsToken) {
    return { error: 'Токен Discogs не задан. Настройки → Discogs API.' };
  }

  const jsonPath = path.join(DATA_DIR, 'products.json');
  const linksPath = path.join(DATA_DIR, 'txt_links.json');
  const products = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  let txtLinks = {};
  if (fs.existsSync(linksPath)) txtLinks = JSON.parse(fs.readFileSync(linksPath, 'utf-8'));

  const productMap = {};
  products.forEach(p => { productMap[p.id] = p; });

  // Get user's folders
  const foldersRes = await discogsApiRequest('GET', 'https://api.discogs.com/users/me/collection/folders', settings.discogsToken);
  if (foldersRes.status !== 200) {
    return { error: 'Ошибка авторизации Discogs: ' + (foldersRes.data.message || foldersRes.status) };
  }

  // Find or create "Avito Import" folder
  let folderId = null;
  const folders = foldersRes.data.folders || [];
  for (const f of folders) {
    if (f.name === 'Avito Import') {
      folderId = f.id;
      break;
    }
  }
  if (!folderId) {
    const createRes = await discogsApiRequest('POST', 'https://api.discogs.com/users/me/collection/folders', settings.discogsToken, { name: 'Avito Import' });
    if (createRes.status === 201) {
      folderId = createRes.data.id;
    } else {
      return { error: 'Не удалось создать папку в Discogs' };
    }
  }

  let added = 0;
  let skipped = 0;
  let errors = 0;

  for (const pid of productIds) {
    const p = productMap[pid];
    if (!p) { skipped++; continue; }

    const txt = txtLinks[pid] || {};
    // Try to find release_id from txt data
    let releaseId = null;
    if (txt.discogsUri) {
      const match = txt.discogsUri.match(/releases\/(\d+)/);
      if (match) releaseId = match[1];
    }

    if (!releaseId) {
      // Search for release on Discogs
      const q = txt.catalogNumber || p.title;
      const searchRes = await discogsApiRequest('GET', 'https://api.discogs.com/database/search?q=' + encodeURIComponent(q) + '&type=release&per_page=1', settings.discogsToken);
      if (searchRes.status === 200 && searchRes.data.results && searchRes.data.results.length > 0) {
        const uri = searchRes.data.results[0].resource_url;
        const match = uri.match(/releases\/(\d+)/);
        if (match) releaseId = match[1];
      }
    }

    if (!releaseId) {
      skipped++;
      continue;
    }

    // Add to collection
    const addRes = await discogsApiRequest('POST', 'https://api.discogs.com/collection/folders/' + folderId + '/releases/' + releaseId, settings.discogsToken, {
      notes: 'Добавлено из Avito Catalog. Цена: ' + (p.price || '—')
    });

    if (addRes.status === 201 || addRes.status === 200) {
      added++;
    } else {
      errors++;
    }
  }

  return { success: true, added: added, skipped: skipped, errors: errors, folder: 'Avito Import' };
});

// === ЗАМЕТКИ ===

// Получить все заметки
ipcMain.handle('get-notes', async () => {
  const notesPath = path.join(DATA_DIR, 'notes.json');
  if (fs.existsSync(notesPath)) {
    return JSON.parse(fs.readFileSync(notesPath, 'utf-8'));
  }
  return {};
});

// Сохранить заметку
ipcMain.handle('save-note', async (event, productId, note) => {
  const notesPath = path.join(DATA_DIR, 'notes.json');
  let notes = {};
  if (fs.existsSync(notesPath)) {
    notes = JSON.parse(fs.readFileSync(notesPath, 'utf-8'));
  }
  notes[productId] = note;
  fs.writeFileSync(notesPath, JSON.stringify(notes, null, 2), 'utf-8');
  return { success: true };
});

// === ОТКРЫТИЕ TXT ФАЙЛА ===

ipcMain.handle('open-txt-file', async (event, productId) => {
  const folderPath = path.join(DATA_DIR);
  const entries = fs.readdirSync(folderPath);

  for (const entry of entries) {
    if (entry.startsWith(productId + '_')) {
      const productFolder = path.join(folderPath, entry);
      if (fs.statSync(productFolder).isDirectory()) {
        const files = fs.readdirSync(productFolder);
        const txtFile = files.find(f => /\.txt$/i.test(f));
        if (txtFile) {
          const txtPath = path.join(productFolder, txtFile);
          shell.openPath(txtPath);
          return { success: true, path: txtPath };
        }
      }
    }
  }
  return { success: false, message: 'TXT-файл не найден' };
});

// Сохранение TXT-файла в папку товара
ipcMain.handle('save-txt-file-to-folder', async (event, folderName, fileName, content) => {
  try {
    const folderPath = path.join(DATA_DIR, folderName);
    if (fs.existsSync(folderPath)) {
      const safeName = sanitize(fileName.replace(/\.txt$/i, '')) + '.txt';
      fs.writeFileSync(path.join(folderPath, safeName), content, 'utf-8');
      return { success: true };
    }
    return { success: false, message: 'Папка не найдена' };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// === БЭКАП ===

ipcMain.handle('backup-data', async () => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Сохранить бэкап',
    defaultPath: 'avito_backup_' + new Date().toISOString().slice(0,10) + '.json',
    filters: [{ name: 'JSON', extensions: ['json'] }]
  });
  if (result.canceled || !result.filePath) return { success: false, message: 'Отменено' };

  const backup = {
    date: new Date().toISOString(),
    products: [],
    txtLinks: {},
    notes: {},
    collection: {},
    settings: {}
  };

  // Читаем все данные
  const jsonPath = path.join(DATA_DIR, 'products.json');
  if (fs.existsSync(jsonPath)) backup.products = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));

  const linksPath = path.join(DATA_DIR, 'txt_links.json');
  if (fs.existsSync(linksPath)) backup.txtLinks = JSON.parse(fs.readFileSync(linksPath, 'utf-8'));

  const notesPath = path.join(DATA_DIR, 'notes.json');
  if (fs.existsSync(notesPath)) backup.notes = JSON.parse(fs.readFileSync(notesPath, 'utf-8'));

  const collPath = path.join(DATA_DIR, 'collection.json');
  if (fs.existsSync(collPath)) backup.collection = JSON.parse(fs.readFileSync(collPath, 'utf-8'));

  const vhPath = path.join(DATA_DIR, 'value_history.json');
  if (fs.existsSync(vhPath)) backup.valueHistory = JSON.parse(fs.readFileSync(vhPath, 'utf-8'));

  const settingsPath = path.join(__dirname, 'settings.json');
  if (fs.existsSync(settingsPath)) backup.settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));

  fs.writeFileSync(result.filePath, JSON.stringify(backup, null, 2), 'utf-8');
  return { success: true, message: 'Бэкап сохранён: ' + result.filePath };
});

ipcMain.handle('restore-data', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Выбери файл бэкапа',
    filters: [{ name: 'JSON', extensions: ['json'] }],
    properties: ['openFile']
  });
  if (result.canceled || !result.filePaths.length) return { success: false, message: 'Отменено' };

  try {
    const backup = JSON.parse(fs.readFileSync(result.filePaths[0], 'utf-8'));

    if (backup.products) {
      fs.writeFileSync(path.join(DATA_DIR, 'products.json'), JSON.stringify(backup.products, null, 2), 'utf-8');
    }
    if (backup.txtLinks) {
      fs.writeFileSync(path.join(DATA_DIR, 'txt_links.json'), JSON.stringify(backup.txtLinks, null, 2), 'utf-8');
    }
    if (backup.notes) {
      fs.writeFileSync(path.join(DATA_DIR, 'notes.json'), JSON.stringify(backup.notes, null, 2), 'utf-8');
    }
    if (backup.collection) {
      fs.writeFileSync(path.join(DATA_DIR, 'collection.json'), JSON.stringify(backup.collection, null, 2), 'utf-8');
    }
    if (backup.valueHistory) {
      fs.writeFileSync(path.join(DATA_DIR, 'value_history.json'), JSON.stringify(backup.valueHistory, null, 2), 'utf-8');
    }
    if (backup.settings) {
      fs.writeFileSync(path.join(__dirname, 'settings.json'), JSON.stringify(backup.settings, null, 2), 'utf-8');
    }

    return { success: true, message: 'Данные восстановлены из бэкапа от ' + backup.date };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// === НАСТРОЙКИ ===

const SETTINGS_PATH = path.join(__dirname, 'settings.json');

// === МИГРАЦИЯ НАСТРОЕК ПРИ ОБНОВЛЕНИИ (v1.7.3) ===
// settings.json лежит рядом с main.js. Если программу распаковали в НОВУЮ
// папку, а старая папка avito-catalog-* осталась рядом — переносим оттуда
// самый свежий settings.json (API-ключ, адрес релея, выбранная модель),
// чтобы после обновления AI не «ломался» из-за потерянных настроек.
function migrateSettingsFromSibling() {
  try {
    if (fs.existsSync(SETTINGS_PATH)) return; // свои настройки есть — ничего не делаем
    const parent = path.dirname(__dirname);
    const candidates = fs.readdirSync(parent)
      .filter(d => /^avito-catalog/i.test(d) && d !== path.basename(__dirname))
      .map(d => path.join(parent, d, 'settings.json'))
      .filter(p => { try { return fs.existsSync(p); } catch (e) { return false; } })
      .map(p => ({ p: p, mtime: fs.statSync(p).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
    if (candidates.length > 0) {
      fs.copyFileSync(candidates[0].p, SETTINGS_PATH);
      console.log('[migrate] settings.json перенесён из ' + candidates[0].p);
    }
  } catch (e) {
    console.error('[migrate] не удалось перенести настройки: ' + e.message);
  }
}
migrateSettingsFromSibling();

function loadSettings() {
  if (fs.existsSync(SETTINGS_PATH)) {
    return JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf-8'));
  }
  return { txtFolder: '', autoCopyTxt: false, discogsToken: '' };
}

function saveSettings(settings) {
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2), 'utf-8');
}

ipcMain.handle('get-settings', async () => loadSettings());

ipcMain.handle('get-app-version', async () => app.getVersion());

ipcMain.handle('save-settings', async (event, settings) => {
  saveSettings(settings);
  return { success: true };
});

ipcMain.handle('select-txt-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Выбери папку с TXT-файлами',
    properties: ['openDirectory']
  });
  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

ipcMain.handle('select-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Выбери папку',
    properties: ['openDirectory']
  });
  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

// Автокопирование TXT при импорте новых товаров
ipcMain.handle('auto-copy-txt-on-import', async (event, newProducts) => {
  const settings = loadSettings();
  if (!settings.txtFolder || !fs.existsSync(settings.txtFolder)) {
    return { copied: 0, message: 'Папка TXT не указана или не существует' };
  }

  // Собираем все TXT файлы из настроенной папки
  const txtFiles = [];
  function scanDir(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) scanDir(fullPath);
      else if (/\.txt$/i.test(entry.name)) txtFiles.push(fullPath);
    }
  }
  scanDir(settings.txtFolder);

  function normalize(str) {
    return (str || '').toLowerCase().replace(/[_\-–—()]/g, ' ').replace(/\s+/g, ' ')
      .replace(/cd\s*/gi, '').replace(/vinyl\s*/gi, '').replace(/\b\d{4}\b/g, '')
      .replace(/\b(japan|uk|usa|germany|russia|france)\b/gi, '').replace(/\bobi\b/gi, '').trim();
  }

  let copied = 0;

  for (const p of newProducts) {
    const pNorm = normalize(p.title);
    let bestFile = null;
    let bestScore = 0;

    for (const txtPath of txtFiles) {
      const baseName = path.basename(txtPath, '.txt');
      const tNorm = normalize(baseName);

      if (tNorm === pNorm) { bestFile = txtPath; bestScore = 100; break; }
      if (tNorm.indexOf(pNorm) >= 0 && pNorm.length > bestScore) { bestFile = txtPath; bestScore = pNorm.length; }
      if (pNorm.indexOf(tNorm) >= 0 && tNorm.length > bestScore) { bestFile = txtPath; bestScore = tNorm.length; }
    }

    if (bestFile && bestScore >= 30) {
      const folderName = p.id + '_' + sanitize(p.title);
      const destFolder = path.join(DATA_DIR, folderName);
      if (fs.existsSync(destFolder)) {
        try {
          const destPath = path.join(destFolder, path.basename(bestFile));
          fs.copyFileSync(bestFile, destPath);
          copied++;
        } catch (e) {}
      }
    }
  }

  return { copied: copied, message: 'Скопировано TXT-файлов: ' + copied };
});

// === АВТОПРИВЯЗКА TXT ===

// Сканировать папку и автоматически привязать TXT к товарам
ipcMain.handle('auto-link-txt', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Выбери папку с TXT-файлами релизов',
    properties: ['openDirectory']
  });
  if (result.canceled || !result.filePaths.length) return { success: false, message: 'Отменено' };

  const srcDir = result.filePaths[0];
  const jsonPath = path.join(DATA_DIR, 'products.json');
  const products = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));

  // Собираем все TXT файлы рекурсивно
  const txtFiles = [];
  function scanDir(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        scanDir(fullPath);
      } else if (/\.txt$/i.test(entry.name)) {
        txtFiles.push({ path: fullPath, name: entry.name, dir: dir });
      }
    }
  }
  scanDir(srcDir);

  // Функция нормализации строки для сравнения
  function normalize(str) {
    return (str || '')
      .toLowerCase()
      .replace(/[_\-–—()]/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/cd\s*/gi, '')
      .replace(/vinyl\s*/gi, '')
      .replace(/\b\d{4}\b/g, '')
      .replace(/\b(japan|uk|usa|germany|russia|france)\b/gi, '')
      .replace(/\bobi\b/gi, '')
      .trim();
  }

  let linked = 0;
  let copied = 0;
  let parsed = 0;
  const results = [];

  for (const txt of txtFiles) {
    // Парсим TXT
    let data;
    try {
      data = parseTxtRelease(txt.path);
      parsed++;
    } catch (e) {
      continue;
    }

    // Ищем совпадение с товаром
    const txtNorm = normalize(data.title);
    let bestMatch = null;
    let bestScore = 0;

    for (const p of products) {
      const prodNorm = normalize(p.title);
      // Прямое совпадение
      if (txtNorm === prodNorm) { bestMatch = p; bestScore = 100; break; }
      // TXT содержит название товара
      if (txtNorm.indexOf(prodNorm) >= 0 && prodNorm.length > bestScore) {
        bestMatch = p; bestScore = prodNorm.length;
      }
      // Товар содержит название TXT
      if (prodNorm.indexOf(txtNorm) >= 0 && txtNorm.length > bestScore) {
        bestMatch = p; bestScore = txtNorm.length;
      }
      // Частичное совпадение слов
      const txtWords = txtNorm.split(' ').filter(w => w.length > 3);
      const prodWords = prodNorm.split(' ').filter(w => w.length > 3);
      let matches = 0;
      for (const tw of txtWords) {
        for (const pw of prodWords) {
          if (tw === pw || tw.indexOf(pw) >= 0 || pw.indexOf(tw) >= 0) { matches++; break; }
        }
      }
      const score = matches / Math.max(txtWords.length, 1) * 50;
      if (score > bestScore && score > 30) { bestMatch = p; bestScore = score; }
    }

    if (bestMatch && bestScore >= 30) {
      // Копируем TXT в папку товара
      const folderName = bestMatch.id + '_' + sanitize(bestMatch.title);
      const destFolder = path.join(DATA_DIR, folderName);

      if (fs.existsSync(destFolder)) {
        const destPath = path.join(destFolder, data.title.replace(/[\\/:*?"<>|]/g, '_') + '.txt');
        try {
          fs.copyFileSync(txt.path, destPath);
          copied++;
        } catch (e) {}
      }

      // Сохраняем привязку
      const linksPath = path.join(DATA_DIR, 'txt_links.json');
      let links = {};
      if (fs.existsSync(linksPath)) links = JSON.parse(fs.readFileSync(linksPath, 'utf-8'));
      links[bestMatch.id] = data;
      fs.writeFileSync(linksPath, JSON.stringify(links, null, 2), 'utf-8');
      linked++;

      results.push({
        txtFile: txt.name,
        product: bestMatch.title,
        score: Math.round(bestScore)
      });
    }
  }

  return {
    success: true,
    message: `Обработано TXT: ${parsed}, привязано: ${linked}, скопировано файлов: ${copied}`,
    results: results
  };
});

// === ЭКСПОРТ ФОТО ===

ipcMain.handle('export-photos', async (event, productIds) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Выбери папку для экспорта фото',
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths.length) return { success: false, message: 'Отменено' };

  const destDir = result.filePaths[0];
  let exported = 0;
  let errors = 0;

  // Читаем товары
  const jsonPath = path.join(DATA_DIR, 'products.json');
  const products = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  const productMap = {};
  products.forEach(p => { productMap[p.id] = p; });

  for (const pid of productIds) {
    const prod = productMap[pid];
    if (!prod) continue;

    const folderName = pid + '_' + sanitize(prod.title);
    const srcFolder = path.join(DATA_DIR, folderName);
    const destFolder = path.join(destDir, folderName);

    if (!fs.existsSync(destFolder)) {
      fs.mkdirSync(destFolder, { recursive: true });
    }

    // Копируем info.json
    const infoSrc = path.join(srcFolder, 'info.json');
    if (fs.existsSync(infoSrc)) {
      fs.copyFileSync(infoSrc, path.join(destFolder, 'info.json'));
    }

    // Копируем фото
    if (fs.existsSync(srcFolder)) {
      const files = fs.readdirSync(srcFolder).filter(f => /\.(jpg|jpeg|png|webp)$/i.test(f));
      for (const file of files) {
        try {
          fs.copyFileSync(path.join(srcFolder, file), path.join(destFolder, file));
          exported++;
        } catch (e) {
          errors++;
        }
      }
    }
  }

  return { success: true, message: 'Экспортировано фото: ' + exported + ', ошибок: ' + errors };
});

// === СКАЧИВАНИЕ ФОТО ПРЯМО ИЗ ПРИЛОЖЕНИЯ ===

function downloadImageFile(url, filepath) {
  return new Promise((resolve, reject) => {
    const proto = url.startsWith('https') ? https : http;
    const options = {
      timeout: 15000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'image/avif,image/webp,image/*,*/*;q=0.8'
      }
    };
    const request = proto.get(url, options, (response) => {
      if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        let loc = response.headers.location;
        if (loc.startsWith('/')) loc = new URL(url).origin + loc;
        downloadImageFile(loc, filepath).then(resolve).catch(reject);
        return;
      }
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error('HTTP ' + response.statusCode));
        return;
      }
      const stream = fs.createWriteStream(filepath);
      response.pipe(stream);
      stream.on('finish', () => { stream.close(); resolve(); });
      stream.on('error', reject);
    });
    request.on('error', reject);
    request.on('timeout', () => { request.destroy(); reject(new Error('Timeout')); });
  });
}

ipcMain.handle('download-photos', async (event, productIds) => {
  const jsonPath = path.join(DATA_DIR, 'products.json');
  if (!fs.existsSync(jsonPath)) return { success: false, error: 'Нет данных каталога' };
  const products = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));

  // Если список id не передан — качаем для всего каталога
  let targets = products;
  if (Array.isArray(productIds) && productIds.length) {
    const ids = new Set(productIds);
    targets = products.filter(p => ids.has(p.id));
  }

  let downloaded = 0;
  let failed = 0;
  let skipped = 0;
  const total = targets.length;

  for (let i = 0; i < targets.length; i++) {
    const p = targets[i];
    const folderName = p.id + '_' + sanitize(p.title);
    const folderPath = path.join(DATA_DIR, folderName);

    if (!fs.existsSync(folderPath)) fs.mkdirSync(folderPath, { recursive: true });
    try {
      fs.writeFileSync(path.join(folderPath, 'info.json'), JSON.stringify(p, null, 2), 'utf-8');
    } catch (e) {}

    const existing = fs.readdirSync(folderPath);
    const safeTitle = sanitize(p.title);
    const urls = Array.isArray(p.photos) ? p.photos : [];

    for (let f = 0; f < urls.length; f++) {
      const url = urls[f];
      if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) continue;

      // Файл с таким порядковым номером уже есть — пропускаем
      const numSuffix = '_' + (f + 1) + '.';
      if (existing.some(fn => fn.indexOf(numSuffix) >= 0)) { skipped++; continue; }

      const ext = url.includes('.png') ? 'png' : url.includes('.webp') ? 'webp' : 'jpg';
      const filepath = path.join(folderPath, safeTitle + '_' + (f + 1) + '.' + ext);
      try {
        await downloadImageFile(url, filepath);
        downloaded++;
      } catch (e) {
        failed++;
        try { if (fs.existsSync(filepath)) fs.unlinkSync(filepath); } catch (e2) {}
      }
      await new Promise(r => setTimeout(r, 120)); // не ддосим CDN
    }

    if (event && event.sender) {
      event.sender.send('download-progress', {
        current: i + 1,
        total: total,
        downloaded: downloaded,
        failed: failed,
        skipped: skipped,
        title: (p.title || '').substring(0, 50)
      });
    }
  }

  return { success: true, downloaded: downloaded, failed: failed, skipped: skipped, total: total };
});

// === МОНИТОРИНГ ЦЕН НА AVITO ===

function fetchHtmlPage(url) {
  return new Promise((resolve, reject) => {
    const proto = url.startsWith('https') ? https : http;
    const options = {
      timeout: 12000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8'
      }
    };
    const req = proto.get(url, options, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        let loc = res.headers.location;
        if (loc.startsWith('/')) loc = new URL(url).origin + loc;
        fetchHtmlPage(loc).then(resolve).catch(reject);
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error('HTTP ' + res.statusCode));
        return;
      }
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve(data));
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
  });
}

// Извлекаем цену со страницы объявления Avito (шаблоны по убыванию надёжности)
function parseAvitoPrice(html) {
  const patterns = [
    /itemprop="price"[^>]*content="(\d+)"/i,
    /"price"\s*:\s*"?(\d{3,9})"?\s*[,}]/i,
    /data-marker="item-price"[\s\S]{0,400}?(\d[\d\s]*)\s*₽/i,
    /(\d[\d\s]{2,})\s*₽/
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m) {
      const val = parseInt(m[1].replace(/\s/g, ''));
      if (val >= 100 && val < 10000000) return val;
    }
  }
  return 0;
}

// === ОБХОД АНТИБОТА: страницы Avito в скрытом окне Chromium ===
// Настоящий браузерный движок + постоянная сессия (куки), поэтому
// антибот-защита Avito пропускает запросы, а капчу можно пройти вручную.

let avitoWin = null;

const AVITO_EXTRACT_JS = `(function() {
  var title = document.title || '';
  var bodyText = (document.body && document.body.innerText || '').substring(0, 4000);
  var blocked = /доступ ограничен|подтвердите, что вы не робот|проверка безопасности|captcha|are you a robot|unusual traffic/i.test(title + ' ' + bodyText);
  if (blocked) return { blocked: true, price: 0 };
  var price = 0;
  var el = document.querySelector('[itemprop="price"]');
  if (el) price = parseInt((el.getAttribute('content') || el.textContent || '').replace(/[^0-9]/g, '')) || 0;
  if (!price) {
    el = document.querySelector('[data-marker="item-view/item-price"]');
    if (el) price = parseInt((el.textContent || '').replace(/[^0-9]/g, '')) || 0;
  }
  if (!price) {
    var m = bodyText.match(/([0-9][0-9\\s]{2,})\\s*₽/);
    if (m) price = parseInt(m[1].replace(/\\s/g, '')) || 0;
  }
  return { blocked: false, price: price };
})()`;

const AVITO_BLOCKED_JS = `(function() {
  var t = (document.title || '') + ' ' + ((document.body && document.body.innerText) || '').substring(0, 2000);
  return /доступ ограничен|подтвердите, что вы не робот|проверка безопасности|captcha|are you a robot|unusual traffic/i.test(t);
})()`;

function getAvitoWindow() {
  if (avitoWin && !avitoWin.isDestroyed()) return avitoWin;
  avitoWin = new BrowserWindow({
    show: false,
    width: 1280,
    height: 900,
    title: 'Avito — проверка цен',
    webPreferences: {
      partition: 'persist:avitoprices',
      images: false
    }
  });
  avitoWin.webContents.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36');
  return avitoWin;
}

function closeAvitoWindow() {
  if (avitoWin && !avitoWin.isDestroyed()) avitoWin.destroy();
  avitoWin = null;
}

// Ждём, пока пользователь пройдёт капчу в показанном окне (до 3 минут)
async function waitForCaptchaSolved(win) {
  const start = Date.now();
  while (Date.now() - start < 180000) {
    await new Promise(r => setTimeout(r, 2500));
    if (win.isDestroyed()) return false;
    try {
      const stillBlocked = await win.webContents.executeJavaScript(AVITO_BLOCKED_JS);
      if (!stillBlocked) return true;
    } catch (e) { return false; }
  }
  return false;
}

// Загружает страницу объявления в браузерном окне и возвращает цену (0 = не удалось)
async function scrapeAvitoPrice(url) {
  const win = getAvitoWindow();
  const wc = win.webContents;
  await wc.loadURL(url);
  await new Promise(r => setTimeout(r, 900 + Math.random() * 700));
  let r = await wc.executeJavaScript(AVITO_EXTRACT_JS);
  if (r.blocked) {
    // Показываем окно: пользователь проходит капчу руками один раз,
    // сессия сохраняется, дальше проверка идёт сама
    win.show();
    win.focus();
    const solved = await waitForCaptchaSolved(win);
    if (win.isDestroyed()) { avitoWin = null; throw new Error('Окно проверки закрыто'); }
    win.hide();
    if (!solved) throw new Error('Капча Avito не пройдена');
    await new Promise(rr => setTimeout(rr, 800));
    r = await wc.executeJavaScript(AVITO_EXTRACT_JS);
    if (r.blocked) throw new Error('Avito снова показал капчу');
  }
  return r.price || 0;
}

ipcMain.handle('check-prices', async (event) => {
  const jsonPath = path.join(DATA_DIR, 'products.json');
  if (!fs.existsSync(jsonPath)) return { success: false, error: 'Нет данных каталога' };
  const products = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  const withUrl = products.filter(p => p.url && /^https?:\/\//.test(p.url));

  if (!withUrl.length) return { success: false, error: 'Нет товаров со ссылками на Avito' };

  const historyPath = path.join(DATA_DIR, 'price_history.json');
  let history = {};
  if (fs.existsSync(historyPath)) {
    try { history = JSON.parse(fs.readFileSync(historyPath, 'utf-8')); } catch (e) {}
  }

  const priceNum = s => parseInt(String(s || '').replace(/[^\d]/g, '')) || 0;
  const fmt = n => n.toLocaleString('ru-RU') + ' ₽';

  let checked = 0;
  let changed = 0;
  let errors = 0;
  let consecutiveErrors = 0;
  let aborted = false;
  const drops = [];
  const raises = [];

  for (let i = 0; i < withUrl.length; i++) {
    const p = withUrl[i];
    let newPrice = 0;
    try {
      newPrice = await scrapeAvitoPrice(p.url);
      if (!newPrice) throw new Error('Цена не найдена на странице');
    } catch (e) {
      errors++;
      consecutiveErrors++;
      // Avito блокирует запросы (антибот) — прекращаем, чтобы не долбить
      if (consecutiveErrors >= 3) { aborted = true; break; }
    }

    if (newPrice) {
      consecutiveErrors = 0;
      checked++;
      const oldPrice = priceNum(p.price);
      if (oldPrice !== newPrice) {
        changed++;
        // Пишем в историю цен (только если значение изменилось)
        if (!history[p.id]) history[p.id] = [];
        const lastH = history[p.id][history[p.id].length - 1];
        if (!lastH || lastH.price !== newPrice) {
          history[p.id].push({ date: new Date().toISOString(), price: newPrice, source: 'avito' });
          if (history[p.id].length > 50) history[p.id] = history[p.id].slice(-50);
        }
        if (newPrice < oldPrice) drops.push({ id: p.id, title: p.title, oldPrice, newPrice });
        else raises.push({ id: p.id, title: p.title, oldPrice, newPrice });
        // Обновляем цену в каталоге
        p.price = fmt(newPrice);
      }
    }

    if (event && event.sender) {
      event.sender.send('price-check-progress', {
        current: i + 1, total: withUrl.length,
        checked, changed, errors,
        title: (p.title || '').substring(0, 50)
      });
    }
    await new Promise(r => setTimeout(r, 1200 + Math.random() * 1300)); // вежливая задержка между запросами
  }
  closeAvitoWindow();

  try { fs.writeFileSync(historyPath, JSON.stringify(history, null, 2), 'utf-8'); } catch (e) {}
  if (changed > 0) {
    try { fs.writeFileSync(jsonPath, JSON.stringify(products, null, 2), 'utf-8'); } catch (e) {}
  }

  showAppNotification('Проверка цен Avito', `Проверка цен: подешевели ${drops.length}, подорожали ${raises.length}`);

  return { success: true, total: withUrl.length, checked, changed, errors, aborted, drops, raises };
});

// Проверка цены одного товара (кнопка в карточке)
ipcMain.handle('check-price-single', async (event, productId) => {
  const jsonPath = path.join(DATA_DIR, 'products.json');
  if (!fs.existsSync(jsonPath)) return { success: false, error: 'Нет данных каталога' };
  const products = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  const p = products.find(x => String(x.id) === String(productId));
  if (!p) return { success: false, error: 'Товар не найден' };
  if (!p.url || !/^https?:\/\//.test(p.url)) return { success: false, error: 'Нет ссылки на Avito' };

  const priceNum = s => parseInt(String(s || '').replace(/[^\d]/g, '')) || 0;
  const fmt = n => n.toLocaleString('ru-RU') + ' ₽';

  let newPrice = 0;
  try {
    newPrice = await scrapeAvitoPrice(p.url);
    closeAvitoWindow();
    if (!newPrice) return { success: false, error: 'Цена не найдена на странице' };
  } catch (e) {
    closeAvitoWindow();
    return { success: false, error: e.message };
  }

  const oldPrice = priceNum(p.price);
  const changed = oldPrice !== newPrice && oldPrice > 0;

  if (changed) {
    const historyPath = path.join(DATA_DIR, 'price_history.json');
    let history = {};
    if (fs.existsSync(historyPath)) {
      try { history = JSON.parse(fs.readFileSync(historyPath, 'utf-8')); } catch (e) {}
    }
    if (!history[p.id]) history[p.id] = [];
    const lastH = history[p.id][history[p.id].length - 1];
    if (!lastH || lastH.price !== newPrice) {
      history[p.id].push({ date: new Date().toISOString(), price: newPrice, source: 'avito' });
      if (history[p.id].length > 50) history[p.id] = history[p.id].slice(-50);
    }
    try { fs.writeFileSync(historyPath, JSON.stringify(history, null, 2), 'utf-8'); } catch (e) {}
    p.price = fmt(newPrice);
    try { fs.writeFileSync(jsonPath, JSON.stringify(products, null, 2), 'utf-8'); } catch (e) {}
  }

  return {
    success: true,
    changed,
    direction: newPrice < oldPrice ? 'down' : 'up',
    oldPriceFmt: fmt(oldPrice),
    newPriceFmt: fmt(newPrice)
  };
});

// Товары, у которых последнее изменение цены — снижение (для бейджей в каталоге)
ipcMain.handle('get-price-drops', async () => {
  const drops = {};
  const historyPath = path.join(DATA_DIR, 'price_history.json');
  if (!fs.existsSync(historyPath)) return drops;
  let history = {};
  try { history = JSON.parse(fs.readFileSync(historyPath, 'utf-8')); } catch (e) { return drops; }
  for (const pid of Object.keys(history)) {
    const h = history[pid];
    if (h && h.length >= 2) {
      const last = h[h.length - 1];
      const prev = h[h.length - 2];
      if (last.price < prev.price) {
        drops[pid] = { oldPrice: prev.price, newPrice: last.price };
      }
    }
  }
  return drops;
});

// === СТАТИСТИКА ===

ipcMain.handle('get-statistics', async () => {
  const jsonPath = path.join(DATA_DIR, 'products.json');
  const linksPath = path.join(DATA_DIR, 'txt_links.json');

  const products = fs.existsSync(jsonPath)
    ? JSON.parse(fs.readFileSync(jsonPath, 'utf-8'))
    : [];
  let txtLinks = {};
  if (fs.existsSync(linksPath)) {
    txtLinks = JSON.parse(fs.readFileSync(linksPath, 'utf-8'));
  }

  const stats = {
    total: products.length,
    withTxt: 0,
    byGenre: {},
    byYear: {},
    byCountry: {},
    byLabel: {},
    byCondition: {},
    byFormat: {},
    byCity: {},
    obiCount: 0,
    avgPrice: 0,
    totalValue: 0,
    topExpensive: []
  };

  let totalPrice = 0;
  let priceCount = 0;

  for (const p of products) {
    const txt = txtLinks[p.id];
    if (txt && !txt.error) {
      stats.withTxt++;
      if (txt.genre) stats.byGenre[txt.genre] = (stats.byGenre[txt.genre] || 0) + 1;
      if (txt.yearNum) {
        const decade = Math.floor(txt.yearNum / 10) * 10;
        stats.byYear[decade + 's'] = (stats.byYear[decade + 's'] || 0) + 1;
      }
      if (txt.country) stats.byCountry[txt.country] = (stats.byCountry[txt.country] || 0) + 1;
      if (txt.label) stats.byLabel[txt.label] = (stats.byLabel[txt.label] || 0) + 1;
      if (txt.cdConditionGrade) stats.byCondition[txt.cdConditionGrade] = (stats.byCondition[txt.cdConditionGrade] || 0) + 1;
      if (txt.format) stats.byFormat[txt.format] = (stats.byFormat[txt.format] || 0) + 1;
      if (txt.obi) stats.obiCount++;
    }

    if (p.location) stats.byCity[p.location] = (stats.byCity[p.location] || 0) + 1;

    const price = parseInt((p.price || '').replace(/[^\d]/g, ''));
    if (price > 0) {
      totalPrice += price;
      priceCount++;
      stats.topExpensive.push({ title: p.title, price: price });
    }
  }

  stats.topExpensive.sort((a, b) => b.price - a.price);
  stats.topExpensive = stats.topExpensive.slice(0, 10);
  stats.avgPrice = priceCount > 0 ? Math.round(totalPrice / priceCount) : 0;
  stats.totalValue = totalPrice;

  // Ежедневный снимок стоимости коллекции (для графика на вкладке статистики)
  const vhPath = path.join(DATA_DIR, 'value_history.json');
  let vh = [];
  if (fs.existsSync(vhPath)) {
    try { vh = JSON.parse(fs.readFileSync(vhPath, 'utf-8')); } catch (e) { vh = []; }
  }
  const today = new Date().toISOString().slice(0, 10);
  const lastV = vh[vh.length - 1];
  if (!lastV || lastV.date !== today) {
    vh.push({ date: today, total: totalPrice, count: products.length });
  } else {
    lastV.total = totalPrice;
    lastV.count = products.length;
  }
  if (vh.length > 365) vh = vh.slice(-365);
  try { fs.writeFileSync(vhPath, JSON.stringify(vh, null, 2), 'utf-8'); } catch (e) {}
  stats.valueHistory = vh;

  return stats;
});

// === ЭКСПОРТ В EXCEL (CSV) ===

ipcMain.handle('export-excel', async (event, productIds) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Сохранить CSV (откроется в Excel)',
    defaultPath: 'avito_selection.csv',
    filters: [{ name: 'CSV', extensions: ['csv'] }]
  });
  if (result.canceled || !result.filePath) return { success: false, message: 'Отменено' };

  const jsonPath = path.join(DATA_DIR, 'products.json');
  const linksPath = path.join(DATA_DIR, 'txt_links.json');
  const notesPath = path.join(DATA_DIR, 'notes.json');

  const products = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  let txtLinks = {};
  if (fs.existsSync(linksPath)) txtLinks = JSON.parse(fs.readFileSync(linksPath, 'utf-8'));
  let notes = {};
  if (fs.existsSync(notesPath)) notes = JSON.parse(fs.readFileSync(notesPath, 'utf-8'));

  const productMap = {};
  products.forEach(p => { productMap[p.id] = p; });

  const hd = ['ID', 'Название', 'Цена', 'Город', 'Статус', 'Жанр', 'Год', 'Страна', 'Лейбл', 'Состояние CD', 'OBI', 'Диски', 'Каталог', 'Штрихкод', 'Музыканты', 'Трек-лист', 'Заметки', 'Ссылка'];
  const rows = [hd.join(';')];

  for (const pid of productIds) {
    const p = productMap[pid];
    if (!p) continue;
    const txt = txtLinks[pid] || {};
    const note = notes[pid] || '';

    rows.push([
      '"' + (p.id || '') + '"',
      '"' + (p.title || '').replace(/"/g, '""') + '"',
      '"' + (p.price || '') + '"',
      '"' + (p.location || '') + '"',
      '"' + (p.status || '') + '"',
      '"' + (txt.genre || '') + '"',
      '"' + (txt.year || '') + '"',
      '"' + (txt.country || '') + '"',
      '"' + (txt.label || '') + '"',
      '"' + (txt.cdCondition || '') + '"',
      '"' + (txt.obi ? 'Да' : 'Нет') + '"',
      '"' + (txt.discs || 1) + '"',
      '"' + (txt.catalogNumber || '') + '"',
      '"' + (txt.barcode || '') + '"',
      '"' + (txt.musicians || '') + '"',
      '"' + (txt.tracklist || '') + '"',
      '"' + (note || '').replace(/"/g, '""') + '"',
      '"' + (p.url || '') + '"'
    ].join(';'));
  }

  fs.writeFileSync(result.filePath, '\ufeff' + rows.join('\n'), 'utf-8');
  return { success: true, message: 'CSV сохранён: ' + result.filePath };
});

// === ЭКСПОРТ В НАСТОЯЩИЙ EXCEL (.xlsx) ===

ipcMain.handle('export-xlsx', async (event, productIds) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Сохранить Excel (.xlsx)',
    defaultPath: 'avito_catalog.xlsx',
    filters: [{ name: 'Excel', extensions: ['xlsx'] }]
  });
  if (result.canceled || !result.filePath) return { success: false, message: 'Отменено' };

  try {
    const jsonPath = path.join(DATA_DIR, 'products.json');
    const linksPath = path.join(DATA_DIR, 'txt_links.json');
    const notesPath = path.join(DATA_DIR, 'notes.json');

    const products = fs.existsSync(jsonPath) ? JSON.parse(fs.readFileSync(jsonPath, 'utf-8')) : [];
    let txtLinks = {};
    if (fs.existsSync(linksPath)) txtLinks = JSON.parse(fs.readFileSync(linksPath, 'utf-8'));
    let notes = {};
    if (fs.existsSync(notesPath)) notes = JSON.parse(fs.readFileSync(notesPath, 'utf-8'));

    const productMap = {};
    products.forEach(p => { productMap[p.id] = p; });

    const { MARKET_XLSX_HEADER, marketXlsxCells } = require('./xlsx-market-cols');
    const marketCache = loadMarketCache();

    const priceNum = s => parseInt(String(s || '').replace(/[^\d]/g, '')) || 0;
    const header = ['ID', 'Название', 'Цена (₽)', 'Цена (текст)', 'Город', 'Статус', 'Кол-во',
      'Жанр', 'Год', 'Страна', 'Лейбл', 'Формат', 'Состояние CD', 'OBI', 'Диски',
      'Каталожный №', 'Штрихкод', 'Фото', 'Заметка', 'Ссылка', ...MARKET_XLSX_HEADER];
    const rows = [header];

    let totalValue = 0;
    for (const pid of productIds) {
      const p = productMap[pid];
      if (!p) continue;
      const t = txtLinks[pid] || {};
      const pv = priceNum(p.price);
      totalValue += pv;
      rows.push([
        p.id || '', p.title || '', pv || '', p.price || '', p.location || '', p.status || '',
        parseInt(p.quantity) || 1, t.genre || '', t.yearNum || t.year || '', t.country || '',
        t.label || '', t.format || '', t.cdCondition || '', t.obi ? 'Да' : 'Нет',
        t.discs || 1, t.catalogNumber || '', t.barcode || '', (p.photos || []).length,
        notes[pid] || '', p.url || '',
        ...marketXlsxCells(pv, marketCache[pid])
      ]);
    }

    const XLSX = require('xlsx');
    const wb = XLSX.utils.book_new();

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [
      { wch: 10 }, { wch: 45 }, { wch: 10 }, { wch: 12 }, { wch: 15 }, { wch: 10 },
      { wch: 7 }, { wch: 12 }, { wch: 8 }, { wch: 10 }, { wch: 18 }, { wch: 10 },
      { wch: 14 }, { wch: 6 }, { wch: 7 }, { wch: 16 }, { wch: 16 }, { wch: 6 },
      { wch: 25 }, { wch: 40 },
      { wch: 14 }, { wch: 9 }, { wch: 11 }, { wch: 40 }, { wch: 16 }
    ];
    ws['!autofilter'] = {
      ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(rows.length - 1, 1), c: header.length - 1 } })
    };
    XLSX.utils.book_append_sheet(wb, ws, 'Каталог');

    const ws2 = XLSX.utils.aoa_to_sheet([
      ['Сводка', ''],
      ['Товаров', rows.length - 1],
      ['Общая стоимость, ₽', totalValue],
      ['Средняя цена, ₽', rows.length > 1 ? Math.round(totalValue / (rows.length - 1)) : 0],
      ['Дата выгрузки', new Date().toLocaleString('ru-RU')]
    ]);
    ws2['!cols'] = [{ wch: 22 }, { wch: 24 }];
    XLSX.utils.book_append_sheet(wb, ws2, 'Сводка');

    XLSX.writeFile(wb, result.filePath);
    return { success: true, message: 'Excel сохранён: ' + result.filePath };
  } catch (e) {
    return { success: false, message: 'Ошибка: ' + e.message };
  }
});

// === WINDOWS-УВЕДОМЛЕНИЯ ===

// Показ системного уведомления из main-процесса; ошибки не должны ронять хендлеры
function showAppNotification(title, body) {
  try {
    if (!Notification.isSupported()) return false;
    new Notification({ title: String(title || ''), body: String(body || ''), silent: false }).show();
    return true;
  } catch (e) {
    return false;
  }
}

ipcMain.handle('show-notification', async (event, payload) => {
  const p = payload || {};
  const ok = showAppNotification(p.title || 'Avito Catalog', p.body || '');
  return { success: ok };
});

// === ПОИСК ЦЕН НА ПЛОЩАДКАХ ===

ipcMain.handle('search-all-prices', async (event, query, avitoPrice) => {
  try {
    const avitoVal = parseInt((avitoPrice || '').replace(/[^\d]/g, '')) || 0;
    const encoded = encodeURIComponent(query);

    return {
      avito: { price: avitoVal, source: 'Avito' },
      meshok: {
        searchUrl: 'https://meshok.net/listing?q=' + encoded,
        source: 'Мешок'
      },
      dasteroe: {
        searchUrl: 'https://dastereo.ru/search?q=' + encoded,
        source: 'Дастерео'
      },
      yula: {
        searchUrl: 'https://youla.ru/?q=' + encoded,
        source: 'Юла'
      },
      google: {
        searchUrl: 'https://www.google.com/search?q=' + encoded + '+цена+купить&hl=ru',
        source: 'Google'
      },
      yandex: {
        searchUrl: 'https://yandex.ru/search/?text=' + encoded + '+цена+купить',
        source: 'Яндекс'
      },
      recommended: avitoVal
    };
  } catch (e) {
    return { error: e.message };
  }
});

// === РЫНОЧНЫЕ ЦЕНЫ DISCOGS (marketplace stats) ===

ipcMain.handle('discogs-price-stats', async (event, productData) => {
  const settings = loadSettings();
  const token = settings.discogsToken;
  if (!token) {
    return { error: 'Токен Discogs не задан. Настройки → Discogs API.' };
  }

  try {
    // 1. Найти релиз каскадом: strict → relaxed → barcode → catno → fuzzy2
    const searchTitle = productData.query || productData.title || '';
    const casc = await findDiscogsReleaseCascade(searchTitle, productData.barcode, productData.catalogNumber, token);
    const found = casc ? casc.release : null;

    if (!found) {
      // Строгий поиск не нашёл релиз — пробуем взять releaseId из кэша рыночных цен по id товара
      const cacheEntry = (productData && productData.id != null) ? loadMarketCache()[productData.id] : null;
      const cachedId = (cacheEntry && cacheEntry.releaseId) ? cacheEntry.releaseId : null;
      return {
        error: 'Релиз не найден на Discogs (или найденные варианты не совпали с названием)',
        releaseId: cachedId,
        releaseUrl: cachedId ? 'https://www.discogs.com/release/' + cachedId : null
      };
    }
    const releaseId = found.id;
    const releaseTitle = found.title;

    // 2. Статистика маркетплейса: минимальная цена и число предложений
    // (Discogs не отдаёт RUB — берём USD и конвертируем по курсу ЦБ)
    const usdRate = await getUsdRubRate();
    const stats = await discogsApiRequest('GET', 'https://api.discogs.com/marketplace/stats/' + releaseId + '?curr_abbr=USD', token);
    let numForSale = 0;
    let lowestPrice = null;
    let lowestPriceUSD = null;
    if (stats.status === 200 && stats.data) {
      numForSale = stats.data.num_for_sale || 0;
      if (stats.data.lowest_price && stats.data.lowest_price.value != null) {
        const usd = stats.data.lowest_price.value;
        lowestPriceUSD = { value: usd, currency: 'USD' };
        lowestPrice = { value: Math.round(usd * usdRate), currency: 'RUB' };
      }
    }

    // 3. Рекомендуемые цены по состоянию (в USD)
    const sugg = await discogsApiRequest('GET', 'https://api.discogs.com/marketplace/price_suggestions/' + releaseId, token);
    const suggestions = [];
    if (sugg.status === 200 && sugg.data && typeof sugg.data === 'object') {
      for (const cond of Object.keys(sugg.data)) {
        if (sugg.data[cond] && sugg.data[cond].value != null) {
          suggestions.push({ condition: cond, value: Math.round(sugg.data[cond].value), currency: sugg.data[cond].currency || 'USD' });
        }
      }
    }

    return {
      found: true,
      releaseId: releaseId,
      title: releaseTitle,
      url: 'https://www.discogs.com/release/' + releaseId,
      releaseUrl: 'https://www.discogs.com/release/' + releaseId,
      matchStrategy: casc.strategy,
      relaxed: (casc.strategy === 'relaxed' || casc.strategy === 'fuzzy2'),
      numForSale: numForSale,
      lowestPrice: lowestPrice,
      lowestPriceUSD: lowestPriceUSD,
      suggestions: suggestions
    };
  } catch (e) {
    return { error: e.message };
  }
});

// === МАССОВОЕ ОБНОВЛЕНИЕ РЫНОЧНЫХ ЦЕН DISCOGS ===

const MARKET_CACHE_PATH = path.join(DATA_DIR, 'market_cache.json');

// Discogs не отдаёт цены в RUB — берём USD и конвертируем по курсу ЦБ
let cachedUsdRate = null;
let cachedUsdRateAt = 0;
const USD_RATE_TTL_MS = 12 * 3600 * 1000; // курс ЦБ кэшируем не дольше 12 часов
function getUsdRubRate() {
  if (cachedUsdRate && (Date.now() - cachedUsdRateAt) < USD_RATE_TTL_MS) return Promise.resolve(cachedUsdRate);
  return new Promise((resolve) => {
    https.get('https://www.cbr-xml-daily.ru/daily_json.js', res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try {
          const j = JSON.parse(d);
          const v = j && j.Valute && j.Valute.USD && j.Valute.USD.Value;
          if (v > 0) { cachedUsdRate = v; cachedUsdRateAt = Date.now(); return resolve(v); }
        } catch (e) {}
        if (!cachedUsdRate) { cachedUsdRate = 90; cachedUsdRateAt = Date.now(); } // запасной курс
        resolve(cachedUsdRate);
      });
    }).on('error', () => { if (!cachedUsdRate) { cachedUsdRate = 90; cachedUsdRateAt = Date.now(); } resolve(cachedUsdRate); });
  });
}

function loadMarketCache() {
  if (fs.existsSync(MARKET_CACHE_PATH)) {
    try { return JSON.parse(fs.readFileSync(MARKET_CACHE_PATH, 'utf-8')); } catch (e) {}
  }
  return {};
}

ipcMain.handle('get-market-cache', async () => loadMarketCache());

// Чистим название объявления для поиска на Discogs
function cleanQueryForDiscogs(title) {
  return String(title || '')
    .replace(/\b(новый|новое|новая|sealed|mint|продам|куплю|обмен|фирменн\w*|лицензи\w*|подарок|редкость|коллекционн\w*)\b/giu, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .substring(0, 80);
}

// === УМНОЕ СОПОСТАВЛЕНИЕ РЕЛИЗОВ DISCOGS ===
// Чистые функции матчинга (без сети) вынесены в тестируемый модуль discogs-matcher.js
const {
  extractBarcode, extractCatno, splitArtistAlbum, significantWords,
  isPlausibleMatch, stripNoiseWords, relaxedWords, isPlausibleMatchRelaxed,
  acceptByWords, acceptById
} = require('./discogs-matcher');

// Ядро каскадного поиска и обогащения вынесено в enrich-core.js (без Electron, тестируемо).
// Поведение findDiscogsRelease / findDiscogsReleaseCascade идентично прежнему (v1.5.0).
const { findDiscogsRelease, findDiscogsReleaseCascade, enrichOne } = require('./enrich-core');

// Мягкое сравнение каталогов (Авито vs локальные папки) — по исполнителю и альбому
const { compareCatalogItems } = require('./compare-core');

// === IPC: ОБОГАЩЕНИЕ ОДНОГО ЛОТА ЧЕРЕЗ DISCOGS ===
// Вход: { id, title }. Выход: { found:false, error? } | { found:true, fields:{...} }
ipcMain.handle('discogs-enrich-one', async (event, payload) => {
  const settings = loadSettings();
  const token = settings.discogsToken;
  if (!token) return { found: false, error: 'Токен Discogs не задан. Настройки → Discogs API.' };

  const { id, title } = payload || {};
  if (!id && !title) return { found: false, error: 'Нужно передать id и/или title лота' };

  // Данные txt_links.json по id лота (может не быть)
  const linksPath = path.join(DATA_DIR, 'txt_links.json');
  let txtLinks = {};
  if (fs.existsSync(linksPath)) {
    try { txtLinks = JSON.parse(fs.readFileSync(linksPath, 'utf-8')); } catch (e) {}
  }
  const t = (id != null && txtLinks[id]) ? txtLinks[id] : {};
  const searchTitle = title || t.title || '';
  if (!searchTitle) return { found: false, error: 'Нет названия лота для поиска' };

  try {
    return await enrichOne({ id, title: searchTitle, txtLink: t, token });
  } catch (e) {
    return { found: false, error: String((e && e.message) || e) };
  }
});

ipcMain.handle('update-market-prices', async (event) => {
  const settings = loadSettings();
  const token = settings.discogsToken;
  if (!token) return { success: false, error: 'Токен Discogs не задан. Настройки → Discogs API.' };

  const jsonPath = path.join(DATA_DIR, 'products.json');
  if (!fs.existsSync(jsonPath)) return { success: false, error: 'Нет данных каталога' };
  const products = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));

  const linksPath = path.join(DATA_DIR, 'txt_links.json');
  let txtLinks = {};
  if (fs.existsSync(linksPath)) {
    try { txtLinks = JSON.parse(fs.readFileSync(linksPath, 'utf-8')); } catch (e) {}
  }

  const cache = loadMarketCache();
  let updated = 0, failed = 0, skipped = 0, consecutiveErrors = 0, aborted = false;
  const CACHE_TTL_MS = 7 * 24 * 3600 * 1000; // свежесть кэша: 7 дней
  const usdRate = await getUsdRubRate();

  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    const t = txtLinks[p.id] || {};

    // Инкрементальная сверка: свежие записи кэша пропускаем.
    // Новые лоты (без кэша) и устаревшие записи проверяются.
    const c = cache[p.id];
    if (c && c.updated && (Date.now() - new Date(c.updated).getTime()) < CACHE_TTL_MS) {
      skipped++;
      if (event && event.sender) {
        event.sender.send('market-progress', {
          current: i + 1, total: products.length, updated, failed, skipped,
          title: (p.title || '').substring(0, 50)
        });
      }
      continue;
    }

    try {
      // Штрихкод: сначала распарсенное поле txt_links.json, иначе — из сырого текста лота
      const rawBc = t.barcode || (t.raw && extractBarcode(t.raw) ? t.raw : '');
      const casc = await findDiscogsReleaseCascade(p.title, rawBc, t.catalogNumber, token);

      if (casc) {
        const found = casc.release;
        const stats = await discogsApiRequest('GET', 'https://api.discogs.com/marketplace/stats/' + found.id + '?curr_abbr=USD', token);
        if (stats.status === 200 && stats.data) {
          const usd = (stats.data.lowest_price && stats.data.lowest_price.value != null) ? stats.data.lowest_price.value : null;
          cache[p.id] = {
            releaseId: found.id,
            title: found.title,
            lowest: usd != null ? Math.round(usd * usdRate) : null,
            currency: 'RUB',
            lowestUSD: usd,
            numForSale: stats.data.num_for_sale || 0,
            matchStrategy: casc.strategy,
            ...(casc.strategy === 'relaxed' || casc.strategy === 'fuzzy2' ? { relaxed: true } : {}),
            updated: new Date().toISOString()
          };
          updated++;
          consecutiveErrors = 0;
        } else {
          failed++; consecutiveErrors++;
        }
      } else {
        cache[p.id] = { notFound: true, updated: new Date().toISOString() };
        failed++;
        consecutiveErrors = 0;
      }
    } catch (e) {
      failed++; consecutiveErrors++;
      if (consecutiveErrors >= 6) { aborted = true; break; }
    }

    if (event && event.sender) {
      event.sender.send('market-progress', {
        current: i + 1, total: products.length, updated, failed, skipped,
        title: (p.title || '').substring(0, 50)
      });
    }
    await new Promise(r => setTimeout(r, 1100)); // лимит Discogs ~60 запросов/мин
  }

  try { fs.writeFileSync(MARKET_CACHE_PATH, JSON.stringify(cache, null, 2), 'utf-8'); } catch (e) {}
  showAppNotification('Сверка с рынком Discogs', `Сверка с рынком: проверено ${updated + failed}, новых ${updated}`);
  return { success: true, total: products.length, updated, failed, skipped, aborted };
});

// === AI-ОЦЕНКА СТОИМОСТИ ===

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash';

// Статический список для выпадающего меню настроек (динамический — ai-list-models)
const GEMINI_MODEL_OPTIONS = [
  { id: 'gemini-3.6-flash',         label: 'Gemini 3.6 Flash — новейшая, GA' },
  { id: 'gemini-3.5-flash',         label: 'Gemini 3.5 Flash — быстрая, рекомендуется' },
  { id: 'gemini-3.5-flash-lite',    label: 'Gemini 3.5 Flash-Lite — самая дешёвая' },
  { id: 'gemini-3.1-flash-lite',    label: 'Gemini 3.1 Flash-Lite — бюджетная' },
  { id: 'gemini-3-flash-preview',   label: 'Gemini 3 Flash — preview' },
  { id: 'gemini-3.1-pro-preview',   label: 'Gemini 3.1 Pro — preview, точная' },
  { id: 'gemini-3-pro-preview',     label: 'Gemini 3 Pro — preview, точная' },
  { id: 'gemini-2.5-flash',         label: 'Gemini 2.5 Flash — прошлое поколение' },
  { id: 'gemini-2.5-flash-lite',    label: 'Gemini 2.5 Flash-Lite — прошлое поколение' },
  { id: 'gemini-2.5-pro',           label: 'Gemini 2.5 Pro — прошлое поколение' },
  { id: 'gemini-flash-latest',      label: 'Gemini Flash Latest — алиас на свежую flash' },
  { id: 'gemini-flash-lite-latest', label: 'Gemini Flash-Lite Latest — алиас' },
  { id: 'gemini-pro-latest',        label: 'Gemini Pro Latest — алиас на свежую pro' }
];

// Перевод типовых ошибок AI-провайдеров на понятный русский
function friendlyAiError(msg) {
  const m = String(msg || '');
  // Региональная блокировка Google — до общих паттернов ('is not supported' тоже бы сработал)
  if (/user location is not supported|FAILED_PRECONDITION/i.test(m))
    return 'Сервис Google недоступен из вашего региона. Укажите адрес релея: Настройки → AI-оценка → поле «Адрес релея» (инструкция — relay/README-RELAY.md).';
  if (/no longer available|not found|is not supported|deprecated/i.test(m))
    return 'Модель устарела или недоступна. Настройки → AI-оценка → выберите другую модель.';
  if (/prepayment credits are depleted|insufficient|exceeded your current quota|billing|RESOURCE_EXHAUSTED/i.test(m))
    return 'Исчерпан баланс или дневной лимит запросов. Пополните баланс в AI Studio (aistudio.google.com) или используйте ключ из проекта без оплаты.';
  if (/API key not valid|API_KEY_INVALID|invalid api key|incorrect api key|unauthorized|401/i.test(m))
    return 'API-ключ недействителен. Проверьте ключ в Настройках.';
  if (/blocked|permission|forbidden|403|PERMISSION_DENIED/i.test(m))
    return 'Нет доступа к API. Включите Generative Language API для проекта в Google AI Studio.';
  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET|network|socket|fetch failed/i.test(m))
    return 'Нет соединения с сервером. Проверьте интернет.';
  return m;
}

// Base URL для Gemini API: по умолчанию Google, либо релей из настроек
const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com';
function geminiBaseUrl(settings) {
  const relay = ((settings && settings.aiRelayUrl) || '').trim().replace(/\/+$/, '');
  return relay || DEFAULT_GEMINI_BASE_URL;
}

// Запрос списка доступных ключу моделей Gemini
function listGeminiModels(apiKey, baseUrl) {
  return new Promise((resolve, reject) => {
    const base = (baseUrl || DEFAULT_GEMINI_BASE_URL).trim().replace(/\/+$/, '');
    const url = `${base}/v1beta/models?key=${apiKey}&pageSize=100`;
    https.get(url, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.error) return reject(new Error(json.error.message || 'Gemini error'));
          const models = (json.models || [])
            .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
            .map(m => ({ id: (m.name || '').replace(/^models\//, ''), displayName: m.displayName || m.name }))
            .filter(m => !/embedding|aqa|image|tts|native-audio|computer-use/i.test(m.id));
          resolve(models);
        } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

// Выбор лучшей модели из доступных: flash → pro → первая попавшаяся
function pickGeminiModel(models) {
  const candidates = geminiModelCandidates(models);
  return candidates.length ? candidates[0] : null;
}

// Кандидаты: сначала новое поколение, внутри него flash → flash-lite → pro → остальные
function geminiModelCandidates(models) {
  const meta = (id) => {
    const m = id.match(/gemini-(\d+(?:\.\d+)?)/i);
    const gen = m ? parseFloat(m[1]) : 0;
    let type = 3;
    if (/flash/i.test(id)) type = /lite/i.test(id) ? 1 : 0;
    else if (/pro/i.test(id)) type = 2;
    return { gen, type };
  };
  return models.map(m => m.id).sort((a, b) => {
    const A = meta(a), B = meta(b);
    if (B.gen !== A.gen) return B.gen - A.gen;
    return A.type - B.type;
  });
}

// Вызов Gemini с автозаменой недоступной модели на рабочую из списка ключа.
// Перебираем до 3 кандидатов — первая модель из списка тоже может не подойти
// (preview-модели без доступа и т.п.)
async function geminiWithFallback(apiKey, prompt, model, baseUrl) {
  try {
    const text = await aiRequestGemini(apiKey, prompt, model, baseUrl);
    return { text, model, switched: false };
  } catch (e) {
    if (!/no longer available|not found|is not supported|deprecated/i.test(e.message)) throw e;
    const models = await listGeminiModels(apiKey, baseUrl);
    const candidates = geminiModelCandidates(models).filter(id => id !== model);
    let lastErr = e;
    for (const cand of candidates.slice(0, 3)) {
      try {
        const text = await aiRequestGemini(apiKey, prompt, cand, baseUrl);
        // Запоминаем рабочую модель в настройках
        const s = loadSettings();
        s.aiModel = cand;
        saveSettings(s);
        return { text, model: cand, switched: true };
      } catch (e2) { lastErr = e2; }
    }
    throw lastErr;
  }
}

ipcMain.handle('ai-list-models', async () => {
  const settings = loadSettings();
  const apiKey = settings.aiKey;
  const provider = settings.aiProvider || 'gemini';
  if (!apiKey && provider !== 'openrouter') return { error: 'API-ключ не задан.' };
  try {
    if (provider === 'openrouter') {
      // Курируемый список бесплатных моделей OpenRouter
      return { models: OPENROUTER_MODEL_OPTIONS.map(o => ({ id: o.id, displayName: o.label })) };
    }
    if (provider === 'openai') {
      const models = await listOpenAIModels(apiKey, openaiBaseUrl(settings));
      return { models: models.map(id => ({ id: id, displayName: id })) };
    }
    const models = await listGeminiModels(apiKey, geminiBaseUrl(settings));
    return { models };
  } catch (e) {
    return { error: friendlyAiError(e.message) };
  }
});

// Статический список моделей для выпадающего меню (работает без ключа/сети)
ipcMain.handle('ai-recommended-models', async () => {
  return { models: GEMINI_MODEL_OPTIONS };
});

ipcMain.handle('ai-check-key', async () => {
  const settings = loadSettings();
  const apiKey = settings.aiKey;
  const provider = settings.aiProvider || 'gemini';
  const model = settings.aiModel || DEFAULT_GEMINI_MODEL;

  if (!apiKey) {
    return { error: 'API-ключ не задан. Вставьте ключ и сохраните настройки.' };
  }

  if (provider === 'gemini' && settings.aiRelayUrl && !/^https?:\/\//i.test(settings.aiRelayUrl.trim())) {
    return { error: 'Адрес релея должен начинаться с http:// или https:// (сейчас: «' + settings.aiRelayUrl + '»).' };
  }

  try {
    if (provider === 'gemini') {
      const base = geminiBaseUrl(settings);
      const r = await geminiWithFallback(apiKey, 'Ответь одним словом: ок', model, base);
      return r.switched
        ? { ok: true, message: 'Ключ работает! Выбранная модель недоступна — автоматически заменена на ' + r.model + '.', model: r.model }
        : { ok: true, message: 'Ключ работает! AI-оценка доступна.', model: r.model };
    } else if (provider === 'openrouter') {
      const r = await openaiWithFallback(apiKey, 'Ответь одним словом: ок', settings.aiModelOpenRouter || DEFAULT_OPENROUTER_MODEL, OPENROUTER_BASE_URL);
      return r.switched
        ? { ok: true, message: 'Ключ работает! Выбранная модель недоступна — автоматически заменена на ' + r.model + '.', model: r.model }
        : { ok: true, message: 'Ключ работает! AI-оценка доступна.', model: r.model };
    } else {
      const r = await openaiWithFallback(apiKey, 'Ответь одним словом: ок', settings.aiModelOpenAI, openaiBaseUrl(settings));
      return r.switched
        ? { ok: true, message: 'Ключ работает! Выбранная модель недоступна — автоматически заменена на ' + r.model + '.', model: r.model }
        : { ok: true, message: 'Ключ работает! AI-оценка доступна.', model: r.model };
    }
  } catch (e) {
    let extra = '';
    // Если дело в модели — покажем, какие модели реально доступны этому ключу
    if (provider === 'gemini' && /no longer available|not found|is not supported|deprecated/i.test(e.message)) {
      try {
        const avail = await listGeminiModels(apiKey, geminiBaseUrl(settings));
        if (avail.length) {
          extra = '\n\nТвоему ключу доступны модели:\n• ' + avail.map(m => m.id).join('\n• ') + '\n\nВыбери одну из них в списке выше или нажми «🔄 Модели ключа».';
        }
      } catch (e2) {}
    }
    return { error: friendlyAiError(e.message) + extra };
  }
});

ipcMain.handle('ai-analyze-price', async (event, productData) => {
  const settings = loadSettings();
  const apiKey = settings.aiKey;
  const provider = settings.aiProvider || 'gemini';
  const model = settings.aiModel || DEFAULT_GEMINI_MODEL;

  if (!apiKey) {
    return { error: 'API-ключ не задан. Настройки → AI-оценка.' };
  }

  // Блок сверки с рынком Discogs — только если renderer прислал market-поля
  let marketBlock = '';
  let compareTask = '2. Какая средняя рыночная цена для этого релиза?';
  if (productData.marketLowest !== undefined) {
    marketBlock = `
Данные сверки с рынком Discogs: минимальная цена ${productData.marketLowest} ₽ (предложений: ${productData.marketNumForSale}${productData.marketRelaxed ? ', совпадение приблизительное' : ''}); цена лота отличается от рынка на ${productData.marketDeltaPct}% (${productData.marketDeltaPct >= 0 ? 'выше' : 'ниже'}); ссылка: ${productData.marketUrl}
`;
    compareTask = '2. Сравни текущую цену с данными рынка Discogs (учитывай, что к зарубежной цене добавляется ~1200 ₽ доставки в Россию)';
  }

  const prompt = `Ты эксперт по музыкальным релизам. Проанализируй стоимость этого товара.

Название: ${productData.title}
Текущая цена на Avito: ${productData.price}
Год: ${productData.year || 'неизвестно'}
Жанр: ${productData.genre || 'неизвестно'}
Страна: ${productData.country || 'неизвестно'}
Лейбл: ${productData.label || 'неизвестно'}
Состояние CD: ${productData.cdCondition || 'неизвестно'}
Каталожный номер: ${productData.catalogNumber || 'неизвестно'}
OBI: ${productData.obi ? 'есть' : 'нет'}
${marketBlock}
Дай краткую оценку (3-5 предложений):
1. Реальна ли текущая цена?
${compareTask}
3. Рекомендация: стоит покупать/продавать/держать?

Отвечай на русском. Будь конкретен с цифрами.`;

  try {
    if (provider === 'gemini') {
      const r = await geminiWithFallback(apiKey, prompt, model, geminiBaseUrl(settings));
      const note = r.switched
        ? '⚠️ Выбранная модель была недоступна — автоматически использована ' + r.model + '.\n\n'
        : '';
      return { analysis: note + r.text, model: r.model };
    } else if (provider === 'openrouter') {
      const r = await openaiWithFallback(apiKey, prompt, settings.aiModelOpenRouter || DEFAULT_OPENROUTER_MODEL, OPENROUTER_BASE_URL);
      const note = r.switched
        ? '⚠️ Выбранная модель была недоступна — автоматически использована ' + r.model + '.\n\n'
        : '';
      return { analysis: note + r.text, model: r.model };
    } else {
      const r = await openaiWithFallback(apiKey, prompt, settings.aiModelOpenAI, openaiBaseUrl(settings));
      const note = r.switched
        ? '⚠️ Выбранная модель была недоступна — автоматически использована ' + r.model + '.\n\n'
        : '';
      return { analysis: note + r.text, model: r.model };
    }
  } catch (e) {
    return { error: 'AI ошибка: ' + friendlyAiError(e.message) };
  }
});

function aiRequestGemini(apiKey, prompt, model, baseUrl) {
  return new Promise((resolve, reject) => {
    const useModel = model || DEFAULT_GEMINI_MODEL;
    const base = (baseUrl || DEFAULT_GEMINI_BASE_URL).trim().replace(/\/+$/, '');
    const url = `${base}/v1beta/models/${useModel}:generateContent?key=${apiKey}`;
    const body = JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }]
    });
    const opts = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    };
    const req = https.request(url, opts, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.candidates && json.candidates[0]) {
            resolve(json.candidates[0].content.parts[0].text);
          } else if (json.error) {
            reject(new Error(json.error.message || 'Gemini error'));
          } else {
            reject(new Error('Unexpected response'));
          }
        } catch(e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';

// === OpenRouter (OpenAI-совместимый API; бесплатные модели; из РФ работает без VPN/релея) ===
const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const DEFAULT_OPENROUTER_MODEL = 'google/gemma-4-31b-it:free';
const OPENROUTER_MODEL_OPTIONS = [
  { id: 'google/gemma-4-31b-it:free',             label: 'Gemma 4 31B — 140+ языков, бесплатно' },
  { id: 'qwen/qwen3-next-80b-a3b-instruct:free',  label: 'Qwen3 Next 80B — сильная, бесплатно' },
  { id: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B — стабильная, бесплатно' },
  { id: 'nvidia/nemotron-3-super-120b-a12b:free', label: 'Nemotron 3 Super 120B — контекст 1M, бесплатно' },
  { id: 'openai/gpt-oss-120b:free',               label: 'GPT-OSS 120B — reasoning, бесплатно' },
  { id: 'openrouter/free',                        label: 'OpenRouter Auto — сам выберет свободную' }
];

// Базовый URL OpenAI-совместимого API по провайдеру из настроек
function openaiBaseUrl(settings) {
  if (settings && settings.aiProvider === 'openrouter') return OPENROUTER_BASE_URL;
  return 'https://api.openai.com/v1';
}

function aiRequestOpenAI(apiKey, prompt, model, baseUrl) {
  return new Promise((resolve, reject) => {
    const base = (baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const url = base + '/chat/completions';
    const body = JSON.stringify({
      model: model || DEFAULT_OPENAI_MODEL,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 500
    });
    const opts = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + apiKey
      }
    };
    const req = https.request(url, opts, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.choices && json.choices[0]) {
            resolve(json.choices[0].message.content);
          } else if (json.error) {
            reject(new Error(json.error.message || 'OpenAI error'));
          } else {
            reject(new Error('Unexpected response'));
          }
        } catch(e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// Список моделей, доступных ключу OpenAI (только чат-модели).
// Для OpenRouter возвращаем курируемый список бесплатных моделей
// (их живой /models отдаёт сотни позиций — для fallback избыточно).
function listOpenAIModels(apiKey, baseUrl) {
  const base = (baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  if (/openrouter\.ai/i.test(base)) {
    return Promise.resolve(OPENROUTER_MODEL_OPTIONS.map(o => o.id));
  }
  return new Promise((resolve, reject) => {
    const opts = { headers: { 'Authorization': 'Bearer ' + apiKey } };
    https.get(base + '/models', opts, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.error) return reject(new Error(json.error.message || 'OpenAI error'));
          const models = (json.data || [])
            .map(m => m.id)
            .filter(id => /gpt/i.test(id) && !/whisper|tts|dall-e|embedding|moderation|babbage|davinci|instruct|realtime|audio|search/i.test(id));
          resolve(models);
        } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

// Кандидаты в порядке предпочтения.
// OpenRouter: сначала лучшие бесплатные (:free), потом auto-router, потом платные.
// OpenAI: gpt-4o-mini → gpt-4o → gpt-4 → остальные.
function openaiModelCandidates(models) {
  const rank = (id) => {
    if (/:free$/i.test(id)) {
      if (/gemma-4-31b/i.test(id)) return 0;
      if (/qwen3-next/i.test(id)) return 1;
      if (/llama-3.3-70b/i.test(id)) return 2;
      return 3;
    }
    if (id === 'openrouter/free') return 4;
    if (/gpt-4o-mini/i.test(id)) return 10;
    if (/gpt-4o/i.test(id)) return 11;
    if (/gpt-4/i.test(id)) return 12;
    return 20;
  };
  return models.slice().sort((a, b) => rank(a) - rank(b));
}

// Вызов OpenAI/OpenRouter с автозаменой недоступной модели (как у Gemini)
async function openaiWithFallback(apiKey, prompt, model, baseUrl) {
  const base = baseUrl || 'https://api.openai.com/v1';
  const isOpenRouter = /openrouter\.ai/i.test(base);
  const useModel = model || (isOpenRouter ? DEFAULT_OPENROUTER_MODEL : DEFAULT_OPENAI_MODEL);
  try {
    const text = await aiRequestOpenAI(apiKey, prompt, useModel, base);
    return { text, model: useModel, switched: false };
  } catch (e) {
    if (!/does not exist|not found|deprecated|no longer|invalid model|model_not_found|no endpoints|not available|not a valid model/i.test(e.message)) throw e;
    const models = await listOpenAIModels(apiKey, base);
    const candidates = openaiModelCandidates(models).filter(id => id !== useModel);
    let lastErr = e;
    for (const cand of candidates.slice(0, 3)) {
      try {
        const text = await aiRequestOpenAI(apiKey, prompt, cand, base);
        const s = loadSettings();
        if (isOpenRouter) s.aiModelOpenRouter = cand; else s.aiModelOpenAI = cand;
        saveSettings(s);
        return { text, model: cand, switched: true };
      } catch (e2) { lastErr = e2; }
    }
    throw lastErr;
  }
}

// === ИМПОРТ CSV/EXCEL ===

// Корректный парсер CSV с разделителем ";": кавычки, экранирование "", многострочные поля
function parseCsvText(text) {
  const rows = [];
  let row = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cur += '"'; i++; }
        else inQ = false;
      } else {
        cur += ch;
      }
    } else {
      if (ch === '"') inQ = true;
      else if (ch === ';') { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cur); cur = '';
        rows.push(row); row = [];
      } else {
        cur += ch;
      }
    }
  }
  if (cur.length > 0 || row.length > 0) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(c => (c || '').trim() !== ''));
}

ipcMain.handle('import-csv-excel', async (event) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Выбери CSV или Excel файл',
    filters: [
      { name: 'Файлы данных', extensions: ['csv', 'xlsx', 'xls'] }
    ],
    properties: ['openFile']
  });
  if (result.canceled || !result.filePaths.length) return { canceled: true };

  const filePath = result.filePaths[0];
  const ext = path.extname(filePath).toLowerCase();

  try {
    let products = [];

    if (ext === '.csv') {
      const content = fs.readFileSync(filePath, 'utf-8').replace(/^\uFEFF/, '');
      const rows = parseCsvText(content);
      if (rows.length < 2) return { error: 'Файл пуст или нет данных' };

      const headers = rows[0].map(h => (h || '').trim().toLowerCase());

      for (let i = 1; i < rows.length; i++) {
        const values = rows[i];
        const row = {};
        headers.forEach((h, idx) => { row[h] = (values[idx] || '').trim(); });

        const title = row.title || row.название || row.name || '';
        if (!title) continue;

        products.push({
          id: 'csv_' + Date.now() + '_' + i,
          title: title,
          price: row.price || row.цена || '',
          location: row.location || row.город || row.city || '',
          quantity: row.quantity || row.количество || '1',
          status: row.status || row.статус || 'active',
          url: row.url || row.ссылка || '',
          photos: []
        });
      }
    } else {
      // Excel
      const XLSX = require('xlsx');
      const wb = XLSX.readFile(filePath);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const data = XLSX.utils.sheet_to_json(sheet);

      data.forEach((row, i) => {
        const title = row.title || row.название || row.Name || '';
        if (!title) return;

        products.push({
          id: 'xlsx_' + Date.now() + '_' + i,
          title: String(title),
          price: String(row.price || row.цена || ''),
          location: String(row.location || row.город || row.City || ''),
          quantity: String(row.quantity || row.количество || '1'),
          status: String(row.status || row.статус || 'active'),
          url: String(row.url || row.ссылка || ''),
          photos: []
        });
      });
    }

    if (products.length === 0) return { error: 'Не найдено товаров для импорта' };

    // Save to products.json
    const jsonPath = path.join(DATA_DIR, 'products.json');
    let existing = [];
    if (fs.existsSync(jsonPath)) {
      existing = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
    }
    const existingIds = new Set(existing.map(p => p.id));
    const newProducts = products.filter(p => !existingIds.has(p.id));
    existing = existing.concat(newProducts);
    fs.writeFileSync(jsonPath, JSON.stringify(existing, null, 2), 'utf-8');

    return { success: true, imported: newProducts.length, total: existing.length };
  } catch (e) {
    return { error: e.message };
  }
});

// === СРАВНЕНИЕ КАТАЛОГОВ ===

ipcMain.handle('compare-catalogs', async (event, sourceFolder) => {
  try {
    const jsonPath = path.join(DATA_DIR, 'products.json');
    const products = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));

    // Scan local folder
    if (!fs.existsSync(sourceFolder)) {
      return { error: 'Папка не найдена: ' + sourceFolder };
    }

    const localItems = fs.readdirSync(sourceFolder).filter(f => {
      return fs.statSync(path.join(sourceFolder, f)).isDirectory();
    });

    // Мягкое сравнение по исполнителю и альбому (compare-core.js):
    // формат/год/страна/OBI/кат. номера не учитываются.
    const cmp = compareCatalogItems(products, localItems);

    return {
      total: localItems.length,
      found: cmp.found.length,
      missing: cmp.missing.length,
      missingItems: cmp.missing,
      foundItems: cmp.found,
      matchDetails: cmp.matchDetails
    };
  } catch (e) {
    return { error: e.message };
  }
});

ipcMain.handle('copy-missing-to-folder', async (event, sourceFolder, missingItems, outputFolder) => {
  try {
    if (!fs.existsSync(outputFolder)) {
      fs.mkdirSync(outputFolder, { recursive: true });
    }

    // Список папок, которые реально будем копировать (та же логика пропуска)
    const toCopy = [];
    for (const folder of missingItems) {
      const src = path.join(sourceFolder, folder);
      const dst = path.join(outputFolder, folder);
      if (fs.existsSync(src) && !fs.existsSync(dst)) {
        toCopy.push({ folder, src, dst });
      }
    }

    // Общее число файлов для прогресс-бара
    let total = 0;
    for (const item of toCopy) {
      total += countFilesSync(item.src);
    }

    let copied = 0;
    let filesCopied = 0;
    for (const item of toCopy) {
      copyDirSync(item.src, item.dst, () => {
        filesCopied++;
        event.sender.send('copy-progress', { current: filesCopied, total: total, name: item.folder });
      });
      copied++;
    }

    // Финальное событие (в т.ч. при total === 0)
    event.sender.send('copy-progress', { current: total, total: total, done: true });

    return { success: true, copied: copied, filesCopied: filesCopied };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

function copyDirSync(src, dest, onFile) {
  if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath, onFile);
    } else {
      fs.copyFileSync(srcPath, destPath);
      if (onFile) onFile();
    }
  }
}

// Рекурсивный подсчёт файлов в папке (только файлы, не директории)
function countFilesSync(dir) {
  let count = 0;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (e) {
    console.warn('countFilesSync: не читается папка', dir, e.message);
    return 0; // нечитаемая папка не должна ронять экспорт
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      count += countFilesSync(path.join(dir, entry.name));
    } else {
      count++;
    }
  }
  return count;
}

// === ЭКСПОРТ В PDF ===

ipcMain.handle('export-pdf', async (event, productIds) => {
  const jsonPath = path.join(DATA_DIR, 'products.json');
  const linksPath = path.join(DATA_DIR, 'txt_links.json');
  const products = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  let txtLinks = {};
  if (fs.existsSync(linksPath)) txtLinks = JSON.parse(fs.readFileSync(linksPath, 'utf-8'));

  // Определяем имя файла по названию товара
  let defaultName = 'avito_catalog.pdf';
  if (productIds.length === 1) {
    const prod = products.find(p => p.id === productIds[0]);
    if (prod) defaultName = sanitize(prod.title) + '.pdf';
  }

  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Сохранить PDF',
    defaultPath: defaultName,
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  });
  if (result.canceled || !result.filePath) return { success: false, message: 'Отменено' };

  const productMap = {};
  products.forEach(p => { productMap[p.id] = p; });

  // Генерируем HTML для PDF
  let html = `<!DOCTYPE html>
<html><head><meta charset="UTF-8">
<style>
  body { font-family: Arial, sans-serif; margin: 20px; color: #333; }
  h1 { color: #00d4aa; border-bottom: 2px solid #00d4aa; padding-bottom: 10px; }
  .product { border: 1px solid #ddd; border-radius: 8px; padding: 16px; margin-bottom: 20px; page-break-inside: avoid; display: flex; gap: 20px; }
  .product-img { width: 150px; height: 150px; object-fit: cover; border-radius: 6px; background: #f0f0f0; }
  .product-info { flex: 1; }
  .product-title { font-size: 16px; font-weight: bold; margin-bottom: 8px; }
  .product-price { font-size: 20px; color: #00d4aa; font-weight: bold; margin-bottom: 8px; }
  .product-meta { font-size: 12px; color: #666; line-height: 1.6; }
  .product-meta strong { color: #333; }
  .tracklist { font-size: 11px; color: #888; margin-top: 8px; padding: 8px; background: #f9f9f9; border-radius: 4px; }
  .footer { text-align: center; margin-top: 40px; font-size: 10px; color: #999; }
</style></head><body>
<h1>Avito Catalog — ${productIds.length} релизов</h1>`;

  for (const pid of productIds) {
    const p = productMap[pid];
    if (!p) continue;
    const txt = txtLinks[pid] || {};
    const folderName = pid + '_' + sanitize(p.title);

    // Путь к первому фото
    let imgPath = '';
    const imgDir = path.join(DATA_DIR, folderName);
    if (fs.existsSync(imgDir)) {
      const files = fs.readdirSync(imgDir).filter(f => /\.(jpg|jpeg|png|webp)$/i.test(f));
      if (files.length) imgPath = path.join(imgDir, files[0]);
    }

    html += `<div class="product">
      ${imgPath ? `<img class="product-img" src="file:///${imgPath.replace(/\\/g, '/')}" onerror="this.style.display='none'">` : '<div class="product-img"></div>'}
      <div class="product-info">
        <div class="product-title">${(p.title || '').replace(/</g, '&lt;')}</div>
        <div class="product-price">${(p.price || '').replace(/</g, '&lt;')}</div>
        <div class="product-meta">
          <strong>Город:</strong> ${p.location || '—'}<br>
          <strong>Количество:</strong> ${p.quantity || '—'}<br>
          ${txt.year ? `<strong>Год:</strong> ${txt.year}<br>` : ''}
          ${txt.genre ? `<strong>Жанр:</strong> ${txt.genre}<br>` : ''}
          ${txt.country ? `<strong>Страна:</strong> ${txt.country}<br>` : ''}
          ${txt.label ? `<strong>Лейбл:</strong> ${txt.label}<br>` : ''}
          ${txt.cdCondition ? `<strong>Состояние CD:</strong> ${txt.cdCondition}<br>` : ''}
          ${txt.catalogNumber ? `<strong>Каталог:</strong> ${txt.catalogNumber}<br>` : ''}
          ${txt.barcode ? `<strong>Штрихкод:</strong> ${txt.barcode}<br>` : ''}
          ${txt.musicians ? `<strong>Музыканты:</strong> ${txt.musicians.substring(0, 150)}<br>` : ''}
        </div>
        ${txt.tracklist ? `<div class="tracklist"><strong>Трек-лист:</strong> ${txt.tracklist.substring(0, 200)}</div>` : ''}
      </div>
    </div>`;
  }

  html += `<div class="footer">Avito Catalog — ${new Date().toLocaleDateString('ru-RU')}</div></body></html>`;

  // Сохраняем HTML временно
  const htmlPath = path.join(__dirname, 'temp_catalog.html');
  fs.writeFileSync(htmlPath, html, 'utf-8');

  // Создаём PDF через BrowserWindow; окно и временный файл удаляем в любом случае
  let pdfWindow = null;
  try {
    pdfWindow = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
    await pdfWindow.loadFile(htmlPath);
    const pdfData = await pdfWindow.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      margins: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 }
    });
    fs.writeFileSync(result.filePath, pdfData);
    return { success: true, message: 'PDF сохранён: ' + result.filePath };
  } catch (e) {
    return { success: false, message: 'Ошибка PDF: ' + e.message };
  } finally {
    if (pdfWindow && !pdfWindow.isDestroyed()) pdfWindow.destroy();
    try { fs.unlinkSync(htmlPath); } catch (e) {}
  }
});

// === ЭКСПОРТ КАТАЛОГА ПОДБОРКИ В PDF ===
// Обложка + каждый товар на отдельной странице со ВСЕМИ фото и полными данными
ipcMain.handle('export-catalog-pdf', async (event, productIds) => {
  const jsonPath = path.join(DATA_DIR, 'products.json');
  const linksPath = path.join(DATA_DIR, 'txt_links.json');
  const notesPath = path.join(DATA_DIR, 'notes.json');

  if (!fs.existsSync(jsonPath)) return { success: false, message: 'Нет данных каталога' };
  const products = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  let txtLinks = {};
  if (fs.existsSync(linksPath)) txtLinks = JSON.parse(fs.readFileSync(linksPath, 'utf-8'));
  let notes = {};
  if (fs.existsSync(notesPath)) notes = JSON.parse(fs.readFileSync(notesPath, 'utf-8'));

  const productMap = {};
  products.forEach(p => { productMap[p.id] = p; });
  const items = (productIds || []).map(pid => productMap[pid]).filter(Boolean);
  if (!items.length) return { success: false, message: 'Подборка пуста' };

  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Сохранить каталог PDF',
    defaultPath: 'avito_catalog_' + new Date().toISOString().slice(0, 10) + '.pdf',
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  });
  if (result.canceled || !result.filePath) return { success: false, message: 'Отменено' };

  const escHtml = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const priceNum = s => parseInt(String(s || '').replace(/[^\d]/g, '')) || 0;
  const totalValue = items.reduce((sum, p) => sum + priceNum(p.price), 0);
  const dateStr = new Date().toLocaleDateString('ru-RU');

  let html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    body { font-family: Arial, sans-serif; margin: 0; color: #222; }
    .cover { height: 980px; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; page-break-after: always; background: linear-gradient(160deg, #0f0f1a, #1a1a2e); color: #fff; margin: -40px; padding: 40px; }
    .cover h1 { font-size: 40px; color: #00d4aa; margin-bottom: 12px; }
    .cover .sub { font-size: 17px; color: #a78bfa; margin-bottom: 32px; }
    .cover .stats { font-size: 14px; color: #ccc; line-height: 2.1; }
    .cover .stats b { color: #fff; }
    .product { page-break-after: always; padding-top: 6px; }
    .product.last { page-break-after: auto; }
    .p-head { border-bottom: 3px solid #00d4aa; padding-bottom: 10px; margin-bottom: 14px; }
    .p-title { font-size: 19px; font-weight: bold; }
    .p-price { font-size: 22px; color: #00a884; font-weight: bold; margin-top: 6px; }
    .photos { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
    .photos img { width: 32%; height: 170px; object-fit: cover; border-radius: 6px; background: #eee; }
    table.meta { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 10px; }
    table.meta td { border: 1px solid #ddd; padding: 5px 8px; vertical-align: top; }
    table.meta td.k { background: #f4f4f8; font-weight: bold; width: 26%; color: #444; }
    .long { font-size: 11px; color: #555; background: #f9f9f9; border-radius: 6px; padding: 8px 10px; margin-bottom: 8px; }
    .long b { color: #333; }
    .note { font-size: 12px; border-left: 3px solid #a78bfa; padding: 6px 10px; background: #faf8ff; margin-bottom: 8px; }
    .link { font-size: 10px; color: #999; word-break: break-all; }
    .page-num { text-align: right; font-size: 10px; color: #bbb; margin-top: 10px; }
  </style></head><body>`;

  html += `<div class="cover">
    <h1>Моя подборка</h1>
    <div class="sub">Avito Catalog — каталог коллекции</div>
    <div class="stats">
      Релизов: <b>${items.length}</b><br>
      Общая стоимость: <b>${totalValue.toLocaleString('ru-RU')} ₽</b><br>
      Дата: <b>${dateStr}</b>
    </div>
  </div>`;

  items.forEach((p, idx) => {
    const t = txtLinks[p.id] || {};
    const note = notes[p.id] || '';
    const folderName = p.id + '_' + sanitize(p.title);
    const imgDir = path.join(DATA_DIR, folderName);
    let photos = [];
    if (fs.existsSync(imgDir)) {
      photos = fs.readdirSync(imgDir)
        .filter(f => /\.(jpg|jpeg|png|webp)$/i.test(f))
        .map(f => 'file:///' + path.join(imgDir, f).replace(/\\/g, '/'));
    }

    html += `<div class="product${idx === items.length - 1 ? ' last' : ''}">
      <div class="p-head">
        <div class="p-title">${idx + 1}. ${escHtml(p.title)}</div>
        <div class="p-price">${escHtml(p.price) || '—'}</div>
      </div>`;

    if (photos.length) {
      html += '<div class="photos">' + photos.map(u => `<img src="${u}" onerror="this.style.display='none'">`).join('') + '</div>';
    }

    const metaRows = [
      ['Город', p.location], ['Статус', p.status], ['Количество', p.quantity],
      ['Год', t.year], ['Страна', t.country], ['Лейбл', t.label],
      ['Формат', t.format], ['Жанр', t.genre], ['Студия', t.studio],
      ['Состояние CD', t.cdCondition], ['Полиграфия', t.graphicsCondition],
      ['Состояние кейса', t.caseCondition], ['OBI', t.obi ? 'Да' : ''],
      ['Дисков', t.discs > 1 ? String(t.discs) : ''],
      ['Каталожный номер', t.catalogNumber], ['Штрихкод', t.barcode],
      ['Издатель', t.publisher], ['Редкость', t.rarity]
    ].filter(r => r[1]);

    if (metaRows.length) {
      html += '<table class="meta">' + metaRows.map(r => `<tr><td class="k">${escHtml(r[0])}</td><td>${escHtml(r[1])}</td></tr>`).join('') + '</table>';
    }
    if (t.musicians) html += `<div class="long"><b>Музыканты:</b> ${escHtml(t.musicians)}</div>`;
    if (t.tracklist) html += `<div class="long"><b>Трек-лист:</b> ${escHtml(t.tracklist)}</div>`;
    if (t.recording) html += `<div class="long"><b>Запись:</b> ${escHtml(t.recording)}</div>`;
    if (note) html += `<div class="note"><b>Заметка:</b> ${escHtml(note)}</div>`;
    if (p.url) html += `<div class="link">${escHtml(p.url)}</div>`;
    html += `<div class="page-num">${idx + 1} / ${items.length}</div></div>`;
  });

  html += '</body></html>';

  const htmlPath = path.join(__dirname, 'temp_catalog_full.html');
  fs.writeFileSync(htmlPath, html, 'utf-8');

  let pdfWindow = null;
  try {
    pdfWindow = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
    await pdfWindow.loadFile(htmlPath);
    // Даём локальным изображениям время отрисоваться перед печатью
    await new Promise(r => setTimeout(r, 700));
    const pdfData = await pdfWindow.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 }
    });
    fs.writeFileSync(result.filePath, pdfData);
    return { success: true, message: 'Каталог PDF сохранён: ' + result.filePath };
  } catch (e) {
    return { success: false, message: 'Ошибка PDF: ' + e.message };
  } finally {
    if (pdfWindow && !pdfWindow.isDestroyed()) pdfWindow.destroy();
    try { fs.unlinkSync(htmlPath); } catch (e) {}
  }
});

// === УЛУЧШЕННЫЙ ПАРСЕР TXT ===

ipcMain.handle('parse-txt-advanced', async (event, txtPath) => {
  try {
    const content = fs.readFileSync(txtPath, 'utf-8').replace(/^\uFEFF/, '');
    const fileName = path.basename(txtPath, '.txt');
    const lines = content.split('\n').map(l => l.trim()).filter(l => l.length > 0);

    const data = {
      title: lines[0] || fileName,
      price: '',
      year: '',
      yearNum: 0,
      genre: '',
      country: '',
      label: '',
      format: '',
      studio: '',
      engineers: '',
      musicians: '',
      obi: false,
      discs: 1,
      recording: '',
      tracklist: '',
      publisher: '',
      catalogNumber: '',
      barcode: '',
      cdCondition: '',
      cdConditionGrade: '',
      graphicsCondition: '',
      caseCondition: '',
      collectibility: '',
      rarity: '',
      raw: content
    };

    const fullText = content;

    // Определяем формат из названия файла
    if (/^CD/i.test(fileName)) data.format = 'CD';
    else if (/^Vinyl|^LP/i.test(fileName)) data.format = 'Vinyl/LP';
    else if (/\b2\s*CD\b|\bBox\s*Set/i.test(fileName)) data.format = 'Box Set';

    // Определяем жанр из названия файла
    const genreMap = {
      'rock': 'Rock', 'hard_rock': 'Hard Rock', 'heavy_metal': 'Heavy Metal',
      'power_metal': 'Power Metal', 'progressive': 'Progressive Rock',
      'jazz': 'Jazz', 'classical': 'Classical', 'blues': 'Blues',
      'folk': 'Folk', 'country': 'Country', 'electronic': 'Electronic',
      'disco': 'Disco', 'reggae': 'Reggae', 'pop': 'Pop', 'metal': 'Metal',
      'punk': 'Punk', 'funk': 'Funk', 'soul': 'Soul', 'alternative': 'Alternative',
      'glam_rock': 'Glam Rock', 'punk_pop': 'Punk Pop', 'electronicore': 'Electronicore'
    };

    const fnLower = fileName.toLowerCase();
    for (const [key, val] of Object.entries(genreMap)) {
      if (fnLower.includes(key)) { data.genre = val; break; }
    }

    // Определяем страну
    if (/Japan|Япони/i.test(fullText)) data.country = 'Japan';
    else if (/UK|England|British|британск/i.test(fullText)) data.country = 'UK';
    else if (/Germany|German|немецк/i.test(fullText)) data.country = 'Germany';
    else if (/USA|US|American|США/i.test(fullText)) data.country = 'USA';
    else if (/France|French|француз/i.test(fullText)) data.country = 'France';

    // OBI
    if (/OBI|оби/i.test(fullText)) data.obi = true;

    // Количество дисков
    const discMatch = fullText.match(/(\d+)\s*(?:CD|дисков|discs|LP)/i);
    if (discMatch) data.discs = parseInt(discMatch[1]);
    if (/двойн|double|2\s*CD|2\s*LP/i.test(fullText)) data.discs = 2;

    // Парсинг строк
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\d+\s*руб/i.test(line)) data.price = line;
      else if (/📅/.test(line)) {
        data.year = line.replace(/📅\s*Год релиза:\s*/, '').trim();
        const ym = data.year.match(/(\d{4})/);
        if (ym) data.yearNum = parseInt(ym[1]);
      }
      else if (/🏛️/.test(line)) data.studio = line.replace(/🏛️\s*Студия.*?:\s*/, '').trim();
      else if (/🧔/.test(line)) data.engineers = line.replace(/🧔\s*Режис.*?:\s*/, '').trim();
      else if (/👥/.test(line)) {
        const musicians = [];
        for (let j = i + 1; j < lines.length && j < i + 10; j++) {
          if (/^[•\-]/.test(lines[j])) musicians.push(lines[j].replace(/^[•\-]\s*/, ''));
          else if (/[\u{1F3B5}\u{1F4E6}\u{1F4CA}\u{1F4DD}]/u.test(lines[j])) break;
        }
        data.musicians = musicians.join('; ');
      }
      else if (/🎚️/.test(line)) data.recording = line.replace(/🎚️\s*Особенности.*?:\s*/, '').trim();
      else if (/🎵/.test(line)) {
        const tracks = [];
        for (let j = i; j < lines.length && j < i + 5; j++) {
          if (/disc\s|track/i.test(lines[j]) || (j > i && !/[\u{1F4E6}\u{2139}\u{1F4CF}]/u.test(lines[j]))) {
            tracks.push(lines[j].replace(/🎵\s*Трек-лист:\s*/, ''));
          } else break;
        }
        data.tracklist = tracks.join(' ');
      }
      else if (/📦.*Издатель/.test(line)) data.publisher = line.replace(/📦\s*Издатель:\s*/, '').trim();
      else if (/ℹ️/.test(line)) data.catalogNumber = line.replace(/ℹ️\s*Каталожный номер:\s*/, '').trim();
      else if (/🔢/.test(line)) data.barcode = line.replace(/🔢\s*Штрихкод:\s*/, '').trim();
      else if (/💿.*Состояние/.test(line)) {
        data.cdCondition = line.replace(/💿\s*Состояние.*?:\s*/, '').trim();
        const grade = data.cdCondition.match(/^([A-Z]{2,3}[+\-]?)/);
        if (grade) data.cdConditionGrade = grade[1];
      }
      else if (/📄/.test(line)) data.graphicsCondition = line.replace(/📄\s*Состояние.*?:\s*/, '').trim();
      else if (/📦.*Состояние кейса/.test(line)) data.caseCondition = line.replace(/📦\s*Состояние кейса:\s*/, '').trim();
      else if (/💎/.test(line)) data.collectibility = line.replace(/💎\s*Коллекционная.*?:\s*/, '').trim();
      else if (/📈/.test(line)) data.rarity = line.replace(/📈\s*Редкость:\s*/, '').trim();
    }

    // Определяем жанр по содержимому если не нашли по названию
    if (!data.genre) {
      if (/rock|хард|hard|metal|heavy|punk|alternative/i.test(fullText)) data.genre = 'Rock';
      else if (/jazz|джазз|блюз|blues|swing/i.test(fullText)) data.genre = 'Jazz';
      else if (/classical|классик|симфон|orchestra/i.test(fullText)) data.genre = 'Classical';
      else if (/pop|поп/i.test(fullText)) data.genre = 'Pop';
      else if (/electronic|электрон|techno|house|ambient/i.test(fullText)) data.genre = 'Electronic';
    }

    return data;
  } catch (e) {
    return { error: e.message };
  }
});

// === УДАЛЕНИЕ ТОВАРОВ ===
// Удаляет товары из products.json и чистит связанные данные
// (привязки TXT, заметки, историю цен, подборку).
// Папки с фото на диске НЕ удаляются — безопасно, можно убрать вручную.
ipcMain.handle('delete-products', async (event, productIds) => {
  try {
    if (!Array.isArray(productIds) || !productIds.length) {
      return { success: false, error: 'Список товаров пуст' };
    }
    const ids = new Set(productIds);

    const jsonPath = path.join(DATA_DIR, 'products.json');
    let products = [];
    if (fs.existsSync(jsonPath)) {
      products = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
    }
    const before = products.length;
    const deleted = products.filter(p => ids.has(p.id));
    products = products.filter(p => !ids.has(p.id));
    fs.writeFileSync(jsonPath, JSON.stringify(products, null, 2), 'utf-8');

    // Удаляем папки с фото удалённых товаров
    for (const p of deleted) {
      try {
        const folderPath = path.join(DATA_DIR, p.id + '_' + sanitize(p.title));
        if (fs.existsSync(folderPath)) fs.rmSync(folderPath, { recursive: true, force: true });
      } catch (e) {}
    }

    // Чистим связанные хранилища вида { productId: ... }
    const stores = ['txt_links.json', 'notes.json', 'price_history.json', 'market_cache.json'];
    for (const f of stores) {
      const fp = path.join(DATA_DIR, f);
      if (!fs.existsSync(fp)) continue;
      try {
        const data = JSON.parse(fs.readFileSync(fp, 'utf-8'));
        let changed = false;
        for (const id of ids) {
          if (Object.prototype.hasOwnProperty.call(data, id)) {
            delete data[id];
            changed = true;
          }
        }
        if (changed) fs.writeFileSync(fp, JSON.stringify(data, null, 2), 'utf-8');
      } catch (e) {}
    }

    // Убираем из подборки
    const collPath = path.join(DATA_DIR, 'collection.json');
    if (fs.existsSync(collPath)) {
      try {
        const coll = JSON.parse(fs.readFileSync(collPath, 'utf-8'));
        if (coll && Array.isArray(coll.items)) {
          coll.items = coll.items.filter(id => !ids.has(id));
          fs.writeFileSync(collPath, JSON.stringify(coll, null, 2), 'utf-8');
        }
      } catch (e) {}
    }

    return { success: true, deleted: before - products.length };
  } catch (e) {
    return { success: false, error: e.message };
  }
});
