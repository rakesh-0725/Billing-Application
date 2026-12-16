import { Router } from 'express';
import { query } from '../db.js';
import { managers } from '../middleware/auth.js';
import { HttpError, wrap, text } from '../utils/http.js';

const router = Router();

router.get('/', wrap(async (_req, res) => {
  res.json(await query(
    `SELECT c.id, c.name, COUNT(p.id) AS products FROM categories c
     LEFT JOIN products p ON p.category_id = c.id AND p.active = 1
     GROUP BY c.id, c.name ORDER BY c.name`,
  ));
}));

router.post('/', managers, wrap(async (req, res) => {
  const result = await query('INSERT INTO categories (name) VALUES (?)', [text(req.body.name, 'Category name', { max: 100 })]);
  res.status(201).json({ id: result.insertId });
}));

router.put('/:id', managers, wrap(async (req, res) => {
  const result = await query('UPDATE categories SET name = ? WHERE id = ?', [text(req.body.name, 'Category name', { max: 100 }), req.params.id]);
  if (!result.affectedRows) throw new HttpError(404, 'Category not found');
  res.json({ ok: true });
}));

router.delete('/:id', managers, wrap(async (req, res) => {
  const result = await query('DELETE FROM categories WHERE id = ?', [req.params.id]);
  if (!result.affectedRows) throw new HttpError(404, 'Category not found');
  res.json({ ok: true });
}));

export default router;
