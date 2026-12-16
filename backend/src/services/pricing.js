/**
 * Bill arithmetic. All maths is done in integer paise to avoid floating point drift.
 * Selling prices include GST, so tax is extracted from the discounted amount.
 * The bill-level discount is spread across lines so each GST slab stays correct.
 */
const toPaise = (n) => Math.round(Number(n) * 100);
const toRupees = (p) => p / 100;

export function calculateBill(lines, billDiscount = 0) {
  const prepared = lines.map((l) => {
    const gross = toPaise(l.price) * l.qty;
    const itemDiscount = Math.round((gross * (l.discountPct || 0)) / 100);
    return { ...l, gross, itemDiscount, net: gross - itemDiscount };
  });
  const gross = prepared.reduce((s, l) => s + l.gross, 0);
  const netBeforeBill = prepared.reduce((s, l) => s + l.net, 0);
  const extra = Math.min(toPaise(billDiscount || 0), netBeforeBill);

  let cumulativeNet = 0;
  let allocated = 0;
  const items = prepared.map((l) => {
    cumulativeNet += l.net;
    const upto = netBeforeBill ? Math.round((extra * cumulativeNet) / netBeforeBill) : 0;
    const lineTotal = l.net - (upto - allocated);
    allocated = upto;
    const taxable = Math.round((lineTotal * 100) / (100 + Number(l.gstRate)));
    return { ...l, lineTotal, taxable, gst: lineTotal - taxable };
  });

  const net = netBeforeBill - extra;
  const total = Math.round(net / 100) * 100; // round to nearest rupee
  const taxable = items.reduce((s, l) => s + l.taxable, 0);
  const gst = net - taxable;
  const cgst = Math.floor(gst / 2);

  return {
    items: items.map((l) => ({ ...l, lineTotal: toRupees(l.lineTotal), taxable: toRupees(l.taxable), gst: toRupees(l.gst) })),
    gross: toRupees(gross),
    discount: toRupees(gross - net),
    taxable: toRupees(taxable),
    cgst: toRupees(cgst),
    sgst: toRupees(gst - cgst),
    roundOff: toRupees(total - net),
    total: toRupees(total),
  };
}
