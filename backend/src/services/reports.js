import { query } from '../db.js';
import { HttpError } from '../utils/http.js';

const PERIODS = {
  daily: "DATE_FORMAT(i.created_at, '%Y-%m-%d')",
  weekly: "DATE_FORMAT(DATE_SUB(i.created_at, INTERVAL WEEKDAY(i.created_at) DAY), '%Y-%m-%d')",
  monthly: "DATE_FORMAT(i.created_at, '%Y-%m')",
};
const col = (key, label, type = 'text') => ({ key, label, type });
const PERIOD_LABEL = { daily: 'Date', weekly: 'Week starting', monthly: 'Month' };

export async function buildReport(type, { from, to, group = 'daily' }) {
  const period = PERIODS[group];
  if (!period) throw new HttpError(400, 'Group must be daily, weekly or monthly');
  const range = "i.status = 'paid' AND i.created_at >= ? AND i.created_at < ? + INTERVAL 1 DAY";

  if (type === 'sales') {
    const rows = await query(
      `SELECT ${period} AS period, COUNT(*) AS bills, SUM(i.discount) AS discount, SUM(i.taxable) AS taxable,
              SUM(i.cgst + i.sgst) AS gst, SUM(i.total) AS total
       FROM invoices i WHERE ${range} GROUP BY period ORDER BY period`,
      [from, to],
    );
    return {
      title: `Sales report (${group})`, subtitle: `${from} to ${to}`, rows,
      columns: [col('period', PERIOD_LABEL[group]), col('bills', 'Bills', 'int'), col('discount', 'Discount', 'money'),
        col('taxable', 'Taxable value', 'money'), col('gst', 'GST', 'money'), col('total', 'Total sales', 'money')],
    };
  }
  if (type === 'profit') {
    const rows = await query(
      `SELECT ${period} AS period, SUM(it.taxable) AS revenue, SUM(it.purchase_price * it.qty) AS cost,
              SUM(it.taxable - it.purchase_price * it.qty) AS profit
       FROM invoice_items it JOIN invoices i ON i.id = it.invoice_id
       WHERE ${range} GROUP BY period ORDER BY period`,
      [from, to],
    );
    rows.forEach((r) => { r.margin = r.revenue ? Math.round((r.profit / r.revenue) * 1000) / 10 : 0; });
    return {
      title: `Profit report (${group})`, subtitle: `${from} to ${to}. Revenue excludes GST`, rows,
      columns: [col('period', PERIOD_LABEL[group]), col('revenue', 'Net revenue', 'money'), col('cost', 'Cost of goods', 'money'),
        col('profit', 'Gross profit', 'money'), col('margin', 'Margin %', 'number')],
    };
  }
  if (type === 'inventory') {
    const rows = await query(
      `SELECT p.name, p.barcode, COALESCE(c.name, '-') AS category, p.stock, p.low_stock_level,
              p.purchase_price, p.selling_price, p.stock * p.purchase_price AS stock_value,
              IF(p.stock = 0, 'Out of stock', IF(p.stock <= p.low_stock_level, 'Low', 'OK')) AS status
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.active = 1 ORDER BY p.name`,
    );
    return {
      title: 'Inventory report', subtitle: 'Current stock', rows,
      columns: [col('name', 'Product'), col('barcode', 'Barcode'), col('category', 'Category'), col('stock', 'Stock', 'int'),
        col('low_stock_level', 'Low level', 'int'), col('purchase_price', 'Cost', 'money'), col('selling_price', 'Price', 'money'),
        col('stock_value', 'Stock value', 'money'), col('status', 'Status')],
    };
  }
  throw new HttpError(404, 'Unknown report');
}

export function totalsOf(report) {
  const totals = {};
  for (const c of report.columns) {
    if (c.type === 'money' && !['purchase_price', 'selling_price'].includes(c.key)) {
      totals[c.key] = Math.round(report.rows.reduce((s, r) => s + Number(r[c.key] || 0), 0) * 100) / 100;
    } else if (c.key === 'bills') totals[c.key] = report.rows.reduce((s, r) => s + r.bills, 0);
  }
  return totals;
}
