import { Router } from 'express';
import { query } from '../db.js';
import { wrap, dateRange } from '../utils/http.js';

const router = Router();

router.get('/', wrap(async (req, res) => {
  const { today } = dateRange({});
  const cashier = req.user.role === 'cashier';
  // Cashiers see only their own sales figures.
  const own = cashier ? 'AND i.user_id = ?' : '';
  const ownParams = cashier ? [req.user.id] : [];

  const [totals] = await query(
    `SELECT COALESCE(SUM(total), 0) AS totalSales, COUNT(*) AS totalBills,
            COALESCE(SUM(IF(created_at >= ?, total, 0)), 0) AS todaySales,
            COALESCE(SUM(created_at >= ?), 0) AS todayBills,
            COALESCE(SUM(IF(created_at >= ?, total, 0)), 0) AS monthSales
     FROM invoices i WHERE status = 'paid' ${own}`,
    [today, today, `${today.slice(0, 8)}01`, ...ownParams],
  );
  const [counts] = await query(
    `SELECT COUNT(*) AS totalProducts, COALESCE(SUM(stock <= low_stock_level), 0) AS lowStockCount
     FROM products WHERE active = 1`,
  );
  const lowStock = await query(
    `SELECT id, name, stock, low_stock_level FROM products
     WHERE active = 1 AND stock <= low_stock_level ORDER BY stock, name LIMIT 8`,
  );
  const trendRows = await query(
    `SELECT DATE(created_at) AS day, SUM(total) AS sales FROM invoices i
     WHERE status = 'paid' AND created_at >= ? - INTERVAL 13 DAY ${own} GROUP BY DATE(created_at)`,
    [today, ...ownParams],
  );
  const byDay = Object.fromEntries(trendRows.map((r) => [r.day, r.sales]));
  const trend = Array.from({ length: 14 }, (_, i) => {
    const day = new Date(Date.parse(today) - (13 - i) * 86400_000).toISOString().slice(0, 10);
    return { day, sales: byDay[day] || 0 };
  });
  const categories = await query(
    `SELECT COALESCE(c.name, 'Uncategorised') AS name, SUM(it.line_total) AS sales
     FROM invoice_items it JOIN invoices i ON i.id = it.invoice_id
     JOIN products p ON p.id = it.product_id LEFT JOIN categories c ON c.id = p.category_id
     WHERE i.status = 'paid' AND i.created_at >= ? - INTERVAL 29 DAY ${own}
     GROUP BY COALESCE(c.name, 'Uncategorised') ORDER BY sales DESC LIMIT 7`,
    [today, ...ownParams],
  );
  const recent = await query(
    `SELECT i.id, i.invoice_no, i.total, i.status, i.created_at, c.name AS customer_name
     FROM invoices i LEFT JOIN customers c ON c.id = i.customer_id
     WHERE 1 = 1 ${own} ORDER BY i.created_at DESC, i.id DESC LIMIT 8`,
    ownParams,
  );
  res.json({ ...totals, todayBills: Number(totals.todayBills), ...counts, lowStockCount: Number(counts.lowStockCount), lowStock, trend, categories, recent });
}));

export default router;
