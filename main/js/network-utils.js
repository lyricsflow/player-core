/**
 * LyricsFlow — Network Utilities
 * Provides a robust fetch implementation with proxy rotation and error handling.
 */

const API_BASE = 'https://api.trylyricsflow.com';

const PROXIES = [
  (url) => `${API_BASE}/proxy?url=${encodeURIComponent(url)}`
];

// #193 Exponential backoff + full jitter for transient 429/5xx/network failures
async function fetchWithBackoff(targetUrl, fetchOptions = {}, maxRetries = 2, baseDelayMs = 350) {
  let lastErr = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(targetUrl, fetchOptions);
      if (res.ok || (res.status < 500 && res.status !== 429)) {
        return res;
      }
      lastErr = new Error(`HTTP ${res.status} ${res.statusText}`);
    } catch (err) {
      lastErr = err;
    }
    if (attempt < maxRetries) {
      const cap = baseDelayMs * Math.pow(2, attempt);
      const jitterMs = Math.round(Math.random() * cap);
      await new Promise((r) => setTimeout(r, jitterMs));
    }
  }
  throw lastErr || new Error('Request failed after retries');
}

/**
 * Attempts to fetch a URL through a direct attempt first, then a rotation of CORS proxies.
 * @param {string} url - The target URL.
 * @param {object} options - Fetch options (headers, method, etc.)
 * @returns {Promise<Response>} The successful response.
 */
export async function robustFetch(url, options = {}) {
  let lastError = null;
  const skipProxy = options.skipProxy || false;
  const proxyFirst = options.proxyFirst || false;

  // Security guard: Validate URL protocol to prevent javascript:, file:, or malicious data: schemes
  if (typeof url !== 'string' || !url.trim()) {
    throw new Error('Invalid URL provided to robustFetch');
  }
  const trimmedUrl = url.trim();
  if (/^(javascript|vbscript|file):/i.test(trimmedUrl)) {
    throw new Error(`Blocked insecure URL scheme: ${trimmedUrl.slice(0, 15)}`);
  }

  // Strip custom properties before passing to native fetch
  const { skipProxy: _sp, proxyFirst: _pf, ...fetchOptions } = options;

  const tryProxies = async () => {
    if (skipProxy) return null;
    for (let i = 0; i < PROXIES.length; i++) {
      try {
        const proxiedUrl = PROXIES[i](url);
        console.log(`[NetworkUtils] Trying proxy ${i + 1}: ${new URL(proxiedUrl).hostname}`);

        const response = await fetchWithBackoff(proxiedUrl, fetchOptions);

        if (response.ok) {
          return response;
        }

        const statusText = response.statusText || 'Unknown Error';
        lastError = new Error(`Proxy ${i + 1} (${new URL(proxiedUrl).hostname}) failed: ${response.status} ${statusText}`);
        console.warn(`[NetworkUtils] ${lastError.message}`);

        // If it's a 403 or 429, try next proxy immediately
        if (response.status === 403 || response.status === 429) continue;

      } catch (e) {
        lastError = e;
        console.warn(`[NetworkUtils] Proxy ${i + 1} request error:`, e.message);
      }

      // Delay between retries
      if (i < PROXIES.length - 1) {
        await new Promise(r => setTimeout(r, 500));
      }
    }
    return null;
  };

  const tryDirect = async () => {
    try {
      console.log(`[NetworkUtils] Trying direct fetch: ${trimmedUrl}`);
      const directResponse = await fetchWithBackoff(trimmedUrl, fetchOptions);
      if (directResponse.ok) {
        return directResponse;
      }
      lastError = new Error(`Direct fetch failed: ${directResponse.status} ${directResponse.statusText}`);
    } catch (e) {
      lastError = e;
      console.warn(`[NetworkUtils] Direct fetch blocked or failed:`, e.name);
    }
    return null;
  };

  // 1. If proxyFirst, try proxies before direct (when we know the target blocks CORS)
  if (proxyFirst) {
    const proxyResponse = await tryProxies();
    if (proxyResponse) return proxyResponse;
    const directResponse = await tryDirect();
    if (directResponse) return directResponse;
  }

  // 2. Try Direct Fetch First (default)
  const directResponse = await tryDirect();
  if (directResponse) return directResponse;

  // 3. Try Proxies
  const proxyResponse = await tryProxies();
  if (proxyResponse) return proxyResponse;

  throw lastError || new Error(`Failed to fetch ${url} after direct attempt ${skipProxy ? '' : 'and all proxies'}.`);
}

/**
 * Robust fetch that automatically handles JSON parsing and errors.
 */
export async function fetchJson(url, options = {}) {
  const response = await robustFetch(url, options);
  return response.json();
}
