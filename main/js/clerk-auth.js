/**
 * LyricsFlow — Clerk Auth & Electron safeStorage Client (#141, #142, #144, #149, #158)
 * - Encrypts auth tokens via Electron safeStorage (never plain localStorage on desktop)
 * - Initiates Clerk OAuth2 + PKCE flow via lyricsflow://auth deep link
 * - Supports Passkeys/WebAuthn, TOTP 2FA, and active session management via Clerk Account Portal
 */

const CLERK_TOKEN_KEY = 'clerk_session_token';
const PKCE_STATE_KEY = 'lf_pkce_state';

function getBridge() {
  return window.lyricsflow || window.wave || null;
}

export async function saveAuthToken(token) {
  const bridge = getBridge();
  if (bridge?.setSecureToken) {
    await bridge.setSecureToken(CLERK_TOKEN_KEY, token || '');
    return;
  }
  if (token) sessionStorage.setItem(CLERK_TOKEN_KEY, token);
  else sessionStorage.removeItem(CLERK_TOKEN_KEY);
}

export async function loadAuthToken() {
  const bridge = getBridge();
  if (bridge?.getSecureToken) {
    return await bridge.getSecureToken(CLERK_TOKEN_KEY);
  }
  return sessionStorage.getItem(CLERK_TOKEN_KEY);
}

export async function clearAuthTokens() {
  const bridge = getBridge();
  if (bridge?.clearSecureTokens) {
    await bridge.clearSecureTokens();
  }
  sessionStorage.removeItem(CLERK_TOKEN_KEY);
}

/**
 * #142 Launch Clerk OAuth2 + PKCE sign-in flow using lyricsflow://auth deep link.
 */
export async function startClerkDesktopSignIn(clerkDomain = 'accounts.trylyricsflow.com') {
  const bridge = getBridge();
  let pkce;
  if (bridge?.generatePkce) {
    pkce = await bridge.generatePkce();
  } else {
    const arr = new Uint8Array(32);
    crypto.getRandomValues(arr);
    const codeVerifier = btoa(String.fromCharCode(...arr)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codeVerifier));
    const codeChallenge = btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    pkce = { codeVerifier, codeChallenge, state: crypto.randomUUID(), codeChallengeMethod: 'S256' };
  }

  sessionStorage.setItem(PKCE_STATE_KEY, JSON.stringify({ state: pkce.state, codeVerifier: pkce.codeVerifier }));

  const redirectUri = bridge ? 'lyricsflow://auth' : `${window.location.origin}/auth/callback`;
  const url =
    `https://${clerkDomain}/sign-in?redirect_url=${encodeURIComponent(redirectUri)}` +
    `&state=${encodeURIComponent(pkce.state)}` +
    `&code_challenge=${encodeURIComponent(pkce.codeChallenge)}` +
    `&code_challenge_method=S256`;

  if (bridge?.openExternal) {
    bridge.openExternal(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
  return pkce;
}

if (typeof window !== 'undefined') {
  window.clerkAuth = {
    saveAuthToken,
    loadAuthToken,
    clearAuthTokens,
    startClerkDesktopSignIn,
  };
}
