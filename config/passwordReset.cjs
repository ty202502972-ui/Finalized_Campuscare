const crypto = require('node:crypto');
const GMAIL_EMAIL_PATTERN = /^[^\s@]+@gmail\.com$/i;
const WMSU_EMAIL_PATTERN = /^[^\s@]+@wmsu\.edu\.ph$/i;

// The Gmail account is the OTP *sender* (the sending medium), so the
// configured sender address must be a gmail.com address.
const isGmailAddress = (email) => (
  typeof email === 'string' && GMAIL_EMAIL_PATTERN.test(email)
);

// OTP recipients are the account emails on file, which are WMSU addresses.
const isWmsuEmailAddress = (email) => (
  typeof email === 'string' && WMSU_EMAIL_PATTERN.test(email)
);

const normalizeSecret = (secret) => (typeof secret === 'string' ? secret.trim() : '');

// When OTP_HASH_SECRET is set, codes are stored as an HMAC digest so a
// leaked database alone cannot brute-force the 6-digit codes (only 10^6
// possibilities). Without a secret, plain SHA-256 is used for backward
// compatibility with codes stored before the secret was configured.
// Rotating the secret invalidates codes issued in the previous 10-15 min.
const hashPasswordResetCode = (code, secret = process.env.OTP_HASH_SECRET) => {
  const key = normalizeSecret(secret);
  if (key) {
    return crypto.createHmac('sha256', key).update(code).digest('hex');
  }
  return crypto.createHash('sha256').update(code).digest('hex');
};

const createPasswordResetCode = (randomInt = crypto.randomInt, secret = process.env.OTP_HASH_SECRET) => {
  const code = String(randomInt(0, 1000000)).padStart(6, '0');
  return { code, hash: hashPasswordResetCode(code, secret) };
};

const verifyPasswordResetCode = (code, storedHash, secret = process.env.OTP_HASH_SECRET) => {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return false;
  const normalizedHash = typeof storedHash === 'string' ? storedHash.trim() : '';
  if (!/^[a-f0-9]{64}$/i.test(normalizedHash)) return false;
  const expected = Buffer.from(hashPasswordResetCode(code, secret), 'hex');
  const actual = Buffer.from(normalizedHash, 'hex');
  return crypto.timingSafeEqual(expected, actual);
};

module.exports = {
  createPasswordResetCode,
  hashPasswordResetCode,
  isGmailAddress,
  isWmsuEmailAddress,
  verifyPasswordResetCode,
};
