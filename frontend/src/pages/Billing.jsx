import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Minus, Plus, Trash2, UserPlus } from 'lucide-react';
import { api } from '../lib/api.js';
import { money } from '../lib/format.js';
import { calculateBill } from '../lib/pricing.js';
import { useLoad, useToast, Status, PageHeader, FormModal } from '../components/ui.jsx';
import InvoiceView from '../components/InvoiceView.jsx';
import { CUSTOMER_FIELDS } from './Customers.jsx';

const CameraScanner = lazy(() => import('../components/CameraScanner.jsx'));
const stored = () => {
  try { return JSON.parse(sessionStorage.getItem('cart')) || []; } catch { return []; }
};

export default function Billing() {
  const toast = useToast();
  const products = useLoad(() => api.get('/products'), []);
  const customers = useLoad(() => api.get('/customers'), []);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState(stored);
  const [billDiscount, setBillDiscount] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [method, setMethod] = useState('cash');
  const [received, setReceived] = useState('');
  const [busy, setBusy] = useState(false);
  const [invoice, setInvoice] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [newCustomer, setNewCustomer] = useState(false);
  const searchRef = useRef(null);
  const checkoutRef = useRef(null);

  useEffect(() => { sessionStorage.setItem('cart', JSON.stringify(cart)); }, [cart]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'F2') { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === 'F9') { e.preventDefault(); checkoutRef.current?.click(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const all = products.data || [];
  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((p) => !q || p.name.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q)).slice(0, 30);
  }, [all, search]);

  // Cart lines only store id, qty and discount; price and stock always come from the latest product list.
  const lines = cart.flatMap((c) => {
    const p = all.find((x) => x.id === c.id);
    return p ? [{ ...c, name: p.name, price: p.selling_price, gstRate: p.gst_rate, stock: p.stock }] : [];
  });
  const bill = calculateBill(lines, Number(billDiscount) || 0);
  const change = method === 'cash' && received !== '' ? Number(received) - bill.total : 0;

  function add(product) {
    const inCart = cart.find((c) => c.id === product.id)?.qty || 0;
    if (inCart >= product.stock) return toast.error(`Only ${product.stock} of ${product.name} in stock`);
    setCart((list) => (inCart
      ? list.map((c) => (c.id === product.id ? { ...c, qty: c.qty + 1 } : c))
      : [...list, { id: product.id, qty: 1, discountPct: 0 }]));
  }
  const update = (id, patch) => setCart((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const setQty = (line, qty) => update(line.id, { qty: Math.max(1, Math.min(Math.floor(qty) || 1, line.stock)) });

  function scan(code) {
    const exact = all.find((p) => p.barcode === code.trim());
    const target = exact || (matches.length === 1 ? matches[0] : null);
    if (!target) return toast.error(`No single product matches "${code}"`);
    add(target);
    setSearch('');
  }

  function clear() {
    setCart([]); setBillDiscount(''); setCustomerId(''); setReceived(''); setMethod('cash'); setSearch('');
  }

  async function checkout() {
    if (busy || !lines.length || invoice) return;
    setBusy(true);
    try {
      const created = await api.post('/invoices', {
        items: lines.map((l) => ({ productId: l.id, qty: l.qty, discountPct: l.discountPct })),
        billDiscount: Number(billDiscount) || 0,
        customerId: customerId || null,
        paymentMethod: method,
        amountReceived: received === '' ? undefined : Number(received),
      });
      setInvoice(created);
      clear();
      toast.success(`Invoice ${created.invoice_no} saved`);
      products.reload();
    } catch (err) {
      toast.error(err.message);
      products.reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Billing"><span className="self-center text-xs text-slate-400">F2 search · Enter add · F9 complete sale</span></PageHeader>
      <div className="grid gap-4 xl:grid-cols-[1fr_1.5fr_19rem]">
        <section className="card flex flex-col xl:max-h-[calc(100vh-7.5rem)]">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (search.trim()) scan(search); }}>
            <input ref={searchRef} autoFocus className="input" placeholder="Scan barcode or search product" value={search} onChange={(e) => setSearch(e.target.value)} />
            <button type="button" className="btn-secondary" onClick={() => setScanning(true)} aria-label="Scan with camera"><Camera size={18} /></button>
          </form>
          <Status loading={products.loading && !products.data} error={products.error} onRetry={products.reload} />
          <div className="mt-3 max-h-72 divide-y divide-slate-100 overflow-y-auto xl:max-h-none">
            {matches.map((p) => (
              <button key={p.id} disabled={p.stock === 0} onClick={() => add(p)} className="flex w-full justify-between gap-2 px-2 py-2.5 text-left text-sm hover:bg-teal-50 disabled:opacity-40">
                <span><span className="font-medium">{p.name}</span><span className="block text-xs text-slate-400">{p.barcode} · {p.stock ? `${p.stock} in stock` : 'Out of stock'}</span></span>
                <span className="font-semibold tabular-nums">{money(p.selling_price)}</span>
              </button>
            ))}
            {products.data && !matches.length && <p className="py-6 text-center text-sm text-slate-400">No products found</p>}
          </div>
        </section>

        <section className="card overflow-x-auto">
          <div className="mb-2 flex justify-between">
            <h2 className="font-semibold">Cart ({lines.length})</h2>
            {!!lines.length && <button className="text-sm text-rose-600" onClick={clear}>Clear</button>}
          </div>
          {!lines.length ? <p className="py-16 text-center text-sm text-slate-400">Scan an item to start a bill</p> : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500"><tr><th>Item</th><th>Qty</th><th>Disc %</th><th className="text-right">Amount</th><th /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 pr-2"><div className="font-medium">{l.name}</div><div className="text-xs text-slate-400">{money(l.price)} · GST {l.gstRate}%</div></td>
                    <td className="pr-2">
                      <div className="flex items-center">
                        <button className="icon-btn" aria-label="Decrease" onClick={() => setQty(l, l.qty - 1)}><Minus size={14} /></button>
                        <input className="input !w-14 !px-1 text-center" aria-label={`Quantity of ${l.name}`} type="number" min="1" value={l.qty} onChange={(e) => setQty(l, Number(e.target.value))} />
                        <button className="icon-btn" aria-label="Increase" onClick={() => setQty(l, l.qty + 1)}><Plus size={14} /></button>
                      </div>
                    </td>
                    <td><input className="input !w-16 !px-2" aria-label={`Discount on ${l.name}`} type="number" min="0" max="100" value={l.discountPct || ''} placeholder="0"
                      onChange={(e) => update(l.id, { discountPct: Math.max(0, Math.min(100, Number(e.target.value))) })} /></td>
                    <td className="text-right tabular-nums">{money(l.price * l.qty * (1 - l.discountPct / 100))}</td>
                    <td><button className="icon-btn" aria-label={`Remove ${l.name}`} onClick={() => setCart((c) => c.filter((x) => x.id !== l.id))}><Trash2 size={15} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card h-fit space-y-3 text-sm">
          <div className="flex gap-2">
            <select className="input" aria-label="Customer" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">Walk-in customer</option>
              {(customers.data || []).map((c) => <option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}
            </select>
            <button className="btn-secondary" aria-label="Add customer" onClick={() => setNewCustomer(true)}><UserPlus size={16} /></button>
          </div>
          <label className="block">Bill discount (₹)
            <input className="input mt-1" type="number" min="0" step="0.01" value={billDiscount} onChange={(e) => setBillDiscount(e.target.value)} placeholder="0" />
          </label>
          <dl className="space-y-1 border-y border-slate-200 py-3">
            {[['Gross', bill.gross], ['Discount', -bill.discount], ['Taxable value', bill.taxable], ['CGST', bill.cgst], ['SGST', bill.sgst], ['Round off', bill.roundOff]].map(([k, v]) => (
              <div key={k} className="flex justify-between text-slate-600"><dt>{k}</dt><dd className="tabular-nums">{money(v)}</dd></div>
            ))}
          </dl>
          <div className="flex items-end justify-between"><span className="font-semibold">Total</span><span className="text-3xl font-bold tabular-nums text-teal-700">{money(bill.total)}</span></div>
          <div className="grid grid-cols-3 gap-2">
            {['cash', 'upi', 'card'].map((m) => (
              <button key={m} className={method === m ? 'btn-primary uppercase' : 'btn-secondary uppercase'} onClick={() => setMethod(m)}>{m}</button>
            ))}
          </div>
          {method === 'cash' && (
            <label className="block">Cash received
              <input className="input mt-1" type="number" min="0" value={received} onChange={(e) => setReceived(e.target.value)} placeholder={String(bill.total)} />
              {received !== '' && <span className={`mt-1 block ${change < 0 ? 'text-rose-600' : 'text-teal-700'}`}>{change < 0 ? `Short by ${money(-change)}` : `Change: ${money(change)}`}</span>}
            </label>
          )}
          <button ref={checkoutRef} className="btn-primary w-full !py-3 !text-base" disabled={busy || !lines.length || change < 0} onClick={checkout}>
            {busy ? 'Saving…' : 'Complete sale'}
          </button>
        </section>
      </div>

      {scanning && <Suspense fallback={null}><CameraScanner onClose={() => setScanning(false)} onCode={(c) => { setScanning(false); scan(c); }} /></Suspense>}
      {newCustomer && (
        <FormModal title="New customer" fields={CUSTOMER_FIELDS} initial={{}} onClose={() => setNewCustomer(false)}
          onSubmit={async (v) => { const c = await api.post('/customers', v); await customers.reload(); setCustomerId(String(c.id)); toast.success('Customer added'); }} />
      )}
      {invoice && <InvoiceView invoice={invoice} onClose={() => { setInvoice(null); setTimeout(() => searchRef.current?.focus()); }} />}
    </>
  );
}
