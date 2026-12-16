import { Router } from 'express';
import { query } from '../db.js';
import { managers } from '../middleware/auth.js';
import { HttpError, wrap, text, like } from '../utils/http.js';

const router = Router();

function parse(body) {
  const phone = text(body.phone, 'Phone', { max: 15 });
  if (!/^\+?\d{7,14}$/.test(phone)) throw new HttpError(400, 'Enter a valid phone number (digits only)');
  const email = text(body.email, 'Email', { max: 120, required: false });
  if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Enter a valid email address');
  return { name: text(body.name, 'Name', { max: 100 }), phone, email, address: text(body.address, 'Address', { required: false }) };
}

router.get('/', wrap(async (req, res) => {
  const search = req.query.search ? like(req.query.search) : '%';
  res.json(await query(
    `SELECT c.*, COUNT(i.id) AS bills, COALESCE(SUM(i.total), 0) AS spent
     FROM customers c LEFT JOIN invoices i ON i.customer_id = c.id AND i.status = 'paid'
     WHERE c.name LIKE ? OR c.phone LIKE ?
     GROUP BY c.id, c.name, c.phone, c.email, c.address, c.created_at ORDER BY c.name LIMIT 500`,
    [search, search],
  ));
}));

router.get('/:id/history', wrap(async (req, res) => {
  const [customer] = await query('SELECT * FROM customers WHERE id = ?', [req.params.id]);
  if (!customer) throw new HttpError(404, 'Customer not found');
  const invoices = await query(
    `SELECT id, invoice_no, total, status, payment_method, created_at FROM invoices
     WHERE customer_id = ? ORDER BY created_at DESC LIMIT 200`,
    [customer.id],
  );
  res.json({ customer, invoices });
}));

router.post('/', wrap(async (req, res) => {
  const data = parse(req.body);
  const result = await query('INSERT INTO customers SET ?', [data]);
  res.status(201).json({ id: result.insertId, ...data });
}));

router.put('/:id', wrap(async (req, res) => {
  const result = await query('UPDATE customers SET ? WHERE id = ?', [parse(req.body), req.params.id]);
  if (!result.affectedRows) throw new HttpError(404, 'Customer not found');
  res.json({ ok: true });
}));

router.delete('/:id', managers, wrap(async (req, res) => {
  const result = await query('DELETE FROM customers WHERE id = ?', [req.params.id]);
  if (!result.affectedRows) throw new HttpError(404, 'Customer not found');
  res.json({ ok: true });
}));

export default router;
