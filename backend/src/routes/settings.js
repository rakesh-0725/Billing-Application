import { Router } from 'express';
import { query } from '../db.js';
import { allow } from '../middleware/auth.js';
import { wrap, text } from '../utils/http.js';

const router = Router();

router.get('/', wrap(async (_req, res) => res.json((await query('SELECT * FROM settings WHERE id = 1'))[0])));

router.put('/', allow('admin'), wrap(async (req, res) => {
  const b = req.body;
  await query('UPDATE settings SET ? WHERE id = 1', [{
    store_name: text(b.store_name, 'Store name', { max: 100 }),
    address: text(b.address, 'Address', { required: false }) ?? '',
    phone: text(b.phone, 'Phone', { max: 30, required: false }) ?? '',
    gstin: text(b.gstin, 'GSTIN', { max: 20, required: false }) ?? '',
    footer: text(b.footer, 'Footer', { required: false }) ?? '',
  }]);
  res.json({ ok: true });
}));

export default router;
