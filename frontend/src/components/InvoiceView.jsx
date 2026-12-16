import { useState } from 'react';
import { Printer } from 'lucide-react';
import { Modal, PrintPortal, useToast } from './ui.jsx';
import { money, dateTime } from '../lib/format.js';
import { buildReceipt } from '../lib/escpos.js';
import { PRINTERS } from '../lib/printers.js';

function Invoice({ inv, compact }) {
  const { store } = inv;
  const totals = [
    ['Gross amount', inv.gross], inv.discount ? ['Discount', -inv.discount] : null, ['Taxable value', inv.taxable],
    ['CGST', inv.cgst], ['SGST', inv.sgst], inv.round_off ? ['Round off', inv.round_off] : null,
  ].filter(Boolean);
  return (
    <div className={compact ? 'receipt-80' : 'text-sm'}>
      <div className="text-center">
        <div className="text-base font-bold">{store.store_name}</div>
        <div>{store.address}</div>
        <div>{store.phone && `Ph: ${store.phone}`} {store.gstin && ` GSTIN: ${store.gstin}`}</div>
        <div className="mt-1 font-semibold">TAX INVOICE{inv.status === 'cancelled' && ' (CANCELLED)'}</div>
      </div>
      <div className="my-2 flex flex-wrap justify-between gap-x-4 border-y border-dashed border-slate-400 py-1">
        <span>{inv.invoice_no}</span><span>{dateTime(inv.created_at)}</span>
        <span>Cashier: {inv.cashier}</span>
        <span>Customer: {inv.customer_name ? `${inv.customer_name} (${inv.customer_phone})` : 'Walk-in'}</span>
      </div>
      <table className="w-full">
        <thead><tr className="border-b border-slate-400 text-left">
          <th>Item</th><th className="text-right">Qty</th><th className="text-right">Rate</th>
          {!compact && <><th className="text-right">Disc %</th><th className="text-right">GST %</th></>}
          <th className="text-right">Amount</th>
        </tr></thead>
        <tbody>
          {inv.items.map((i) => (
            <tr key={i.product_id} className="align-top">
              <td>{i.product_name}{compact && <div className="text-[10px]">GST {i.gst_rate}%{i.discount_pct > 0 && `, disc ${i.discount_pct}%`}</div>}</td>
              <td className="text-right">{i.qty}</td><td className="text-right">{i.price.toFixed(2)}</td>
              {!compact && <><td className="text-right">{i.discount_pct}</td><td className="text-right">{i.gst_rate}</td></>}
              <td className="text-right">{i.line_total.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={`ml-auto mt-2 border-t border-slate-400 pt-1 ${compact ? '' : 'max-w-xs'}`}>
        {totals.map(([k, v]) => <div key={k} className="flex justify-between"><span>{k}</span><span>{money(v)}</span></div>)}
        <div className="flex justify-between text-base font-bold"><span>Total</span><span>{money(inv.total)}</span></div>
        <div className="flex justify-between"><span>Paid ({inv.payment_method.toUpperCase()})</span><span>{money(inv.amount_received)}</span></div>
        {inv.amount_received > inv.total && <div className="flex justify-between"><span>Change</span><span>{money(inv.amount_received - inv.total)}</span></div>}
      </div>
      <p className="mt-3 text-center">{store.footer}</p>
    </div>
  );
}

export default function InvoiceView({ invoice, onClose, children }) {
  const toast = useToast();
  const [printing, setPrinting] = useState(null);
  const [width, setWidth] = useState(() => Number(localStorage.getItem('receiptWidth')) || 48);

  async function thermal(printer) {
    try {
      await printer.print(buildReceipt(invoice, width));
      toast.success('Receipt sent to printer');
    } catch (err) {
      if (err.name !== 'NotFoundError') toast.error(`Printing failed: ${err.message}. You can use "Print 80mm" instead.`);
    }
  }

  return (
    <Modal title={`Invoice ${invoice.invoice_no}`} onClose={onClose} wide>
      <Invoice inv={invoice} />
      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4">
        <button className="btn-primary" onClick={() => setPrinting('A4')}><Printer size={16} />Print A4</button>
        <button className="btn-secondary" onClick={() => setPrinting('80mm auto')}><Printer size={16} />Print 80mm</button>
        {PRINTERS.filter((p) => p.supported()).map((p) => (
          <button key={p.id} className="btn-secondary" onClick={() => thermal(p)}>{p.label}</button>
        ))}
        <select className="input !w-auto" value={width} aria-label="Thermal paper width"
          onChange={(e) => { setWidth(Number(e.target.value)); localStorage.setItem('receiptWidth', e.target.value); }}>
          <option value={48}>80mm paper</option><option value={32}>58mm paper</option>
        </select>
        <div className="ml-auto flex gap-2">{children}</div>
      </div>
      {printing && <PrintPortal pageSize={printing} onDone={() => setPrinting(null)}><Invoice inv={invoice} compact={printing !== 'A4'} /></PrintPortal>}
    </Modal>
  );
}
