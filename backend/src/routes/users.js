import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { HttpError, wrap, text } from '../utils/http.js';

const router = Router();
const ROLES = ['admin', 'manager', 'cashier'];

async function parse(body, { isNew }) {
  if (!ROLES.includes(body.role)) throw new HttpError(400, 'Choose a valid role');
  const data = {
    name: text(body.name, 'Name', { max: 100 }),
    username: text(body.username, 'Username', { max: 50 }),
    role: body.role,
    active: body.active === false || body.active === 0 ? 0 : 1,
  };
  if (isNew || body.password) {
    if (String(body.password ?? '').length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
    data.password_hash = await bcrypt.hash(String(body.password), 10);
  }
  return data;
}

router.get('/', wrap(async (_req, res) => {
  res.json(await query('SELECT id, name, username, role, active, created_at FROM users ORDER BY name'));
}));

router.post('/', wrap(async (req, res) => {
  const result = await query('INSERT INTO users SET ?', [await parse(req.body, { isNew: true })]);
  res.status(201).json({ id: result.insertId });
}));

router.put('/:id', wrap(async (req, res) => {
  const data = await parse(req.body, { isNew: false });
  if (Number(req.params.id) === req.user.id && (data.role !== 'admin' || !data.active)) {
    throw new HttpError(400, 'You cannot remove your own admin access');
  }
  const result = await query('UPDATE users SET ? WHERE id = ?', [data, req.params.id]);
  if (!result.affectedRows) throw new HttpError(404, 'User not found');
  res.json({ ok: true });
}));

export default router;
