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

function isAnimationHidden(callback) {
  if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local
    || typeof chrome.storage.local.get !== 'function') {
    callback(false);
    return;
  }

  try {
    const result = chrome.storage.local.get('settings');
    if (result && typeof result.then === 'function') {
      result
        .then((stored) => callback(Boolean(stored && stored.settings && stored.settings.hideAnimation)))
        .catch(() => callback(false));
      return;
    }
  } catch (error) {
    // Storage is unavailable in some extension contexts; keep default behavior.
  }
  callback(false);
}

function normalizeText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function decodeHtmlEntities(value) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return value;
  }
  const textarea = document.createElement('textarea');
  textarea.innerHTML = value;
  return textarea.value;
}

function snippetToText(content) {
  let raw = String(content || '');
  const truncatedStart = raw.startsWith('…');
  raw = raw.replace(/…/g, '');

  // Drop the tail of a tag or attribute cut off at the start of the snippet.
  if (truncatedStart) {
    const firstLt = raw.indexOf('<');
    const firstGt = raw.indexOf('>');
    if (firstGt !== -1 && (firstLt === -1 || firstGt < firstLt)) {
      const prefix = raw.slice(0, firstGt);
      if (!/\s/.test(prefix) || /["'=<]/.test(prefix)) {
        raw = raw.slice(firstGt + 1);
      }
    }
  }

  raw = raw.replace(/<[^>]*>/g, '');

  // Drop the beginning of a tag cut off at the end of the snippet.
  const lastLt = raw.lastIndexOf('<');
  if (lastLt !== -1 && raw.indexOf('>', lastLt) === -1
    && /^<\/?[A-Za-z!]/.test(raw.slice(lastLt))) {
    raw = raw.slice(0, lastLt);
  }

  return normalizeText(decodeHtmlEntities(raw));
}

function isVisibleCandidate(candidate) {
  const element = candidate && candidate.element;
  if (!element || typeof element.getClientRects !== 'function') return false;
  const rects = element.getClientRects();
  if (!rects || rects.length === 0) return false;
  for (let index = 0; index < rects.length; index += 1) {
    const rect = rects[index];
    if (rect.width > 0 || rect.height > 0) return true;
  }
  return false;
}

function collectTextCandidates() {
  if (typeof document === 'undefined' || typeof document.createTreeWalker !== 'function') {
    return [];
  }
  const root = document.body || document.documentElement;
  if (!root) return [];

  const walker = document.createTreeWalker(root, 4);
  const candidates = [];
  let node = walker.nextNode();
  while (node) {
    const text = node.nodeValue || '';
    const pattern = new RegExp(WORD_PATTERN.source, 'gi');
    let match = pattern.exec(text);
    while (match) {
      const element = node.parentElement
        || (node.parentNode && node.parentNode.nodeType === 1 ? node.parentNode : null);
      if (element) {
        candidates.push({
          node,
          element,
          text,
          start: match.index,
          end: match.index + match[0].length
        });
      }
      match = pattern.exec(text);
    }
    node = walker.nextNode();
  }
  return candidates;
}

function offsetWithin(ancestor, node, offset) {
  if (typeof document !== 'undefined' && typeof document.createRange === 'function') {
    try {
      const range = document.createRange();
      range.setStart(ancestor, 0);
      range.setEnd(node, offset);
      return range.toString().length;
    } catch (error) {
      // Fall back to a manual walk when Range cannot span these nodes.
    }
  }
  if (typeof document === 'undefined' || typeof document.createTreeWalker !== 'function') {
    return -1;
  }
  const walker = document.createTreeWalker(ancestor, 4);
  let total = 0;
  let current = walker.nextNode();
  while (current) {
    if (current === node) return total + offset;
    total += (current.nodeValue || '').length;
    current = walker.nextNode();
  }
  return -1;
}

function candidateSides(candidate) {
  const wordLength = candidate.end - candidate.start;
  const sides = [{
    before: normalizeText(candidate.text.slice(0, candidate.start)),
    after: normalizeText(candidate.text.slice(candidate.end))
  }];
  let ancestor = candidate.element;
  for (let depth = 0; ancestor && depth < 4; depth += 1) {
    const text = ancestor.textContent || '';
    const offset = offsetWithin(ancestor, candidate.node, candidate.start);
    if (offset >= 0) {
      sides.push({
        before: normalizeText(text.slice(0, offset)),
        after: normalizeText(text.slice(offset + wordLength))
      });
    }
    ancestor = ancestor.parentElement;
  }
  return sides;
}

function scoreSide(before, after, beforeSnippet, afterSnippet) {
  let score = 0;
  const beforeLower = before.toLowerCase();
  const afterLower = after.toLowerCase();
  const beforeTarget = beforeSnippet.toLowerCase();
  const afterTarget = afterSnippet.toLowerCase();

  if (beforeTarget) {
    if (beforeLower.endsWith(beforeTarget)) {
      score += 500 + beforeTarget.length;
    } else if (beforeLower.replace(/\s+/g, '').endsWith(beforeTarget.replace(/\s+/g, ''))) {
      score += 250 + beforeTarget.length;
    }
  }
  if (afterTarget) {
    if (afterLower.startsWith(afterTarget)) {
      score += 500 + afterTarget.length;
    } else if (afterLower.replace(/\s+/g, '').startsWith(afterTarget.replace(/\s+/g, ''))) {
      score += 250 + afterTarget.length;
    }
  }
  return score;
}

function markupBonus(element, rawSnippet, cache) {
  if (!element || !rawSnippet) return 0;
  const rawLower = rawSnippet.toLowerCase();
  let bonus = 0;

  const tagName = String(element.tagName || '').toLowerCase();
  if (tagName && rawLower.includes(`<${tagName}`)) bonus += 40;

  if (element.id && rawLower.includes(element.id.toLowerCase())) bonus += 80;
  if (element.classList && element.classList.length > 0) {
    element.classList.forEach((name) => {
      if (name && rawLower.includes(name.toLowerCase())) bonus += 80;
    });
  }

  let outer = cache.get(element);
  if (outer === undefined) {
    outer = element.outerHTML || '';
    cache.set(element, outer);
  }
  if (outer && outer.length <= rawSnippet.length
    && rawLower.includes(outer.toLowerCase())) {
    bonus += 1000;
  }

  return bonus;
}

function findMatchCandidate(match, candidatesOverride, outerCacheOverride) {
  const candidates = candidatesOverride || collectTextCandidates();
  if (candidates.length === 0) return null;

  const rawSnippet = String((match && match.content) || '').replace(/…/g, '');
  const snippet = snippetToText(match && match.content);
  if (!WORD_PATTERN.test(snippet)) return null;
  const wordMatch = WORD_PATTERN.exec(snippet);
  const wordStart = wordMatch ? wordMatch.index : snippet.toLowerCase().indexOf('caca');
  const wordEnd = wordStart >= 0 ? wordStart + 4 : 0;
  const beforeSnippet = wordStart >= 0 ? normalizeText(snippet.slice(0, wordStart)) : '';
  const afterSnippet = wordStart >= 0 ? normalizeText(snippet.slice(wordEnd)) : '';
  const preferredPosition = match && Number.isFinite(Number(match.position))
    ? Number(match.position)
    : -1;
  const outerCache = outerCacheOverride || new Map();
  let best = null;
  let bestScore = -Infinity;
  let bestContentScore = -Infinity;

  candidates.forEach((candidate, candidateIndex) => {
    let contentScore = 0;
    candidateSides(candidate).forEach((side) => {
      contentScore = Math.max(
        contentScore,
        scoreSide(side.before, side.after, beforeSnippet, afterSnippet)
      );
    });
    contentScore += markupBonus(candidate.element, rawSnippet, outerCache);
    let score = contentScore;
    const tagName = candidate.element.tagName;
    if (tagName === 'SCRIPT' || tagName === 'STYLE' || tagName === 'NOSCRIPT' || tagName === 'TEMPLATE') {
      score -= 5;
    }
    if (isVisibleCandidate(candidate)) score += 2;
    if (score > bestScore || (score === bestScore && candidateIndex === preferredPosition)) {
      best = candidate;
      bestScore = score;
      bestContentScore = contentScore;
    }
  });

  // Do not jump to an arbitrary duplicate when the snippet cannot be matched
  // confidently (for example a match in <title> or a meta attribute).
  if (bestContentScore < 100) {
    const hasContext = Boolean(beforeSnippet || afterSnippet);
    if (hasContext) return null;
    if (preferredPosition >= 0 && preferredPosition < candidates.length) {
      return candidates[preferredPosition];
    }
    return best;
  }

  return best;
}

function highlightRect(rect) {
  if (typeof document === 'undefined' || !document.body || typeof document.createElement !== 'function') {
    return;
  }
  const existing = document.getElementById('caca-detector-highlight');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'caca-detector-highlight';
  overlay.setAttribute('aria-hidden', 'true');
  const scrollX = typeof window !== 'undefined' && Number.isFinite(window.scrollX)
    ? window.scrollX
    : 0;
  const scrollY = typeof window !== 'undefined' && Number.isFinite(window.scrollY)
    ? window.scrollY
    : 0;
  const style = overlay.style;
  style.position = 'absolute';
  style.left = `${Math.max(0, rect.left + scrollX - 4)}px`;
  style.top = `${Math.max(0, rect.top + scrollY - 3)}px`;
  style.width = `${rect.width + 8}px`;
  style.height = `${rect.height + 6}px`;
  style.background = 'rgba(255, 215, 0, 0.35)';
  style.border = '2px solid #ffb700';
  style.borderRadius = '3px';
  style.boxSizing = 'border-box';
  style.pointerEvents = 'none';
  style.zIndex = '2147483647';
  style.transition = 'opacity 0.4s ease';
  document.body.appendChild(overlay);

  if (typeof setTimeout === 'function') {
    setTimeout(() => {
      overlay.style.opacity = '0';
      setTimeout(() => overlay.remove(), 450);
    }, 2200);
  }
}

function injectHighlightStyle() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
  if (document.getElementById('caca-detector-highlight-style')) return;
  const style = document.createElement('style');
  style.id = 'caca-detector-highlight-style';
  style.textContent = '::highlight(caca-detector-match) { background-color: rgba(255, 215, 0, 0.45); color: inherit; }';
  (document.head || document.documentElement).appendChild(style);
}

function highlightWithCss(range) {
  if (typeof CSS === 'undefined' || !CSS.highlights || typeof Highlight !== 'function') {
    return false;
  }
  try {
    injectHighlightStyle();
    const highlight = new Highlight(range);
    CSS.highlights.set('caca-detector-match', highlight);
    if (typeof setTimeout === 'function') {
      setTimeout(() => {
        if (CSS.highlights.get('caca-detector-match') === highlight) {
          CSS.highlights.delete('caca-detector-match');
        }
      }, 2500);
    }
    return true;
  } catch (error) {
    return false;
  }
}

function highlightMatch(candidate) {
  if (typeof document === 'undefined' || typeof document.createRange !== 'function') return null;
  try {
    const range = document.createRange();
    range.setStart(candidate.node, candidate.start);
    range.setEnd(candidate.node, candidate.end);
    if (highlightWithCss(range)) return range.getBoundingClientRect();
    const rect = range.getBoundingClientRect();
    if (rect && (rect.width > 0 || rect.height > 0)) {
      highlightRect(rect);
      return rect;
    }
  } catch (error) {
    // Highlighting is best-effort; scrolling still works without it.
  }
  return null;
}

function scrollToMatch(match) {
  const candidate = findMatchCandidate(match);
  if (!candidate) return false;

  const element = candidate.element;
  if (typeof element.scrollIntoView === 'function') {
    element.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
  } else if (typeof window !== 'undefined' && typeof window.scrollTo === 'function'
    && typeof document !== 'undefined' && document.createRange) {
    try {
      const range = document.createRange();
      range.setStart(candidate.node, candidate.start);
      range.setEnd(candidate.node, candidate.end);
      const rect = range.getBoundingClientRect();
      const scrollY = Number.isFinite(window.scrollY) ? window.scrollY : 0;
      const viewportHeight = window.innerHeight || 0;
      window.scrollTo({
        top: Math.max(0, rect.top + scrollY - viewportHeight / 2),
        behavior: 'smooth'
      });
    } catch (error) {
      // Ignore fallback scrolling errors and still report success.
    }
  }

  highlightMatch(candidate);
  return true;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'inject') {
    isAnimationHidden((hidden) => {
      if (hidden) return;
      injectAnimation();
      injectImage();
    });
  }

  if (message.action === 'scroll-to-match') {
    let ok = false;
    try {
      ok = scrollToMatch(message);
    } catch (error) {
      console.error('Caca Detector: failed to scroll to match', error);
    }
    if (typeof sendResponse === 'function') sendResponse({ ok });
  }

  if (message.action === 'match-visibility') {
    const matches = Array.isArray(message.matches) ? message.matches : [];
    let visibility = [];
    try {
      const candidates = collectTextCandidates();
      const outerCache = new Map();
      visibility = matches.map((match, position) => Boolean(findMatchCandidate(
        Object.assign({}, match, { position }),
        candidates,
        outerCache
      )));
    } catch (error) {
      console.error('Caca Detector: failed to check match visibility', error);
    }
    if (typeof sendResponse === 'function') sendResponse({ ok: true, visibility });
  }
});
