const { createHash } = require('node:crypto');

const createRequestRateLimiter = ({
  database,
  action,
  limit,
  windowMs,
  getIdentity = () => '',
}) => {
  if (
    !database
    || typeof database.query !== 'function'
    || typeof action !== 'string'
    || !Number.isInteger(limit)
    || limit < 1
    || !Number.isInteger(windowMs)
    || windowMs < 1
    || typeof getIdentity !== 'function'
  ) {
    throw new TypeError('A database, action, positive limit/window, and identity function are required.');
  }

  return async (req, res, next) => {
    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    const identity = getIdentity(req);
    const keyHash = createHash('sha256')
      .update(`${action}\u0000${clientIp}\u0000${identity}`)
      .digest('hex');

    try {
      const result = await database.query(
        `INSERT INTO request_rate_limits
           (key_hash, action, window_started_at, request_count, updated_at)
         VALUES ($1, $2, CURRENT_TIMESTAMP, 1, CURRENT_TIMESTAMP)
         ON CONFLICT (key_hash) DO UPDATE
         SET request_count = CASE
               WHEN request_rate_limits.window_started_at
                    <= CURRENT_TIMESTAMP - ($3::double precision * INTERVAL '1 millisecond')
               THEN 1
               ELSE request_rate_limits.request_count + 1
             END,
             window_started_at = CASE
               WHEN request_rate_limits.window_started_at
                    <= CURRENT_TIMESTAMP - ($3::double precision * INTERVAL '1 millisecond')
               THEN CURRENT_TIMESTAMP
               ELSE request_rate_limits.window_started_at
             END,
             updated_at = CURRENT_TIMESTAMP
         RETURNING request_count,
           GREATEST(
             1,
             CEIL(EXTRACT(EPOCH FROM (
               window_started_at + ($3::double precision * INTERVAL '1 millisecond') - CURRENT_TIMESTAMP
             )))::integer) AS retry_after_seconds`,
        [keyHash, action, windowMs],
      );
      const rate = result.rows[0];

      if (!rate) {
        throw new Error('The request rate-limit store returned no result.');
      }

      if (rate.request_count > limit) {
        res.set('Retry-After', String(rate.retry_after_seconds));
        return res.status(429).json({
          message: 'Too many requests. Wait before trying again.',
        });
      }
      return next();
    } catch (error) {
      console.error(`Request rate-limit error (${action}):`, error);
      return res.status(503).json({
        message: 'This request cannot be processed right now. Please try again shortly.',
      });
    }
  };
};

module.exports = createRequestRateLimiter;
