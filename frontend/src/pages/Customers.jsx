import { useState } from 'react';
import { History, Pencil, Trash2, Plus } from 'lucide-react';
import { api, qs } from '../lib/api.js';
import { money, dateTime } from '../lib/format.js';
import { useLoad, useToast, Status, PageHeader, Table, FormModal, Modal } from '../components/ui.jsx';
import InvoiceView from '../components/InvoiceView.jsx';
import { useAuth } from '../App.jsx';

export const CUSTOMER_FIELDS = [
  { name: 'name', label: 'Name', required: true, maxLength: 100 },
  { name: 'phone', label: 'Phone', required: true, pattern: '\\+?[0-9]{7,14}', title: '7 to 14 digits' },
  { name: 'email', label: 'Email', type: 'email', full: true },
  { name: 'address', label: 'Address', full: true, maxLength: 255 },
];

export default function Customers() {
  const { user, canManage } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const list = useLoad(() => api.get(`/customers${qs({ search })}`), [search]);
  const [editing, setEditing] = useState(null);
  const [history, setHistory] = useState(null);
  const [invoice, setInvoice] = useState(null);
  const fail = (e) => toast.error(e.message);

  async function save(v) {
    if (editing.id) await api.put(`/customers/${editing.id}`, v);
    else await api.post('/customers', v);
    toast.success('Customer saved');
    list.reload();
  }
  async function remove(c) {
    if (!window.confirm(`Delete ${c.name}? Their invoices are kept as walk-in sales.`)) return;
    try { await api.delete(`/customers/${c.id}`); toast.success('Customer deleted'); list.reload(); } catch (e) { fail(e); }
  }

  return (
    <>
      <PageHeader title="Customers"><button className="btn-primary" onClick={() => setEditing({})}><Plus size={16} />Add customer</button></PageHeader>
      <input className="input mb-3 !w-64" placeholder="Search name or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
      <Status loading={list.loading && !list.data} error={list.error} onRetry={list.reload} />
      {list.data && <Table rows={list.data} empty="No customers found" columns={[
        { label: 'Name', render: (c) => <><div className="font-medium">{c.name}</div><div className="text-xs text-slate-400">{c.email}</div></> },
        { label: 'Phone', render: (c) => c.phone },
        { label: 'Address', render: (c) => c.address || '-' },
        { label: 'Bills', right: true, render: (c) => c.bills },
        { label: 'Total spent', right: true, render: (c) => money(c.spent) },
        { label: 'Actions', right: true, render: (c) => (
          <div className="flex justify-end">
            <button className="icon-btn" aria-label={`Purchase history of ${c.name}`} onClick={() => api.get(`/customers/${c.id}/history`).then(setHistory).catch(fail)}><History size={16} /></button>
            <button className="icon-btn" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil size={16} /></button>
            {canManage && <button className="icon-btn" aria-label={`Delete ${c.name}`} onClick={() => remove(c)}><Trash2 size={16} /></button>}
          </div>
        ) },
      ]} />}
      {editing && <FormModal title={editing.id ? 'Edit customer' : 'Add customer'} fields={CUSTOMER_FIELDS} initial={editing} onSubmit={save} onClose={() => setEditing(null)} />}
      {history && !invoice && (
        <Modal wide title={`Purchase history: ${history.customer.name}`} onClose={() => setHistory(null)}>
          {user.role === 'cashier' && <p className="mb-2 text-xs text-slate-400">You can open only the bills you made.</p>}
          <Table rows={history.invoices} empty="No purchases yet" columns={[
            { label: 'Invoice', render: (i) => <button className="font-medium text-teal-700 hover:underline" onClick={() => api.get(`/invoices/${i.id}`).then(setInvoice).catch(fail)}>{i.invoice_no}</button> },
            { label: 'Date', render: (i) => dateTime(i.created_at) },
            { label: 'Status', render: (i) => i.status },
            { label: 'Total', right: true, render: (i) => money(i.total) },
          ]} />
        </Modal>
      )}
      {invoice && <InvoiceView invoice={invoice} onClose={() => setInvoice(null)} />}
    </>
  );
}
