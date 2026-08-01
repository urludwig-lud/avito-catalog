// Рыночные колонки Excel (лист «Каталог») — чистая логика без Electron,
// чтобы её можно было проверять отдельным node-скриптом.
// Данные: avito_export/market_cache.json
//   найдено:  { releaseId, title, lowest (RUB), lowestUSD, numForSale, updated, matchStrategy?, relaxed? }
//   не найдено: { notFound: true, updated }

const MARKET_XLSX_HEADER = ['Рынок Discogs ₽', 'Дельта %', 'Предложений', 'Discogs release', 'Совпадение'];

// pv — цена лота числом (₽), mc — запись market_cache для лота (или undefined).
// Возвращает массив из 5 значений для MARKET_XLSX_HEADER.
// Лоты без сверки (нет записи / notFound) — пустые ячейки.
function marketXlsxCells(pv, mc) {
  if (!mc || mc.notFound) return ['', '', '', '', ''];

  const market = (mc.lowest != null) ? mc.lowest : '';

  let delta = '';
  if (pv && mc.lowest) {
    const d = (pv / mc.lowest - 1) * 100;
    delta = (d >= 0 ? '+' : '') + d.toFixed(1);
  }

  const numForSale = (mc.numForSale != null) ? mc.numForSale : '';
  const releaseUrl = mc.releaseId ? ('https://www.discogs.com/release/' + mc.releaseId) : '';
  const match = mc.matchStrategy || (mc.relaxed ? 'приблизительно' : 'точное');

  return [market, delta, numForSale, releaseUrl, match];
}

module.exports = { MARKET_XLSX_HEADER, marketXlsxCells };
