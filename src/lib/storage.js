(function (root, factory) {
  const api = factory();
  root.CacaStorage = api;
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const LOG_KEY = 'detections';
  const SETTINGS_KEY = 'settings';
  const DAY_MS = 24 * 60 * 60 * 1000;

  const DEFAULT_SETTINGS = Object.freeze({
    retentionDays: 30,
    maxEntries: 200,
    maxMatches: 100,
    maxTextLength: 200,
    hideAnimation: false
  });

  // lastSeenAt only needs enough precision to keep active entries from
  // expiring; rewriting the whole log on every page view is wasteful.
  const TOUCH_INTERVAL_MS = 6 * 60 * 60 * 1000;

  function clampInteger(value, fallback, min, max) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, Math.trunc(number)));
  }

  function normalizeSettings(settings) {
    const source = settings && typeof settings === 'object' ? settings : {};
    return {
      retentionDays: clampInteger(source.retentionDays, DEFAULT_SETTINGS.retentionDays, 0, 3650),
      maxEntries: clampInteger(source.maxEntries, DEFAULT_SETTINGS.maxEntries, 1, 1000),
      maxMatches: clampInteger(source.maxMatches, DEFAULT_SETTINGS.maxMatches, 1, 500),
      maxTextLength: clampInteger(source.maxTextLength, DEFAULT_SETTINGS.maxTextLength, 20, 2000),
      hideAnimation: source.hideAnimation === true
    };
  }

  function safeDecode(value) {
    try {
      return decodeURIComponent(value);
    } catch (error) {
      return value;
    }
  }

  function decodeLegacyContent(value) {
    if (typeof value !== 'string') return value;
    // The previous content script pre-escaped these four characters before
    // storing them. Templates now escape at render time, so undo it once.
    return value
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&sol;/g, '/');
  }

  function toTimestamp(value, fallback) {
    if (Number.isFinite(value)) return value;
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function truncateMatches(matches, settings) {
    const limits = normalizeSettings(settings);
    if (!Array.isArray(matches)) return [];
    return matches
      .slice(0, limits.maxMatches)
      .map((match) => {
        if (!match || typeof match.content !== 'string') return null;
        const content = match.content.trim().slice(0, limits.maxTextLength);
        if (!content) return null;
        return {
          index: Number.isFinite(match.index) ? match.index : 0,
          content
        };
      })
      .filter(Boolean);
  }

  function normalizeEntry(entry, settings) {
    if (!entry || typeof entry.url !== 'string' || entry.url === '') return null;
    const limits = normalizeSettings(settings);
    const matches = truncateMatches(entry.matches, limits);
    if (matches.length === 0) return null;
    const lastSeenAt = toTimestamp(entry.lastSeenAt, Date.now());
    const firstSeenAt = Math.min(toTimestamp(entry.firstSeenAt, lastSeenAt), lastSeenAt);
    return {
      url: entry.url,
      firstSeenAt,
      lastSeenAt,
      matches
    };
  }

  function normalizeLegacyLog(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
    const entries = [];
    Object.keys(value).forEach((key) => {
      const matches = value[key];
      if (!Array.isArray(matches) || matches.length === 0) return;
      const first = matches[0] || {};
      const url = typeof first.url === 'string' ? first.url : safeDecode(key);
      const timestamps = matches
        .map((match) => Date.parse(match && match.timestamp))
        .filter(Number.isFinite);
      let lastSeenAt = Date.now();
      let firstSeenAt = lastSeenAt;
      if (timestamps.length > 0) {
        lastSeenAt = timestamps.reduce((max, timestamp) => Math.max(max, timestamp), timestamps[0]);
        firstSeenAt = timestamps.reduce((min, timestamp) => Math.min(min, timestamp), timestamps[0]);
      }
      entries.push({
        url,
        firstSeenAt,
        lastSeenAt,
        matches: matches.map((match) => ({
          index: match && match.index,
          content: decodeLegacyContent(match && match.content)
        }))
      });
    });
    return entries;
  }

  function normalizeLog(value) {
    if (Array.isArray(value)) return value;
    if (value && Array.isArray(value.entries)) return value.entries;
    return normalizeLegacyLog(value);
  }

  function pruneEntries(entries, settings, now) {
    const limits = normalizeSettings(settings);
    const timestamp = Number.isFinite(now) ? now : Date.now();
    const cutoff = limits.retentionDays > 0
      ? timestamp - limits.retentionDays * DAY_MS
      : Number.NEGATIVE_INFINITY;

    return (Array.isArray(entries) ? entries : [])
      .map((entry) => normalizeEntry(entry, limits))
      .filter(Boolean)
      .filter((entry) => entry.lastSeenAt >= cutoff)
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
      .slice(0, limits.maxEntries);
  }

  function upsertEntry(entries, entry, settings) {
    const limits = normalizeSettings(settings);
    const normalized = normalizeEntry(entry, limits);
    const targetUrl = entry && entry.url;
    const remaining = (Array.isArray(entries) ? entries : []).filter((item) => {
      return !item || !targetUrl || item.url !== targetUrl;
    });
    return normalized ? [normalized].concat(remaining) : remaining;
  }

  function mergeScan(entries, url, matches, settings, now) {
    if (typeof url !== 'string' || url === '') return pruneEntries(entries, settings, now);
    const limits = normalizeSettings(settings);
    const timestamp = Number.isFinite(now) ? now : Date.now();
    const current = Array.isArray(entries) ? entries : [];
    const previous = current.find((entry) => entry && entry.url === url);
    const entry = {
      url,
      firstSeenAt: previous ? previous.firstSeenAt : timestamp,
      lastSeenAt: timestamp,
      matches
    };
    const next = upsertEntry(current, entry, limits);
    return pruneEntries(next, limits, timestamp);
  }

  async function getSettings() {
    const stored = await chrome.storage.local.get(SETTINGS_KEY);
    return normalizeSettings(stored && stored[SETTINGS_KEY]);
  }

  async function saveSettings(patch) {
    const current = await getSettings();
    const next = normalizeSettings(Object.assign({}, current, patch));
    await chrome.storage.local.set({ [SETTINGS_KEY]: next });
    return next;
  }

  function isQuotaError(error) {
    const message = error && error.message ? error.message : String(error || '');
    return /quota/i.test(message);
  }

  async function writeLog(entries) {
    let current = Array.isArray(entries) ? entries : [];
    for (;;) {
      try {
        await chrome.storage.local.set({ [LOG_KEY]: current });
        return current;
      } catch (error) {
        if (!isQuotaError(error) || current.length <= 1) throw error;
        current = current.slice(0, Math.max(1, Math.floor(current.length / 2)));
      }
    }
  }

  let writeQueue = Promise.resolve();

  function enqueue(task) {
    const result = writeQueue.then(task, task);
    writeQueue = result.catch(function () {});
    return result;
  }

  async function readState() {
    const stored = await chrome.storage.local.get([SETTINGS_KEY, LOG_KEY]);
    return {
      settings: normalizeSettings(stored && stored[SETTINGS_KEY]),
      entries: normalizeLog(stored && stored[LOG_KEY])
    };
  }

  async function readLog(now) {
    const timestamp = Number.isFinite(now) ? now : Date.now();
    const state = await readState();
    return pruneEntries(state.entries, state.settings, timestamp);
  }

  function recordScan(url, matches, now) {
    return enqueue(async function () {
      if (typeof url !== 'string' || url === '') return null;
      const timestamp = Number.isFinite(now) ? now : Date.now();
      const state = await readState();
      const before = state.entries;
      const pruned = pruneEntries(before, state.settings, timestamp);
      const previous = pruned.find((entry) => entry.url === url) || null;
      const normalizedMatches = truncateMatches(matches, state.settings);
      const pruningChanged = JSON.stringify(before) !== JSON.stringify(pruned);

      if (normalizedMatches.length === 0) {
        if (!previous) {
          if (pruningChanged) await writeLog(pruned);
          return null;
        }
        await writeLog(mergeScan(pruned, url, [], state.settings, timestamp));
        return null;
      }

      const unchanged = previous &&
        JSON.stringify(previous.matches) === JSON.stringify(normalizedMatches) &&
        timestamp - previous.lastSeenAt < TOUCH_INTERVAL_MS;

      if (unchanged) {
        if (pruningChanged) await writeLog(pruned);
        return previous;
      }

      const written = await writeLog(
        mergeScan(pruned, url, normalizedMatches, state.settings, timestamp)
      );
      return written.find((entry) => entry.url === url) || null;
    });
  }

  function pruneStoredLog(now) {
    return enqueue(async function () {
      const timestamp = Number.isFinite(now) ? now : Date.now();
      const state = await readState();
      const pruned = pruneEntries(state.entries, state.settings, timestamp);
      if (JSON.stringify(state.entries) !== JSON.stringify(pruned)) {
        await writeLog(pruned);
      }
      return pruned;
    });
  }

  function clearLog() {
    return enqueue(async function () {
      await chrome.storage.local.set({ [LOG_KEY]: [] });
      return [];
    });
  }

  function migrateLegacyLog(now) {
    return enqueue(async function () {
      const timestamp = Number.isFinite(now) ? now : Date.now();
      const all = await chrome.storage.local.get(null);
      if (!all) return 0;

      const legacyKeys = Object.keys(all).filter((key) => {
        return key !== SETTINGS_KEY && key !== LOG_KEY && Array.isArray(all[key]);
      });
      if (legacyKeys.length === 0) return 0;

      const settings = normalizeSettings(all[SETTINGS_KEY]);
      const legacy = {};
      legacyKeys.forEach((key) => {
        legacy[key] = all[key];
      });

      // Merge instead of overwriting so a partially completed migration can
      // be retried without losing entries already moved to the new format.
      let entries = pruneEntries(normalizeLog(all[LOG_KEY]), settings, timestamp);
      normalizeLegacyLog(legacy).forEach((entry) => {
        const previous = entries.find((item) => item.url === entry.url);
        entries = upsertEntry(entries, {
          url: entry.url,
          firstSeenAt: previous ? previous.firstSeenAt : entry.firstSeenAt,
          lastSeenAt: entry.lastSeenAt,
          matches: entry.matches
        }, settings);
      });
      entries = pruneEntries(entries, settings, timestamp);

      await writeLog(entries);
      await chrome.storage.local.remove(legacyKeys);
      return legacyKeys.length;
    });
  }

  return {
    LOG_KEY,
    SETTINGS_KEY,
    DEFAULT_SETTINGS,
    normalizeSettings,
    normalizeLog,
    truncateMatches,
    pruneEntries,
    mergeScan,
    getSettings,
    saveSettings,
    readLog,
    recordScan,
    pruneStoredLog,
    clearLog,
    migrateLegacyLog
  };
});
