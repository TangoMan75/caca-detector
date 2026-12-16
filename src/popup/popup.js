import '../lib/storage.js';
import { articleTemplate } from '../lib/templates.js';

const storage = globalThis.CacaStorage;

async function findCurrentEntry() {
    if (!storage || typeof storage.readLog !== 'function') return null;

    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const currentTab = tabs && tabs[0];
    if (!currentTab || !currentTab.url) return null;

    const entries = await storage.readLog();
    return entries.find((entry) => entry.url === currentTab.url) || null;
}

function isMissingReceiverError(error) {
    const message = error && error.message ? error.message : String(error || '');
    return /Could not establish connection|Receiving end does not exist/i.test(message);
}

function canMessageTab(tab) {
    if (!tab || !tab.id) return false;
    return !tab.url || /^(https?|file):/i.test(tab.url);
}

async function getMatchVisibility(matches) {
    if (!Array.isArray(matches) || matches.length === 0) return null;
    if (!chrome.tabs || typeof chrome.tabs.query !== 'function'
        || typeof chrome.tabs.sendMessage !== 'function') return null;

    try {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const currentTab = tabs && tabs[0];
        if (!canMessageTab(currentTab)) return null;
        const response = await chrome.tabs.sendMessage(currentTab.id, {
            action: 'match-visibility',
            matches
        });
        if (response && response.ok && Array.isArray(response.visibility)) {
            return response.visibility;
        }
    } catch (error) {
        if (!isMissingReceiverError(error)) {
            console.error('Caca Detector: failed to check match visibility', error);
        }
    }
    return null;
}

async function render() {
    const app = document.getElementById('app');
    if (!app) return;

    try {
        const entry = await findCurrentEntry();
        if (!entry) {
            app.innerHTML = '';
            return;
        }
        const visibility = await getMatchVisibility(entry.matches);
        app.innerHTML = articleTemplate([entry], { interactive: true, visibility });
    } catch (error) {
        console.error('Caca Detector: failed to render popup', error);
        app.innerHTML = '';
    }
}

async function scrollToMatch(row) {
    if (!row || !chrome.tabs || typeof chrome.tabs.query !== 'function') return false;
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const currentTab = tabs && tabs[0];
    if (!canMessageTab(currentTab)) return false;

    const message = {
        action: 'scroll-to-match',
        index: Number(row.getAttribute('data-match-index')),
        content: row.getAttribute('data-match-content') || ''
    };
    const position = Number(row.getAttribute('data-match-position'));
    if (Number.isFinite(position)) message.position = position;

    try {
        const response = await chrome.tabs.sendMessage(currentTab.id, message);
        return Boolean(response && response.ok);
    } catch (error) {
        if (!isMissingReceiverError(error)) {
            console.error('Caca Detector: failed to scroll to match', error);
        }
        return false;
    }
}

function handleMatchActivation(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    if (target.closest('a')) return;
    const row = target.closest('tr[data-match-index]');
    if (!row) return;
    event.preventDefault();
    scrollToMatch(row).catch((error) => {
        console.error('Caca Detector: failed to scroll to match', error);
    });
}

function getHideAnimationToggle() {
    return document.getElementById('hide-animation')
        || document.getElementById('hideAnimation');
}

function updateHideAnimationToggle(toggle, hidden) {
    if (!toggle) return;
    toggle.checked = Boolean(hidden);
}

async function refreshHideAnimationToggle() {
    const toggle = getHideAnimationToggle();
    if (!toggle || !storage || typeof storage.getSettings !== 'function') return;
    const settings = await storage.getSettings();
    updateHideAnimationToggle(toggle, settings.hideAnimation);
}

async function saveHideAnimation(hidden) {
    if (!storage || typeof storage.saveSettings !== 'function') return;
    await storage.saveSettings({ hideAnimation: Boolean(hidden) });
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    render();
    refreshHideAnimationToggle().catch((error) => {
        console.error('Caca Detector: failed to render animation setting', error);
    });

    const hideAnimationToggle = getHideAnimationToggle();
    if (hideAnimationToggle) {
        hideAnimationToggle.addEventListener('change', () => {
            saveHideAnimation(hideAnimationToggle.checked).catch((error) => {
                console.error('Caca Detector: failed to save animation setting', error);
            });
        });
    }

    const app = document.getElementById('app');
    if (app) {
        app.addEventListener('click', handleMatchActivation);
        app.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') handleMatchActivation(event);
        });
    }

    if (chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener((changes, area) => {
            if (area === 'local' && changes.detections) render();
            if (area === 'local' && changes.settings) {
                refreshHideAnimationToggle().catch((error) => {
                    console.error('Caca Detector: failed to render animation setting', error);
                });
            }
        });
    }
}
