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

    this.autoPlay = true;
    this.autoMix = false;

    this.element = document.createElement('div');
    this.element.className = 'yl-queue-view';
    this.element.innerHTML = `
      <div class="yl-queue-modes">
        <button type="button" class="yl-queue-mode-pill is-active" data-mode="autoplay" aria-pressed="true">
          <svg viewBox="0 0 24 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M7.5 11.5C4.5 11.5 2.5 9.5 2.5 7S4.5 2.5 7.5 2.5c2.2 0 3.7 1.7 4.5 4.5.8 2.8 2.3 4.5 4.5 4.5 3 0 5-2 5-4.5s-2-4.5-5-4.5c-2.2 0-3.7 1.7-4.5 4.5-.8 2.8-2.3 4.5-4.5 4.5Z"/>
          </svg>
          <span>AutoPlay</span>
        </button>
        <button type="button" class="yl-queue-mode-pill" data-mode="automix" aria-pressed="false">
          <svg viewBox="0 0 24 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="8" cy="7" r="4.5"/><circle cx="16" cy="7" r="4.5"/>
          </svg>
          <span>AutoMix</span>
        </button>
      </div>
      <div class="yl-queue-header">
        <div class="yl-queue-header-copy">
          <span class="yl-queue-title">Playing Next</span>
          <span class="yl-queue-subtitle">Similar songs will play</span>
        </div>
        <button type="button" class="yl-queue-clear" title="Clear Queue">Clear</button>
      </div>
      <div class="yl-queue-list" role="list"></div>
    `;

    this.listEl = this.element.querySelector('.yl-queue-list');
    this.clearBtn = this.element.querySelector('.yl-queue-clear');
    this.clearBtn.addEventListener('click', () => {
      if (typeof this.onClearQueue === 'function') this.onClearQueue();
    });
    this.element.querySelectorAll('.yl-queue-mode-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        const mode = pill.dataset.mode;
        if (mode === 'autoplay') this.autoPlay = !this.autoPlay;
        if (mode === 'automix') this.autoMix = !this.autoMix;
        const active = mode === 'autoplay' ? this.autoPlay : this.autoMix;
        pill.classList.toggle('is-active', active);
        pill.setAttribute('aria-pressed', String(active));
      });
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
      artist.textContent = track.album ? `${track.artist || ''} — ${track.album}` : (track.artist || '');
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

