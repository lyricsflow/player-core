import { initPlayerButtons, setPlayerIcon } from '../vendor/aeroui/components/player-button/player-button.js';
import { initSkipLabels, playSkip } from '../vendor/aeroui/components/skip-label/skip-label.js';

const SPINNER_MARKUP =
  '<svg viewBox="0 0 1080 1080" xmlns="http://www.w3.org/2000/svg">' +
  '<rect x="487.50" y="176.00" width="105" height="230" rx="52.50" fill="currentColor" transform="rotate(0.0 540 540)" />' +
  '<rect x="487.50" y="176.00" width="105" height="230" rx="52.50" fill="currentColor" transform="rotate(45.0 540 540)" />' +
  '<rect x="487.50" y="176.00" width="105" height="230" rx="52.50" fill="currentColor" transform="rotate(90.0 540 540)" />' +
  '<rect x="487.50" y="176.00" width="105" height="230" rx="52.50" fill="currentColor" transform="rotate(135.0 540 540)" />' +
  '<rect x="487.50" y="176.00" width="105" height="230" rx="52.50" fill="currentColor" transform="rotate(180.0 540 540)" />' +
  '<rect x="487.50" y="176.00" width="105" height="230" rx="52.50" fill="currentColor" transform="rotate(225.0 540 540)" />' +
  '<rect x="487.50" y="176.00" width="105" height="230" rx="52.50" fill="currentColor" transform="rotate(270.0 540 540)" />' +
  '<rect x="487.50" y="176.00" width="105" height="230" rx="52.50" fill="currentColor" transform="rotate(315.0 540 540)" />' +
  '</svg>';

export function createPlaybackControls(element, { control, onError }) {
  initSkipLabels(element);
  initPlayerButtons(element);
  const buttons = Array.from(element.querySelectorAll('[data-playback]'));
  const toggle = element.querySelector('[data-playback="toggle"]');
  let spinner = toggle?.querySelector('.playback-loading-spinner') || null;
  if (toggle && !spinner) {
    spinner = document.createElement('span');
    spinner.className = 'aero-spinner playback-loading-spinner';
    spinner.setAttribute('aria-hidden', 'true');
    spinner.innerHTML = SPINNER_MARKUP;
    toggle.appendChild(spinner);
  }
  let state = { playing: false, available: false, loading: false };
  let pending = false;
  let icon = '';
  let pendingPlaying = null;

  function render() {
    const disabled = !state.available || typeof control !== 'function' || pending;
    for (const button of buttons) {
      const buttonDisabled = disabled || (button === toggle && state.loading);
      if (button.disabled !== buttonDisabled) button.disabled = buttonDisabled;
    }
    const busy = String(pending);
    if (element.getAttribute('aria-busy') !== busy) element.setAttribute('aria-busy', busy);
    if (toggle) {
      toggle.classList.toggle('is-loading', state.loading);
      if (state.loading) {
        toggle.setAttribute('aria-busy', 'true');
        toggle.setAttribute('aria-label', 'Loading audio');
        toggle.title = 'Loading audio';
        return;
      }
      toggle.removeAttribute('aria-busy');
    }
    const showingPlaying = pendingPlaying ?? state.playing;
    const nextIcon = showingPlaying ? 'pause' : 'play';
    // Media time updates every frame; replace the glyph only on state changes.
    if (nextIcon !== icon) {
      icon = nextIcon;
      setPlayerIcon(toggle, icon);
    }
    if (toggle) {
      const label = showingPlaying ? 'Pause' : 'Play';
      if (toggle.title !== label) toggle.title = label;
      if (toggle.getAttribute('aria-label') !== label) toggle.setAttribute('aria-label', label);
    }
  }

  for (const button of buttons) {
    button.addEventListener('pressend', async () => {
      if (button.disabled || pending || !state.available || typeof control !== 'function') return;
      const action = button.dataset.playback === 'toggle'
        ? (pendingPlaying ?? state.playing) ? 'pause' : 'play'
        : button.dataset.playback;
      pending = true;
      // Preview the requested icon immediately on release. The native stream
      // still owns playback state and time, and a failed command restores it.
      if (button.dataset.playback === 'toggle') pendingPlaying = action === 'play';
      render();
      const skip = button.querySelector('.aero-skip');
      if (skip) playSkip(skip);
      try {
        const result = await control(action);
        if (result?.ok !== true) throw new Error('Playback command failed');
        // The native stream confirms the preview without restarting its spring.
      } catch {
        pendingPlaying = null;
        const message = action === 'previous' || action === 'next'
          ? `Could not skip to the ${action} track.`
          : `Could not ${action} playback.`;
        onError?.(message);
      } finally {
        pending = false;
        render();
      }
    });
  }

  render();
  return {
    update(next) {
      const playing = next.playing === true;
      const available = next.available === true;
      const loading = next.loading === true;
      if (!available || loading || playing === pendingPlaying) pendingPlaying = null;
      if (state.playing === playing && state.available === available && state.loading === loading) return;
      state = { playing, available, loading };
      render();
    }
  };
}
