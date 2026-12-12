const DEFAULT_COMPLAINTS_LIMIT = 100;
const MAX_COMPLAINTS_LIMIT = 200;
const MAX_COMPLAINTS_OFFSET = 1000000;

const parseComplaintPagination = (query = {}) => {
  const offset = query.offset === undefined ? 0 : Number(query.offset);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > MAX_COMPLAINTS_OFFSET) {
    return { error: 'Complaint offset must be between 0 and 1,000,000.' };
  }

  const limit = query.limit === undefined ? DEFAULT_COMPLAINTS_LIMIT : Number(query.limit);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_COMPLAINTS_LIMIT) {
    return { error: `Complaint limit must be between 1 and ${MAX_COMPLAINTS_LIMIT}.` };
  }

  return { limit, offset };
};

const formatPaginatedComplaints = ({ complaints, total, limit, offset }) => {
  const numericTotal = Number(total);
  return {
    complaints,
    total: numericTotal,
    limit,
    offset,
    hasMore: offset + complaints.length < numericTotal,
  };
};

module.exports = {
  DEFAULT_COMPLAINTS_LIMIT,
  MAX_COMPLAINTS_LIMIT,
  MAX_COMPLAINTS_OFFSET,
  formatPaginatedComplaints,
  parseComplaintPagination,
};
