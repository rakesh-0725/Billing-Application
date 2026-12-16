import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

export async function toExcel(report, res) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Report');
  sheet.addRow([report.title]).font = { bold: true, size: 14 };
  sheet.addRow([report.subtitle]);
  sheet.addRow([]);
  const header = sheet.addRow(report.columns.map((c) => c.label));
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.eachCell((cell) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } }; });

  // Cell values are typed (never formulas), so user text cannot execute in Excel.
  for (const row of report.rows) sheet.addRow(report.columns.map((c) => row[c.key]));
  if (report.rows.length && Object.keys(report.totals).length) {
    sheet.addRow(report.columns.map((c, i) => (i === 0 ? 'Total' : report.totals[c.key] ?? null))).font = { bold: true };
  }
  report.columns.forEach((c, i) => {
    const column = sheet.getColumn(i + 1);
    column.width = c.key === 'name' ? 34 : 16;
    if (c.type === 'money') column.numFmt = '#,##0.00';
  });
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  await book.xlsx.write(res);
  res.end();
}

const format = (value, type) => {
  if (value === null || value === undefined) return '';
  if (type === 'money') return Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return String(value);
};

export function toPdf(report, res) {
  const doc = new PDFDocument({ size: 'A4', layout: report.columns.length > 6 ? 'landscape' : 'portrait', margin: 36 });
  res.type('application/pdf');
  doc.pipe(res);
  const width = doc.page.width - 72;
  const weights = report.columns.map((c) => (c.key === 'name' ? 2.4 : c.key === 'barcode' ? 1.5 : 1));
  const unit = width / weights.reduce((a, b) => a + b, 0);

  const line = (values, bold) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5);
    let x = 36;
    const y = doc.y;
    values.forEach((v, i) => {
      const w = weights[i] * unit;
      const align = ['money', 'int', 'number'].includes(report.columns[i].type) ? 'right' : 'left';
      doc.text(v, x + 2, y, { width: w - 4, align, lineBreak: false, ellipsis: true, height: 11 });
      x += w;
    });
    doc.x = 36;
    doc.y = y + 15;
  };
  const header = () => {
    line(report.columns.map((c) => c.label), true);
    doc.moveTo(36, doc.y - 4).lineTo(36 + width, doc.y - 4).strokeColor('#999999').stroke();
  };

  doc.font('Helvetica-Bold').fontSize(16).text(report.title);
  doc.font('Helvetica').fontSize(9).text(`${report.subtitle}. Amounts in INR.`).moveDown();
  header();
  for (const row of report.rows) {
    if (doc.y > doc.page.height - 60) { doc.addPage(); header(); }
    line(report.columns.map((c) => format(row[c.key], c.type)), false);
  }
  if (!report.rows.length) doc.text('No data for this period.');
  else if (Object.keys(report.totals).length) {
    if (doc.y > doc.page.height - 60) doc.addPage();
    line(report.columns.map((c, i) => (i === 0 ? 'Total' : format(report.totals[c.key], c.type))), true);
  }
  doc.end();
}
