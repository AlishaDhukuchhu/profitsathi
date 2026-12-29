import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Business, Sale } from '../types';
import type { ProfitAndLossReport } from './calculations/engine';
import { formatNPR, formatPercent } from './format';

/**
 * Export an array of flat row objects to an Excel (.xlsx) workbook.
 */
export function exportToExcel(
  rows: Record<string, string | number | boolean | null | undefined>[],
  filename: string,
  sheetName = 'Data'
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  const safeName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  XLSX.writeFile(workbook, safeName);
}

/**
 * Export an array of flat row objects to CSV.
 */
export function exportToCSV(
  rows: Record<string, string | number | boolean | null | undefined>[],
  filename: string
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(worksheet);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Export a multi-sheet Excel workbook (e.g., full business export).
 */
export function exportMultiSheetExcel(
  sheets: { name: string; rows: Record<string, string | number | boolean | null | undefined>[] }[],
  filename: string
): void {
  const workbook = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.json_to_sheet(s.rows.length > 0 ? s.rows : [{ info: 'No records' }]);
    XLSX.utils.book_append_sheet(workbook, ws, s.name.slice(0, 31));
  }
  const safeName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  XLSX.writeFile(workbook, safeName);
}

/**
 * Generic clean financial PDF report generator.
 */
export function exportTableToPDF(options: {
  title: string;
  subtitle?: string;
  businessName: string;
  headers: string[];
  rows: (string | number)[][];
  summaryPairs?: { label: string; value: string }[];
  filename: string;
}): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });

  doc.setFillColor(8, 127, 91);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 64, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(options.businessName, 40, 28);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text(options.title, 40, 48);

  if (options.subtitle) {
    doc.setTextColor(102, 112, 133);
    doc.setFontSize(9.5);
    doc.text(options.subtitle, 40, 82);
  }

  let startY = options.subtitle ? 96 : 82;

  if (options.summaryPairs && options.summaryPairs.length > 0) {
    doc.setDrawColor(228, 231, 236);
    doc.setFillColor(246, 248, 250);
    doc.roundedRect(40, startY, doc.internal.pageSize.getWidth() - 80, 44, 6, 6, 'FD');
    const colW = (doc.internal.pageSize.getWidth() - 80) / options.summaryPairs.length;
    options.summaryPairs.forEach((pair, idx) => {
      const x = 52 + idx * colW;
      doc.setFontSize(8);
      doc.setTextColor(102, 112, 133);
      doc.text(pair.label, x, startY + 16);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(24, 34, 48);
      doc.text(pair.value, x, startY + 34);
      doc.setFont('helvetica', 'normal');
    });
    startY += 58;
  }

  autoTable(doc, {
    startY,
    head: [options.headers],
    body: options.rows,
    theme: 'grid',
    headStyles: {
      fillColor: [8, 127, 91],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
      textColor: [24, 34, 48],
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 40, right: 40 },
  });

  const safeName = options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`;
  doc.save(safeName);
}

/**
 * Dedicated Sales Invoice PDF Export.
 */
export function exportSaleInvoicePDF(sale: Sale, business: Business): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const width = doc.internal.pageSize.getWidth();

  doc.setFillColor(8, 127, 91);
  doc.rect(0, 0, width, 74, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text(business.name, 40, 34);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`${business.address}  |  ${business.phone}${business.panVatNumber ? `  |  PAN: ${business.panVatNumber}` : ''}`, 40, 54);

  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('SALES INVOICE', width - 40, 34, { align: 'right' });
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(sale.invoiceNumber, width - 40, 52, { align: 'right' });

  doc.setTextColor(24, 34, 48);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Bill To:', 40, 102);
  doc.setFont('helvetica', 'normal');
  doc.text(sale.customerName, 40, 118);

  doc.setFont('helvetica', 'bold');
  doc.text('Invoice Date:', width - 180, 102);
  doc.text('Payment Method:', width - 180, 118);
  doc.text('Payment Status:', width - 180, 134);
  doc.setFont('helvetica', 'normal');
  doc.text(sale.saleDate, width - 40, 102, { align: 'right' });
  doc.text(sale.paymentMethod.replace('_', ' ').toUpperCase(), width - 40, 118, { align: 'right' });
  doc.text(sale.paymentStatus.toUpperCase(), width - 40, 134, { align: 'right' });

  autoTable(doc, {
    startY: 154,
    head: [['Item', 'SKU', 'Qty', 'Unit Price', 'Discount', 'Line Total']],
    body: sale.items.map((item) => [
      item.productName,
      item.sku,
      String(item.quantity),
      formatNPR(item.unitPrice, { showDecimals: true }),
      formatNPR(item.discount, { showDecimals: true }),
      formatNPR(item.lineTotal, { showDecimals: true }),
    ]),
    theme: 'striped',
    headStyles: { fillColor: [8, 127, 91], textColor: 255, fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 6 },
    margin: { left: 40, right: 40 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 320;
  const sumX = width - 220;
  let y = finalY + 24;

  const drawRow = (label: string, val: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 11 : 9.5);
    doc.text(label, sumX, y);
    doc.text(val, width - 40, y, { align: 'right' });
    y += 18;
  };

  drawRow('Subtotal', formatNPR(sale.subtotal, { showDecimals: true }));
  drawRow('Discount', `- ${formatNPR(sale.discount, { showDecimals: true })}`);
  if (sale.taxAmount > 0) {
    drawRow('Tax (VAT)', formatNPR(sale.taxAmount, { showDecimals: true }));
  }
  drawRow('Total Amount', formatNPR(sale.totalAmount, { showDecimals: true }), true);
  drawRow('Amount Paid', formatNPR(sale.amountPaid, { showDecimals: true }));
  const due = Math.max(0, sale.totalAmount - sale.amountPaid);
  drawRow('Balance Due', formatNPR(due, { showDecimals: true }), due > 0);

  doc.setFontSize(8.5);
  doc.setTextColor(102, 112, 133);
  doc.text('Generated by ProfitSathi — Smart Product Profitability & Pricing Assistant', 40, doc.internal.pageSize.getHeight() - 32);

  doc.save(`${sale.invoiceNumber}.pdf`);
}

/**
 * Dedicated Profit & Loss PDF export.
 */
export function exportProfitLossPDF(
  pnl: ProfitAndLossReport,
  businessName: string,
  periodLabel: string
): void {
  const rows: (string | number)[][] = [
    ['Net Sales (+)', formatNPR(pnl.netSales, { showDecimals: true }), '100.0%'],
    [
      'Cost of Goods Sold (-)',
      formatNPR(pnl.costOfGoodsSold, { showDecimals: true }),
      formatPercent(pnl.netSales > 0 ? (pnl.costOfGoodsSold / pnl.netSales) * 100 : 0),
    ],
    ['Gross Profit', formatNPR(pnl.grossProfit, { showDecimals: true }), formatPercent(pnl.grossProfitMargin)],
    ['Other Income (+)', formatNPR(pnl.otherIncomeTotal, { showDecimals: true }), formatPercent(pnl.netSales > 0 ? (pnl.otherIncomeTotal / pnl.netSales) * 100 : 0)],
    ['Operating Expenses (-)', formatNPR(pnl.operatingExpensesTotal, { showDecimals: true }), formatPercent(pnl.expenseToRevenueRatio)],
    ...pnl.expensesByCategory.map((e) => [
      `   • ${e.category}`,
      formatNPR(e.amount, { showDecimals: true }),
      formatPercent(e.percentOfRevenue),
    ]),
    [
      pnl.netProfit >= 0 ? 'Net Profit' : 'Net Loss',
      formatNPR(pnl.netProfit, { showDecimals: true }),
      formatPercent(pnl.netProfitMargin),
    ],
  ];

  exportTableToPDF({
    title: 'Profit & Loss Statement',
    subtitle: `Period: ${periodLabel}  |  Reconciled from stored transactions`,
    businessName,
    headers: ['Line Item', 'Amount (NPR)', '% of Net Sales'],
    rows,
    summaryPairs: [
      { label: 'Net Sales', value: formatNPR(pnl.netSales) },
      { label: 'Gross Profit', value: formatNPR(pnl.grossProfit) },
      { label: 'Operating Expenses', value: formatNPR(pnl.operatingExpensesTotal) },
      { label: 'Net Profit', value: formatNPR(pnl.netProfit) },
    ],
    filename: `ProfitSathi-PnL-${periodLabel.replace(/\s+/g, '-')}.pdf`,
  });
}

/**
 * Parse an uploaded Excel (.xlsx/.xls) or CSV file into rows.
 */
export async function parseSpreadsheetFile(
  file: File
): Promise<Record<string, string | number>[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const worksheet = workbook.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_json<Record<string, string | number>>(worksheet, { defval: '' });
}
