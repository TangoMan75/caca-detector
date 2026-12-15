const BASE64_WITH_CACA =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJcacaAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('caca-detector content.js', () => {
  let sendMessageCalls;

  beforeEach(() => {
    jest.resetModules();
    sendMessageCalls = [];
    global.chrome = {
      runtime: {
        sendMessage: (msg) => sendMessageCalls.push(msg),
        onMessage: {
          addListener: jest.fn()
        },
        getURL: (path) => path,
        lastError: undefined
      }
    };
    global.window = { location: { href: 'http://example.com' } };
  });

  function runContentScriptWithHTML(html) {
    global.document = {
      documentElement: {
        outerHTML: html
      }
    };
    return require('../src/content/content.js');
  }

  test('detects standalone "caca" words and sends a scan result', () => {
    const html = [
      '<html>',
      '<body>',
      '<div>hello caca world</div>',
      '<div>no match here</div>',
      '<div>CACA again</div>',
      '</body>',
      '</html>'
    ].join('\n');

    runContentScriptWithHTML(html);

    expect(sendMessageCalls).toHaveLength(1);
    expect(sendMessageCalls[0].action).toBe('scan-result');
    expect(sendMessageCalls[0].url).toBe('http://example.com');
    expect(sendMessageCalls[0].matches).toHaveLength(2);
    expect(sendMessageCalls[0].matches[0].index).toBe(2);
    expect(sendMessageCalls[0].matches[0].content).toContain('caca');
    expect(sendMessageCalls[0].matches[1].index).toBe(4);
  });

  test('sends an empty result when no match is found', () => {
    const html = [
      '<html>',
      '<body>',
      '<div>hello world</div>',
      '<div>no match here</div>',
      '</body>',
      '</html>'
    ].join('\n');

    runContentScriptWithHTML(html);

    expect(sendMessageCalls).toHaveLength(1);
    expect(sendMessageCalls[0].action).toBe('scan-result');
    expect(sendMessageCalls[0].matches).toEqual([]);
  });

  test('ignores "caca" inside base64 strings', () => {
    const html = [
      '<html>',
      '<body>',
      `<script>const image = "${BASE64_WITH_CACA}";</script>`,
      '</body>',
      '</html>'
    ].join('\n');

    runContentScriptWithHTML(html);

    expect(sendMessageCalls[0].matches).toEqual([]);
  });

  test('ignores "caca" inside data URIs', () => {
    const html = [
      '<html>',
      '<body>',
      `<img src="data:image/png;base64,${BASE64_WITH_CACA}">`,
      '</body>',
      '</html>'
    ].join('\n');

    runContentScriptWithHTML(html);

    expect(sendMessageCalls[0].matches).toEqual([]);
  });

  test('ignores "caca" inside URLs', () => {
    const html = [
      '<html>',
      '<body>',
      '<a href="https://example.com/caca">link</a>',
      '<p>https://example.com/caca/page</p>',
      '<script>const url = "https:\\/\\/example.com\\/caca";</script>',
      '</body>',
      '</html>'
    ].join('\n');

    runContentScriptWithHTML(html);

    expect(sendMessageCalls[0].matches).toEqual([]);
  });

  test('ignores words that merely contain "caca"', () => {
    const html = [
      '<html>',
      '<body>',
      '<div>cacahuete cacatúa cacarear cacache</div>',
      '</body>',
      '</html>'
    ].join('\n');

    runContentScriptWithHTML(html);

    expect(sendMessageCalls[0].matches).toEqual([]);
  });

  test('still detects hyphenated phrases containing a standalone word', () => {
    const html = [
      '<html>',
      '<body>',
      '<div>caca-caca-caca-caca</div>',
      '</body>',
      '</html>'
    ].join('\n');

    runContentScriptWithHTML(html);

    expect(sendMessageCalls[0].matches).toHaveLength(1);
  });

  test('still detects a real word next to base64 noise on the same line', () => {
    const html = [
      '<html>',
      '<body>',
      `<div>hello caca world <img src="data:image/png;base64,${BASE64_WITH_CACA}"></div>`,
      '</body>',
      '</html>'
    ].join('\n');

    runContentScriptWithHTML(html);

    expect(sendMessageCalls[0].matches).toHaveLength(1);
    expect(sendMessageCalls[0].matches[0].content).toContain('hello caca world');
  });

  test('caps the number of reported matches', () => {
    const lines = ['<html>', '<body>'];
    for (let index = 0; index < 120; index += 1) {
      lines.push(`<div>caca ${index}</div>`);
    }
    lines.push('</body>', '</html>');

    runContentScriptWithHTML(lines.join('\n'));

    expect(sendMessageCalls[0].matches).toHaveLength(100);
  });
});
