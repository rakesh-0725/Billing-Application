import { randomUUID } from 'node:crypto';
import { transaction } from '../db.js';
import { HttpError, number } from '../utils/http.js';
import { calculateBill } from './pricing.js';
import { moveStock } from './stock.js';

/** Creates an invoice and deducts stock atomically. Prices always come from the database. */
export async function createInvoice(body, user, { createdAt = null } = {}) {
  if (!Array.isArray(body.items) || !body.items.length) throw new HttpError(400, 'The cart is empty');
  if (body.items.length > 200) throw new HttpError(400, 'A bill can have at most 200 lines');
  const method = body.paymentMethod;
  if (!['cash', 'card', 'upi'].includes(method)) throw new HttpError(400, 'Choose a payment method');

  const requested = body.items.map((i) => ({
    productId: number(i.productId, 'Product', { min: 1, integer: true }),
    qty: number(i.qty, 'Quantity', { min: 1, max: 10000, integer: true }),
    discountPct: number(i.discountPct || 0, 'Item discount', { max: 100 }),
  }));
  if (new Set(requested.map((i) => i.productId)).size !== requested.length) {
    throw new HttpError(400, 'Each product should appear only once in a bill');
  }
  // Lock rows in a consistent order so two tills cannot deadlock each other.
  requested.sort((a, b) => a.productId - b.productId);
  const billDiscount = number(body.billDiscount || 0, 'Bill discount');

  return transaction(async (conn) => {
    const lines = [];
    for (const item of requested) {
      const [[p]] = await conn.query('SELECT * FROM products WHERE id = ? AND active = 1 FOR UPDATE', [item.productId]);
      if (!p) throw new HttpError(404, 'A product in the cart is no longer available');
      lines.push({ ...item, name: p.name, price: p.selling_price, cost: p.purchase_price, gstRate: p.gst_rate });
    }
    const bill = calculateBill(lines, billDiscount);
    const received = method === 'cash'
      ? number(body.amountReceived ?? bill.total, 'Amount received')
      : bill.total;
    if (received < bill.total) throw new HttpError(400, 'Amount received is less than the bill total');

    let customerId = null;
    if (body.customerId) {
      const [[c]] = await conn.query('SELECT id FROM customers WHERE id = ?', [body.customerId]);
      if (!c) throw new HttpError(404, 'Customer not found');
      customerId = c.id;
    }

    const [result] = await conn.query(
      `INSERT INTO invoices (invoice_no, customer_id, user_id, gross, discount, taxable, cgst, sgst, round_off,
                             total, payment_method, amount_received, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, NOW()))`,
      [randomUUID().slice(0, 30), customerId, user.id, bill.gross, bill.discount, bill.taxable, bill.cgst,
        bill.sgst, bill.roundOff, bill.total, method, received, createdAt],
    );
    const id = result.insertId;
    await conn.query(
      "UPDATE invoices SET invoice_no = CONCAT('INV-', DATE_FORMAT(created_at, '%Y%m%d'), '-', LPAD(id, 5, '0')) WHERE id = ?",
      [id],
    );
    for (const l of bill.items) {
      await conn.query(
        `INSERT INTO invoice_items (invoice_id, product_id, product_name, qty, price, purchase_price,
                                    discount_pct, gst_rate, taxable, gst_amount, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, l.productId, l.name, l.qty, l.price, l.cost, l.discountPct, l.gstRate, l.taxable, l.gst, l.lineTotal],
      );
      await moveStock(conn, { productId: l.productId, userId: user.id, type: 'sale', qty: -l.qty, note: `Invoice #${id}`, createdAt });
    }
    return id;
  });
}

/** Cancels a bill and returns its items to stock. */
export async function cancelInvoice(id, user) {
  await transaction(async (conn) => {
    const [[inv]] = await conn.query('SELECT id, invoice_no, status FROM invoices WHERE id = ? FOR UPDATE', [id]);
    if (!inv) throw new HttpError(404, 'Invoice not found');
    if (inv.status === 'cancelled') throw new HttpError(409, 'This invoice is already cancelled');
    const [items] = await conn.query('SELECT product_id, qty FROM invoice_items WHERE invoice_id = ? ORDER BY product_id', [id]);
    for (const i of items) {
      await moveStock(conn, { productId: i.product_id, userId: user.id, type: 'return', qty: i.qty, note: `Cancelled ${inv.invoice_no}` });
    }
    await conn.query("UPDATE invoices SET status = 'cancelled' WHERE id = ?", [id]);
  });
}
