import { Router } from 'express';
import { query, transaction } from '../db.js';
import { allow, managers } from '../middleware/auth.js';
import { HttpError, wrap, text, number, like } from '../utils/http.js';
import { moveStock } from '../services/stock.js';

const router = Router();
const SELECT = `SELECT p.*, c.name AS category_name FROM products p
                LEFT JOIN categories c ON c.id = p.category_id`;

// Cashiers never receive cost prices.
const present = (user) => (row) => {
  if (user.role !== 'cashier') return row;
  const { purchase_price: _hidden, ...safe } = row;
  return safe;
};

function parse(body) {
  return {
    name: text(body.name, 'Product name', { max: 150 }),
    barcode: text(body.barcode, 'Barcode', { max: 50 }),
    category_id: body.category_id ? number(body.category_id, 'Category', { min: 1, integer: true }) : null,
    unit: text(body.unit || 'pcs', 'Unit', { max: 20 }),
    purchase_price: number(body.purchase_price, 'Purchase price'),
    selling_price: number(body.selling_price, 'Selling price', { min: 0.01 }),
    gst_rate: number(body.gst_rate, 'GST rate', { max: 100 }),
    low_stock_level: number(body.low_stock_level, 'Low-stock level', { integer: true }),
  };
}

router.get('/', wrap(async (req, res) => {
  const where = ['p.active = 1'];
  const params = [];
  if (req.query.search) {
    where.push('(p.name LIKE ? OR p.barcode LIKE ?)');
    params.push(like(req.query.search), like(req.query.search));
  }
  if (req.query.category) {
    where.push('p.category_id = ?');
    params.push(req.query.category);
  }
  if (req.query.lowStock === '1') where.push('p.stock <= p.low_stock_level');
  const rows = await query(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY p.name LIMIT 1000`, params);
  res.json(rows.map(present(req.user)));
}));

router.get('/barcode/:code', wrap(async (req, res) => {
  const [row] = await query(`${SELECT} WHERE p.barcode = ? AND p.active = 1`, [req.params.code]);
  if (!row) throw new HttpError(404, `No product with barcode ${req.params.code}`);
  res.json(present(req.user)(row));
}));

router.post('/', managers, wrap(async (req, res) => {
  const data = parse(req.body);
  const opening = number(req.body.stock || 0, 'Opening stock', { integer: true });
  const id = await transaction(async (conn) => {
    // A deleted product keeps its barcode for history; re-adding it restores the record.
    const [[old]] = await conn.query('SELECT id, stock FROM products WHERE barcode = ? AND active = 0 FOR UPDATE', [data.barcode]);
    let productId = old?.id;
    if (old) await conn.query('UPDATE products SET ?, active = 1 WHERE id = ?', [data, old.id]);
    else productId = (await conn.query('INSERT INTO products SET ?', [data]))[0].insertId;
    const change = opening - (old?.stock ?? 0);
    if (change) await moveStock(conn, { productId, userId: req.user.id, type: 'opening', qty: change, note: 'Opening stock' });
    return productId;
  });
  res.status(201).json({ id });
}));

router.put('/:id', managers, wrap(async (req, res) => {
  const result = await query('UPDATE products SET ? WHERE id = ? AND active = 1', [parse(req.body), req.params.id]);
  if (!result.affectedRows) throw new HttpError(404, 'Product not found');
  res.json({ ok: true });
}));

router.delete('/:id', allow('admin', 'manager'), wrap(async (req, res) => {
  const result = await query('UPDATE products SET active = 0 WHERE id = ? AND active = 1', [req.params.id]);
  if (!result.affectedRows) throw new HttpError(404, 'Product not found');
  res.json({ ok: true });
}));

export default router;
