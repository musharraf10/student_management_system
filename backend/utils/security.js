const mongoose = require('mongoose');

/**
 * Escape regex special characters to prevent ReDoS / regex injection
 * @param {string} value
 * @returns {string}
 */
const escapeRegex = (value = '') => {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

/**
 * Build a safe case-insensitive MongoDB regex from untrusted search input
 * @param {string} value
 * @param {number} maxLength
 * @returns {RegExp|null}
 */
const buildSafeSearchRegex = (value, maxLength = 100) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().slice(0, maxLength);
  if (!trimmed) return null;
  return new RegExp(escapeRegex(trimmed), 'i');
};

/**
 * Neutralize spreadsheet formula injection (CWE-1236) for ExcelJS exports
 * Prefixes values starting with =, +, -, @, tab, or CR with a single quote.
 * Numbers and booleans are returned untouched.
 * @param {*} value
 * @returns {*}
 */
const sanitizeExcelCell = (value) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean' || value instanceof Date) {
    return value;
  }
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
};

/**
 * Validate MongoDB ObjectId string
 * @param {*} id
 * @returns {boolean}
 */
const isValidObjectId = (id) => {
  if (!id) return false;
  return mongoose.Types.ObjectId.isValid(String(id));
};

/**
 * Parse pagination parameters safely
 * @param {Object} query - req.query
 * @param {number} defaultLimit
 * @param {number} maxLimit
 */
const getPagination = (query = {}, defaultLimit = 50, maxLimit = 200) => {
  const hasPagination = query.page !== undefined || query.limit !== undefined;
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const rawLimit = parseInt(query.limit, 10);
  const limit = Math.min(maxLimit, Math.max(1, Number.isFinite(rawLimit) ? rawLimit : defaultLimit));
  const skip = (page - 1) * limit;
  return { hasPagination, page, limit, skip };
};

/**
 * Validate optional http/https URL (rejects javascript:, data:, etc.)
 * @param {string} url
 * @returns {boolean}
 */
const isSafeHttpUrl = (url) => {
  if (!url || typeof url !== 'string') return true; // empty allowed for optional fields
  const trimmed = url.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

/**
 * Check buffer magic bytes for .xlsx (ZIP PK\x03\x04)
 * @param {Buffer} buffer
 * @returns {boolean}
 */
const isXlsxBuffer = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  return (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
    (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08)
  );
};

module.exports = {
  escapeRegex,
  buildSafeSearchRegex,
  sanitizeExcelCell,
  isValidObjectId,
  getPagination,
  isSafeHttpUrl,
  isXlsxBuffer,
};
