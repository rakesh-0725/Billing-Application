import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import { query } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { HttpError, wrap, text } from '../utils/http.js';

const router = Router();
const limiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  skipSuccessfulRequests: true,
  message: { error: 'Too many failed attempts. Try again in 15 minutes' },
});

router.post('/login', limiter, wrap(async (req, res) => {
  const username = text(req.body.username, 'Username', { max: 50 });
  const password = String(req.body.password ?? '');
  const [user] = await query('SELECT * FROM users WHERE username = ? AND active = 1', [username]);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new HttpError(401, 'Incorrect username or password');
  }
  const token = jwt.sign({ id: user.id }, config.jwtSecret, { expiresIn: '12h' });
  res.json({ token, user: { id: user.id, name: user.name, username: user.username, role: user.role } });
}));

router.get('/me', authenticate, (req, res) => res.json(req.user));

router.put('/password', authenticate, wrap(async (req, res) => {
  const { currentPassword = '', newPassword = '' } = req.body;
  if (String(newPassword).length < 8) throw new HttpError(400, 'New password must be at least 8 characters');
  const [row] = await query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!(await bcrypt.compare(String(currentPassword), row.password_hash))) {
    throw new HttpError(400, 'Current password is incorrect');
  }
  await query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(String(newPassword), 10), req.user.id]);
  res.json({ ok: true });
}));

export default router;
