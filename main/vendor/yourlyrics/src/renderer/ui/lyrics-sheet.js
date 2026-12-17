const ICONS = {
  lyrics: '<path d="M7 5h10a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-5l-5 4v-4H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z"/><path d="M8 10h8M8 14h5"/>',
  folder: '<path d="M3 8V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v1M3 8h16a2 2 0 0 1 2 2l-2 8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  paste: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>',
  community: '<path d="M4 4h16v12H9l-5 4Z"/><path d="M8 8h8M8 12h5"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
};

function node(tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  return el;
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = ICONS[name];
  return svg;
}

export function createLyricsSheetContent({
  sheet, source = '', local = false, syncer = '', syncerUrl = '', uploader = '', uploaderUrl = '',
  discord = null, onOpenFile = () => {}, onPasteTtml = null, onOpenExternal = () => {},
} = {}) {
  const root = node('div', 'lyrics-sheet');
  root.append(node('h2', 'lyrics-sheet__title', 'Lyrics'));

  const sourceGroup = node('div', 'sheet-group lyrics-sheet__source');
  const sourceRow = node('div', 'lyrics-sheet__source-row');
  const sourceIcon = node('span', 'lyrics-sheet__source-icon');
  sourceIcon.append(icon('lyrics'));
  const sourceCopy = node('div', 'lyrics-sheet__source-copy');
  sourceCopy.append(
    node('span', 'lyrics-sheet__eyebrow', local ? 'Lyrics file' : 'Lyrics from'),
    node('span', 'lyrics-sheet__provider', source || 'No lyrics available'),
  );
  sourceRow.append(sourceIcon, sourceCopy);
  sourceGroup.append(sourceRow);
  root.append(sourceGroup);

  const open = action => () => {
    sheet.dismiss();
    action();
  };
  if (!local && (syncer || uploader)) {
    const credits = node('div', 'sheet-group lyrics-sheet__credits');
    for (const [role, name, url] of [['Synced by', syncer, syncerUrl], ['Uploaded by', uploader, uploaderUrl]]) {
      if (!name) continue;
      const row = node(url ? 'button' : 'div', 'sheet-row lyrics-sheet__credit');
      const copy = node('span', 'lyrics-sheet__credit-copy');
      copy.append(node('span', 'lyrics-sheet__role', role), node('span', 'lyrics-sheet__name', name));
      row.append(copy);
      if (url) {
        row.type = 'button';
        row.setAttribute('aria-label', `${role} ${name}. Open profile`);
        row.append(icon('chevron'));
        row.addEventListener('click', open(() => onOpenExternal(url)));
      }
      credits.append(row);
    }
    root.append(node('h3', 'lyrics-sheet__section-title', 'Credits'), credits);
  }

  const actions = node('div', 'sheet-group lyrics-sheet__actions');
  function actionRow(symbol, title, subtitle, action) {
    const row = node('button', 'sheet-row lyrics-sheet__action');
    row.type = 'button';
    const leading = node('span', 'lyrics-sheet__action-icon');
    leading.append(icon(symbol));
    const copy = node('span', 'lyrics-sheet__action-copy');
    copy.append(node('span', 'lyrics-sheet__action-title', title));
    if (subtitle) copy.append(node('span', 'lyrics-sheet__action-subtitle', subtitle));
    row.append(leading, copy, icon('chevron'));
    row.addEventListener('click', open(action));
    return row;
  }
  actions.append(actionRow('folder', 'Open lyrics file…', '', onOpenFile));
  if (typeof onPasteTtml === 'function') {
    actions.append(actionRow('paste', 'Paste or upload TTML…', 'Custom TTML / LRC', onPasteTtml));
  }
  if (!local && discord) {
    actions.append(actionRow('community', `${discord.name} community`, 'Join on Discord', () => onOpenExternal(discord.url)));
  }
  root.append(actions);
  return root;
}
