import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db.js';
import { HttpError, wrap } from '../utils/http.js';

export const authenticate = wrap(async (req, _res, next) => {
  const token = req.headers.authorization?.replace(/^Bearer /, '');
  if (!token) throw new HttpError(401, 'Please sign in');
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'Your session has expired. Please sign in again');
  }
  // Re-read the user so deactivation and role changes apply immediately.
  const [user] = await query('SELECT id, name, username, role FROM users WHERE id = ? AND active = 1', [payload.id]);
  if (!user) throw new HttpError(401, 'This account is no longer active');
  req.user = user;
  next();
});

export const allow = (...roles) => (req, _res, next) =>
  roles.includes(req.user.role) ? next() : next(new HttpError(403, 'You do not have permission to do this'));

export const managers = allow('admin', 'manager');
