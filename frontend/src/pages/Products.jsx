import { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { Pencil, Trash2, Plus, Barcode, Tags } from 'lucide-react';
import { api, qs } from '../lib/api.js';
import { money } from '../lib/format.js';
import { useLoad, useToast, Status, PageHeader, Table, FormModal, Modal, PrintPortal } from '../components/ui.jsx';
import { useAuth } from '../App.jsx';

function newBarcode() {
  const body = `200${String(Date.now()).slice(-9)}`; // "2xx" is reserved for in-store codes
  const sum = [...body].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
  return body + ((10 - (sum % 10)) % 10);
}

function Label({ product }) {
  const svg = useRef(null);
  useEffect(() => {
    JsBarcode(svg.current, product.barcode, { format: 'CODE128', width: 1.6, height: 45, fontSize: 12, margin: 0 });
  }, [product]);
  return (
    <div className="break-inside-avoid p-1 text-center text-xs">
      <div className="font-semibold">{product.name}</div>
      <svg ref={svg} className="mx-auto" />
      <div>MRP {money(product.selling_price)}</div>
    </div>
  );
}

function Categories({ onClose, list, reload }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const run = async (action, message) => {
    try { await action(); await reload(); toast.success(message); return true; } catch (e) { toast.error(e.message); return false; }
  };
  return (
    <Modal title="Categories" onClose={onClose}>
      <form className="mb-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api.post('/categories', { name }), 'Category added')) setName(''); }}>
        <input className="input" placeholder="New category name" value={name} onChange={(e) => setName(e.target.value)} required />
        <button className="btn-primary">Add</button>
      </form>
      <ul className="divide-y divide-slate-100 text-sm">
        {list.map((c) => (
          <li key={c.id} className="flex items-center justify-between py-2">
            <span>{c.name} <span className="text-slate-400">({c.products})</span></span>
            <span>
              <button className="icon-btn" aria-label={`Rename ${c.name}`} onClick={() => { const n = window.prompt('Category name', c.name); if (n) run(() => api.put(`/categories/${c.id}`, { name: n }), 'Category renamed'); }}><Pencil size={15} /></button>
              <button className="icon-btn" aria-label={`Delete ${c.name}`} onClick={() => window.confirm(`Delete ${c.name}? Its products become uncategorised.`) && run(() => api.delete(`/categories/${c.id}`), 'Category deleted')}><Trash2 size={15} /></button>
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

export default function Products() {
  const { canManage } = useAuth();
  const toast = useToast();
  const [filter, setFilter] = useState({ search: '', category: '' });
  const products = useLoad(() => api.get(`/products${qs(filter)}`), [filter]);
  const categories = useLoad(() => api.get('/categories'), []);
  const [editing, setEditing] = useState(null);
  const [showCategories, setShowCategories] = useState(false);
  const [label, setLabel] = useState(null);
  const [printing, setPrinting] = useState(false);
  const [copies, setCopies] = useState(12);

  const fields = [
    { name: 'name', label: 'Product name', full: true, required: true, maxLength: 150 },
    { name: 'barcode', label: 'Barcode', full: true, required: true, maxLength: 50,
      extra: (set) => <button type="button" className="btn-secondary" onClick={() => set('barcode', newBarcode())}>Generate</button> },
    { name: 'category_id', label: 'Category', options: [{ value: '', label: 'Uncategorised' }, ...(categories.data || []).map((c) => ({ value: c.id, label: c.name }))] },
    { name: 'unit', label: 'Unit', required: true, maxLength: 20 },
    { name: 'purchase_price', label: 'Purchase price (excl. GST)', type: 'number', min: 0, step: '0.01', required: true },
    { name: 'selling_price', label: 'Selling price (incl. GST)', type: 'number', min: 0.01, step: '0.01', required: true },
    { name: 'gst_rate', label: 'GST rate %', type: 'number', min: 0, max: 100, step: '0.01', required: true },
    { name: 'low_stock_level', label: 'Low-stock level', type: 'number', min: 0, step: 1, required: true },
    ...(editing?.id ? [] : [{ name: 'stock', label: 'Opening stock', type: 'number', min: 0, step: 1, required: true }]),
  ];

  async function save(values) {
    if (editing.id) await api.put(`/products/${editing.id}`, values);
    else await api.post('/products', values);
    toast.success('Product saved');
    products.reload();
    categories.reload();
  }

  async function remove(p) {
    if (!window.confirm(`Delete ${p.name}? Past invoices are kept.`)) return;
    try {
      await api.delete(`/products/${p.id}`);
      toast.success('Product deleted');
      products.reload();
    } catch (e) {
      toast.error(e.message);
    }
  }

  return (
    <>
      <PageHeader title="Products">
        {canManage && <>
          <button className="btn-secondary" onClick={() => setShowCategories(true)}><Tags size={16} />Categories</button>
          <button className="btn-primary" onClick={() => setEditing({ unit: 'pcs', gst_rate: 5, low_stock_level: 10, stock: 0 })}><Plus size={16} />Add product</button>
        </>}
      </PageHeader>
      <div className="mb-3 flex flex-wrap gap-2">
        <input className="input !w-64" placeholder="Search name or barcode" value={filter.search} onChange={(e) => setFilter({ ...filter, search: e.target.value })} />
        <select className="input !w-auto" aria-label="Category" value={filter.category} onChange={(e) => setFilter({ ...filter, category: e.target.value })}>
          <option value="">All categories</option>
          {(categories.data || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <Status loading={products.loading && !products.data} error={products.error} onRetry={products.reload} />
      {products.data && <Table rows={products.data} empty="No products found" columns={[
        { label: 'Product', render: (p) => <><div className="font-medium">{p.name}</div><div className="text-xs text-slate-400">{p.barcode}</div></> },
        { label: 'Category', render: (p) => p.category_name || '-' },
        ...(canManage ? [{ label: 'Cost', right: true, render: (p) => money(p.purchase_price) }] : []),
        { label: 'Price', right: true, render: (p) => money(p.selling_price) },
        { label: 'GST', right: true, render: (p) => `${p.gst_rate}%` },
        { label: 'Stock', right: true, render: (p) => <span className={p.stock <= p.low_stock_level ? 'font-semibold text-amber-600' : ''}>{p.stock} {p.unit}</span> },
        { label: 'Actions', right: true, render: (p) => (
          <div className="flex justify-end">
            <button className="icon-btn" aria-label={`Barcode label for ${p.name}`} onClick={() => setLabel(p)}><Barcode size={16} /></button>
            {canManage && <>
              <button className="icon-btn" aria-label={`Edit ${p.name}`} onClick={() => setEditing({ ...p, category_id: p.category_id ?? '' })}><Pencil size={16} /></button>
              <button className="icon-btn" aria-label={`Delete ${p.name}`} onClick={() => remove(p)}><Trash2 size={16} /></button>
            </>}
          </div>
        ) },
      ]} />}
      {editing && <FormModal title={editing.id ? 'Edit product' : 'Add product'} fields={fields} initial={editing} onSubmit={save} onClose={() => setEditing(null)} />}
      {showCategories && <Categories list={categories.data || []} reload={async () => { await categories.reload(); await products.reload(); }} onClose={() => setShowCategories(false)} />}
      {label && (
        <Modal title="Barcode label" onClose={() => setLabel(null)}>
          <Label product={label} />
          <div className="mt-4 flex items-center justify-end gap-2 text-sm">
            Copies <input className="input !w-20" type="number" min="1" max="100" value={copies} onChange={(e) => setCopies(Math.max(1, Math.min(100, Number(e.target.value) || 1)))} />
            <button className="btn-primary" onClick={() => setPrinting(true)}>Print labels</button>
          </div>
          {printing && <PrintPortal pageSize="A4" onDone={() => setPrinting(false)}><div className="labels">{Array.from({ length: copies }, (_, i) => <Label key={i} product={label} />)}</div></PrintPortal>}
        </Modal>
      )}
    </>
  );
}
