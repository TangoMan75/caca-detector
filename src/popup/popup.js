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

async function render() {
    const app = document.getElementById('app');
    if (!app) return;

    try {
        const entry = await findCurrentEntry();
        app.innerHTML = entry ? articleTemplate([entry]) : '';
    } catch (error) {
        console.error('Caca Detector: failed to render popup', error);
        app.innerHTML = '';
    }
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    render();
    if (chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener((changes, area) => {
            if (area === 'local' && changes.detections) render();
        });
    }
}
