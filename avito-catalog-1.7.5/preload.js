const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getProducts: () => ipcRenderer.invoke('get-products'),
  getImage: (folder, file) => ipcRenderer.invoke('get-image', folder, file),
  getFolderImages: (folder) => ipcRenderer.invoke('get-folder-images', folder),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  importData: () => ipcRenderer.invoke('import-data'),
  parseTxt: (path) => ipcRenderer.invoke('parse-txt', path),
  selectTxt: () => ipcRenderer.invoke('select-txt'),
  importTxtFolder: () => ipcRenderer.invoke('import-txt-folder'),
  saveTxtLink: (productId, txtData) => ipcRenderer.invoke('save-txt-link', productId, txtData),
  getTxtLinks: () => ipcRenderer.invoke('get-txt-links'),
  saveTxtLinks: (links) => ipcRenderer.invoke('save-txt-links', links),
  removeTxtLink: (productId) => ipcRenderer.invoke('remove-txt-link', productId),
  getCollection: () => ipcRenderer.invoke('get-collection'),
  saveCollection: (collection) => ipcRenderer.invoke('save-collection', collection),
  addToCollection: (productId) => ipcRenderer.invoke('add-to-collection', productId),
  removeFromCollection: (productId) => ipcRenderer.invoke('remove-from-collection', productId),
  getNotes: () => ipcRenderer.invoke('get-notes'),
  saveNote: (productId, note) => ipcRenderer.invoke('save-note', productId, note),
  exportPhotos: (productIds) => ipcRenderer.invoke('export-photos', productIds),
  getStatistics: () => ipcRenderer.invoke('get-statistics'),
  exportExcel: (productIds) => ipcRenderer.invoke('export-excel', productIds),
  autoLinkTxt: () => ipcRenderer.invoke('auto-link-txt'),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
  selectTxtFolder: () => ipcRenderer.invoke('select-txt-folder'),
  autoCopyTxtOnImport: (products) => ipcRenderer.invoke('auto-copy-txt-on-import', products),
  openTxtFile: (productId) => ipcRenderer.invoke('open-txt-file', productId),
  scanTxtFiles: () => ipcRenderer.invoke('scan-txt-files'),
  exportPdf: (productIds) => ipcRenderer.invoke('export-pdf', productIds),
  parseTxtAdvanced: (path) => ipcRenderer.invoke('parse-txt-advanced', path),
  saveTxtFileToFolder: (folder, name, content) => ipcRenderer.invoke('save-txt-file-to-folder', folder, name, content),
  backupData: () => ipcRenderer.invoke('backup-data'),
  restoreData: () => ipcRenderer.invoke('restore-data'),
  saveMetadata: (productId, field, value) => ipcRenderer.invoke('save-metadata', productId, field, value),
  discogsSearch: (query) => ipcRenderer.invoke('discogs-search', query),
  getPriceHistory: (productId) => ipcRenderer.invoke('get-price-history', productId),
  addPriceHistory: (productId, price, source) => ipcRenderer.invoke('add-price-history', productId, price, source),
  checkPriceSingle: (productId) => ipcRenderer.invoke('check-price-single', productId),
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  compareCatalogs: (sourceFolder) => ipcRenderer.invoke('compare-catalogs', sourceFolder),
  copyMissingToFolder: (sourceFolder, missingItems, outputFolder) => ipcRenderer.invoke('copy-missing-to-folder', sourceFolder, missingItems, outputFolder),
  onCopyProgress: (callback) => {
    const listener = (event, data) => callback(data);
    ipcRenderer.on('copy-progress', listener);
    return () => ipcRenderer.removeListener('copy-progress', listener);
  },
  selectFolder: () => ipcRenderer.invoke('select-folder'),
  searchAllPrices: (query, avitoPrice) => ipcRenderer.invoke('search-all-prices', query, avitoPrice),
  aiAnalyzePrice: (data) => ipcRenderer.invoke('ai-analyze-price', data),
  checkAiKey: () => ipcRenderer.invoke('ai-check-key'),
  listAiModels: () => ipcRenderer.invoke('ai-list-models'),
  recommendedAiModels: () => ipcRenderer.invoke('ai-recommended-models'),
  discogsPriceStats: (data) => ipcRenderer.invoke('discogs-price-stats', data),
  discogsEnrichOne: (payload) => ipcRenderer.invoke('discogs-enrich-one', payload),
  getMarketCache: () => ipcRenderer.invoke('get-market-cache'),
  updateMarketPrices: () => ipcRenderer.invoke('update-market-prices'),
  onMarketProgress: (callback) => {
    const listener = (event, data) => callback(data);
    ipcRenderer.on('market-progress', listener);
    return () => ipcRenderer.removeListener('market-progress', listener);
  },
  importCsvExcel: () => ipcRenderer.invoke('import-csv-excel'),
  exportToDiscogs: (productIds) => ipcRenderer.invoke('export-to-discogs', productIds),
  exportCatalogPdf: (productIds) => ipcRenderer.invoke('export-catalog-pdf', productIds),
  exportXlsx: (productIds) => ipcRenderer.invoke('export-xlsx', productIds),
  downloadPhotos: (productIds) => ipcRenderer.invoke('download-photos', productIds),
  onDownloadProgress: (callback) => {
    const listener = (event, data) => callback(data);
    ipcRenderer.on('download-progress', listener);
    return () => ipcRenderer.removeListener('download-progress', listener);
  },
  checkPrices: () => ipcRenderer.invoke('check-prices'),
  getPriceDrops: () => ipcRenderer.invoke('get-price-drops'),
  onPriceCheckProgress: (callback) => {
    const listener = (event, data) => callback(data);
    ipcRenderer.on('price-check-progress', listener);
    return () => ipcRenderer.removeListener('price-check-progress', listener);
  },
  deleteProducts: (productIds) => ipcRenderer.invoke('delete-products', productIds),
  showNotification: (payload) => ipcRenderer.invoke('show-notification', payload),
  onMenu: (callback) => {
    const listener = (event, action) => callback(action);
    ipcRenderer.on('menu-action', listener);
    return () => ipcRenderer.removeListener('menu-action', listener);
  }
});
