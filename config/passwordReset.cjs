const crypto = require('node:crypto');
const GMAIL_EMAIL_PATTERN = /^[^\s@]+@gmail\.com$/i;

const isGmailAddress = (email) => (
  typeof email === 'string' && GMAIL_EMAIL_PATTERN.test(email)
);

const hashPasswordResetCode = (code) => crypto
  .createHash('sha256')
  .update(code)
  .digest('hex');

const createPasswordResetCode = (randomInt = crypto.randomInt) => {
  const code = String(randomInt(0, 1000000)).padStart(6, '0');
  return { code, hash: hashPasswordResetCode(code) };
};

const verifyPasswordResetCode = (code, storedHash) => {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return false;
  const normalizedHash = typeof storedHash === 'string' ? storedHash.trim() : '';
  if (!/^[a-f0-9]{64}$/i.test(normalizedHash)) return false;
  const expected = Buffer.from(hashPasswordResetCode(code), 'hex');
  const actual = Buffer.from(normalizedHash, 'hex');
  return crypto.timingSafeEqual(expected, actual);
};

module.exports = {
  createPasswordResetCode,
  hashPasswordResetCode,
  isGmailAddress,
  verifyPasswordResetCode,
};
