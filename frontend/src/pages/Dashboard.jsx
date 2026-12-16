import { Link } from 'react-router-dom';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from 'recharts';
import { IndianRupee, CalendarDays, CalendarRange, Package, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api.js';
import { money, dateTime } from '../lib/format.js';
import { useLoad, Status, PageHeader, Table } from '../components/ui.jsx';
import { useAuth } from '../App.jsx';

const compact = (n) => new Intl.NumberFormat('en-IN', { notation: 'compact' }).format(n);

export default function Dashboard() {
  const { user, canManage } = useAuth();
  const { data, loading, error, reload } = useLoad(() => api.get('/dashboard'), []);
  if (!data) return <><PageHeader title="Dashboard" /><Status loading={loading} error={error} onRetry={reload} /></>;
  const mine = user.role === 'cashier' ? 'My ' : '';
  const stats = [
    [`${mine}total sales`, money(data.totalSales), `${data.totalBills} bills`, IndianRupee],
    [`${mine}sales today`, money(data.todaySales), `${data.todayBills} bills`, CalendarDays],
    [`${mine}sales this month`, money(data.monthSales), 'Month to date', CalendarRange],
    ['Total products', data.totalProducts, 'In catalogue', Package],
    ['Low stock', data.lowStockCount, 'Need restocking', AlertTriangle],
  ];
  return (
    <>
      <PageHeader title="Dashboard">
        <Link to="/billing" className="btn-primary">New bill</Link>
      </PageHeader>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {stats.map(([label, value, hint, Icon]) => (
          <div key={label} className="card">
            <div className="flex items-center justify-between text-sm text-slate-500"><span className="first-letter:uppercase">{label}</span><Icon size={18} className="text-teal-600" /></div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">{value}</div>
            <div className="text-xs text-slate-400">{hint}</div>
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="card xl:col-span-2">
          <h2 className="mb-3 font-semibold">{mine}Daily revenue, last 14 days</h2>
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={data.trend}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="day" tickFormatter={(d) => `${d.slice(8)}/${d.slice(5, 7)}`} fontSize={12} />
              <YAxis tickFormatter={compact} fontSize={12} width={45} />
              <Tooltip formatter={(v) => [money(v), 'Sales']} />
              <Area dataKey="sales" stroke="#0f766e" strokeWidth={2} fill="#0f766e" fillOpacity={0.12} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="card">
          <h2 className="mb-3 font-semibold">Sales by category, 30 days</h2>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={data.categories} layout="vertical">
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="name" width={95} fontSize={12} />
              <Tooltip formatter={(v) => [money(v), 'Sales']} />
              <Bar dataKey="sales" fill="#0f766e" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <h2 className="mb-2 font-semibold">Recent transactions</h2>
          <Table rows={data.recent} columns={[
            { label: 'Invoice', render: (r) => <>{r.invoice_no}{r.status === 'cancelled' && <span className="ml-2 text-xs text-rose-600">Cancelled</span>}</> },
            { label: 'Customer', render: (r) => r.customer_name || 'Walk-in' },
            { label: 'Date', render: (r) => dateTime(r.created_at) },
            { label: 'Amount', right: true, render: (r) => money(r.total) },
          ]} />
        </div>
        <div>
          <h2 className="mb-2 font-semibold">Low-stock alerts</h2>
          <div className="card divide-y divide-slate-100 text-sm">
            {data.lowStock.map((p) => (
              <div key={p.id} className="flex justify-between py-2">
                <span>{p.name}</span>
                <span className={p.stock === 0 ? 'font-semibold text-rose-600' : 'text-amber-600'}>{p.stock} left</span>
              </div>
            ))}
            {!data.lowStock.length && <p className="py-4 text-center text-slate-400">All items are well stocked</p>}
            {canManage && <Link to="/inventory" className="block pt-3 text-center font-medium text-teal-700">Manage inventory</Link>}
          </div>
        </div>
      </div>
    </>
  );
}
