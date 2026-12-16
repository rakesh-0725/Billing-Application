import { Router } from 'express';
import { buildReport, totalsOf } from '../services/reports.js';
import { toExcel, toPdf } from '../services/export.js';
import { wrap, dateRange, HttpError } from '../utils/http.js';

const router = Router();

router.get('/:type', wrap(async (req, res) => {
  const { from, to } = dateRange(req.query);
  const report = await buildReport(req.params.type, { from, to, group: req.query.group });
  report.totals = totalsOf(report);
  const format = req.query.format;
  if (!format) return res.json(report);
  if (!['xlsx', 'pdf'].includes(format)) throw new HttpError(400, 'Format must be xlsx or pdf');
  res.attachment(`${req.params.type}-report-${to}.${format}`);
  return format === 'xlsx' ? toExcel(report, res) : toPdf(report, res);
}));

export default router;
