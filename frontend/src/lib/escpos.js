/** ESC/POS encoder. Thermal printers use plain ASCII, so the rupee sign is written as "Rs." */
const clean = (s) => String(s ?? '').replace(/₹/g, 'Rs.').normalize('NFKD').replace(/[^\x20-\x7e]/g, '');
const amt = (n) => Number(n).toFixed(2);

export function buildReceipt(invoice, width = 48) {
  const out = [];
  const raw = (...bytes) => out.push(...bytes);
  const line = (s = '') => { for (const ch of clean(s).slice(0, width)) out.push(ch.charCodeAt(0)); out.push(0x0a); };
  const wrap = (s) => (clean(s).match(new RegExp(`.{1,${width}}`, 'g')) || []).forEach(line);
  const pair = (l, r) => {
    const left = clean(l).slice(0, width - clean(r).length - 1);
    line(left + ' '.repeat(width - left.length - clean(r).length) + clean(r));
  };
  const rule = () => line('-'.repeat(width));
  const { store } = invoice;

  raw(0x1b, 0x40);             // initialise
  raw(0x1b, 0x61, 1);          // centre
  raw(0x1b, 0x45, 1); wrap(store.store_name); raw(0x1b, 0x45, 0);
  wrap(store.address);
  if (store.phone) line(`Ph: ${store.phone}`);
  if (store.gstin) line(`GSTIN: ${store.gstin}`);
  if (invoice.status === 'cancelled') line('*** CANCELLED ***');
  raw(0x1b, 0x61, 0);          // left
  rule();
  pair('Invoice', invoice.invoice_no);
  pair('Date', invoice.created_at.slice(0, 16));
  pair('Cashier', invoice.cashier);
  if (invoice.customer_name) pair('Customer', invoice.customer_name);
  rule();
  for (const i of invoice.items) {
    wrap(i.product_name);
    pair(`  ${i.qty} x ${amt(i.price)}${i.discount_pct ? ` -${Number(i.discount_pct)}%` : ''} GST ${Number(i.gst_rate)}%`, amt(i.line_total));
  }
  rule();
  pair('Gross', amt(invoice.gross));
  if (invoice.discount) pair('Discount', `-${amt(invoice.discount)}`);
  pair('Taxable value', amt(invoice.taxable));
  pair('CGST', amt(invoice.cgst));
  pair('SGST', amt(invoice.sgst));
  if (invoice.round_off) pair('Round off', amt(invoice.round_off));
  raw(0x1b, 0x45, 1); pair('TOTAL Rs.', amt(invoice.total)); raw(0x1b, 0x45, 0);
  pair(`Paid by ${invoice.payment_method.toUpperCase()}`, amt(invoice.amount_received));
  if (invoice.amount_received > invoice.total) pair('Change', amt(invoice.amount_received - invoice.total));
  rule();
  raw(0x1b, 0x61, 1); wrap(store.footer);
  raw(0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x42, 0x00); // feed and partial cut
  return new Uint8Array(out);
}
