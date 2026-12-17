/**
 * @jest-environment jsdom
 */

describe('content scroll-to-match', () => {
  let listener;
  let sendMessageCalls;
  let scrolledElements;

  beforeEach(() => {
    jest.resetModules();
    sendMessageCalls = [];
    scrolledElements = [];
    document.body.innerHTML = [
      '<div id="first">hello caca world</div>',
      '<div id="second">another caca here</div>',
      '<div id="split">some <span>caca</span> split text</div>'
    ].join('\n');
    document.querySelectorAll('div, span').forEach((element) => {
      element.scrollIntoView = jest.fn(() => {
        const container = element.closest('div');
        scrolledElements.push(container ? container.id : element.id);
      });
    });

    global.chrome = {
      runtime: {
        sendMessage: (message) => sendMessageCalls.push(message),
        onMessage: {
          addListener: (fn) => {
            listener = fn;
          }
        },
        getURL: (path) => path,
        lastError: undefined
      },
      storage: undefined
    };

    require('../src/content/content.js');
  });

  test('scrolls to the matching occurrence on the page', () => {
    const sendResponse = jest.fn();

    listener(
      { action: 'scroll-to-match', index: 1, content: '<div id="second">another caca here</div>' },
      {},
      sendResponse
    );

    expect(scrolledElements).toEqual(['second']);
    expect(sendResponse).toHaveBeenCalledWith({ ok: true });
  });

  test('finds a match split across inline elements', () => {
    const sendResponse = jest.fn();

    listener(
      { action: 'scroll-to-match', index: 2, content: '<div id="split">some <span>caca</span> split text</div>' },
      {},
      sendResponse
    );

    expect(scrolledElements).toEqual(['split']);
    expect(sendResponse).toHaveBeenCalledWith({ ok: true });
  });


  test('uses the match position as a tie-breaker for identical snippets', () => {
    document.body.innerHTML = [
      '<div id="dupe-1">caca</div>',
      '<div id="dupe-2">caca</div>'
    ].join('\n');
    document.querySelectorAll('div').forEach((element) => {
      element.scrollIntoView = jest.fn(() => scrolledElements.push(element.id));
    });
    const sendResponse = jest.fn();

    listener(
      { action: 'scroll-to-match', index: 1, content: 'caca', position: 1 },
      {},
      sendResponse
    );

    expect(scrolledElements).toEqual(['dupe-2']);
    expect(sendResponse).toHaveBeenCalledWith({ ok: true });
  });


  test('ignores partial HTML tags at snippet boundaries', () => {
    document.body.innerHTML = [
      '<nav><span>caca-detector</span></nav>',
      '<h1>💩 Caca Detector - Catch the Code Slip-Ups Before Your Users Do</h1>'
    ].join('\n');
    document.querySelectorAll('nav, span, h1').forEach((element) => {
      element.scrollIntoView = jest.fn(() => {
        scrolledElements.push(element.tagName.toLowerCase());
      });
    });
    const sendResponse = jest.fn();

    listener(
      {
        action: 'scroll-to-match',
        index: 391,
        content: '…to"><h1 tabindex="-1" class="heading-element" dir="auto">💩 Caca Detector - Catch the Code Slip-Ups Before Your Users Do</h1…'
      },
      {},
      sendResponse
    );

    expect(scrolledElements).toEqual(['h1']);
    expect(sendResponse).toHaveBeenCalledWith({ ok: true });
  });


  test('uses markup and attributes to pick the right duplicate text', () => {
    document.body.innerHTML = [
      '<header><span>Caca Detector</span></header>',
      '<footer><p class="footer-name">Caca Detector</p></footer>'
    ].join('\n');
    document.querySelectorAll('span, p').forEach((element) => {
      element.scrollIntoView = jest.fn(() => {
        scrolledElements.push(element.tagName.toLowerCase());
      });
    });
    const sendResponse = jest.fn();

    listener(
      {
        action: 'scroll-to-match',
        index: 383,
        content: '<p class="footer-name">Caca Detector</p>',
        position: 20
      },
      {},
      sendResponse
    );

    expect(scrolledElements).toEqual(['p']);
    expect(sendResponse).toHaveBeenCalledWith({ ok: true });
  });


  test('selects the header span for its own snippet', () => {
    document.body.innerHTML = [
      '<header><span>Caca Detector</span></header>',
      '<footer><p class="footer-name">Caca Detector</p></footer>'
    ].join('\n');
    document.querySelectorAll('span, p').forEach((element) => {
      element.scrollIntoView = jest.fn(() => {
        scrolledElements.push(element.tagName.toLowerCase());
      });
    });
    const sendResponse = jest.fn();

    listener(
      {
        action: 'scroll-to-match',
        index: 33,
        content: '<span>Caca Detector</span>',
        position: 8
      },
      {},
      sendResponse
    );

    expect(scrolledElements).toEqual(['span']);
    expect(sendResponse).toHaveBeenCalledWith({ ok: true });
  });

  test('does not select a random duplicate for non-scrollable matches', () => {
    document.body.innerHTML = '<header><span>Caca Detector</span></header>';
    const span = document.querySelector('span');
    span.scrollIntoView = jest.fn(() => scrolledElements.push('span'));
    const sendResponse = jest.fn();

    listener(
      {
        action: 'scroll-to-match',
        index: 3,
        content: '<title>Caca Detector — Catch code slip-ups before your users do</title>',
        position: 0
      },
      {},
      sendResponse
    );

    expect(scrolledElements).toEqual([]);
    expect(sendResponse).toHaveBeenCalledWith({ ok: false });
  });


  test('ignores matches that only exist inside an HTML attribute', () => {
    document.body.innerHTML = '<header><span>Caca Detector</span></header>';
    const span = document.querySelector('span');
    span.scrollIntoView = jest.fn(() => scrolledElements.push('span'));
    const sendResponse = jest.fn();

    listener(
      {
        action: 'scroll-to-match',
        index: 4,
        content: '<meta name="description" content="Caca Detector is an extension &quot;caca&quot;.">'
      },
      {},
      sendResponse
    );

    expect(scrolledElements).toEqual([]);
    expect(sendResponse).toHaveBeenCalledWith({ ok: false });
  });


  test('reports which matches correspond to visible page text', () => {
    document.body.innerHTML = [
      '<header><span>Caca Detector</span></header>',
      '<footer><p class="footer-name">Caca Detector</p></footer>'
    ].join('\n');
    const sendResponse = jest.fn();

    listener(
      {
        action: 'match-visibility',
        matches: [
          { index: 33, content: '<span>Caca Detector</span>' },
          { index: 3, content: '<title>Caca Detector — Catch code slip-ups before your users do</title>' },
          { index: 4, content: '<meta name="description" content="Caca Detector &quot;caca&quot;">' },
          { index: 383, content: '<p class="footer-name">Caca Detector</p>' }
        ]
      },
      {},
      sendResponse
    );

    expect(sendResponse).toHaveBeenCalledWith({
      ok: true,
      visibility: [true, false, false, true]
    });
  });

  test('responds with failure when the page no longer contains the word', () => {
    document.body.innerHTML = '<div>clean page now</div>';
    const sendResponse = jest.fn();

    listener(
      { action: 'scroll-to-match', index: 1, content: 'another caca here' },
      {},
      sendResponse
    );

    expect(scrolledElements).toEqual([]);
    expect(sendResponse).toHaveBeenCalledWith({ ok: false });
  });
});
