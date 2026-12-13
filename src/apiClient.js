const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// In the split deployment the frontend is built with VITE_API_URL pointing
// at the Render API (e.g. https://campuscare.onrender.com). When unset,
// requests stay relative and work against the same-origin server (local
// dev proxy, or Render serving dist/ itself).
// The Azure-Guide names this variable VITE_API_BASE_URL and includes the
// trailing /api (e.g. https://campuscare.onrender.com/api); accept that
// spelling too and strip the suffix so paths are not doubled to /api/api.
const rawApiBase = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '';
const API_BASE = rawApiBase.replace(/\/+$/, '').replace(/\/api$/, '');

const WAKE_MESSAGE = 'The server is waking up (free hosting can take about a minute to start). Please wait a moment and try again.';
const WAKE_RETRY_DELAYS_MS = [4000, 8000, 12000, 16000];

const resolveUrl = (path) => {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path}`;
};

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

export async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const method = (options.method || 'GET').toUpperCase();
  if (!SAFE_METHODS.has(method)) {
    headers.set('X-CSRF-Protection', '1');
  }
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const isSafe = SAFE_METHODS.has(method);
  const maxAttempts = isSafe ? WAKE_RETRY_DELAYS_MS.length + 1 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    let response;
    try {
      response = await fetch(resolveUrl(path), {
        ...options,
        method,
        // 'include' sends the HttpOnly session cookie both same-origin
        // and cross-origin (split Vercel/Render deployment, where the
        // cookie is SameSite=None; Secure).
        credentials: 'include',
        headers,
      });
    } catch (networkError) {
      if (attempt < maxAttempts) {
        await wait(WAKE_RETRY_DELAYS_MS[attempt - 1]);
        continue;
      }
      const error = new Error(WAKE_MESSAGE);
      error.cause = networkError;
      throw error;
    }

    const contentType = response.headers.get('Content-Type') || '';
    if (!contentType.includes('application/json')) {
      // Render's free tier serves an HTML "spinning up" page while the
      // service wakes from sleep; that is not a JSON API response.
      if (attempt < maxAttempts) {
        await wait(WAKE_RETRY_DELAYS_MS[attempt - 1]);
        continue;
      }
      const wakingError = new Error(WAKE_MESSAGE);
      wakingError.status = response.status;
      wakingError.code = 'SERVER_WAKING';
      throw wakingError;
    }

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(result.message || `Request failed with status ${response.status}.`);
      error.status = response.status;
      throw error;
    }
    return result;
  }

  // Unreachable: the loop always returns or throws on its last attempt.
  throw new Error(WAKE_MESSAGE);
}
