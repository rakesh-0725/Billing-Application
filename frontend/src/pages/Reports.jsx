import { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from 'recharts';
import { FileDown, FileSpreadsheet } from 'lucide-react';
import { api, qs } from '../lib/api.js';
import { money, today } from '../lib/format.js';
import { useLoad, useToast, Status, PageHeader, Table } from '../components/ui.jsx';

export default function Reports() {
  const toast = useToast();
  const [type, setType] = useState('sales');
  const [group, setGroup] = useState('daily');
  const [from, setFrom] = useState(`${today().slice(0, 8)}01`);
  const [to, setTo] = useState(today());
  const [busy, setBusy] = useState('');
  const report = useLoad(async () => ({ type, ...(await api.get(`/reports/${type}${qs({ from, to, group })}`)) }), [type, group, from, to]);
  const data = report.data?.type === type ? report.data : null;
  const chartKey = type === 'profit' ? 'profit' : 'total';

  async function exportAs(format) {
    setBusy(format);
    try {
      await api.download(`/reports/${type}${qs({ from, to, group, format })}`, `${type}-report-${to}.${format}`);
      toast.success('Report downloaded');
    } catch (e) {
      toast.error(e.message);
    }
    setBusy('');
  }

  const cell = (c, v) => (c.type === 'money' ? money(v) : v);

  return (
    <>
      <PageHeader title="Reports">
        <button className="btn-secondary" disabled={!data || !!busy} onClick={() => exportAs('pdf')}><FileDown size={16} />Export PDF</button>
        <button className="btn-secondary" disabled={!data || !!busy} onClick={() => exportAs('xlsx')}><FileSpreadsheet size={16} />Export Excel</button>
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {['sales', 'profit', 'inventory'].map((t) => <button key={t} className={`capitalize ${type === t ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setType(t)}>{t}</button>)}
        {type !== 'inventory' && <>
          <select className="input !w-auto" aria-label="Group by" value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
          </select>
          <input className="input !w-auto" type="date" aria-label="From date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          <input className="input !w-auto" type="date" aria-label="To date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </>}
      </div>
      <Status loading={report.loading && !data} error={report.error} onRetry={report.reload} />
      {data && <>
        {!!Object.keys(data.totals).length && (
          <div className="mb-4 grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {data.columns.filter((c) => c.key in data.totals).map((c) => (
              <div key={c.key} className="card"><div className="text-xs text-slate-500">{c.label}</div><div className="text-xl font-semibold tabular-nums">{cell(c, data.totals[c.key])}</div></div>
            ))}
          </div>
        )}
        {type !== 'inventory' && !!data.rows.length && (
          <div className="card mb-4">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={data.rows}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="period" fontSize={12} />
                <YAxis fontSize={12} width={55} />
                <Tooltip formatter={(v) => [money(v), type === 'profit' ? 'Profit' : 'Sales']} />
                <Bar dataKey={chartKey} fill="#0f766e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        <Table rows={data.rows} rowKey={(r) => r.period ?? r.barcode} empty="No sales in this date range"
          columns={data.columns.map((c) => ({ label: c.label, right: c.type !== 'text', render: (r) => cell(c, r[c.key]) }))} />
      </>}
    </>
  );
}
