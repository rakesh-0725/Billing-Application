/** Creates the database, tables and sample data. Use --reset to drop and rebuild. */
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { config } from '../src/config.js';
import { pool, query, transaction } from '../src/db.js';
import { createInvoice } from '../src/services/billing.js';
import { moveStock } from '../src/services/stock.js';

const { database, ...server } = config.db;
if (!/^\w+$/.test(database)) throw new Error('DB_NAME may only contain letters, numbers and underscores');

const admin = await mysql.createConnection({
  ...server,
  multipleStatements: true,
  allowPublicKeyRetrieval: true,
});
if (process.argv.includes('--reset')) await admin.query(`DROP DATABASE IF EXISTS \`${database}\``);
await admin.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4`);
await admin.query(`USE \`${database}\``);
const [tables] = await admin.query('SHOW TABLES');
if (tables.length) {
  console.log(`Database "${database}" already has tables. Run "npm run db:setup -- --reset" to erase and rebuild it.`);
  await admin.end();
  await pool.end();
  process.exit(0);
}
await admin.query(await readFile(new URL('../../database/schema.sql', import.meta.url), 'utf8'));
await admin.end();

await query('INSERT INTO settings SET ?', [{
  id: 1, store_name: 'Sri Murugan Department Store', address: '12, Anna Salai, Chennai - 600002',
  phone: '044-4000 1234', gstin: '33ABCDE1234F1Z5', footer: 'Thank you for shopping with us!',
}]);

for (const [name, username, password, role] of [
  ['Store Admin', 'admin', 'Admin@123', 'admin'],
  ['Priya Manager', 'manager', 'Manager@123', 'manager'],
  ['Arun Cashier', 'cashier', 'Cashier@123', 'cashier'],
]) {
  await query('INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, ?)',
    [name, username, await bcrypt.hash(password, 10), role]);
}

// [name, category, unit, cost, price (incl. GST), GST %, opening stock, low level]
const categories = ['Grocery', 'Dairy', 'Beverages', 'Snacks', 'Personal Care', 'Household', 'Stationery'];
for (const c of categories) await query('INSERT INTO categories (name) VALUES (?)', [c]);
const products = [
  ['Ponni Rice 5 kg', 0, 'bag', 290, 360, 5, 160, 15], ['Toor Dal 1 kg', 0, 'pkt', 130, 165, 5, 180, 20],
  ['Sugar 1 kg', 0, 'pkt', 40, 50, 5, 200, 25], ['Sunflower Oil 1 L', 0, 'btl', 125, 155, 5, 170, 20],
  ['Iodised Salt 1 kg', 0, 'pkt', 18, 28, 0, 150, 15], ['Wheat Flour 1 kg', 0, 'pkt', 42, 58, 5, 140, 20],
  ['Milk 500 ml', 1, 'pkt', 24, 28, 0, 220, 30], ['Curd 400 g', 1, 'cup', 28, 38, 5, 130, 20],
  ['Butter 100 g', 1, 'pcs', 48, 62, 5, 110, 15], ['Paneer 200 g', 1, 'pcs', 72, 95, 5, 90, 10],
  ['Tea Powder 250 g', 2, 'pkt', 95, 130, 5, 120, 15], ['Filter Coffee 200 g', 2, 'pkt', 110, 150, 5, 100, 15],
  ['Mango Drink 1 L', 2, 'btl', 48, 70, 40, 130, 20], ['Mineral Water 1 L', 2, 'btl', 10, 20, 18, 250, 40],
  ['Marie Biscuits', 3, 'pkt', 22, 30, 18, 210, 30], ['Potato Chips 90 g', 3, 'pkt', 28, 40, 18, 160, 25],
  ['Mixture 200 g', 3, 'pkt', 38, 55, 5, 120, 20], ['Bath Soap 100 g', 4, 'pcs', 26, 40, 5, 180, 25],
  ['Shampoo 180 ml', 4, 'btl', 90, 135, 5, 90, 12], ['Toothpaste 150 g', 4, 'pcs', 68, 99, 5, 140, 20],
  ['Detergent Powder 1 kg', 5, 'pkt', 92, 130, 18, 120, 15], ['Dishwash Bar', 5, 'pcs', 16, 25, 18, 150, 25],
  ['Floor Cleaner 1 L', 5, 'btl', 105, 160, 18, 70, 10], ['Notebook 200 pages', 6, 'pcs', 32, 50, 0, 130, 20],
  ['Ball Pen Blue', 6, 'pcs', 5, 10, 18, 300, 50], ['Glue Stick 15 g', 6, 'pcs', 18, 30, 18, 60, 10],
];
const users = await query('SELECT id, role FROM users ORDER BY id');
const daysAgo = (n, time = '10:00:00') =>
  `${new Date(Date.now() + 5.5 * 3600_000 - n * 86400_000).toISOString().slice(0, 10)} ${time}`;

for (const [i, [name, cat, unit, cost, price, gst, stock, low]] of products.entries()) {
  const body = 890100000000 + i + 1; // 12 digits + EAN-13 check digit
  const sum = String(body).split('').reduce((s, d, k) => s + Number(d) * (k % 2 ? 3 : 1), 0);
  const result = await query('INSERT INTO products SET ?', [{
    name, barcode: `${body}${(10 - (sum % 10)) % 10}`, category_id: cat + 1, unit,
    purchase_price: cost, selling_price: price, gst_rate: gst, low_stock_level: low,
  }]);
  await transaction((conn) => moveStock(conn, {
    productId: result.insertId, userId: users[0].id, type: 'opening', qty: stock, note: 'Opening stock', createdAt: daysAgo(46),
  }));
}

const customers = [['Karthik R', '9876500001'], ['Divya S', '9876500002'], ['Mohammed Irfan', '9876500003'],
  ['Lakshmi N', '9876500004'], ['John Peter', '9876500005'], ['Meena K', '9876500006']];
for (const [name, phone] of customers) await query('INSERT INTO customers (name, phone, address) VALUES (?, ?, ?)', [name, phone, 'Chennai']);

// 45 days of past sales, created through the real billing service (fixed random seed).
let seed = 7;
const rand = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
const clock = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(11, 19);
for (let day = 45; day >= 0; day--) {
  const bills = 2 + rand(4);
  const times = Array.from({ length: bills }, () => `${String(9 + rand(12)).padStart(2, '0')}:${String(rand(60)).padStart(2, '0')}:00`)
    .map((t) => (day === 0 && t > clock ? clock : t)).sort(); // never in the future
  for (const time of times) {
    const picked = new Set();
    for (let k = 1 + rand(5); k > 0; k--) picked.add(1 + rand(products.length));
    await createInvoice({
      items: [...picked].map((productId) => ({ productId, qty: 1 + rand(3) })),
      paymentMethod: ['cash', 'upi', 'card'][rand(3)],
      customerId: rand(3) === 0 ? 1 + rand(customers.length) : null,
    }, users[rand(3) ? 2 : 1], { createdAt: daysAgo(day, time) });
  }
}
// Put a few items below their low-stock level so alerts have something to show.
for (const [productId, keep] of [[10, 6], [23, 4], [26, 0]]) {
  await transaction(async (conn) => {
    const [[p]] = await conn.query('SELECT stock FROM products WHERE id = ?', [productId]);
    if (p.stock > keep) await moveStock(conn, { productId, userId: users[0].id, type: 'out', qty: keep - p.stock, note: 'Stock count correction' });
  });
}

console.log('Database ready.\n  admin / Admin@123\n  manager / Manager@123\n  cashier / Cashier@123');
await pool.end();
