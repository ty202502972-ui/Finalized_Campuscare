const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildWhere,
  csvCell,
  MAX_EXPORT_ROWS,
} = require('../routes/AnalyticsRoutes.cjs');

test('analytics filters reject invalid ranges and statuses', () => {
  assert.equal(buildWhere({ start: '2026-02-02', end: '2026-02-01' }).error, 'End date cannot be earlier than start date.');
  assert.equal(buildWhere({ status: 'not-a-status' }).error, 'Unknown status.');
  assert.equal(buildWhere({ start: '2026-13-40' }).error, 'Invalid start date.');
});

test('analytics search stays parameterized and escapes LIKE wildcards', () => {
  const result = buildWhere({ search: '100%_safe' });

  assert.equal(result.error, undefined);
  assert.match(result.sql, /ILIKE \$1/);
  assert.equal(result.sql.includes('100%_safe'), false);
  assert.deepEqual(result.params, ['%100\\%\\_safe%']);
});

test('CSV cells neutralize spreadsheet formulas and export cap is explicit', () => {
  assert.equal(csvCell('=1+1'), "'=1+1");
  assert.equal(csvCell('plain, text'), '"plain, text"');
  assert.equal(MAX_EXPORT_ROWS, 50000);
});
