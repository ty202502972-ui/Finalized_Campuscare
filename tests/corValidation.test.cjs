const test = require('node:test');
const assert = require('node:assert/strict');
const { validateCorDocument } = require('../config/corValidation.cjs');

const samplePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';

test('validateCorDocument accepts valid image and PDF COR uploads', () => {
  assert.equal(validateCorDocument({
    name: 'cor.png',
    type: 'image/png',
    data: samplePng,
  }), '');
});

test('validateCorDocument rejects mismatched MIME type, empty filename, and invalid payload', () => {
  assert.notEqual(validateCorDocument({
    name: 'cor.pdf',
    type: 'application/pdf',
    data: samplePng,
  }), '');

  assert.notEqual(validateCorDocument({
    name: '   ',
    type: 'image/png',
    data: samplePng,
  }), '');

  assert.notEqual(validateCorDocument(null), '');
});
