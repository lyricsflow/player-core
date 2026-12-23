/**
 * LyricsFlow — Auth & Multi-Account Profiles UI
 * Clean shadcn/ui + OriginUI-inspired HTML/CSS/JS component module.
 * Supports:
 *  - Password Sign In / Create Account
 *  - 6-Digit One-Time Code (OTP) Login
 *  - Full 6-Digit Forgot / Reset Password flow
 *  - Magic Link & OAuth (Google / Discord) + Guest Mode
 *  - Multi-Account Profiles Switcher (max 4 accounts)
 */

export const MAX_ACCOUNTS = 4;
const ACCOUNTS_STORAGE_KEY = 'lyricsflow_saved_accounts_v1';

const ICONS = {
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
  alertCircle: '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
  checkCircle: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  loader: '<path d="M21 12a9 9 0 1 1-6.219-8.56"/>',
  arrowLeft: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  keyRound: '<path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/>',
  google: '<path d="M21.8 10.2h-9.6v3.8h5.5c-.5 2.4-2.5 4-5.5 4a6 6 0 1 1 0-12c1.6 0 3 .6 4.1 1.6l2.8-2.8A10 10 0 1 0 12.2 22c5.5 0 9.8-3.9 9.8-9.8 0-.7-.1-1.4-.2-2z"/>',
  discord: '<path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3a13.7 13.7 0 0 0-.6 1.3 18.3 18.3 0 0 0-5.6 0A13.7 13.7 0 0 0 8.6 3a19.8 19.8 0 0 0-4.9 1.4C.6 9 .1 13.5.4 17.9a19.9 19.9 0 0 0 6 3 14.5 14.5 0 0 0 1.3-2.1 12.9 12.9 0 0 1-2-.9l.5-.4a14.1 14.1 0 0 0 12 0l.5.4a12.9 12.9 0 0 1-2 .9 14.5 14.5 0 0 0 1.3 2.1 19.9 19.9 0 0 0 6-3c.4-5.1-.7-9.5-3.7-13.5zM8.5 15.2c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2zm7 0c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2z"/>',
};

function icon(name, size = 16, cls = '') {
  const d = ICONS[name] || '';
  const classAttr = cls ? ` class="${cls}"` : '';
  return `<svg${classAttr} xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function maskEmail(email) {
  if (!email || !email.includes('@')) return email || '';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0] || '*'}***@${domain}`;
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

function initialsFrom(name, email) {
  const src = (name || email || 'U').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

// ── Multi-Account / Profiles Store (Max 4 Accounts) ─────────────────────────

export function getSavedAccounts() {
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((a) => a && (a.id || a.email) && a.token)
      .slice(0, MAX_ACCOUNTS);
  } catch {
    return [];
  }
}

function writeSavedAccounts(list) {
  try {
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(list.slice(0, MAX_ACCOUNTS)));
  } catch {}
}

export function upsertSavedAccount(account) {
  if (!account || (!account.id && !account.email) || !account.token) {
    return { ok: false, error: 'Invalid account payload' };
  }
  const emailLower = String(account.email || '').trim().toLowerCase();
  const idStr = String(account.id || '').trim();
  const list = getSavedAccounts();
  const idx = list.findIndex(
    (a) =>
      (idStr && a.id && a.id === idStr) ||
      (emailLower && a.email && a.email.toLowerCase() === emailLower)
  );

  const record = {
    id: idStr || (idx >= 0 ? list[idx].id : emailLower.split('@')[0]),
    email: emailLower || (idx >= 0 ? list[idx].email : ''),
    name: String(account.name || (idx >= 0 ? list[idx].name : '') || emailLower.split('@')[0] || 'Listener').trim(),
    pfp: String(account.pfp ?? (idx >= 0 ? list[idx].pfp : '')),
    token: account.token.startsWith('Bearer ') ? account.token : `Bearer ${account.token}`,
    provider: account.provider || (idx >= 0 ? list[idx].provider : 'email'),
    lastUsedAt: Date.now(),
  };

  if (idx >= 0) {
    list[idx] = record;
  } else {
    if (list.length >= MAX_ACCOUNTS) {
      return {
        ok: false,
        code: 'MAX_ACCOUNTS',
        error: `Maximum of ${MAX_ACCOUNTS} accounts reached. Remove an existing profile before adding another.`,
      };
    }
    list.unshift(record);
  }

  writeSavedAccounts(list);
  return { ok: true, account: record, accounts: list };
}

export function removeSavedAccount(idOrEmail) {
  const key = String(idOrEmail || '').trim().toLowerCase();
  const next = getSavedAccounts().filter(
    (a) => String(a.id || '').toLowerCase() !== key && String(a.email || '').toLowerCase() !== key
  );
  writeSavedAccounts(next);
  return next;
}

export function canAddAnotherAccount() {
  return getSavedAccounts().length < MAX_ACCOUNTS;
}

// ── Shared OriginUI / shadcn/ui Styles ──────────────────────────────────────

const AUTH_STYLES = `
#lyricsflow-auth-wall {
  --oui-bg: #09090b;
  --oui-card: #0c0c0e;
  --oui-popover: #111114;
  --oui-muted: #18181b;
  --oui-muted-hover: #222227;
  --oui-border: #27272a;
  --oui-input: #27272a;
  --oui-fg: #fafafa;
  --oui-muted-fg: #a1a1aa;
  --oui-subtle-fg: #71717a;
  --oui-primary: #fafafa;
  --oui-primary-fg: #09090b;
  --oui-primary-hover: #e4e4e7;
  --oui-ring: #d4d4d8;
  --oui-destructive: #ef4444;
  --oui-destructive-bg: rgba(239, 68, 68, 0.1);
  --oui-destructive-border: rgba(239, 68, 68, 0.3);
  --oui-success: #22c55e;
  --oui-success-bg: rgba(34, 197, 94, 0.1);
  --oui-success-border: rgba(34, 197, 94, 0.3);
  --oui-radius: 10px;
  --oui-shadow: 0 0 0 1px rgba(255,255,255,0.03), 0 16px 48px rgba(0,0,0,0.55);
  position: fixed !important;
  inset: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  z-index: 2147483647 !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  padding: 20px 16px !important;
  overflow-y: auto !important;
  background: radial-gradient(circle at 50% 0%, rgba(255,255,255,0.04), transparent 55%), var(--oui-bg) !important;
  color: var(--oui-fg) !important;
  font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
  -webkit-font-smoothing: antialiased;
  box-sizing: border-box !important;
}
:root[data-theme="light-mode"] #lyricsflow-auth-wall,
:root[data-theme="light"] #lyricsflow-auth-wall {
  --oui-bg: #fafafa;
  --oui-card: #ffffff;
  --oui-popover: #ffffff;
  --oui-muted: #f4f4f5;
  --oui-muted-hover: #e4e4e7;
  --oui-border: #e4e4e7;
  --oui-input: #e4e4e7;
  --oui-fg: #09090b;
  --oui-muted-fg: #52525b;
  --oui-subtle-fg: #71717a;
  --oui-primary: #18181b;
  --oui-primary-fg: #fafafa;
  --oui-primary-hover: #27272a;
  --oui-ring: #18181b;
  --oui-destructive: #dc2626;
  --oui-destructive-bg: #fef2f2;
  --oui-destructive-border: #fecaca;
  --oui-success: #16a34a;
  --oui-success-bg: #f0fdf4;
  --oui-success-border: #bbf7d0;
  --oui-shadow: 0 1px 2px rgba(0,0,0,0.05), 0 12px 32px rgba(0,0,0,0.08);
}
#lyricsflow-auth-wall *, #lyricsflow-auth-wall *::before, #lyricsflow-auth-wall *::after {
  box-sizing: border-box;
}
.oui-card {
  position: relative;
  width: 100%;
  max-width: 416px;
  padding: 28px;
  border-radius: 14px;
  background: var(--oui-card);
  border: 1px solid var(--oui-border);
  box-shadow: var(--oui-shadow);
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.oui-close-btn {
  position: absolute;
  top: 14px;
  right: 14px;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--oui-muted-fg);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}
.oui-close-btn:hover { background: var(--oui-muted); color: var(--oui-fg); }
.oui-header {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.oui-brand-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}
.oui-brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}
.oui-brand img {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid var(--oui-border);
  object-fit: cover;
}
.oui-brand-name {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--oui-fg);
}
.oui-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--oui-border);
  background: var(--oui-muted);
  color: var(--oui-muted-fg);
  font-size: 11px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.oui-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 1.25;
  color: var(--oui-fg);
}
.oui-desc {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.5;
  color: var(--oui-muted-fg);
}
.oui-desc strong { color: var(--oui-fg); font-weight: 500; }

/* Alert */
.oui-alert {
  display: none;
  align-items: flex-start;
  gap: 9px;
  padding: 10px 12px;
  border-radius: 9px;
  font-size: 13px;
  line-height: 1.45;
  border: 1px solid var(--oui-destructive-border);
  background: var(--oui-destructive-bg);
  color: var(--oui-destructive);
}
.oui-alert.is-visible { display: flex; }
.oui-alert.is-success {
  border-color: var(--oui-success-border);
  background: var(--oui-success-bg);
  color: var(--oui-success);
}
.oui-alert svg { flex-shrink: 0; margin-top: 1px; }

/* Profiles Switcher */
.oui-profiles {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: 10px;
  background: var(--oui-muted);
  border: 1px solid var(--oui-border);
}
.oui-profiles-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 500;
  color: var(--oui-muted-fg);
}
.oui-profiles-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.oui-profile-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 9px;
  border-radius: 8px;
  background: var(--oui-card);
  border: 1px solid var(--oui-border);
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease;
}
.oui-profile-row:hover { border-color: var(--oui-subtle-fg); }
.oui-avatar {
  width: 30px;
  height: 30px;
  border-radius: 999px;
  background: var(--oui-muted);
  border: 1px solid var(--oui-border);
  color: var(--oui-fg);
  font-size: 11px;
  font-weight: 600;
  display: grid;
  place-items: center;
  overflow: hidden;
  flex-shrink: 0;
}
.oui-avatar img { width: 100%; height: 100%; object-fit: cover; }
.oui-profile-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.oui-profile-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--oui-fg);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.oui-profile-email {
  font-size: 11.5px;
  color: var(--oui-muted-fg);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.oui-profile-del {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: var(--oui-subtle-fg);
  display: grid;
  place-items: center;
  cursor: pointer;
}
.oui-profile-del:hover { background: var(--oui-destructive-bg); color: var(--oui-destructive); }

/* Tabs (OriginUI segmented) */
.oui-tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  padding: 3px;
  border-radius: 9px;
  background: var(--oui-muted);
  border: 1px solid var(--oui-border);
}
.oui-tab {
  height: 32px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--oui-muted-fg);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, box-shadow 140ms ease;
}
.oui-tab:hover:not(.is-active) { color: var(--oui-fg); }
.oui-tab.is-active {
  background: var(--oui-card);
  color: var(--oui-fg);
  box-shadow: 0 1px 2px rgba(0,0,0,0.28);
}

/* Form & Inputs */
.oui-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.oui-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.oui-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.oui-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--oui-fg);
}
.oui-input-wrap { position: relative; display: flex; align-items: center; }
.oui-input {
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--oui-input);
  background: transparent;
  color: var(--oui-fg);
  font-family: inherit;
  font-size: 13.5px;
  outline: none;
  transition: border-color 140ms ease, box-shadow 140ms ease;
}
.oui-input--pw { padding-right: 38px; }
.oui-input::placeholder { color: var(--oui-subtle-fg); }
.oui-input:focus {
  border-color: var(--oui-ring);
  box-shadow: 0 0 0 2px rgba(212, 212, 216, 0.16);
}
.oui-input.is-invalid { border-color: var(--oui-destructive); }
.oui-eye {
  position: absolute;
  right: 5px;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: var(--oui-muted-fg);
  display: grid;
  place-items: center;
  cursor: pointer;
}
.oui-eye:hover { color: var(--oui-fg); background: var(--oui-muted); }
.oui-field-err {
  display: none;
  font-size: 12px;
  color: var(--oui-destructive);
}
.oui-field-err.is-visible { display: block; }

/* 6-Digit OriginUI InputOTP */
.oui-otp-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin: 4px 0;
}
.oui-otp-group {
  display: inline-flex;
  border-radius: 9px;
  overflow: hidden;
  border: 1px solid var(--oui-input);
  background: var(--oui-card);
}
.oui-otp-slot {
  width: 44px;
  height: 48px;
  border: 0;
  border-right: 1px solid var(--oui-border);
  background: transparent;
  color: var(--oui-fg);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 19px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: center;
  outline: none;
  transition: background-color 120ms ease, box-shadow 120ms ease;
}
.oui-otp-slot:last-child { border-right: 0; }
.oui-otp-slot:focus {
  background: var(--oui-muted);
  box-shadow: inset 0 0 0 2px var(--oui-ring);
  position: relative;
  z-index: 1;
}
.oui-otp-sep {
  width: 8px;
  height: 2px;
  border-radius: 2px;
  background: var(--oui-border);
}
.oui-otp-row.is-error .oui-otp-group { border-color: var(--oui-destructive); }
@keyframes oui-shake {
  0%, 100% { transform: translateX(0); }
  25%, 75% { transform: translateX(-5px); }
  50% { transform: translateX(5px); }
}
.oui-shake { animation: oui-shake 0.3s ease both; }

/* Buttons */
.oui-btn {
  position: relative;
  width: 100%;
  height: 38px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid transparent;
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease;
}
.oui-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.oui-btn-primary {
  background: var(--oui-primary);
  color: var(--oui-primary-fg);
}
.oui-btn-primary:hover:not(:disabled) { background: var(--oui-primary-hover); }
.oui-btn-outline {
  background: transparent;
  border-color: var(--oui-border);
  color: var(--oui-fg);
}
.oui-btn-outline:hover:not(:disabled) { background: var(--oui-muted); }
.oui-btn-ghost {
  background: transparent;
  color: var(--oui-muted-fg);
}
.oui-btn-ghost:hover:not(:disabled) { background: var(--oui-muted); color: var(--oui-fg); }
.oui-btn-label { display: inline-flex; align-items: center; gap: 7px; }
.oui-btn-spin { position: absolute; display: none; align-items: center; justify-content: center; }
.oui-btn.is-loading .oui-btn-label { visibility: hidden; }
.oui-btn.is-loading .oui-btn-spin { display: inline-flex; }
.oui-spin { animation: oui-spin 0.75s linear infinite; }
@keyframes oui-spin { to { transform: rotate(360deg); } }

.oui-link-btn {
  padding: 0;
  border: 0;
  background: none;
  color: var(--oui-muted-fg);
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}
.oui-link-btn:hover { color: var(--oui-fg); text-decoration: underline; text-underline-offset: 3px; }
.oui-link-btn:disabled { opacity: 0.5; cursor: not-allowed; text-decoration: none; }

.oui-social-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.oui-divider {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 11.5px;
  color: var(--oui-subtle-fg);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.oui-divider::before, .oui-divider::after {
  content: "";
  flex: 1;
  height: 1px;
  background: var(--oui-border);
}
.oui-row-between {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  color: var(--oui-muted-fg);
}
.oui-footer {
  padding-top: 14px;
  border-top: 1px solid var(--oui-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  color: var(--oui-muted-fg);
}
.oui-footer a { color: var(--oui-subtle-fg); text-decoration: none; }
.oui-footer a:hover { color: var(--oui-fg); text-decoration: underline; }
`;

function bindOtpInputs(container, onComplete, onInputChange) {
  const slots = Array.from(container.querySelectorAll('.oui-otp-slot'));

  function getValue() {
    return slots.map((s) => s.value).join('');
  }

  function clear() {
    slots.forEach((s) => { s.value = ''; });
  }

  function fill(raw) {
    const digits = String(raw || '').replace(/\D/g, '').slice(0, 6);
    if (!digits) return;
    slots.forEach((s, i) => { s.value = digits[i] || ''; });
    slots[Math.min(digits.length - 1, 5)]?.focus();
    if (digits.length === 6 && onComplete) onComplete(digits);
  }

  slots.forEach((slot, idx) => {
    slot.addEventListener('focus', () => setTimeout(() => slot.select(), 0));
    slot.addEventListener('input', () => {
      if (onInputChange) onInputChange();
      const digits = slot.value.replace(/\D/g, '');
      if (digits.length > 1) {
        fill(digits);
        return;
      }
      slot.value = digits;
      if (digits && idx < 5) slots[idx + 1].focus();
      const val = getValue();
      if (val.length === 6 && onComplete) onComplete(val);
    });
    slot.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace') {
        if (onInputChange) onInputChange();
        if (slot.value) {
          slot.value = '';
          e.preventDefault();
        } else if (idx > 0) {
          e.preventDefault();
          slots[idx - 1].value = '';
          slots[idx - 1].focus();
        }
      } else if (e.key === 'ArrowLeft' && idx > 0) {
        e.preventDefault();
        slots[idx - 1].focus();
      } else if (e.key === 'ArrowRight' && idx < 5) {
        e.preventDefault();
        slots[idx + 1].focus();
      }
    });
    slot.addEventListener('paste', (e) => {
      e.preventDefault();
      if (onInputChange) onInputChange();
      const text = (e.clipboardData || window.clipboardData).getData('text');
      fill(text);
    });
  });

  return { slots, getValue, clear, focusFirst: () => slots[0]?.focus() };
}

function otpSlotsMarkup(prefix) {
  return `
    <div id="${prefix}-otp-row" class="oui-otp-row" role="group" aria-label="6-digit verification code">
      <div class="oui-otp-group">
        <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="one-time-code" class="oui-otp-slot" aria-label="Digit 1 of 6" />
        <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="off" class="oui-otp-slot" aria-label="Digit 2 of 6" />
        <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="off" class="oui-otp-slot" aria-label="Digit 3 of 6" />
      </div>
      <span class="oui-otp-sep" aria-hidden="true"></span>
      <div class="oui-otp-group">
        <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="off" class="oui-otp-slot" aria-label="Digit 4 of 6" />
        <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="off" class="oui-otp-slot" aria-label="Digit 5 of 6" />
        <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="off" class="oui-otp-slot" aria-label="Digit 6 of 6" />
      </div>
    </div>
  `;
}

export function mountAuthWall({
  apiBase,
  allowClose = false,
  onAuthenticated,
  onSwitchAccount,
  onGuest,
  onOAuth,
  onClose,
}) {
  let wall = document.getElementById('lyricsflow-auth-wall');
  if (wall) wall.remove();

  wall = document.createElement('div');
  wall.id = 'lyricsflow-auth-wall';

  const savedAccounts = getSavedAccounts();

  wall.innerHTML = `
    <style>${AUTH_STYLES}</style>
    <div class="oui-card" role="dialog" aria-modal="true" aria-labelledby="oui-auth-title">
      ${allowClose ? `<button id="oui-close" type="button" class="oui-close-btn" aria-label="Close">${icon('x', 16)}</button>` : ''}

      <div class="oui-header">
        <div class="oui-brand-row">
          <div class="oui-brand">
            <img src="/icon.png" alt="LyricsFlow" width="30" height="30" />
            <span class="oui-brand-name">LyricsFlow</span>
          </div>
          <span id="oui-acct-count" class="oui-badge">${savedAccounts.length} / ${MAX_ACCOUNTS} profiles</span>
        </div>
        <h1 id="oui-auth-title" class="oui-title">${allowClose ? 'Add another account' : 'Sign in to LyricsFlow'}</h1>
        <p id="oui-auth-desc" class="oui-desc">Sync your library, playlists, and lyrics across devices.</p>
      </div>

      <div id="oui-alert" class="oui-alert" role="alert" aria-live="polite">
        <span id="oui-alert-icon">${icon('alertCircle', 16)}</span>
        <span id="oui-alert-text"></span>
      </div>

      <div id="oui-profiles-box" class="oui-profiles" style="display:${savedAccounts.length ? 'flex' : 'none'};">
        <div class="oui-profiles-head">
          <span>Saved profiles</span>
          <span id="oui-profiles-cap">${savedAccounts.length}/${MAX_ACCOUNTS}</span>
        </div>
        <div id="oui-profiles-list" class="oui-profiles-list"></div>
      </div>

      <div id="oui-tabs" class="oui-tabs" role="tablist" aria-label="Authentication method">
        <button id="oui-tab-pass" type="button" role="tab" aria-selected="true" class="oui-tab is-active">Password</button>
        <button id="oui-tab-otp" type="button" role="tab" aria-selected="false" class="oui-tab">6-Digit Code</button>
        <button id="oui-tab-magic" type="button" role="tab" aria-selected="false" class="oui-tab">Magic Link</button>
      </div>

      <!-- VIEW 1: Password -->
      <form id="oui-form-pass" class="oui-form" novalidate>
        <div id="oui-pass-name-wrap" class="oui-field" style="display:none;">
          <label class="oui-label" for="oui-pass-name">Display name</label>
          <input id="oui-pass-name" type="text" class="oui-input" placeholder="Your name (optional)" autocomplete="name" />
        </div>
        <div class="oui-field">
          <label class="oui-label" for="oui-pass-email">Email</label>
          <input id="oui-pass-email" type="email" class="oui-input" placeholder="name@example.com" autocomplete="username" required />
          <span id="oui-pass-email-err" class="oui-field-err"></span>
        </div>
        <div class="oui-field">
          <div class="oui-label-row">
            <label class="oui-label" for="oui-pass-pw">Password</label>
            <button id="oui-forgot-trigger" type="button" class="oui-link-btn">Forgot password?</button>
          </div>
          <div class="oui-input-wrap">
            <input id="oui-pass-pw" type="password" class="oui-input oui-input--pw" placeholder="Enter your password" autocomplete="current-password" required />
            <button id="oui-pass-eye" type="button" class="oui-eye" aria-label="Show password">${icon('eye', 16)}</button>
          </div>
          <span id="oui-pass-pw-err" class="oui-field-err"></span>
        </div>
        <button id="oui-pass-submit" type="submit" class="oui-btn oui-btn-primary">
          <span class="oui-btn-label" id="oui-pass-submit-label">Sign in</span>
          <span class="oui-btn-spin">${icon('loader', 16, 'oui-spin')}</span>
        </button>
      </form>

      <!-- VIEW 2: 6-Digit OTP -->
      <div id="oui-view-otp" style="display:none;">
        <form id="oui-otp-email-form" class="oui-form" novalidate>
          <div class="oui-field">
            <label class="oui-label" for="oui-otp-email">Email</label>
            <input id="oui-otp-email" type="email" class="oui-input" placeholder="name@example.com" autocomplete="username" required />
            <span id="oui-otp-email-err" class="oui-field-err"></span>
          </div>
          <button id="oui-otp-send" type="submit" class="oui-btn oui-btn-primary">
            <span class="oui-btn-label">Send 6-digit code</span>
            <span class="oui-btn-spin">${icon('loader', 16, 'oui-spin')}</span>
          </button>
        </form>

        <form id="oui-otp-verify-form" class="oui-form" style="display:none;" novalidate>
          ${otpSlotsMarkup('login')}
          <button id="oui-otp-verify" type="submit" class="oui-btn oui-btn-primary">
            <span class="oui-btn-label">Verify &amp; sign in</span>
            <span class="oui-btn-spin">${icon('loader', 16, 'oui-spin')}</span>
          </button>
          <div class="oui-row-between">
            <button id="oui-otp-change" type="button" class="oui-link-btn">Change email</button>
            <button id="oui-otp-resend" type="button" class="oui-link-btn">Resend code</button>
          </div>
        </form>
      </div>

      <!-- VIEW 3: Magic Link -->
      <form id="oui-form-magic" class="oui-form" style="display:none;" novalidate>
        <div class="oui-field">
          <label class="oui-label" for="oui-magic-email">Email</label>
          <input id="oui-magic-email" type="email" class="oui-input" placeholder="name@example.com" autocomplete="username" required />
          <span id="oui-magic-email-err" class="oui-field-err"></span>
        </div>
        <button id="oui-magic-submit" type="submit" class="oui-btn oui-btn-primary">
          <span class="oui-btn-label">Send magic link</span>
          <span class="oui-btn-spin">${icon('loader', 16, 'oui-spin')}</span>
        </button>
      </form>

      <!-- VIEW 4: Forgot / Reset Password -->
      <div id="oui-view-reset" style="display:none;">
        <form id="oui-reset-req-form" class="oui-form" novalidate>
          <div class="oui-field">
            <label class="oui-label" for="oui-reset-email">Account email</label>
            <input id="oui-reset-email" type="email" class="oui-input" placeholder="name@example.com" autocomplete="username" required />
            <span id="oui-reset-email-err" class="oui-field-err"></span>
          </div>
          <button id="oui-reset-send" type="submit" class="oui-btn oui-btn-primary">
            <span class="oui-btn-label">${icon('keyRound', 15)}<span>Send 6-digit reset code</span></span>
            <span class="oui-btn-spin">${icon('loader', 16, 'oui-spin')}</span>
          </button>
          <button id="oui-reset-back-1" type="button" class="oui-btn oui-btn-ghost">
            ${icon('arrowLeft', 15)}<span>Back to sign in</span>
          </button>
        </form>

        <form id="oui-reset-confirm-form" class="oui-form" style="display:none;" novalidate>
          <div class="oui-field">
            <label class="oui-label">6-digit reset code</label>
            ${otpSlotsMarkup('reset')}
          </div>
          <div class="oui-field">
            <label class="oui-label" for="oui-reset-pw">New password</label>
            <div class="oui-input-wrap">
              <input id="oui-reset-pw" type="password" class="oui-input oui-input--pw" placeholder="At least 6 characters" autocomplete="new-password" required />
              <button id="oui-reset-pw-eye" type="button" class="oui-eye" aria-label="Show password">${icon('eye', 16)}</button>
            </div>
          </div>
          <div class="oui-field">
            <label class="oui-label" for="oui-reset-pw2">Confirm new password</label>
            <input id="oui-reset-pw2" type="password" class="oui-input" placeholder="Re-enter new password" autocomplete="new-password" required />
          </div>
          <button id="oui-reset-confirm" type="submit" class="oui-btn oui-btn-primary">
            <span class="oui-btn-label">Update password &amp; sign in</span>
            <span class="oui-btn-spin">${icon('loader', 16, 'oui-spin')}</span>
          </button>
          <div class="oui-row-between">
            <button id="oui-reset-back-2" type="button" class="oui-link-btn">Back to sign in</button>
            <button id="oui-reset-resend" type="button" class="oui-link-btn">Resend code</button>
          </div>
        </form>
      </div>

      <!-- Social + Guest -->
      <div id="oui-social-wrap" style="display:flex;flex-direction:column;gap:12px;">
        <div class="oui-divider"><span>or continue with</span></div>
        <div class="oui-social-grid">
          <button id="oui-google" type="button" class="oui-btn oui-btn-outline">
            <span class="oui-btn-label">${icon('google', 15)}<span>Google</span></span>
            <span class="oui-btn-spin">${icon('loader', 15, 'oui-spin')}</span>
          </button>
          <button id="oui-discord" type="button" class="oui-btn oui-btn-outline">
            <span class="oui-btn-label">${icon('discord', 15)}<span>Discord</span></span>
            <span class="oui-btn-spin">${icon('loader', 15, 'oui-spin')}</span>
          </button>
        </div>
        ${!allowClose ? `<button id="oui-guest" type="button" class="oui-btn oui-btn-ghost">${icon('user', 15)}<span>Continue as guest</span></button>` : ''}
      </div>

      <div id="oui-footer" class="oui-footer">
        <div>
          <span id="oui-mode-text">Don't have an account?</span>
          <button id="oui-mode-toggle" type="button" class="oui-link-btn" style="color:var(--oui-fg);margin-left:4px;">Create account</button>
        </div>
        <a href="/privacy.html" target="_blank" rel="noopener noreferrer">Privacy</a>
      </div>
    </div>
  `;

  document.body.appendChild(wall);

  // Elements
  const alertBox = wall.querySelector('#oui-alert');
  const alertIcon = wall.querySelector('#oui-alert-icon');
  const alertText = wall.querySelector('#oui-alert-text');
  const titleEl = wall.querySelector('#oui-auth-title');
  const descEl = wall.querySelector('#oui-auth-desc');
  const tabsEl = wall.querySelector('#oui-tabs');
  const socialWrap = wall.querySelector('#oui-social-wrap');
  const footerEl = wall.querySelector('#oui-footer');
  const profilesBox = wall.querySelector('#oui-profiles-box');
  const profilesList = wall.querySelector('#oui-profiles-list');
  const profilesCap = wall.querySelector('#oui-profiles-cap');
  const acctCountBadge = wall.querySelector('#oui-acct-count');

  const tabPass = wall.querySelector('#oui-tab-pass');
  const tabOtp = wall.querySelector('#oui-tab-otp');
  const tabMagic = wall.querySelector('#oui-tab-magic');
  const formPass = wall.querySelector('#oui-form-pass');
  const viewOtp = wall.querySelector('#oui-view-otp');
  const formMagic = wall.querySelector('#oui-form-magic');
  const viewReset = wall.querySelector('#oui-view-reset');

  let activeView = 'pass';
  let isSignUp = false;
  let otpEmail = '';
  let resetEmail = '';
  let otpTimer = null;
  let resetTimer = null;
  let isVerifyingOtp = false;

  const isValidEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());

  function setLoading(btn, loading) {
    if (!btn) return;
    btn.disabled = loading;
    btn.classList.toggle('is-loading', loading);
  }

  function showAlert(msg, isSuccess = false) {
    alertText.textContent = msg;
    alertIcon.innerHTML = icon(isSuccess ? 'checkCircle' : 'alertCircle', 16);
    alertBox.classList.toggle('is-success', isSuccess);
    alertBox.classList.add('is-visible');
  }

  function clearAlert() {
    alertBox.classList.remove('is-visible', 'is-success');
  }

  function renderProfiles() {
    const accounts = getSavedAccounts();
    acctCountBadge.textContent = `${accounts.length} / ${MAX_ACCOUNTS} profiles`;
    profilesCap.textContent = `${accounts.length}/${MAX_ACCOUNTS}`;
    profilesBox.style.display = accounts.length ? 'flex' : 'none';
    profilesList.innerHTML = accounts
      .map(
        (acc) => `
      <div class="oui-profile-row" data-switch-id="${escapeHtml(acc.id || acc.email)}" role="button" tabindex="0">
        <div class="oui-avatar">
          ${acc.pfp ? `<img src="${escapeHtml(acc.pfp)}" alt="" />` : escapeHtml(initialsFrom(acc.name, acc.email))}
        </div>
        <div class="oui-profile-meta">
          <span class="oui-profile-name">${escapeHtml(acc.name || acc.email)}</span>
          <span class="oui-profile-email">${escapeHtml(acc.email || acc.id)}</span>
        </div>
        <button type="button" class="oui-profile-del" data-del-id="${escapeHtml(acc.id || acc.email)}" aria-label="Remove profile" title="Remove profile">
          ${icon('x', 14)}
        </button>
      </div>`
      )
      .join('');

    profilesList.querySelectorAll('.oui-profile-row').forEach((row) => {
      const id = row.getAttribute('data-switch-id');
      row.addEventListener('click', (e) => {
        if (e.target.closest('.oui-profile-del')) return;
        const found = getSavedAccounts().find((a) => (a.id || a.email) === id);
        if (found && onSwitchAccount) onSwitchAccount(found);
      });
    });
    profilesList.querySelectorAll('.oui-profile-del').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeSavedAccount(btn.getAttribute('data-del-id'));
        renderProfiles();
      });
    });
  }

  renderProfiles();

  function stopTimers() {
    if (otpTimer) { clearInterval(otpTimer); otpTimer = null; }
    if (resetTimer) { clearInterval(resetTimer); resetTimer = null; }
  }

  function startCooldown(btn, assignTimer) {
    let sec = 30;
    btn.disabled = true;
    btn.textContent = `Resend in ${sec}s`;
    const t = setInterval(() => {
      if (!document.body.contains(wall)) { clearInterval(t); return; }
      sec--;
      if (sec <= 0) {
        clearInterval(t);
        btn.disabled = false;
        btn.textContent = 'Resend code';
      } else {
        btn.textContent = `Resend in ${sec}s`;
      }
    }, 1000);
    assignTimer(t);
  }

  function setView(view) {
    activeView = view;
    clearAlert();
    const isReset = view === 'reset';
    tabsEl.style.display = isReset ? 'none' : 'grid';
    socialWrap.style.display = isReset ? 'none' : 'flex';
    footerEl.style.display = isReset ? 'none' : 'flex';

    formPass.style.display = view === 'pass' ? 'flex' : 'none';
    viewOtp.style.display = view === 'otp' ? 'block' : 'none';
    formMagic.style.display = view === 'magic' ? 'flex' : 'none';
    viewReset.style.display = isReset ? 'block' : 'none';

    [
      ['pass', tabPass],
      ['otp', tabOtp],
      ['magic', tabMagic],
    ].forEach(([k, el]) => {
      const on = k === view;
      el.classList.toggle('is-active', on);
      el.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    if (view === 'reset') {
      titleEl.textContent = 'Reset your password';
      descEl.textContent = 'We will email you a 6-digit code to set a new password.';
      wall.querySelector('#oui-reset-req-form').style.display = 'flex';
      wall.querySelector('#oui-reset-confirm-form').style.display = 'none';
    } else if (view === 'pass' && isSignUp) {
      titleEl.textContent = 'Create your account';
      descEl.textContent = 'Set up your LyricsFlow account to sync your library.';
    } else {
      titleEl.textContent = allowClose ? 'Add another account' : 'Sign in to LyricsFlow';
      descEl.textContent = 'Sync your library, playlists, and lyrics across devices.';
    }
  }

  function completeAuth(data, emailFallback, nameFallback, provider = 'email') {
    const rawToken = data.token || data.access_token;
    if (!rawToken) throw new Error('Server did not return a session token.');
    const token = rawToken.startsWith('Bearer ') ? rawToken : `Bearer ${rawToken}`;
    const email = (data.user?.email || emailFallback || '').toLowerCase();
    const userId = data.user?.id || data.user_id || email.split('@')[0];
    const name = data.user?.name || data.name || nameFallback || email.split('@')[0] || 'Listener';

    const saved = upsertSavedAccount({ id: userId, email, name, token, provider });
    if (!saved.ok && saved.code === 'MAX_ACCOUNTS') {
      throw new Error(saved.error);
    }

    stopTimers();
    if (onAuthenticated) {
      onAuthenticated({ token, email, userId, name });
    }
  }

  // Close button (when adding account)
  wall.querySelector('#oui-close')?.addEventListener('click', () => {
    stopTimers();
    wall.remove();
    if (onClose) onClose();
  });

  // Tab switching
  tabPass.addEventListener('click', () => setView('pass'));
  tabOtp.addEventListener('click', () => {
    wall.querySelector('#oui-otp-email-form').style.display = 'flex';
    wall.querySelector('#oui-otp-verify-form').style.display = 'none';
    setView('otp');
  });
  tabMagic.addEventListener('click', () => setView('magic'));

  // Password Sign In / Sign Up
  const passNameWrap = wall.querySelector('#oui-pass-name-wrap');
  const passName = wall.querySelector('#oui-pass-name');
  const passEmail = wall.querySelector('#oui-pass-email');
  const passPw = wall.querySelector('#oui-pass-pw');
  const passEye = wall.querySelector('#oui-pass-eye');
  const passSubmit = wall.querySelector('#oui-pass-submit');
  const passSubmitLabel = wall.querySelector('#oui-pass-submit-label');
  const modeText = wall.querySelector('#oui-mode-text');
  const modeToggle = wall.querySelector('#oui-mode-toggle');
  const forgotTrigger = wall.querySelector('#oui-forgot-trigger');

  passEye.addEventListener('click', () => {
    const show = passPw.type === 'password';
    passPw.type = show ? 'text' : 'password';
    passEye.innerHTML = icon(show ? 'eyeOff' : 'eye', 16);
  });

  modeToggle.addEventListener('click', () => {
    isSignUp = !isSignUp;
    passNameWrap.style.display = isSignUp ? 'flex' : 'none';
    forgotTrigger.style.display = isSignUp ? 'none' : '';
    passSubmitLabel.textContent = isSignUp ? 'Create account' : 'Sign in';
    modeText.textContent = isSignUp ? 'Already have an account?' : "Don't have an account?";
    modeToggle.textContent = isSignUp ? 'Sign in' : 'Create account';
    passPw.placeholder = isSignUp ? 'At least 6 characters' : 'Enter your password';
    setView('pass');
  });

  formPass.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();
    const email = passEmail.value.trim().toLowerCase();
    const password = passPw.value;
    const name = passName.value.trim();

    if (!isValidEmail(email)) { showAlert('Please enter a valid email address.'); passEmail.focus(); return; }
    if (password.length < 6) { showAlert('Password must be at least 6 characters.'); passPw.focus(); return; }

    setLoading(passSubmit, true);
    try {
      const endpoint = isSignUp ? '/v1/auth/signup' : '/v1/auth/login';
      const resp = await fetch(`${apiBase}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password, name }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || 'Authentication failed.');
      completeAuth(data, email, name, 'password');
    } catch (err) {
      showAlert(err.message || 'Authentication failed.');
    } finally {
      setLoading(passSubmit, false);
    }
  });

  // ── 6-Digit OTP Flow ──────────────────────────────────────────────────────
  const otpEmailForm = wall.querySelector('#oui-otp-email-form');
  const otpEmailInput = wall.querySelector('#oui-otp-email');
  const otpSendBtn = wall.querySelector('#oui-otp-send');
  const otpVerifyForm = wall.querySelector('#oui-otp-verify-form');
  const otpVerifyBtn = wall.querySelector('#oui-otp-verify');
  const otpResendBtn = wall.querySelector('#oui-otp-resend');
  const otpChangeBtn = wall.querySelector('#oui-otp-change');
  const loginOtpRow = wall.querySelector('#login-otp-row');

  const loginOtp = bindOtpInputs(
    loginOtpRow,
    (code) => verifyOtpCode(code),
    () => { clearAlert(); loginOtpRow.classList.remove('is-error'); }
  );

  async function sendOtpCode(email, isResend = false) {
    clearAlert();
    otpEmail = email.toLowerCase();
    if (!isResend) setLoading(otpSendBtn, true);
    else otpResendBtn.disabled = true;

    try {
      const resp = await fetch(`${apiBase}/v1/auth/send-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: otpEmail }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || `Failed to send code (${resp.status})`);

      otpEmailForm.style.display = 'none';
      otpVerifyForm.style.display = 'flex';
      titleEl.textContent = 'Enter 6-digit code';
      descEl.innerHTML = `We sent a 6-digit code to <strong>${escapeHtml(maskEmail(otpEmail))}</strong>.`;
      loginOtp.clear();
      startCooldown(otpResendBtn, (t) => { otpTimer = t; });
      setTimeout(() => loginOtp.focusFirst(), 40);
    } catch (err) {
      showAlert(err.message || 'Failed to send verification code.');
      if (isResend) { otpResendBtn.disabled = false; otpResendBtn.textContent = 'Resend code'; }
    } finally {
      if (!isResend) setLoading(otpSendBtn, false);
    }
  }

  async function verifyOtpCode(code) {
    if (isVerifyingOtp) return;
    clearAlert();
    if (!/^\d{6}$/.test(code)) {
      showAlert('Enter all 6 digits to continue.');
      loginOtpRow.classList.add('is-error');
      return;
    }
    isVerifyingOtp = true;
    setLoading(otpVerifyBtn, true);
    try {
      const resp = await fetch(`${apiBase}/v1/auth/verify-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: otpEmail, code }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || 'Invalid or expired code.');
      completeAuth(data, otpEmail, '', 'otp');
    } catch (err) {
      showAlert(err.message || 'Invalid verification code.');
      loginOtpRow.classList.remove('oui-shake');
      void loginOtpRow.offsetWidth;
      loginOtpRow.classList.add('is-error', 'oui-shake');
      setTimeout(() => { loginOtp.clear(); loginOtp.focusFirst(); }, 340);
    } finally {
      isVerifyingOtp = false;
      setLoading(otpVerifyBtn, false);
    }
  }

  otpEmailForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = otpEmailInput.value.trim().toLowerCase();
    if (!isValidEmail(email)) { showAlert('Please enter a valid email address.'); otpEmailInput.focus(); return; }
    sendOtpCode(email, false);
  });

  otpVerifyForm.addEventListener('submit', (e) => {
    e.preventDefault();
    verifyOtpCode(loginOtp.getValue());
  });

  otpResendBtn.addEventListener('click', () => {
    if (otpEmail) sendOtpCode(otpEmail, true);
  });

  otpChangeBtn.addEventListener('click', () => {
    if (otpTimer) { clearInterval(otpTimer); otpTimer = null; }
    otpVerifyForm.style.display = 'none';
    otpEmailForm.style.display = 'flex';
    setView('otp');
    otpEmailInput.value = otpEmail;
    otpEmailInput.focus();
  });

  // ── Forgot / Reset Password Flow ──────────────────────────────────────────
  const resetReqForm = wall.querySelector('#oui-reset-req-form');
  const resetEmailInput = wall.querySelector('#oui-reset-email');
  const resetSendBtn = wall.querySelector('#oui-reset-send');
  const resetConfirmForm = wall.querySelector('#oui-reset-confirm-form');
  const resetOtpRow = wall.querySelector('#reset-otp-row');
  const resetPw = wall.querySelector('#oui-reset-pw');
  const resetPw2 = wall.querySelector('#oui-reset-pw2');
  const resetPwEye = wall.querySelector('#oui-reset-pw-eye');
  const resetConfirmBtn = wall.querySelector('#oui-reset-confirm');
  const resetResendBtn = wall.querySelector('#oui-reset-resend');

  const resetOtp = bindOtpInputs(
    resetOtpRow,
    () => resetPw.focus(),
    () => { clearAlert(); resetOtpRow.classList.remove('is-error'); }
  );

  resetPwEye.addEventListener('click', () => {
    const show = resetPw.type === 'password';
    resetPw.type = show ? 'text' : 'password';
    resetPw2.type = show ? 'text' : 'password';
    resetPwEye.innerHTML = icon(show ? 'eyeOff' : 'eye', 16);
  });

  forgotTrigger.addEventListener('click', () => {
    setView('reset');
    if (passEmail.value.trim()) resetEmailInput.value = passEmail.value.trim();
    resetEmailInput.focus();
  });

  wall.querySelector('#oui-reset-back-1').addEventListener('click', () => setView('pass'));
  wall.querySelector('#oui-reset-back-2').addEventListener('click', () => {
    if (resetTimer) { clearInterval(resetTimer); resetTimer = null; }
    setView('pass');
  });

  async function sendResetCode(email, isResend = false) {
    clearAlert();
    resetEmail = email.toLowerCase();
    if (!isResend) setLoading(resetSendBtn, true);
    else resetResendBtn.disabled = true;

    try {
      const resp = await fetch(`${apiBase}/v1/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: resetEmail }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || 'Failed to send reset code.');

      resetReqForm.style.display = 'none';
      resetConfirmForm.style.display = 'flex';
      titleEl.textContent = 'Set a new password';
      descEl.innerHTML = `Enter the 6-digit code sent to <strong>${escapeHtml(maskEmail(resetEmail))}</strong> and choose a new password.`;
      resetOtp.clear();
      startCooldown(resetResendBtn, (t) => { resetTimer = t; });
      setTimeout(() => resetOtp.focusFirst(), 40);
    } catch (err) {
      showAlert(err.message || 'Failed to send reset code.');
      if (isResend) { resetResendBtn.disabled = false; resetResendBtn.textContent = 'Resend code'; }
    } finally {
      if (!isResend) setLoading(resetSendBtn, false);
    }
  }

  resetReqForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = resetEmailInput.value.trim().toLowerCase();
    if (!isValidEmail(email)) { showAlert('Please enter a valid email address.'); resetEmailInput.focus(); return; }
    sendResetCode(email, false);
  });

  resetResendBtn.addEventListener('click', () => {
    if (resetEmail) sendResetCode(resetEmail, true);
  });

  resetConfirmForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();
    const code = resetOtp.getValue();
    const pw = resetPw.value;
    const pw2 = resetPw2.value;

    if (!/^\d{6}$/.test(code)) {
      showAlert('Enter the 6-digit reset code from your email.');
      resetOtpRow.classList.add('is-error');
      resetOtp.focusFirst();
      return;
    }
    if (pw.length < 6) { showAlert('New password must be at least 6 characters.'); resetPw.focus(); return; }
    if (pw !== pw2) { showAlert('Passwords do not match.'); resetPw2.focus(); return; }

    setLoading(resetConfirmBtn, true);
    try {
      const resp = await fetch(`${apiBase}/v1/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: resetEmail, code, new_password: pw }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || 'Failed to reset password.');
      completeAuth(data, resetEmail, '', 'password');
    } catch (err) {
      showAlert(err.message || 'Failed to reset password.');
    } finally {
      setLoading(resetConfirmBtn, false);
    }
  });

  // ── Magic Link ────────────────────────────────────────────────────────────
  const magicEmail = wall.querySelector('#oui-magic-email');
  const magicSubmit = wall.querySelector('#oui-magic-submit');
  formMagic.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();
    const email = magicEmail.value.trim().toLowerCase();
    if (!isValidEmail(email)) { showAlert('Please enter a valid email address.'); magicEmail.focus(); return; }
    setLoading(magicSubmit, true);
    try {
      const resp = await fetch(`${apiBase}/v1/auth/send-magic-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || 'Failed to send magic link.');
      showAlert(`Magic link sent to ${maskEmail(email)}. Check your inbox.`, true);
      magicEmail.value = '';
    } catch (err) {
      showAlert(err.message || 'Failed to send magic link.');
    } finally {
      setLoading(magicSubmit, false);
    }
  });

  // ── Social & Guest ────────────────────────────────────────────────────────
  const googleBtn = wall.querySelector('#oui-google');
  const discordBtn = wall.querySelector('#oui-discord');
  googleBtn?.addEventListener('click', () => onOAuth && onOAuth('google', googleBtn, setLoading, showAlert));
  discordBtn?.addEventListener('click', () => onOAuth && onOAuth('discord', discordBtn, setLoading, showAlert));
  wall.querySelector('#oui-guest')?.addEventListener('click', () => {
    stopTimers();
    if (onGuest) onGuest();
  });

  return wall;
}
