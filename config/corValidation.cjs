const COR_ATTACHMENT_PATTERN = /^(data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,)[A-Za-z0-9+/]+={0,2}$/;
const MAX_COR_BASE64_LENGTH = 2.8 * 1024 * 1024;

const SIGNATURES = {
  'image/jpeg': [[0xff, 0xd8, 0xff]],
  'image/png': [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  'image/gif': [[0x47, 0x49, 0x46, 0x38]],
  'application/pdf': [[0x25, 0x50, 0x44, 0x46]],
};

/**
 * Verify the decoded bytes of a base64 data URL start with the file
 * signature matching the declared MIME type (WebP uses a RIFF container).
 */
const hasValidFileSignature = (type, data) => {
  if (typeof data !== 'string') return false;
  const payload = data.slice(data.indexOf(',') + 1);
  let header;
  try {
    header = Buffer.from(payload.slice(0, 24), 'base64');
  } catch {
    return false;
  }
  if (type === 'image/webp') {
    return header.length >= 12
      && header.subarray(0, 4).toString('ascii') === 'RIFF'
      && header.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  const signatures = SIGNATURES[type];
  if (!signatures) return false;
  return signatures.some((signature) => header.length >= signature.length
    && signature.every((byte, index) => header[index] === byte));
};

const validateCorDocument = (document) => {
  if (
    !document
    || typeof document !== 'object'
    || typeof document.name !== 'string'
    || !document.name.trim()
    || document.name.length > 255
    || typeof document.type !== 'string'
    || typeof document.data !== 'string'
    || document.data.length > MAX_COR_BASE64_LENGTH
    || !COR_ATTACHMENT_PATTERN.test(document.data)
    || !document.data.startsWith(`data:${document.type};base64,`)
    || !hasValidFileSignature(document.type, document.data)
  ) {
    return 'Upload a JPEG, PNG, WebP, or PDF COR smaller than 2 MB.';
  }

  return '';
};

module.exports = {
  COR_ATTACHMENT_PATTERN,
  MAX_COR_BASE64_LENGTH,
  hasValidFileSignature,
  validateCorDocument,
};
