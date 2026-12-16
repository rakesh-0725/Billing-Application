/** End-to-end API tests. They use a separate "<DB_NAME>_test" database that is rebuilt each run. */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import 'dotenv/config';

process.env.DB_NAME = `${process.env.DB_NAME || 'dept_store'}_test`;
execFileSync('node', ['scripts/setup-db.js', '--reset'], { env: process.env, stdio: 'ignore' });
const { app } = await import('../src/app.js');
const { pool } = await import('../src/db.js');
const { calculateBill } = await import('../src/services/pricing.js');

let server, base;
const tokens = {};
async function api(path, { role = 'admin', method = 'GET', body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(role && { Authorization: `Bearer ${tokens[role]}` }) },
    body: body && JSON.stringify(body),
  });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, data: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
}
const stockOf = async (id) => (await api('/products')).data.find((p) => p.id === id).stock;

before(async () => {
  server = app.listen(0);
  base = `http://localhost:${server.address().port}/api`;
  for (const [role, password] of [['admin', 'Admin@123'], ['manager', 'Manager@123'], ['cashier', 'Cashier@123']]) {
    const res = await api('/auth/login', { role: null, method: 'POST', body: { username: role, password } });
    assert.equal(res.status, 200);
    tokens[role] = res.data.token;
  }
});
after(async () => { server.close(); await pool.end(); });

test('pricing: inclusive GST, discounts and rounding reconcile', () => {
  const bill = calculateBill([
    { price: 118, qty: 2, gstRate: 18, discountPct: 10 },
    { price: 105, qty: 1, gstRate: 5 },
  ], 17.4);
  assert.equal(bill.total, 300);
  assert.equal(bill.discount, 41);
  const paise = (n) => Math.round(n * 100);
  assert.equal(paise(bill.taxable) + paise(bill.cgst) + paise(bill.sgst) + paise(bill.roundOff), paise(bill.total));
});

test('authentication and roles', async () => {
  assert.equal((await api('/products', { role: null })).status, 401);
  assert.equal((await api('/auth/login', { role: null, method: 'POST', body: { username: 'admin', password: 'no' } })).status, 401);
  assert.equal((await api('/users', { role: 'manager' })).status, 403);
  for (const path of ['/reports/sales', '/inventory/history']) assert.equal((await api(path, { role: 'cashier' })).status, 403);
  assert.equal((await api('/products', { role: 'cashier' })).data[0].purchase_price, undefined);
});

test('product and category CRUD', async () => {
  const cat = await api('/categories', { method: 'POST', body: { name: 'Toys' } });
  assert.equal(cat.status, 201);
  const product = { name: 'Toy Car', barcode: 'TOY-1', category_id: cat.data.id, purchase_price: 50, selling_price: 90, gst_rate: 18, low_stock_level: 2, stock: 5 };
  const created = await api('/products', { method: 'POST', body: product });
  assert.equal(created.status, 201);
  assert.equal((await api('/products', { method: 'POST', body: product })).status, 409);
  assert.equal((await api('/products/barcode/TOY-1')).data.stock, 5);
  assert.equal((await api(`/products/${created.data.id}`, { method: 'PUT', body: { ...product, selling_price: 95 } })).status, 200);
  assert.equal((await api('/products?search=toy')).data[0].selling_price, 95);
  assert.equal((await api(`/products/${created.data.id}`, { method: 'DELETE' })).status, 200);
  assert.equal((await api('/products/barcode/TOY-1')).status, 404);
  assert.equal((await api('/products', { method: 'POST', body: product })).status, 201, 'deleted barcode can be re-added');
  assert.equal((await api(`/categories/${cat.data.id}`, { method: 'PUT', body: { name: 'Games' } })).status, 200);
  assert.equal((await api(`/categories/${cat.data.id}`, { method: 'DELETE' })).status, 200);
});

test('billing deducts stock, rejects overselling atomically, and cancel restores', async () => {
  const before1 = await stockOf(1);
  const before2 = await stockOf(2);
  const fail = await api('/invoices', { role: 'cashier', method: 'POST', body: { paymentMethod: 'cash', items: [{ productId: 1, qty: 1 }, { productId: 2, qty: 9999 }] } });
  assert.equal(fail.status, 409);
  assert.equal(await stockOf(1), before1, 'rolled back');
  assert.equal((await api('/invoices', { method: 'POST', body: { paymentMethod: 'cash', amountReceived: 1, items: [{ productId: 1, qty: 1 }] } })).status, 400);
  assert.equal((await api('/invoices', { method: 'POST', body: { paymentMethod: 'cash', items: [] } })).status, 400);

  const sale = await api('/invoices', { role: 'cashier', method: 'POST', body: { paymentMethod: 'cash', amountReceived: 2000, customerId: 1, items: [{ productId: 1, qty: 2, discountPct: 5 }, { productId: 2, qty: 1 }] } });
  assert.equal(sale.status, 201);
  assert.match(sale.data.invoice_no, /^INV-\d{8}-\d{5}$/);
  assert.equal(sale.data.total, 849);
  assert.equal(await stockOf(1), before1 - 2);
  const history = await api('/customers/1/history');
  assert.ok(history.data.invoices.some((i) => i.id === sale.data.id));
  assert.equal((await api(`/invoices/${sale.data.id}/cancel`, { role: 'cashier', method: 'POST' })).status, 403);
  assert.equal((await api(`/invoices/${sale.data.id}/cancel`, { role: 'manager', method: 'POST' })).status, 200);
  assert.equal((await api(`/invoices/${sale.data.id}/cancel`, { method: 'POST' })).status, 409);
  assert.equal(await stockOf(1), before1);
  assert.equal(await stockOf(2), before2);
});

test('two tills cannot sell the same last units', async () => {
  const { data } = await api('/products', { method: 'POST', body: { name: 'Last One', barcode: 'LAST', purchase_price: 1, selling_price: 2, gst_rate: 0, low_stock_level: 0, stock: 1 } });
  const body = { paymentMethod: 'upi', items: [{ productId: data.id, qty: 1 }] };
  const results = await Promise.all([api('/invoices', { method: 'POST', body }), api('/invoices', { method: 'POST', body })]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
});

test('inventory stock in and out with history', async () => {
  const start = await stockOf(3);
  assert.equal((await api('/inventory/adjust', { method: 'POST', body: { productId: 3, type: 'in', qty: 10 } })).data.stock, start + 10);
  assert.equal((await api('/inventory/adjust', { method: 'POST', body: { productId: 3, type: 'out', qty: 4, note: 'Damaged' } })).data.stock, start + 6);
  assert.equal((await api('/inventory/adjust', { method: 'POST', body: { productId: 3, type: 'out', qty: 100000, note: 'x' } })).status, 409);
  assert.equal((await api('/inventory/history?productId=3')).data[0].note, 'Damaged');
});

test('customer CRUD', async () => {
  const body = { name: 'Test User', phone: '9000000000', email: 't@example.com' };
  const c = await api('/customers', { role: 'cashier', method: 'POST', body });
  assert.equal(c.status, 201);
  assert.equal((await api(`/customers/${c.data.id}`, { method: 'PUT', body: { ...body, name: 'Renamed' } })).status, 200);
  assert.equal((await api('/customers?search=9000000000')).data[0].name, 'Renamed');
  assert.equal((await api(`/customers/${c.data.id}`, { role: 'cashier', method: 'DELETE' })).status, 403);
  assert.equal((await api(`/customers/${c.data.id}`, { method: 'DELETE' })).status, 200);
});

test('dashboard, reports and exports', async () => {
  for (const role of ['admin', 'cashier']) assert.equal((await api('/dashboard', { role })).data.trend.length, 14);
  for (const type of ['sales', 'profit', 'inventory']) {
    for (const group of ['daily', 'weekly', 'monthly']) {
      const res = await api(`/reports/${type}?from=2020-01-01&group=${group}`);
      assert.equal(res.status, 200);
      assert.ok(res.data.rows.length);
    }
    assert.equal((await api(`/reports/${type}?format=xlsx`)).data.subarray(0, 2).toString(), 'PK');
    assert.equal((await api(`/reports/${type}?format=pdf`)).data.subarray(0, 4).toString(), '%PDF');
  }
});

test('users and settings', async () => {
  const user = { name: 'New', username: 'newbie', role: 'cashier', password: 'Password1' };
  const created = await api('/users', { method: 'POST', body: user });
  assert.equal(created.status, 201);
  tokens.newbie = (await api('/auth/login', { role: null, method: 'POST', body: user })).data.token;
  assert.equal((await api('/auth/password', { role: 'newbie', method: 'PUT', body: { currentPassword: 'Password1', newPassword: 'Password2' } })).status, 200);
  await api(`/users/${created.data.id}`, { method: 'PUT', body: { ...user, password: '', active: false } });
  assert.equal((await api('/dashboard', { role: 'newbie' })).status, 401);
  const settings = (await api('/settings')).data;
  assert.equal((await api('/settings', { method: 'PUT', body: settings })).status, 200);
  assert.equal((await api('/settings', { role: 'manager', method: 'PUT', body: settings })).status, 403);
});
