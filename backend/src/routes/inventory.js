import { Router } from 'express';
import { query, transaction } from '../db.js';
import { wrap, text, number, HttpError } from '../utils/http.js';
import { moveStock } from '../services/stock.js';

const router = Router();

router.post('/adjust', wrap(async (req, res) => {
  const type = req.body.type;
  if (!['in', 'out'].includes(type)) throw new HttpError(400, 'Type must be stock-in or stock-out');
  const productId = number(req.body.productId, 'Product', { min: 1, integer: true });
  const qty = number(req.body.qty, 'Quantity', { min: 1, max: 1_000_000, integer: true });
  const note = text(req.body.note, 'Reason', { required: type === 'out' });
  const stock = await transaction((conn) =>
    moveStock(conn, { productId, userId: req.user.id, type, qty: type === 'in' ? qty : -qty, note }));
  res.json({ stock });
}));

router.get('/history', wrap(async (req, res) => {
  const where = req.query.productId ? 'WHERE m.product_id = ?' : '';
  res.json(await query(
    `SELECT m.*, p.name AS product_name, u.name AS user_name FROM stock_movements m
     JOIN products p ON p.id = m.product_id JOIN users u ON u.id = m.user_id
     ${where} ORDER BY m.created_at DESC, m.id DESC LIMIT 300`,
    req.query.productId ? [req.query.productId] : [],
  ));
}));

export default router;
