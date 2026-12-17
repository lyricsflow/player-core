/**
 * QueueView — Liquid Glass queue panel for yourLyrics & LyricsFlow.
 */
export class QueueView {
  constructor(options = {}) {
    this.container = options.container || null;
    this.onSelectTrack = options.onSelectTrack || null;
    this.onRemoveTrack = options.onRemoveTrack || null;
    this.onClearQueue = options.onClearQueue || null;
    this.items = [];
    this.currentIndex = -1;

    this.element = document.createElement('div');
    this.element.className = 'yl-queue-view solarium-glass-panel';
    this.element.innerHTML = `
      <div class="yl-queue-header">
        <span class="yl-queue-title">Up Next</span>
        <button type="button" class="yl-queue-clear" title="Clear Queue">Clear</button>
      </div>
      <div class="yl-queue-list" role="list"></div>
    `;

    this.listEl = this.element.querySelector('.yl-queue-list');
    this.clearBtn = this.element.querySelector('.yl-queue-clear');
    this.clearBtn.addEventListener('click', () => {
      if (typeof this.onClearQueue === 'function') this.onClearQueue();
    });

    if (this.container) {
      this.container.appendChild(this.element);
    }
  }

  setQueue(items = [], currentIndex = -1) {
    this.items = Array.isArray(items) ? items : [];
    this.currentIndex = currentIndex;
    this.render();
  }

  render() {
    this.listEl.innerHTML = '';
    if (!this.items.length) {
      const empty = document.createElement('div');
      empty.className = 'yl-queue-empty';
      empty.textContent = 'Queue is empty';
      this.listEl.appendChild(empty);
      return;
    }

    this.items.forEach((track, idx) => {
      const row = document.createElement('div');
      row.className = 'yl-queue-item' + (idx === this.currentIndex ? ' is-current' : '');
      row.setAttribute('role', 'listitem');

      const art = document.createElement('img');
      art.className = 'yl-queue-art';
      art.src = track.artwork || '';
      art.alt = '';

      const meta = document.createElement('div');
      meta.className = 'yl-queue-meta';
      const title = document.createElement('div');
      title.className = 'yl-queue-track-title';
      title.textContent = track.title || 'Unknown Track';
      const artist = document.createElement('div');
      artist.className = 'yl-queue-track-artist';
      artist.textContent = track.artist || '';
      meta.append(title, artist);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'yl-queue-remove';
      removeBtn.textContent = '×';
      removeBtn.title = 'Remove from queue';
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof this.onRemoveTrack === 'function') this.onRemoveTrack(idx, track);
      });

      row.addEventListener('click', () => {
        if (typeof this.onSelectTrack === 'function') this.onSelectTrack(idx, track);
      });

      row.append(art, meta, removeBtn);
      this.listEl.appendChild(row);
    });
  }
}

if (typeof document !== 'undefined') {
  const autoContainer = document.getElementById('lyricsflow-queue-container');
  if (autoContainer && !window.lyricsFlowQueue) {
    window.lyricsFlowQueue = new QueueView({ container: autoContainer });
  }
}

