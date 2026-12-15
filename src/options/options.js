import '../lib/storage.js';
import { articleTemplate } from '../lib/templates.js';

const storage = globalThis.CacaStorage;

async function render() {
    if (!storage) return;

    const [entries, settings] = await Promise.all([
        storage.readLog(),
        storage.getSettings()
    ]);

    const app = document.getElementById('app');
    const clearButton = document.getElementById('clear');
    const retentionSelect = document.getElementById('retention');

    if (retentionSelect) {
        retentionSelect.value = String(settings.retentionDays);
        if (!retentionSelect.value) retentionSelect.value = '30';
    }
    if (clearButton) clearButton.disabled = entries.length === 0;
    if (app) app.innerHTML = articleTemplate(entries);
}

async function clearLogs() {
    await storage.clearLog();
    await render();
}

async function changeRetention(event) {
    const retentionDays = Number(event.target.value);
    await storage.saveSettings({ retentionDays });
    await storage.pruneStoredLog();
    await render();
}

async function init() {
    if (!storage) return;

    try {
        await storage.pruneStoredLog();
    } catch (error) {
        console.error('Caca Detector: failed to prune logs', error);
    }

    await render();

    const clearButton = document.getElementById('clear');
    if (clearButton) {
        clearButton.addEventListener('click', () => {
            clearLogs().catch((error) => {
                console.error('Caca Detector: failed to clear logs', error);
            });
        });
    }

    const retentionSelect = document.getElementById('retention');
    if (retentionSelect) {
        retentionSelect.addEventListener('change', (event) => {
            changeRetention(event).catch((error) => {
                console.error('Caca Detector: failed to change retention', error);
            });
        });
    }

    if (chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener((changes, area) => {
            if (area === 'local' && (changes.detections || changes.settings)) {
                render().catch((error) => {
                    console.error('Caca Detector: failed to refresh logs', error);
                });
            }
        });
    }
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    init().catch((error) => {
        console.error('Caca Detector: failed to initialise options page', error);
    });
}
