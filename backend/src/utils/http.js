export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Wraps async route handlers so thrown errors reach the error middleware. */
export const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

export function text(value, label, { max = 255, required = true } = {}) {
  const v = String(value ?? '').trim();
  if (!v) {
    if (required) throw new HttpError(400, `${label} is required`);
    return null;
  }
  if (v.length > max) throw new HttpError(400, `${label} must be at most ${max} characters`);
  return v;
}

export function number(value, label, { min = 0, max = 10_000_000, integer = false } = {}) {
  const v = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isFinite(v)) {
    throw new HttpError(400, `${label} must be a number`);
  }
  if (integer && !Number.isInteger(v)) throw new HttpError(400, `${label} must be a whole number`);
  if (v < min || v > max) throw new HttpError(400, `${label} must be between ${min} and ${max}`);
  return v;
}

export function dateRange(q) {
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  const valid = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
  const from = valid(q.from) ? q.from : `${today.slice(0, 8)}01`;
  const to = valid(q.to) ? q.to : today;
  if (from > to) throw new HttpError(400, '"From" date must not be after "To" date');
  return { from, to, today };
}

export const like = (s) => `%${String(s).replace(/[\\%_]/g, '\\$&')}%`;
