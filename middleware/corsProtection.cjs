// Minimal credentialed CORS for the split deployment (static frontend
// on Vercel calling this API on Render). Only exact origins listed in
// ALLOWED_ORIGINS (comma-separated) are reflected, and only with
// credentials when the origin matches — never a wildcard, since the
// session cookie is HttpOnly and credentialed. Same-origin requests
// (Render serving dist/ itself, local dev) send no Origin or a
// non-matching one and simply pass through unchanged.
const parseAllowedOrigins = (value) => {
  if (typeof value !== 'string') return [];
  return value
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);
};

const createCorsProtection = ({ allowedOrigins = [] } = {}) => {
  const allowlist = new Set(parseAllowedOrigins(
    Array.isArray(allowedOrigins) ? allowedOrigins.join(',') : allowedOrigins,
  ));

  return (req, res, next) => {
    const origin = req.get('Origin');
    if (!origin) return next();

    const isAllowed = allowlist.has(origin.replace(/\/$/, ''));
    if (isAllowed) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Access-Control-Allow-Credentials', 'true');
      res.set('Access-Control-Allow-Methods', 'GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization, X-CSRF-Protection');
      res.set('Access-Control-Max-Age', '86400');
      res.set('Vary', 'Origin');
    }

    // Preflight must be answered here; the CSRF check that follows
    // would otherwise reject OPTIONS requests (they carry no body
    // session semantics and browsers never attach cookies to them).
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }

    return next();
  };
};

module.exports = { createCorsProtection, parseAllowedOrigins };
