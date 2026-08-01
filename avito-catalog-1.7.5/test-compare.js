// Smoke-тест мягкого сравнения каталогов (compare-core.js)
// Запуск: node test-compare.js
const { compareScore, compareCatalogItems, COMPARE_THRESHOLD } = require('./compare-core');

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}

// Реалистичный набор объявлений Авито
const products = [
  { title: 'CD Rock Pink Floyd – The Wall (Japan, 1993) OBI' },
  { title: 'Vinyl Jazz Miles Davis – Kind Of Blue (USA, 1959)' },
  { title: 'CD Pop ABBA – Gold Greatest Hits' },
  { title: 'CD Rock Queen – A Night At The Opera (Remastered 2011)' },
  { title: 'LP Rock U2 – Achtung Baby, новый, sealed' },
  { title: 'CD Metal Metallica – Master Of Puppets (1986, first press)' },
  { title: 'CD Rock Кино – Звезда по имени Солнце (Россия)' }
];

const folders = [
  'Pink Floyd - The Wall',            // exact-loose: есть на Авито (Japan/OBI не мешают)
  'Pink Floyd – The Wall (1979)',     // другой год — всё равно есть
  'Pink_Floyd_The_Wall',              // без разделителя — есть
  'Miles Davis - Kind of Blue',       // есть
  'ABBA – Gold: Greatest Hits',       // есть (пунктуация)
  'Queen - A Night At The Opera',     // есть (remaster не мешает)
  'U2 - Achtung Baby',                // есть (короткое имя артиста)
  'Metallica – Master of Puppets',    // есть
  'Кино - Звезда по имени Солнце',    // есть (кириллица)
  'Pink Floyd - Animals',             // НЕТ на Авито (тот же артист, другой альбом)
  'Nirvana - Nevermind',              // НЕТ (нет такого)
  'Queen - News Of The World'         // НЕТ (тот же артист, другой альбом)
];

console.log('== compareScore: позитивные пары ==');
check('Wall vs Japan/OBI', compareScore('Pink Floyd - The Wall', 'CD Rock Pink Floyd – The Wall (Japan, 1993) OBI') >= COMPARE_THRESHOLD);
check('Miles Davis', compareScore('Miles Davis - Kind of Blue', 'Vinyl Jazz Miles Davis – Kind Of Blue (USA, 1959)') >= COMPARE_THRESHOLD);
check('U2 (короткий артист)', compareScore('U2 - Achtung Baby', 'LP Rock U2 – Achtung Baby, новый, sealed') >= COMPARE_THRESHOLD);
check('Кириллица (Кино)', compareScore('Кино - Звезда по имени Солнце', 'CD Rock Кино – Звезда по имени Солнце (Россия)') >= COMPARE_THRESHOLD);

console.log('== compareScore: негативные пары ==');
check('Другой альбом того же артиста', compareScore('Pink Floyd - Animals', 'CD Rock Pink Floyd – The Wall (Japan, 1993) OBI') < COMPARE_THRESHOLD);
check('Разный артист', compareScore('Nirvana - Nevermind', 'CD Rock Pink Floyd – The Wall (Japan, 1993) OBI') < COMPARE_THRESHOLD);

console.log('== compareCatalogItems: полный прогон ==');
const res = compareCatalogItems(products, folders);
console.log('  found:', res.found.length, '| missing:', res.missing.length);
res.matchDetails.forEach(d => console.log('   [' + d.mode + ' ' + d.score + '] ' + d.folder + '  ->  ' + d.product));
console.log('  Отсутствуют:', JSON.stringify(res.missing));

check('9 папок найдено', res.found.length === 9);
check('3 папки отсутствуют', res.missing.length === 3);
check('Animals в отсутствующих', res.missing.includes('Pink Floyd - Animals'));
check('Nirvana в отсутствующих', res.missing.includes('Nirvana - Nevermind'));
check('News Of The World в отсутствующих', res.missing.includes('Queen - News Of The World'));

console.log('\nИтого: ' + pass + ' PASS, ' + fail + ' FAIL');
process.exit(fail > 0 ? 1 : 0);
