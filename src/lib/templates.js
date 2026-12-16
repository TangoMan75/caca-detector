function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatTimestamp(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

function articleTemplate(entries, options) {
    const list = Array.isArray(entries)
        ? entries
        : (entries && Array.isArray(entries.entries) ? entries.entries : []);
    if (list.length === 0) return '';
    const tables = list.map((entry) => tableTemplate(entry, options)).filter(Boolean).join('');
    return tables ? `<article>${tables}</article>` : '';
}

function tableTemplate(entry, options) {
    if (!entry || !entry.url || !Array.isArray(entry.matches) || entry.matches.length === 0) return '';
    const title = escapeHtml(entry.url);
    const href = /^(https?|file):/i.test(String(entry.url)) ? title : '#';
    const time = escapeHtml(formatTimestamp(entry.lastSeenAt));
    return `
    <div class="overflow-auto">
        <table>
            <thead>
                <tr>
                <th><small>${time}</small></th>
                <th><a href="${href}" target="_blank" rel="noopener noreferrer nofollow">${title}</a></th>
                </tr>
            </thead>
            <thead>
                <tr>
                    <th>Line</th>  
                    <th>Content</th>
                </tr>
            </thead>
            <tbody>
                ${tableRowTemplate(entry.matches, options)}
            </tbody>
        </table>
    </div>
    `;
}

function tableRowTemplate(items, options) {
    const interactive = Boolean(options && options.interactive);
    const visibility = options && Array.isArray(options.visibility) ? options.visibility : null;
    return items.map((value, position) => {
        let attributes = '';
        if (interactive) {
            const visible = !visibility || visibility[position] !== false;
            attributes = visible
                ? ` class="match-row" role="button" tabindex="0" data-match-index="${escapeHtml(value.index)}" data-match-content="${escapeHtml(value.content)}" data-match-position="${position}"`
                : ' class="match-row match-row-muted" aria-disabled="true"';
        }
        return `
        <tr${attributes}>
            <td>${escapeHtml(value.index)}</td>
            <td>${escapeHtml(value.content)}</td>
        </tr>
        `
    }).join('');
}

export { articleTemplate, tableTemplate, tableRowTemplate, escapeHtml, formatTimestamp }
