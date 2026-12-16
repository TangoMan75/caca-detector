if (!globalThis.CacaStorage && typeof require === 'function') {
  globalThis.CacaStorage = require('../lib/storage.js');
}

const storage = globalThis.CacaStorage;
const DEFAULT_ICON = '/images/pile_of_poo.png';
const NOTIFICATION_ICON = '/images/pile_of_poo_notification.png';

function ignoreRejection(result) {
  if (result && typeof result.catch === 'function') result.catch(function () {});
}

// Chrome resolves icon updates asynchronously, so two calls can finish out of
// order. Keep the latest requested state per tab and apply it after the
// previous update settles.
const iconRequests = new Map();

function iconPath(hasMatches) {
  return hasMatches ? NOTIFICATION_ICON : DEFAULT_ICON;
}

function applyIcon(tabId, state) {
  const version = state.version;
  const desired = state.desired;
  let result;
  try {
    result = chrome.action.setIcon({ tabId, path: iconPath(desired) });
  } catch (error) {
    iconRequests.delete(tabId);
    return;
  }

  const finish = () => {
    if (state.version !== version) {
      applyIcon(tabId, state);
      return;
    }
    iconRequests.delete(tabId);
  };

  if (result && typeof result.then === 'function') {
    result.then(finish, finish);
    return;
  }

  if (state.version !== version) {
    applyIcon(tabId, state);
    return;
  }
  iconRequests.delete(tabId);
}

function setIcon(tabId, hasMatches) {
  if (typeof chrome === 'undefined' || !chrome.action || !chrome.action.setIcon) return;
  const pending = iconRequests.get(tabId);
  if (pending) {
    pending.desired = hasMatches;
    pending.version += 1;
    return;
  }

  const state = { desired: hasMatches, version: 0 };
  iconRequests.set(tabId, state);
  applyIcon(tabId, state);
}

function injectNotification(tabId) {
  if (!chrome.tabs || !chrome.tabs.sendMessage) return;
  ignoreRejection(chrome.tabs.sendMessage(tabId, { action: 'inject' }));
}

function injectNotificationIfEnabled(tabId) {
  if (!storage || typeof storage.getSettings !== 'function') {
    injectNotification(tabId);
    return;
  }

  storage.getSettings()
    .then((settings) => {
      if (!(settings && settings.hideAnimation)) injectNotification(tabId);
    })
    .catch(() => {
      // Settings failures should not hide the visual notification.
      injectNotification(tabId);
    });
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
      const detected = hasMatches(matches);

      // The toolbar and in-page notification should reflect the scan result
      // immediately; persistence is only needed for the log and must not
      // delay or hide a detection.
      setIcon(tabId, detected);
      if (detected) injectNotificationIfEnabled(tabId);

      if (storage && typeof storage.recordScan === 'function') {
        storage.recordScan(url, matches)
          .then(() => {
            sendResponse({ ok: true });
          })
          .catch((error) => {
            console.error('Caca Detector: failed to save scan result', error);
            sendResponse({ ok: false });
          });
        return true;
      }

      sendResponse({ ok: true });
      return false;
    }

    if (message.action === 'notify' && sender.tab && sender.tab.id) {
      // Kept for pages running a content script from before an update.
      setIcon(sender.tab.id, true);
      injectNotificationIfEnabled(sender.tab.id);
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
