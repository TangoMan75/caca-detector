describe('background.js', () => {
  let storage;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();

    storage = {
      recordScan: jest.fn(async () => ({
        url: 'http://example.com',
        firstSeenAt: Date.now(),
        lastSeenAt: Date.now(),
        matches: [{ index: 1, content: 'caca' }]
      })),
      migrateLegacyLog: jest.fn(async () => 0),
      pruneStoredLog: jest.fn(async () => [])
    };
    global.CacaStorage = storage;

    global.chrome = {
      action: {
        setIcon: jest.fn()
      },
      runtime: {
        onMessage: {
          addListener: jest.fn()
        },
        onInstalled: {
          addListener: jest.fn()
        },
        onStartup: {
          addListener: jest.fn()
        }
      },
      tabs: {
        sendMessage: jest.fn(),
        onUpdated: {
          addListener: jest.fn()
        }
      }
    };
  });

  afterEach(() => {
    delete global.CacaStorage;
  });

  function loadListener() {
    require('../src/background/background');
    const addListener = global.chrome.runtime.onMessage.addListener;
    expect(addListener).toHaveBeenCalledTimes(1);
    return addListener.mock.calls[0][0];
  }

  test('scan-result stores the result, sets the icon and injects the animation', async () => {
    const listener = loadListener();
    const sendResponse = jest.fn();
    const sender = { tab: { id: 456 }, url: 'http://example.com' };
    const matches = [{ index: 1, content: 'caca' }];

    const result = listener(
      { action: 'scan-result', url: 'http://example.com', matches },
      sender,
      sendResponse
    );

    expect(result).toBe(true);
    await Promise.resolve();
    await Promise.resolve();

    expect(storage.recordScan).toHaveBeenCalledWith('http://example.com', matches);
    expect(global.chrome.action.setIcon).toHaveBeenCalledWith({
      tabId: 456,
      path: '/images/pile_of_poo_notification.png'
    });
    expect(global.chrome.tabs.sendMessage).toHaveBeenCalledWith(456, { action: 'inject' });
    expect(sendResponse).toHaveBeenCalledWith({ ok: true });
  });

  test('scan-result resets the icon when the page no longer matches', async () => {
    storage.recordScan.mockResolvedValueOnce(null);
    const listener = loadListener();
    const sendResponse = jest.fn();

    listener(
      { action: 'scan-result', url: 'http://example.com', matches: [] },
      { tab: { id: 456 }, url: 'http://example.com' },
      sendResponse
    );

    await Promise.resolve();
    await Promise.resolve();

    expect(global.chrome.action.setIcon).toHaveBeenCalledWith({
      tabId: 456,
      path: '/images/pile_of_poo.png'
    });
    expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalled();
    expect(sendResponse).toHaveBeenCalledWith({ ok: true });
  });

  test('legacy notify messages still set the icon and inject the animation', () => {
    const listener = loadListener();
    const sender = { tab: { id: 456 } };

    listener({ action: 'notify' }, sender, jest.fn());

    expect(global.chrome.action.setIcon).toHaveBeenCalledWith({
      tabId: 456,
      path: '/images/pile_of_poo_notification.png'
    });
    expect(global.chrome.tabs.sendMessage).toHaveBeenCalledWith(456, { action: 'inject' });
  });

  test('onMessage listener does nothing if action is not handled', () => {
    const listener = loadListener();
    const sender = { tab: { id: 789 } };

    listener({ action: 'other' }, sender, jest.fn());

    expect(global.chrome.action.setIcon).not.toHaveBeenCalled();
    expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalled();
  });

  test('onMessage listener does nothing if sender.tab.id is missing', () => {
    const listener = loadListener();
    const sender = { tab: {} };

    listener({ action: 'scan-result', matches: [] }, sender, jest.fn());

    expect(global.chrome.action.setIcon).not.toHaveBeenCalled();
    expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalled();
  });

  test('resets the icon when a tab starts loading a new page', () => {
    loadListener();
    const onUpdated = global.chrome.tabs.onUpdated.addListener;
    expect(onUpdated).toHaveBeenCalledTimes(1);

    onUpdated.mock.calls[0][0](321, { status: 'loading' });

    expect(global.chrome.action.setIcon).toHaveBeenCalledWith({
      tabId: 321,
      path: '/images/pile_of_poo.png'
    });
  });

  test('migrates legacy logs on install or update', async () => {
    loadListener();
    const onInstalled = global.chrome.runtime.onInstalled.addListener;
    expect(onInstalled).toHaveBeenCalledTimes(1);

    onInstalled.mock.calls[0][0]({ reason: 'update' });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(storage.migrateLegacyLog).toHaveBeenCalledTimes(1);
    expect(storage.pruneStoredLog).toHaveBeenCalledTimes(1);
  });

  test('prunes expired logs on browser startup', async () => {
    loadListener();
    const onStartup = global.chrome.runtime.onStartup.addListener;
    expect(onStartup).toHaveBeenCalledTimes(1);

    onStartup.mock.calls[0][0]();
    await Promise.resolve();
    await Promise.resolve();

    expect(storage.pruneStoredLog).toHaveBeenCalledTimes(1);
  });
});
