import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import quickrevLogo from '../assets/quickrev-logo.png?inline';
import {
  calculateInstallationPerTire,
  parseTireSize,
  parseWheelSize,
  formatCurrency,
  HST_RATE,
  getRegularPrice,
  getSaleInfo,
  getEffectiveRetail,
  TPMS_PROGRAM_FEE,
  isTpmsItem,
  getInstallFeeForItem,
} from '../data/distributors.js';

/** Compact date like "Aug 15" for the sale-period column */
function shortDate(d) {
  if (!d) return '';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

/**
 * Parse a tire size or, failing that, a wheel/rim size (used for install
 * eligibility and per-item install fee lookup).
 */
function parseInstallSize(tire) {
  return parseTireSize(tire && tire.size) || parseWheelSize(tire && tire.size);
}

/**
 * Generate a PDF showing available tire options and estimated costs
 * FIXED: Installation now included in HST calculation
 * FIXED: Sale-aware prices — when a tire is on sale (between saleStart and
 *        saleEnd) the PDF shows the sale price; otherwise the regular price.
 *        The sale period is shown in its own column and in the notes.
 * ADDED: Travel surcharge per postal code (per job, added to the quote).
 * ADDED: Per-item installation control — items flagged includeInstall=false
 *        (e.g. wheels, rims, TPMS sensors, lug nuts) never add installation.
 * ADDED: Free items (isFree) price at $0.00.
 * FIXED: Columns that have no data (Sale Period, Install/Tire) are hidden,
 *        and headers / season / size / price never wrap.
 * This is NOT an invoice — it is an informational document for the customer
 */
export function generateOptionsPDF({
  tires,
  quantity = 4,
  quantityFor = null,
  vehicleType = 'sedan',
  buyFromQuickRev = true,
  includeInstallation = true,
  customerName = '',
  tireSize = '',
  installQty = quantity,
  postalCode = '',
  travelSurcharge = 0,
  // When true, rows keep the order passed in (a manual drag arrangement) instead
  // of being re-sorted by price. Free items are still grouped at the bottom.
  preserveOrder = false,
  // When true, append a totals block after the pricing notes: pre-tax subtotal,
  // HST, travel surcharge (if any), and the quote grand total.
  showTotals = false,
  // 'portrait' (default) or 'landscape'. Landscape gives the table ~92mm of
  // extra width — useful for quotes with both the Install and Sale Period
  // columns or very long model names.
  orientation = 'portrait',
  // 'color' (default) or 'bw'. B&W is a compact print-friendly theme for shop
  // printers: no fills, plain black rules, thinner rows.
  theme = 'color',
  // When true, return the jsPDF doc instead of triggering a download — used by
  // the live preview modal (doc.output('bloburl') renders in an <iframe>).
  previewOnly = false,
}) {
  const doc = new jsPDF({ unit: 'mm', format: 'letter', orientation: orientation === 'landscape' ? 'landscape' : 'portrait' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  let y = 20;
  const bw = theme === 'bw';
  // Grayscale approximations used by the B&W theme (all print cleanly).
  const C = bw
    ? { headerBg: null, headerText: [0, 0, 0], bodyText: [0, 0, 0], altRow: null, border: [120, 120, 120], muted: [90, 90, 90], disclaimerBg: null, disclaimerText: [0, 0, 0], accent: [0, 0, 0] }
    : { headerBg: [15, 23, 42], headerText: [255, 255, 255], bodyText: [30, 41, 59], altRow: [248, 250, 252], border: [203, 213, 225], muted: [148, 163, 184], disclaimerBg: [254, 252, 232], disclaimerText: [180, 83, 9], accent: [15, 23, 42] };

  // === HEADER ===
  // White header matching the app's white top bar: red QuickRev wordmark on a
  // light background with dark-navy tagline text and a thin divider line.
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageWidth, 35, 'F');

  // QuickRev logo (red wordmark on transparent), vertically centred on the band.
  const { width: lw, height: lh } = doc.getImageProperties(quickrevLogo);
  const logoH = 9;
  const logoW = (lw / lh) * logoH;
  doc.addImage(quickrevLogo, 'PNG', margin, (35 - logoH) / 2, logoW, logoH);

  doc.setTextColor(...C.headerText);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('Product Options & Estimated Costs', margin, 26);
  doc.text('quickrev.ca', pageWidth - margin, 26, { align: 'right' });

  doc.setDrawColor(...(bw ? C.border : [226, 232, 240]));
  doc.setLineWidth(0.5);
  doc.line(margin, 35, pageWidth - margin, 35);

  y = 42;

  // === CUSTOMER INFO ===
  doc.setTextColor(...C.bodyText);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Customer:', margin, y);
  doc.setFont('helvetica', 'normal');
  doc.text(customerName || '_________________________', margin + 30, y);
  y += 6;

  // Item size + installation count — only shown when relevant.
  const anyInstallRow = tires.some(
    t => includeInstallation && t.includeInstall !== false && (isTpmsItem(t) || !!parseInstallSize(t))
  );
  if (tireSize) {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('Item:', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.text(tireSize, margin + 24, y);
    y += 6;
  }
  if (anyInstallRow) {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('Qty to Install:', 115, y);
    doc.setFont('helvetica', 'normal');
    doc.text(`${installQty}`, 115 + 44, y);
    y += 6;
  }
  doc.setFontSize(11);

  doc.setFont('helvetica', 'bold');
  doc.text('Quantity:', margin, y);
  doc.setFont('helvetica', 'normal');
  // Total pieces quoted — the sum of each line's Qty column
  const totalPieces = tires.reduce((sum, t) => {
    // Bundles are 1 bundle per row (each = 4 tires + 4 rims); the install
    // line is a service, not a piece.
    if (t.isBundle) return sum + 1;
    return sum + (t.isService ? 0 : (quantityFor ? quantityFor(t) : quantity));
  }, 0);
  doc.text(`${totalPieces} item${totalPieces === 1 ? '' : 's'}`, margin + 30, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.text('Vehicle:', margin, y);
  doc.setFont('helvetica', 'normal');
  doc.text(vehicleType.charAt(0).toUpperCase() + vehicleType.slice(1), margin + 30, y);
  if (postalCode) {
    doc.setFont('helvetica', 'bold');
    doc.text('Postal:', 115, y);
    doc.setFont('helvetica', 'normal');
    doc.text(postalCode.toUpperCase(), 115 + 20, y);
  }
  y += 10;

  // === DISCLAIMER ===
  if (C.disclaimerBg) {
    doc.setFillColor(...C.disclaimerBg);
    doc.roundedRect(margin, y - 4, pageWidth - margin * 2, 10, 2, 2, 'F');
  }
  doc.setTextColor(...C.disclaimerText);
  doc.setFontSize(8);
  doc.text('This document shows estimated costs for available product options (tires, wheels/rims, and auto parts). Prices are subject to change. Not an invoice.', margin + 3, y + 2);
  y += 14;

  // === PRE-COMPUTE ROW DATA ===
  // Prices are sale-aware: effective price = sale price while a sale is active,
  // otherwise the regular price. Regular price is the fallback after a sale ends.
  const onSaleRows = []; // tires currently on sale (for the notes section)
  const pendingSaleRows = []; // sale set but not yet active / already ended

  // Decide which columns exist — hide columns that carry no data.
  const anySale = tires.some(t => typeof t.salePrice === 'number' && t.salePrice > 0);
  const showPeriod = anySale;
  const anyInstall = tires.some(t =>
    // Bundles always carry their per-set install rate in the column.
    t.isBundle ? includeInstallation && t.includeInstall !== false && (t.installRate || 0) > 0
      : includeInstallation && t.includeInstall !== false && (isTpmsItem(t) || !!parseInstallSize(t))
  );
  const showInstallCol = includeInstallation && anyInstall;

  // One-word category tabs for the first table column (see table headers below)
  const CAT_LABEL = { tire: 'Tire', wheel: 'Wheel', part: 'Part', service: 'Service' };
  // Bundles get their own tab — "Service" is misleading for a tire+wheel set.
  const rowCategory = t => (t.isBundle ? 'Bundle' : (CAT_LABEL[t.category || 'tire'] || 'Tire'));

  const rowMeta = tires.map(tire => {
    // A tire size or a wheel size both make an item installable — this mirrors
    // the item cards (getTireCalculations), so a wheel/rim with "Include
    // installation" checked shows its install fee on the PDF too.
    const parsed = parseInstallSize(tire);
    // Installation-service line items are priced as one job (their `price` is
    // the full install total), so they never multiply by the quote quantity.
    // Other lines honor their per-item quantity when provided.
    const itemQty = tire.isService
      ? (tire.bundleQty || 1)  // bundles are 1 bundle per row (price already covers 4+4)
      : (quantityFor ? quantityFor(tire) : quantity);

    // Sale-aware pricing (matches the item cards). Free items price at $0.
    const tirePrice = getEffectiveRetail(tire);
    const regularPrice = getRegularPrice(tire);
    const sale = getSaleInfo(tire);

    // Installation applies to tires only — wheels/parts (no parseable tire size
    // or explicit opt-out) are excluded. TPMS sensors are the exception: they
    // carry a flat per-sensor programming fee instead of the size-based rate.
    const tpms = isTpmsItem(tire);
    // Bundles: the per-set installation fee rides in the Install column and
    // is added to the row total — no separate installation line item.
    const bundleInstall = tire.isBundle && includeInstallation && tire.includeInstall !== false
      ? (Number(tire.installRate) || 0)
      : 0;
    const installEligible = !tire.isBundle && includeInstallation && tire.includeInstall !== false && (
      tpms || !!parsed
    );
    let installPerTire = 0;
    let totalHST;
    let grandTotal;

    if (tire.isBundle) {
      // Bundle row: price = (tires×4 + rims×4) + install×1 set, all with HST.
      const preTax = tirePrice * itemQty + bundleInstall;
      totalHST = preTax * HST_RATE;
      grandTotal = preTax + totalHST;
    } else if (installEligible) {
      // Per-item override > TPMS flat fee > size-based tire rate
      installPerTire = getInstallFeeForItem(tire, parsed, vehicleType, buyFromQuickRev);
      // Installation applies only to the number of tires to be installed (installQty)
      const installTotal = installPerTire * installQty;
      const preTax = tirePrice * itemQty + installTotal;
      totalHST = preTax * HST_RATE;
      grandTotal = preTax + totalHST;
    } else {
      const preTax = tirePrice * itemQty;
      totalHST = preTax * HST_RATE;
      grandTotal = preTax + totalHST;
    }

    // Sale period cell — only when the sale is currently active
    let salePeriod = '';
    if (sale.saleActive) {
      if (sale.saleStart && sale.saleEnd) {
        salePeriod = `${shortDate(sale.saleStart)} – ${shortDate(sale.saleEnd)}`;
      } else if (sale.saleEnd) {
        salePeriod = `until ${shortDate(sale.saleEnd)}`;
      } else if (sale.saleStart) {
        salePeriod = `from ${shortDate(sale.saleStart)}`;
      }
      onSaleRows.push({
        label: `${tire.brand} ${tire.model} (${tire.size})`,
        regularPrice,
        salePrice: sale.salePrice,
        end: sale.saleEnd,
      });
    } else if (sale.salePrice) {
      pendingSaleRows.push({ label: `${tire.brand} ${tire.model} (${tire.size})`, sale });
    }

    // Size cell: for wheels, one compact line — diameter×width, offset, bolt
    // pattern (e.g. "17×7 ET39 5-114.3"). Parts keep their fitment note.
    let sizeCell = tire.size;
    const cat = tire.category || 'tire';
    if (cat === 'wheel') {
      const w = parseWheelSize(tire.size);
      if (w && (w.boltPattern || w.diameter != null)) {
        const parts = [];
        const dims = [w.diameter != null ? w.diameter : null, w.width != null ? w.width : null].filter(v => v != null);
        if (dims.length) parts.push(dims.join('×'));
        if (w.offset != null && Number.isFinite(w.offset)) parts.push(`ET${w.offset}`);
        if (w.boltPattern) parts.push(String(w.boltPattern).toUpperCase());
        if (parts.length) sizeCell = parts.join(' ');
      }
    } else if (cat === 'part' && tire.fitment) {
      sizeCell = `${tire.size} · Fits: ${tire.fitment}`;
    }

    // Qty column: bundles are quoted per set — one bundle = 4 tires + 4 rims.
    // Show the set count, with the piece breakdown for multi-set rows.
    const qtyCell = tire.isBundle
      ? (itemQty === 1 ? '1 bundle' : `${itemQty} bundles (4 tires + 4 rims each)`)
      : String(itemQty != null ? itemQty : tire.stock);

    const getShippingTime = (item) => {
      if (item.shippingTime) return item.shippingTime;
      const d = item.distributorId || '';
      if (d === 'canadaTire') return '3-7 business days';
      if (d === 'dtTire') return item.etaDescription || 'Same-day / Next day';
      if (d === 'convenient' || d === 'starTires') return 'Same-day / Next day';
      return '—';
    };

    const row = [
      rowCategory(tire),
      tire.brand,
      tire.model,
      sizeCell,
      tire.season || '—',
      qtyCell,
      getShippingTime(tire),
      formatCurrency(tirePrice),  // effective price (sale while active, else regular)
    ];
    if (showPeriod) row.push(salePeriod);               // e.g. "Aug 1 – 15" or "until Aug 15"
    if (showInstallCol) row.push(
      tire.isBundle
        ? (bundleInstall > 0 ? formatCurrency(bundleInstall) : '—')
        : (installPerTire > 0 ? formatCurrency(installPerTire) : '—')
    );  // Installation / programming (per item, per set for bundles)
    row.push(formatCurrency(totalHST), formatCurrency(grandTotal));
    return { cells: row, price: tirePrice, isFree: !!tire.isFree, preTax: tire.isBundle ? tirePrice * itemQty + bundleInstall : tirePrice * itemQty + (installEligible ? installPerTire * installQty : 0), totalHST };
  });

  // Default order for customers: by effective price per tire, lowest first,
  // with free items ($0.00 gifts/accessories) grouped at the very bottom.
  // When the user has manually dragged the quote into a custom order
  // (preserveOrder), respect that exact order — the PDF mirrors the
  // on-screen quote panel.
  if (!preserveOrder) {
    rowMeta.sort((a, b) => {
      if (a.isFree !== b.isFree) return a.isFree ? 1 : -1;
      return (a.price || 0) - (b.price || 0);
    });
  }
  const rows = rowMeta.map(r => r.cells);

  // === TABLE HEADERS ===
  // First column is a one-word category tab so the customer can scan tires vs.
  // wheels/rims vs. parts at a glance. Absent/legacy items render as "Tire".
  const tableHeaders = ['Category', 'Brand', 'Model', 'Size', 'Season', 'Qty', 'Shipping', 'Price/ea'];
  if (showPeriod) tableHeaders.push('Sale Period');
  if (showInstallCol) tableHeaders.push('Install/ea');
  tableHeaders.push('HST', 'Total');

  // Fixed widths keep headers / season / size / price from wrapping the text.
  // Model (index 1) auto-sizes to whatever width remains on the page.
  const col = { category: 0, brand: 1, model: 2, size: 3, season: 4, stock: 5, shipping: 6, price: 7 };
  let next = 8;
  if (showPeriod) col.period = next++;
  if (showInstallCol) col.install = next++;
  col.hst = next++;
  col.total = next++;

  // Fixed widths sized so every header stays on ONE line at 7.5pt bold and
  // common body values (VREDESTEIN, All-Weather, $2,660.90) never wrap.
  // Model auto-sizes to whatever width remains on the page.
  // Usable width = 215.9 - 2*15 = ~186mm.
  //
  // Normal (no extra columns): fixed 141mm -> Model gets ~45mm.
  // With Install/ea: fixed 161mm -> Model ~25mm.
  // With Sale Period: fixed 162mm -> Model ~24mm.
  // With BOTH extra columns the fixed set alone would overflow, so a compact
  // set is used (156mm) and the body font drops to 7.5pt so long names still fit.
  const bothExtras = showPeriod && showInstallCol;
  // Qty column fits "1 bundle" / "4 tires" on one line (bundles + normal rows).
  const columnStyles = bothExtras
    ? {
        [col.category]: { cellWidth: 13 },
        [col.brand]: { cellWidth: 22 },
        [col.size]: { cellWidth: 26 },
        [col.season]: { cellWidth: 19 },
        [col.stock]: { cellWidth: 13 },
        [col.shipping]: { cellWidth: 21 },
        [col.price]: { cellWidth: 16 },
      }
    : showInstallCol || showPeriod
      ? {
          [col.category]: { cellWidth: 12 },
          [col.brand]: { cellWidth: 22 },
          [col.size]: { cellWidth: 28 },
          [col.season]: { cellWidth: 19 },
          [col.stock]: { cellWidth: 13 },
          [col.shipping]: { cellWidth: 22 },
          [col.price]: { cellWidth: 15 },
        }
      : {
          [col.category]: { cellWidth: 15 },
          [col.brand]: { cellWidth: 22 },
          [col.size]: { cellWidth: 26 },
          [col.season]: { cellWidth: 19 },
          [col.stock]: { cellWidth: 14 },
          [col.shipping]: { cellWidth: 24 },
          [col.price]: { cellWidth: 17 },
        };
  if (showPeriod) columnStyles[col.period] = { cellWidth: 21 };
  if (showInstallCol) columnStyles[col.install] = { cellWidth: bothExtras ? 17 : 19 };
  columnStyles[col.hst] = { cellWidth: bothExtras ? 14 : 14 };
  columnStyles[col.total] = { cellWidth: bothExtras ? 16 : 16 };

  doc.autoTable({
    startY: y,
    head: [tableHeaders],
    body: rows,
    theme: 'grid',
    headStyles: {
      fillColor: C.headerBg || false,
      textColor: C.headerText,
      fontSize: 7.5,
      fontStyle: 'bold',
      halign: 'center',
      cellPadding: 1.5,
      lineWidth: bw ? 0.2 : 0.1,
      lineColor: C.border,
    },
    bodyStyles: {
      fontSize: bothExtras ? 7.5 : 8,
      textColor: C.bodyText,
      cellPadding: 1.2,
      lineWidth: bw ? 0.2 : 0.1,
      lineColor: C.border,
    },
    alternateRowStyles: C.altRow
      ? { fillColor: C.altRow }
      : {},
    columnStyles,
    didParseCell(hookData) {
      const cell = hookData && hookData.cell;
      const colIdx = cell && cell.column ? cell.column.index : (hookData && hookData.column ? hookData.column.index : undefined);
      const section = hookData ? hookData.section : undefined;
      // Bold the Total column so the final price stands out on the page.
      if (section === 'body' && colIdx === col.total) {
        cell.styles.fontStyle = 'bold';
        return;
      }
      if (section === 'body' && colIdx === col.category) {
        // One-word category tab in the first column: tire=black, wheel=blue,
        // part=orange. B&W theme keeps everything plain black.
        if (bw) { cell.textColor = [0, 0, 0]; return; }
        const cat = String(cell.raw || '').toLowerCase();
        if (cat === 'wheel') cell.textColor = [32, 86, 185];
        else if (cat === 'part') cell.textColor = [214, 80, 41];
        else if (cat === 'service') cell.textColor = [22, 130, 93];
        else if (cat === 'bundle') cell.textColor = [124, 58, 237]; // purple
        else cell.textColor = [40, 40, 40];
      }
      // Bundles: split the Model cell into two lines — the tire name on the
      // first line, the wheel/SKU on the second ("TIRE × WHEEL" layout).
      // Bundle model strings are built as "<SKU> × <size> <brand> <model> Bundle".
      if (section === 'body' && colIdx === col.model) {
        const raw = String(cell.raw || '');
        const bundle = raw.match(/^(\S{4,12})\s+×\s+(.+?)\s+Bundle$/i);
        if (bundle) {
          cell.text = [bundle[2], `× ${bundle[1]} Bundle`];
          cell.styles.fontStyle = 'bold';
        } else {
          const m = raw.match(/^(.{0,24}?\bS[A-Z0-9]{4,8}) × (.+)$/i);
          if (m) {
            cell.text = [m[1], `× ${m[2]}`];
            cell.styles.fontStyle = 'bold';
          }
        }
      }
    },
    margin: { left: margin, right: margin },
  });

  y = doc.lastAutoTable.finalY + 10;

  // === PRICING BREAKDOWN NOTE ===
  // NOTE: the travel surcharge is intentionally not called out as big bold
  // text after the table — it is folded into the small breakdown paragraph
  // below (and a short bullet in the notes) to stay factual and low-key.
  const pageLimit = pageHeight - 47; // keep notes above the footer
  if (y < pageLimit) {
    doc.setTextColor(...C.bodyText);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('Pricing Breakdown:', margin, y);
    y += 4;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    const hasBundles = tires.some(t => t.isBundle);
    const breakdownNote = hasBundles
      ? `Bundle rows cover 4 tires + 4 rims per set${includeInstallation ? ' plus installation' : ''}; each price includes item cost (pre-tax) + installation where applicable + 14% HST. HST applies to installation.`
      : includeInstallation
        ? `Quote covers ${quantity} item(s); installation applies to ${installQty} of the installable tires. Each price includes item cost (pre-tax) + installation (pre-tax, where applicable) + 14% HST on both. HST applies to installation.${travelSurcharge > 0 ? ` A travel surcharge of ${formatCurrency(travelSurcharge)} applies per job.` : ''}`
        : `Each price includes: item cost + 14% HST. Installation not included.`;

    const breakdownLines = doc.splitTextToSize(breakdownNote, pageWidth - margin * 2);
    breakdownLines.forEach(line => {
      doc.text(line, margin, y);
      y += 3;
    });
    y += 2;
  }

  // === PRICING NOTES ===
  if (y < pageHeight - 37) {
    doc.setTextColor(...C.bodyText);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('Pricing Notes:', margin, y);
    y += 5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const notes = [];

    // Bundles: one single global note replaces all the repetitive bullets —
    // the install fee is already visible per-row in the Install column.
    const bundleItems = tires.filter(t => t.isBundle);
    const bundleInstallLine = tires.find(t => t.isBundleInstall);
    const bundleRate = (bundleItems[0] && Number(bundleItems[0].installRate)) || (bundleInstallLine && bundleInstallLine.bundleInstallRate) || 0;
    if (bundleItems.length > 0) {
      notes.push(`• All bundle options include a ${formatCurrency(bundleRate)}/set installation fee, quoted as a single job.`);
    } else {
      // Installation-service line items (customer-supplied tires)
      tires.filter(t => t.isService && !t.isBundle && !t.isBundleInstall).forEach(t => {
        notes.push(`• ${t.brand} ${t.model}: ${t.serviceDesc || 'installation'} — ${formatCurrency(t.servicePerUnit || 0)} per ${t.serviceUnit || 'tire'} × ${t.serviceQty || 1} ${t.serviceUnit || 'tire'}${(t.serviceQty || 1) === 1 ? '' : 's'}, quoted as one job`);
      });

      // Only add installation notes if installation is included. The 10%
      // QuickRev discount is an internal detail — never shown to the customer.
      if (includeInstallation && !bundleInstallLine) {
        notes.push(`• Installation includes off-rims mounting, balancing, and valve stems`);
      } else if (!includeInstallation && !bundleInstallLine) {
        notes.push(`• Installation not included — ask for installation rates`);
      }

      // TPMS sensors: flat per-sensor programming fee (different from tire install rates)
      // Only mention it when the TPMS fee is NOT overridden per-item.
      if (tires.some(t => isTpmsItem(t) && (t.installFee == null || t.installFee === ''))) {
        notes.push(`• TPMS sensor programming: ${formatCurrency(TPMS_PROGRAM_FEE)} per sensor (flat rate)`);
      }

      // Sale notes — active sales (with period + regular price) and pending sales
      onSaleRows.forEach(row => {
        notes.push(`• ${row.label}: on sale ${formatCurrency(row.salePrice)} (regular ${formatCurrency(row.regularPrice)})${row.end ? ` until ${row.end.toLocaleDateString()}` : ''} — regular price applies after the sale ends`);
      });
      pendingSaleRows.forEach(row => {
        const s = row.sale;
        notes.push(`• ${row.label}: sale of ${formatCurrency(s.salePrice)} ${s.saleEnd && s.saleEnd < new Date() ? `ended ${s.saleEnd.toLocaleDateString()}` : `starts ${s.saleStart ? s.saleStart.toLocaleDateString() : 'soon'}`} — regular price applies now`);
      });

      // Free items note
      tires.forEach(t => {
        if (t && t.isFree) notes.push(`• ${t.brand} ${t.model} (${t.size}): free item`);
      });

      // Travel surcharge note
      if (travelSurcharge > 0) {
        notes.push(`• Travel surcharge of ${formatCurrency(travelSurcharge)} applies${postalCode ? ` for postal code ${postalCode.toUpperCase()}` : ''} — per job, not per tire`);
      } else if (postalCode) {
        notes.push(`• No travel surcharge for postal code ${postalCode.toUpperCase()}`);
      }

      notes.push(`• Stock levels are estimates and subject to change`);
    }

    // Each note renders on ONE line: anything too long is truncated with an
    // ellipsis instead of wrapping into the next note's space.
    const maxNoteWidth = pageWidth - margin * 2 - 4;
    notes.forEach(note => {
      let text = note;
      if (doc.getTextWidth(text) > maxNoteWidth) {
        while (text.length > 4 && doc.getTextWidth(text + '…') > maxNoteWidth) text = text.slice(0, -1);
        text = text.trimEnd() + '…';
      }
      doc.text(text, margin, y);
      y += 4;
    });

    y += 3;
  }

  // === TOTALS BLOCK (opt-in) ===
  // Sum of every row: pre-tax subtotal, HST, travel surcharge, grand total.
  // Only rendered when showTotals is set — many quotes are option sheets where
  // a single combined number across options would be misleading.
  if (showTotals) {
    if (y > pageHeight - 40) { doc.addPage(); y = 20; }
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;

    let subtotalPreTax = 0;
    let subtotalHST = 0;
    rowMeta.forEach(r => {
      // Recompute from stored row math: grand = preTax + hst
      // preTax and hst were folded into grandTotal; recover via cells is
      // fragile, so rowMeta carries the computed parts below.
      subtotalPreTax += r.preTax || 0;
      subtotalHST += r.totalHST || 0;
    });
    const grand = subtotalPreTax + subtotalHST + travelSurcharge;

    const line = (label, value, bold = false) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(bold ? 11 : 9);
      doc.setTextColor(...C.bodyText);
      doc.text(label, margin, y);
      doc.text(value, pageWidth - margin, y, { align: 'right' });
      y += bold ? 7 : 5;
    };

    line('Subtotal (pre-tax)', formatCurrency(subtotalPreTax));
    line('HST (14%)', formatCurrency(subtotalHST));
    if (travelSurcharge > 0) line('Travel surcharge (per job)', formatCurrency(travelSurcharge));
    doc.setDrawColor(...(bw ? [0, 0, 0] : C.muted));
    doc.line(margin, y - 2, pageWidth - margin, y - 2);
    y += 2;
    line('Grand Total', formatCurrency(grand), true);
  }

  // === FOOTER ===
  doc.setTextColor(...C.muted);
  doc.setFontSize(8);
  const footerY = pageHeight - 12;
  doc.text(`Generated ${new Date().toLocaleString()}`, margin, footerY);
  doc.text('QuickRev Inc. | quickrev.ca', pageWidth - margin, footerY, { align: 'right' });

  // Save (or return the doc for live preview)
  const sizeLabel = (tireSize || 'quote').replace(/[^0-9a-zA-Z-]/g, '-');
  const filename = `QuickRev-Options-${sizeLabel}-${new Date().toISOString().slice(0, 10)}.pdf`;
  if (previewOnly) {
    doc.__filename = filename;
    return doc;
  }
  doc.save(filename);
}