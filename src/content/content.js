const WORD_PATTERN = /\bcaca\b/i;
const MAX_MATCHES = 100;
const MAX_CONTENT_LENGTH = 200;
const LONG_TOKEN_PATTERN = /[A-Za-z0-9+/=_-]{16,}/g;

function maskMatch(match) {
  return ' '.repeat(match.length);
}

function looksEncoded(token) {
  if (/[+/=]/.test(token)) return true;
  if (/\d/.test(token)) return true;
  if (/[A-Z]/.test(token) && /[a-z]/.test(token)) return true;
  return /^[0-9a-f]{16,}$/.test(token);
}

function maskNoise(line) {
  const masked = line
    .replace(/data:[^\s"'`<>()]+/gi, maskMatch)
    .replace(/https?:\\?\/\\?\/[^\s"'`<>()]+/gi, maskMatch);

  return masked.replace(LONG_TOKEN_PATTERN, (token) => {
    return looksEncoded(token) ? ' '.repeat(token.length) : token;
  });
}

function buildSnippet(line, index, length) {
  const start = Math.max(0, index - 60);
  const end = Math.min(line.length, index + length + 60);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < line.length ? '…' : '';
  return (prefix + line.slice(start, end).trim() + suffix).slice(0, MAX_CONTENT_LENGTH);
}

function scanHtml(html) {
  const matches = [];
  const lines = String(html || '').split('\n');

  for (let index = 0; index < lines.length && matches.length < MAX_MATCHES; index += 1) {
    const line = lines[index];
    // Mask machine-generated content (base64, data URIs, URLs, hashes)
    // while keeping character offsets aligned with the original line.
    const masked = maskNoise(line);
    const match = masked.match(WORD_PATTERN);
    if (!match) continue;

    matches.push({
      index,
      content: buildSnippet(line, masked.search(WORD_PATTERN), match[0].length)
    });
  }

  return matches;
}

const html = document.documentElement.outerHTML;
const matches = scanHtml(html);
const url = window.location.href;

try {
  chrome.runtime.sendMessage({ action: 'scan-result', url, matches }, () => {
    // Reading lastError prevents an unhandled rejection when the extension
    // is reloaded while a page is still open.
    void chrome.runtime.lastError;
  });
} catch (error) {
  // The extension context can disappear during a reload. The page keeps
  // working and the next navigation will scan again.
}

function injectAnimation() {
  if (document.getElementById('caca-detector-animation')) return;
  const style = document.createElement('style');
  style.id = 'caca-detector-animation';
  style.textContent = `
  @keyframes pop {
    from { transform: scale(0); }
    to { transform: scale(1); }
  }
  @keyframes wobble {
    0% { transform: rotate(0deg); }
    88% { transform: rotate(0deg); }
    90% { transform: rotate(10deg); }
    92% { transform: rotate(-10deg); }
    94% { transform: rotate(15deg); }
    96% { transform: rotate(-15deg); }
    98% { transform: rotate(10deg); }
    100% { transform: rotate(-10deg); }
  }
  @keyframes zoomInBlur {
    from { opacity: 1; }
    to {
      transform: scale3d(3, 3, 3);
      opacity: 0;
    }
  }
  `;
  document.head.appendChild(style);
}

function injectImage() {
  if (document.getElementById('caca-detector-notification')) return;
  const img = document.createElement('img');
  img.id = 'caca-detector-notification';
  img.src = chrome.runtime.getURL('/images/pile_of_poo_notification.svg');
  img.style.position = 'fixed';
  img.style.top = '6rem';
  img.style.right = '3rem';
  img.style.width = '150px';
  img.style.zIndex = '10000';
  img.draggable = false;
  img.style.animation = 'pop 0.2s 1s ease-in';
  img.style.animationFillMode = 'both';

  img.addEventListener('animationend', function handler(e) {
    if (e.animationName === 'pop') {
      img.style.animation = 'wobble 5s linear infinite';
    }
    if (e.animationName === 'zoomInBlur') {
      img.remove();
    }
  });

  img.addEventListener('click', () => {
    img.style.animation = 'zoomInBlur 0.2s forwards';
  });

  document.body.appendChild(img);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'inject') {
    injectAnimation();
    injectImage();
  }
});
