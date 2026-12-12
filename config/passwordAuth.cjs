const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');

const DUMMY_BCRYPT_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), 12);

/**
 * Verify a candidate password solely against a bcrypt hash while running a
 * dummy comparison when no valid bcrypt hash exists to reduce timing leakage.
 */
const verifyBcryptPassword = async (
  password,
  storedPasswordHash,
  bcryptImpl = bcrypt,
) => {
  const candidate = typeof password === 'string' ? password : '';
  const hasBcryptHash = typeof storedPasswordHash === 'string' && storedPasswordHash.startsWith('$2');
  const targetHash = hasBcryptHash ? storedPasswordHash : DUMMY_BCRYPT_HASH;
  const matches = await bcryptImpl.compare(candidate, targetHash);

  return hasBcryptHash && matches;
};

module.exports = {
  DUMMY_BCRYPT_HASH,
  verifyBcryptPassword,
};
