const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_COMPLAINTS_LIMIT,
  MAX_COMPLAINTS_LIMIT,
  formatPaginatedComplaints,
  parseComplaintPagination,
} = require('../config/complaintPagination.cjs');

test('parseComplaintPagination applies defaults and rejects invalid bounds', () => {
  assert.deepEqual(parseComplaintPagination({}), {
    limit: DEFAULT_COMPLAINTS_LIMIT,
    offset: 0,
  });

  assert.deepEqual(parseComplaintPagination({ limit: '25', offset: '50' }), {
    limit: 25,
    offset: 50,
  });

  assert.match(parseComplaintPagination({ offset: '-1' }).error, /offset/i);
  assert.match(parseComplaintPagination({ limit: '0' }).error, /limit/i);
  assert.match(parseComplaintPagination({ limit: String(MAX_COMPLAINTS_LIMIT + 1) }).error, /limit/i);
});

test('formatPaginatedComplaints computes total and hasMore accurately', () => {
  const page1 = formatPaginatedComplaints({
    complaints: [{ id: 'CMP-1' }, { id: 'CMP-2' }],
    total: '5',
    limit: 2,
    offset: 0,
  });
  assert.deepEqual(page1, {
    complaints: [{ id: 'CMP-1' }, { id: 'CMP-2' }],
    total: 5,
    limit: 2,
    offset: 0,
    hasMore: true,
  });

  const lastPage = formatPaginatedComplaints({
    complaints: [{ id: 'CMP-5' }],
    total: 5,
    limit: 2,
    offset: 4,
  });
  assert.equal(lastPage.hasMore, false);
});
