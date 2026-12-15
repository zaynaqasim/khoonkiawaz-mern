// HTTP helpers: one error format for the whole API, and small input readers.
// Every error response looks like: { "error": "message", "fields": { "fieldName": "message" } }
import mongoose from 'mongoose';

/** Throw this anywhere in a route; the error handler in app.js turns it into a response with that status code. */
export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

/** 422 Unprocessable Content: the request was understood but some fields are invalid. */
export function validationFailed(fields) {
  return new HttpError(422, 'Please fix the highlighted fields.', fields);
}

/** Wraps an async route so a rejected promise reaches the error handler instead of crashing the server. */
export const route = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

/** Read a trimmed string from user input. Anything that is not a string (an object, an array) becomes ''. */
export function str(value, max = 500) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** A valid MongoDB id, or a 404 (a malformed id can never match a document). */
export function objectId(value, what = 'Item') {
  if (typeof value !== 'string' || !mongoose.isValidObjectId(value)) {
    throw new HttpError(404, `${what} not found.`);
  }
  return value;
}

export function clientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim().slice(0, 45);
}

/** Escape text for use inside a regular expression (admin user search). */
export function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** "Ayesha Khan" -> "Ayesha K." so full names are not exposed publicly. */
export function shortName(name = '') {
  const parts = name.trim().split(/\s+/);
  return parts.length < 2 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}
