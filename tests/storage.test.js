const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 5, 1, 12, 0, 0);

function createChromeMock(initialStore) {
  let store = JSON.parse(JSON.stringify(initialStore || {}));
  let failSetCount = 0;

  const local = {
    get: jest.fn(async (keys) => {
      if (keys === null || keys === undefined) return JSON.parse(JSON.stringify(store));
      if (typeof keys === 'string') {
        return Object.prototype.hasOwnProperty.call(store, keys)
          ? { [keys]: JSON.parse(JSON.stringify(store[keys])) }
          : {};
      }
      if (Array.isArray(keys)) {
        const result = {};
        keys.forEach((key) => {
          if (Object.prototype.hasOwnProperty.call(store, key)) result[key] = store[key];
        });
        return result;
      }
      return {};
    }),
    set: jest.fn(async (items) => {
      if (failSetCount > 0) {
        failSetCount -= 1;
        throw new Error('QUOTA_BYTES quota exceeded');
      }
      Object.assign(store, items);
    }),
    remove: jest.fn(async (keys) => {
      const list = Array.isArray(keys) ? keys : [keys];
      list.forEach((key) => delete store[key]);
    }),
    clear: jest.fn(async () => {
      store = {};
    })
  };

  return {
    chrome: { storage: { local } },
    store: () => store,
    failNextSet: (count = 1) => {
      failSetCount = count;
    }
  };
}

function loadStorage(initialStore) {
  jest.resetModules();
  const mock = createChromeMock(initialStore);
  global.chrome = mock.chrome;
  const storage = require('../src/lib/storage.js');
  return { storage, mock };
}

function entry(url, lastSeenAt, index = 0) {
  return {
    url,
    firstSeenAt: lastSeenAt,
    lastSeenAt,
    matches: [{ index, content: `caca on ${url}` }]
  };
}

describe('storage.js', () => {
  afterEach(() => {
    delete global.chrome;
  });

  test('prunes entries older than the retention period', () => {
    const { storage } = loadStorage();
    const entries = [
      entry('http://old', NOW - 31 * DAY_MS),
      entry('http://new', NOW - 1 * DAY_MS)
    ];

    const pruned = storage.pruneEntries(entries, { retentionDays: 30 }, NOW);

    expect(pruned.map((item) => item.url)).toEqual(['http://new']);
  });

  test('keeps only the newest entries when the count limit is reached', () => {
    const { storage } = loadStorage();
    const entries = [
      entry('http://a', NOW - 3 * DAY_MS),
      entry('http://b', NOW - 2 * DAY_MS),
      entry('http://c', NOW - 1 * DAY_MS)
    ];

    const pruned = storage.pruneEntries(entries, { maxEntries: 2 }, NOW);

    expect(pruned.map((item) => item.url)).toEqual(['http://c', 'http://b']);
  });

  test('truncates the number of matches and the length of each line', () => {
    const { storage } = loadStorage();
    const matches = [
      { index: 1, content: 'x'.repeat(500) },
      { index: 2, content: 'caca' },
      { index: 3, content: 'caca again' }
    ];

    const truncated = storage.truncateMatches(matches, {
      maxMatches: 2,
      maxTextLength: 20
    });

    expect(truncated).toHaveLength(2);
    expect(truncated[0].content).toHaveLength(20);
    expect(truncated[1].content).toBe('caca');
  });

  test('replaces the entry for a URL and updates lastSeenAt', () => {
    const { storage } = loadStorage();
    const firstSeenAt = NOW - 2 * DAY_MS;
    let entries = storage.mergeScan([], 'http://a', [{ index: 1, content: 'caca' }], {}, firstSeenAt);
    entries = storage.mergeScan(entries, 'http://a', [{ index: 9, content: 'caca again' }], {}, NOW);

    expect(entries).toHaveLength(1);
    expect(entries[0].firstSeenAt).toBe(firstSeenAt);
    expect(entries[0].lastSeenAt).toBe(NOW);
    expect(entries[0].matches[0].index).toBe(9);
  });

  test('removes the entry when a page no longer matches', () => {
    const { storage } = loadStorage();
    const entries = storage.mergeScan([], 'http://a', [{ index: 1, content: 'caca' }], {}, NOW);
    const cleaned = storage.mergeScan(entries, 'http://a', [], {}, NOW + DAY_MS);

    expect(cleaned).toEqual([]);
  });

  test('converts the legacy per-URL log format', () => {
    const { storage } = loadStorage();
    const legacy = {
      [encodeURIComponent('http://a')]: [
        { timestamp: new Date(NOW - 2000).toISOString(), url: 'http://a', index: 1, content: '&lt;div&gt;caca&lt;&sol;div&gt;' },
        { timestamp: new Date(NOW - 1000).toISOString(), url: 'http://a', index: 2, content: 'caca again' }
      ]
    };

    const entries = storage.normalizeLog(legacy);

    expect(entries).toHaveLength(1);
    expect(entries[0].url).toBe('http://a');
    expect(entries[0].lastSeenAt).toBe(NOW - 1000);
    expect(entries[0].matches).toHaveLength(2);
    expect(entries[0].matches[0].content).toBe('<div>caca</div>');
  });

  test('recordScan stores one bounded entry per URL', async () => {
    const { storage, mock } = loadStorage();

    const first = await storage.recordScan('http://a', [{ index: 1, content: 'caca' }], NOW);
    const second = await storage.recordScan('http://a', [{ index: 2, content: 'caca again' }], NOW + 1000);

    expect(first.url).toBe('http://a');
    expect(second.matches[0].index).toBe(2);
    expect(mock.store().detections).toHaveLength(1);
    expect(mock.store().detections[0].firstSeenAt).toBe(NOW);
    expect(mock.store().detections[0].lastSeenAt).toBe(NOW + 1000);
  });

  test('recordScan removes an entry after a clean scan', async () => {
    const { storage, mock } = loadStorage();
    await storage.recordScan('http://a', [{ index: 1, content: 'caca' }], NOW);

    const entryAfterCleanScan = await storage.recordScan('http://a', [], NOW + 1000);

    expect(entryAfterCleanScan).toBeNull();
    expect(mock.store().detections).toEqual([]);
  });

  test('recordScan does not write when a clean page is not in the log', async () => {
    const { storage, mock } = loadStorage();

    const entry = await storage.recordScan('http://a', [], NOW);

    expect(entry).toBeNull();
    expect(mock.chrome.storage.local.set).not.toHaveBeenCalled();
  });

  test('recordScan skips writes for the same recent page and matches', async () => {
    const { storage, mock } = loadStorage();
    await storage.recordScan('http://a', [{ index: 1, content: 'caca' }], NOW);
    expect(mock.chrome.storage.local.set).toHaveBeenCalledTimes(1);

    const entry = await storage.recordScan(
      'http://a',
      [{ index: 1, content: 'caca' }],
      NOW + 60 * 1000
    );

    expect(mock.chrome.storage.local.set).toHaveBeenCalledTimes(1);
    expect(entry.lastSeenAt).toBe(NOW);
  });

  test('recordScan refreshes lastSeenAt after the touch interval', async () => {
    const { storage, mock } = loadStorage();
    await storage.recordScan('http://a', [{ index: 1, content: 'caca' }], NOW);

    const entry = await storage.recordScan(
      'http://a',
      [{ index: 1, content: 'caca' }],
      NOW + 7 * 60 * 60 * 1000
    );

    expect(mock.chrome.storage.local.set).toHaveBeenCalledTimes(2);
    expect(entry.lastSeenAt).toBe(NOW + 7 * 60 * 60 * 1000);
  });

  test('readLog filters expired entries without writing', async () => {
    const { storage, mock } = loadStorage({
      settings: { retentionDays: 7 },
      detections: [
        entry('http://old', NOW - 8 * DAY_MS),
        entry('http://new', NOW - 1 * DAY_MS)
      ]
    });

    const entries = await storage.readLog(NOW);

    expect(entries.map((item) => item.url)).toEqual(['http://new']);
    expect(mock.store().detections).toHaveLength(2);
  });

  test('saveSettings and pruneStoredLog apply a new retention period', async () => {
    const { storage, mock } = loadStorage({
      settings: { retentionDays: 30 },
      detections: [
        entry('http://old', NOW - 40 * DAY_MS),
        entry('http://new', NOW - 1 * DAY_MS)
      ]
    });

    const settings = await storage.saveSettings({ retentionDays: 7 });
    const entries = await storage.pruneStoredLog(NOW);

    expect(settings.retentionDays).toBe(7);
    expect(entries.map((item) => item.url)).toEqual(['http://new']);
    expect(mock.store().detections.map((item) => item.url)).toEqual(['http://new']);
  });

  test('clearLog keeps settings and only empties detections', async () => {
    const { storage, mock } = loadStorage({
      settings: { retentionDays: 7 },
      detections: [entry('http://a', NOW)]
    });

    await storage.clearLog();

    expect(mock.store().detections).toEqual([]);
    expect(mock.store().settings).toEqual({ retentionDays: 7 });
  });

  test('migrateLegacyLog converts and prunes the old per-URL keys', async () => {
    const legacyFresh = encodeURIComponent('http://a');
    const legacyOld = encodeURIComponent('http://old');
    const { storage, mock } = loadStorage({
      settings: { retentionDays: 30 },
      [legacyFresh]: [
        { timestamp: new Date(NOW - DAY_MS).toISOString(), url: 'http://a', index: 1, content: 'caca' }
      ],
      [legacyOld]: [
        { timestamp: new Date(NOW - 40 * DAY_MS).toISOString(), url: 'http://old', index: 1, content: 'caca' }
      ]
    });

    const migrated = await storage.migrateLegacyLog(NOW);

    expect(migrated).toBe(2);
    expect(mock.store()[legacyFresh]).toBeUndefined();
    expect(mock.store()[legacyOld]).toBeUndefined();
    expect(mock.store().detections).toHaveLength(1);
    expect(mock.store().detections[0].url).toBe('http://a');
  });

  test('migrateLegacyLog is idempotent', async () => {
    const legacyKey = encodeURIComponent('http://a');
    const { storage } = loadStorage({
      [legacyKey]: [
        { timestamp: new Date(NOW).toISOString(), url: 'http://a', index: 1, content: 'caca' }
      ]
    });

    expect(await storage.migrateLegacyLog(NOW)).toBe(1);
    expect(await storage.migrateLegacyLog(NOW)).toBe(0);
  });

  test('writeLog halves the log and retries when storage is full', async () => {
    const initialEntries = [];
    for (let index = 0; index < 4; index += 1) {
      initialEntries.push(entry(`http://${index}`, NOW - index * 1000));
    }
    const { storage, mock } = loadStorage({ detections: initialEntries });
    mock.failNextSet(1);

    const stored = await storage.recordScan('http://new', [{ index: 1, content: 'caca' }], NOW);

    expect(mock.chrome.storage.local.set).toHaveBeenCalledTimes(2);
    expect(mock.store().detections).toHaveLength(2);
    expect(stored.url).toBe('http://new');
  });
});
