import { Router } from 'express';
import { query } from '../db.js';
import { managers } from '../middleware/auth.js';
import { createInvoice, cancelInvoice } from '../services/billing.js';
import { HttpError, wrap, like, dateRange } from '../utils/http.js';

const router = Router();

export async function loadInvoice(id) {
  const [invoice] = await query(
    `SELECT i.*, u.name AS cashier, c.name AS customer_name, c.phone AS customer_phone
     FROM invoices i JOIN users u ON u.id = i.user_id LEFT JOIN customers c ON c.id = i.customer_id
     WHERE i.id = ?`,
    [id],
  );
  if (!invoice) throw new HttpError(404, 'Invoice not found');
  invoice.items = await query(
    `SELECT product_id, product_name, qty, price, discount_pct, gst_rate, taxable, gst_amount, line_total
     FROM invoice_items WHERE invoice_id = ? ORDER BY id`,
    [id],
  );
  invoice.store = (await query('SELECT * FROM settings WHERE id = 1'))[0];
  return invoice;
}

router.get('/', wrap(async (req, res) => {
  const where = ['1 = 1'];
  const params = [];
  if (req.user.role === 'cashier') { where.push('i.user_id = ?'); params.push(req.user.id); }
  if (req.query.search) {
    const s = like(req.query.search);
    where.push('(i.invoice_no LIKE ? OR c.name LIKE ? OR c.phone LIKE ?)');
    params.push(s, s, s);
  }
  if (req.query.from || req.query.to) {
    const { from, to } = dateRange(req.query);
    where.push('i.created_at >= ? AND i.created_at < ? + INTERVAL 1 DAY');
    params.push(from, to);
  }
  res.json(await query(
    `SELECT i.id, i.invoice_no, i.total, i.status, i.payment_method, i.created_at,
            u.name AS cashier, c.name AS customer_name
     FROM invoices i JOIN users u ON u.id = i.user_id LEFT JOIN customers c ON c.id = i.customer_id
     WHERE ${where.join(' AND ')} ORDER BY i.created_at DESC, i.id DESC LIMIT 300`,
    params,
  ));
}));

router.get('/:id', wrap(async (req, res) => {
  const invoice = await loadInvoice(req.params.id);
  if (req.user.role === 'cashier' && invoice.user_id !== req.user.id) {
    throw new HttpError(403, 'You can only view your own bills');
  }
  res.json(invoice);
}));

router.post('/', wrap(async (req, res) => {
  const id = await createInvoice(req.body, req.user);
  res.status(201).json(await loadInvoice(id));
}));

router.post('/:id/cancel', managers, wrap(async (req, res) => {
  await cancelInvoice(req.params.id, req.user);
  res.json({ ok: true });
}));

export default router;
