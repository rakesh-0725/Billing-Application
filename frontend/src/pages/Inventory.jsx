import { useState } from 'react';
import { api, qs } from '../lib/api.js';
import { dateTime } from '../lib/format.js';
import { useLoad, useToast, Status, PageHeader, Table, FormModal } from '../components/ui.jsx';

const TYPE_LABEL = { opening: 'Opening', in: 'Stock in', out: 'Stock out', sale: 'Sale', return: 'Return' };

export default function Inventory() {
  const toast = useToast();
  const [tab, setTab] = useState('stock');
  const [lowOnly, setLowOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [productId, setProductId] = useState('');
  const [adjust, setAdjust] = useState(null);
  const products = useLoad(() => api.get('/products'), []);
  const history = useLoad(() => api.get(`/inventory/history${qs({ productId })}`), [productId]);
  const all = products.data || [];
  const low = all.filter((p) => p.stock <= p.low_stock_level);
  const rows = (lowOnly ? low : all).filter((p) => `${p.name} ${p.barcode}`.toLowerCase().includes(search.toLowerCase()));

  async function save(v) {
    await api.post('/inventory/adjust', { ...v, productId: adjust.product.id, type: adjust.type });
    toast.success('Stock updated');
    products.reload();
    history.reload();
  }

  return (
    <>
      <PageHeader title="Inventory">
        {['stock', 'history'].map((t) => <button key={t} className={tab === t ? 'btn-primary' : 'btn-secondary'} onClick={() => setTab(t)}>{t === 'stock' ? 'Current stock' : 'Stock history'}</button>)}
      </PageHeader>
      {!!low.length && (
        <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          {low.length} product{low.length > 1 ? 's are' : ' is'} at or below the low-stock level.
        </div>
      )}
      {tab === 'stock' ? (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <input className="input !w-64" placeholder="Search name or barcode" value={search} onChange={(e) => setSearch(e.target.value)} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />Low stock only</label>
          </div>
          <Status loading={products.loading && !products.data} error={products.error} onRetry={products.reload} />
          {products.data && <Table rows={rows} columns={[
            { label: 'Product', render: (p) => p.name },
            { label: 'Barcode', render: (p) => p.barcode },
            { label: 'Stock', right: true, render: (p) => <span className={p.stock <= p.low_stock_level ? 'font-semibold text-amber-600' : ''}>{p.stock} {p.unit}</span> },
            { label: 'Low level', right: true, render: (p) => p.low_stock_level },
            { label: 'Update', right: true, render: (p) => (
              <div className="flex justify-end gap-2">
                <button className="btn-secondary !py-1" onClick={() => setAdjust({ product: p, type: 'in' })}>Stock in</button>
                <button className="btn-secondary !py-1" onClick={() => setAdjust({ product: p, type: 'out' })}>Stock out</button>
              </div>
            ) },
          ]} />}
        </>
      ) : (
        <>
          <select className="input mb-3 !w-64" aria-label="Filter by product" value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">All products</option>
            {all.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <Status loading={history.loading && !history.data} error={history.error} onRetry={history.reload} />
          {history.data && <Table rows={history.data} columns={[
            { label: 'Date', render: (m) => dateTime(m.created_at) },
            { label: 'Product', render: (m) => m.product_name },
            { label: 'Type', render: (m) => TYPE_LABEL[m.type] },
            { label: 'Change', right: true, render: (m) => <span className={m.qty > 0 ? 'text-teal-700' : 'text-rose-600'}>{m.qty > 0 ? `+${m.qty}` : m.qty}</span> },
            { label: 'Balance', right: true, render: (m) => m.balance_after },
            { label: 'Note', render: (m) => m.note || '-' },
            { label: 'By', render: (m) => m.user_name },
          ]} />}
        </>
      )}
      {adjust && (
        <FormModal title={`${TYPE_LABEL[adjust.type]}: ${adjust.product.name}`} initial={{ qty: '', note: '' }} onSubmit={save} onClose={() => setAdjust(null)}
          fields={[
            { name: 'qty', label: `Quantity (now ${adjust.product.stock})`, type: 'number', min: 1, step: 1, required: true, full: true, autoFocus: true },
            { name: 'note', label: adjust.type === 'out' ? 'Reason' : 'Note (supplier, bill no.)', required: adjust.type === 'out', full: true },
          ]} />
      )}
    </>
  );
}
