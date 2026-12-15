if (!globalThis.CacaStorage && typeof require === 'function') {
  globalThis.CacaStorage = require('../lib/storage.js');
}

const storage = globalThis.CacaStorage;
const DEFAULT_ICON = '/images/pile_of_poo.png';
const NOTIFICATION_ICON = '/images/pile_of_poo_notification.png';

function ignoreRejection(result) {
  if (result && typeof result.catch === 'function') result.catch(function () {});
}

function setIcon(tabId, hasMatches) {
  if (typeof chrome === 'undefined' || !chrome.action || !chrome.action.setIcon) return;
  ignoreRejection(chrome.action.setIcon({
    tabId,
    path: hasMatches ? NOTIFICATION_ICON : DEFAULT_ICON
  }));
}

function injectNotification(tabId) {
  if (!chrome.tabs || !chrome.tabs.sendMessage) return;
  ignoreRejection(chrome.tabs.sendMessage(tabId, { action: 'inject' }));
}

function hasMatches(matches) {
  return Array.isArray(matches) && matches.length > 0;
}

if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'scan-result' && sender.tab && sender.tab.id) {
      const tabId = sender.tab.id;
      const url = message.url || sender.url || '';
      const matches = Array.isArray(message.matches) ? message.matches : [];

      if (storage && typeof storage.recordScan === 'function') {
        storage.recordScan(url, matches)
          .then((entry) => {
            setIcon(tabId, Boolean(entry));
            if (entry) injectNotification(tabId);
            sendResponse({ ok: true });
          })
          .catch((error) => {
            console.error('Caca Detector: failed to save scan result', error);
            // Storage problems should not hide a detection from the user.
            setIcon(tabId, hasMatches(matches));
            if (matches.length > 0) injectNotification(tabId);
            sendResponse({ ok: false });
          });
        return true;
      }

      setIcon(tabId, hasMatches(matches));
      if (matches.length > 0) injectNotification(tabId);
      sendResponse({ ok: true });
      return false;
    }

    if (message.action === 'notify' && sender.tab && sender.tab.id) {
      // Kept for pages running a content script from before an update.
      setIcon(sender.tab.id, true);
      injectNotification(sender.tab.id);
    }

    return false;
  });
}

if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onInstalled) {
  chrome.runtime.onInstalled.addListener((details) => {
    if (!storage) return;
    if (details.reason === 'install' || details.reason === 'update') {
      storage.migrateLegacyLog()
        .then(() => storage.pruneStoredLog())
        .catch((error) => {
          console.error('Caca Detector: failed to migrate logs', error);
        });
    }
  });
}

if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onStartup) {
  chrome.runtime.onStartup.addListener(() => {
    if (!storage || typeof storage.pruneStoredLog !== 'function') return;
    storage.pruneStoredLog().catch((error) => {
      console.error('Caca Detector: failed to prune logs', error);
    });
  });
}

if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.onUpdated) {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    // A new page starts without the red notification dot until it reports
    // its own scan result.
    if (changeInfo.status === 'loading') setIcon(tabId, false);
  });
}
