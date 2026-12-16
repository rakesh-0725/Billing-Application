import { useState } from 'react';
import { api, qs } from '../lib/api.js';
import { money, dateTime } from '../lib/format.js';
import { useLoad, useToast, Status, PageHeader, Table } from '../components/ui.jsx';
import InvoiceView from '../components/InvoiceView.jsx';
import { useAuth } from '../App.jsx';

export default function Invoices() {
  const { canManage } = useAuth();
  const toast = useToast();
  const [filter, setFilter] = useState({ search: '', from: '', to: '' });
  const list = useLoad(() => api.get(`/invoices${qs(filter)}`), [filter]);
  const [invoice, setInvoice] = useState(null);
  const set = (k) => (e) => setFilter({ ...filter, [k]: e.target.value });

  const open = (id) => api.get(`/invoices/${id}`).then(setInvoice).catch((e) => toast.error(e.message));

  async function cancel() {
    if (!window.confirm(`Cancel ${invoice.invoice_no}? Items will return to stock.`)) return;
    try {
      await api.post(`/invoices/${invoice.id}/cancel`);
      toast.success('Invoice cancelled and stock restored');
      await open(invoice.id);
      list.reload();
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <>
      <PageHeader title="Invoices" />
      <div className="mb-3 flex flex-wrap gap-2">
        <input className="input !w-64" placeholder="Invoice no, customer or phone" value={filter.search} onChange={set('search')} />
        <input className="input !w-auto" type="date" aria-label="From date" value={filter.from} onChange={set('from')} />
        <input className="input !w-auto" type="date" aria-label="To date" value={filter.to} onChange={set('to')} />
      </div>
      <Status loading={list.loading && !list.data} error={list.error} onRetry={list.reload} />
      {list.data && <Table rows={list.data} empty="No invoices match" columns={[
        { label: 'Invoice', render: (r) => <button className="font-medium text-teal-700 hover:underline" onClick={() => open(r.id)}>{r.invoice_no}</button> },
        { label: 'Date', render: (r) => dateTime(r.created_at) },
        { label: 'Customer', render: (r) => r.customer_name || 'Walk-in' },
        { label: 'Cashier', render: (r) => r.cashier },
        { label: 'Payment', render: (r) => r.payment_method.toUpperCase() },
        { label: 'Status', render: (r) => <span className={r.status === 'paid' ? 'text-teal-700' : 'text-rose-600'}>{r.status}</span> },
        { label: 'Total', right: true, render: (r) => money(r.total) },
      ]} />}
      {invoice && (
        <InvoiceView invoice={invoice} onClose={() => setInvoice(null)}>
          {canManage && invoice.status === 'paid' && <button className="btn-danger" onClick={cancel}>Cancel invoice</button>}
        </InvoiceView>
      )}
    </>
  );
}
