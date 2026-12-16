import { HttpError } from '../utils/http.js';

/** Changes stock and records history. Must be called inside a transaction. */
export async function moveStock(conn, { productId, userId, type, qty, note = null, createdAt = null }) {
  const [[product]] = await conn.query('SELECT id, name, stock FROM products WHERE id = ? FOR UPDATE', [productId]);
  if (!product) throw new HttpError(404, 'Product not found');
  const balance = product.stock + qty;
  if (balance < 0) throw new HttpError(409, `Not enough stock for ${product.name} (available: ${product.stock})`);
  await conn.query('UPDATE products SET stock = ? WHERE id = ?', [balance, productId]);
  await conn.query(
    `INSERT INTO stock_movements (product_id, user_id, type, qty, balance_after, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, NOW()))`,
    [productId, userId, type, qty, balance, note, createdAt],
  );
  return balance;
}
