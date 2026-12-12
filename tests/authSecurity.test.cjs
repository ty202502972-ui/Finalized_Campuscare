const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const {
  DUMMY_BCRYPT_HASH,
  verifyBcryptPassword,
} = require('../config/passwordAuth.cjs');

test('verifyBcryptPassword accepts matching bcrypt hashes and rejects wrong passwords', async () => {
  const hash = await bcrypt.hash('CorrectHorseBattery9!', 4);

  assert.equal(await verifyBcryptPassword('CorrectHorseBattery9!', hash), true);
  assert.equal(await verifyBcryptPassword('WrongPassword!', hash), false);
});

test('verifyBcryptPassword rejects legacy plaintext passwords and runs dummy compare', async () => {
  const calls = [];
  const spyBcrypt = {
    async compare(candidate, targetHash) {
      calls.push({ candidate, targetHash });
      return candidate === targetHash;
    },
  };

  const result = await verifyBcryptPassword('Plaintext123!', 'Plaintext123!', spyBcrypt);

  assert.equal(result, false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].targetHash, DUMMY_BCRYPT_HASH);
});

test('verifyBcryptPassword executes dummy bcrypt compare when user hash is missing', async () => {
  const calls = [];
  const spyBcrypt = {
    async compare(candidate, targetHash) {
      calls.push({ candidate, targetHash });
      return bcrypt.compare(candidate, targetHash);
    },
  };

  const missingResult = await verifyBcryptPassword('SomePassword123!', undefined, spyBcrypt);

  assert.equal(missingResult, false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].targetHash, DUMMY_BCRYPT_HASH);
  assert.match(DUMMY_BCRYPT_HASH, /^\$2[aby]\$12\$/);
});
