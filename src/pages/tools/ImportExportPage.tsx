import React, { useMemo, useState } from 'react';
import {
  Upload,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import {
  calculateProductProfitabilityList,
  calculateProfitAndLoss,
} from '../../lib/calculations/engine';
import {
  exportMultiSheetExcel,
  exportProfitLossPDF,
  exportToCSV,
  exportToExcel,
  parseSpreadsheetFile,
} from '../../lib/export';
import { safeNum } from '../../lib/format';
import type { ExpenseCategoryName, PaymentMethod } from '../../types';
import { Badge, Button, Card, CardHeader, PageHeader, Select } from '../../components/ui/Primitives';

type ImportEntity = 'products' | 'customers' | 'suppliers' | 'expenses';

interface StagedRow {
  rowIndex: number;
  data: Record<string, string | number>;
  errors: string[];
  isDuplicate: boolean;
}

const SAMPLE_TEMPLATES: Record<ImportEntity, Record<string, string | number>[]> = {
  products: [
    {
      name: 'Wai Wai Veg Noodles Pack of 5',
      sku: 'BV-WAI-VEG5',
      unit: 'Packet',
      purchasePrice: 95,
      sellingPrice: 120,
      currentStock: 40,
      lowStockThreshold: 10,
      transportCostPerUnit: 3,
      packagingCostPerUnit: 2,
    },
    {
      name: 'Patanjali Dant Kanti 200g',
      sku: 'PC-DK-200',
      unit: 'Piece',
      purchasePrice: 125,
      sellingPrice: 165,
      currentStock: 30,
      lowStockThreshold: 8,
      transportCostPerUnit: 4,
      packagingCostPerUnit: 2,
    },
  ],
  customers: [
    { name: 'Thapa Provision Store', phone: '9841239876', email: 'thapa@example.com', address: 'Chabahil, Kathmandu', openingBalance: 0 },
  ],
  suppliers: [
    { name: 'Lalitpur Wholesale House', phone: '9851099887', email: 'orders@lalitpurwh.np', address: 'Patan, Lalitpur', openingBalance: 0 },
  ],
  expenses: [
    { name: 'Store Cleaning Supplies', category: 'Maintenance', amount: 1200, date: '2026-12-20', vendor: 'Local Mart', paymentMethod: 'cash' },
  ],
};

export function ImportExportPage() {
  const {
    activeBusiness,
    products,
    categories,
    parties,
    sales,
    salesReturns,
    purchases,
    expenses,
    otherIncomes,
    settings,
    dateRange,
    bulkImportProducts,
    bulkImportParties,
    bulkImportExpenses,
  } = useApp();
  const toast = useToast();

  const [entity, setEntity] = useState<ImportEntity>('products');
  const [stagedRows, setStagedRows] = useState<StagedRow[]>([]);
  const [fileName, setFileName] = useState('');

  const existingSkus = useMemo(() => new Set(products.map((p) => p.sku.toLowerCase())), [products]);
  const existingPartyNames = useMemo(() => new Set(parties.map((p) => p.name.toLowerCase())), [parties]);

  const validateRow = (
    ent: ImportEntity,
    raw: Record<string, string | number>,
    idx: number
  ): StagedRow => {
    const errors: string[] = [];
    let isDuplicate = false;

    if (ent === 'products') {
      const name = String(raw.name ?? '').trim();
      const sku = String(raw.sku ?? '').trim();
      const pPrice = safeNum(raw.purchasePrice, -1);
      const sPrice = safeNum(raw.sellingPrice, -1);
      const stock = safeNum(raw.currentStock, -1);
      if (!name) errors.push('Missing product name');
      if (!sku) errors.push('Missing SKU');
      if (pPrice < 0) errors.push('Invalid purchase price');
      if (sPrice < 0) errors.push('Invalid selling price');
      if (stock < 0) errors.push('Invalid stock');
      if (sku && existingSkus.has(sku.toLowerCase())) isDuplicate = true;
    } else if (ent === 'customers' || ent === 'suppliers') {
      const name = String(raw.name ?? '').trim();
      if (!name) errors.push('Missing party name');
      if (name && existingPartyNames.has(name.toLowerCase())) isDuplicate = true;
    } else if (ent === 'expenses') {
      const name = String(raw.name ?? '').trim();
      const amt = safeNum(raw.amount, -1);
      if (!name) errors.push('Missing expense name');
      if (amt <= 0) errors.push('Amount must be > 0');
    }

    return { rowIndex: idx + 1, data: raw, errors, isDuplicate };
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.length === 0) {
        toast.warning('Empty file', 'No rows found in the uploaded spreadsheet.');
        return;
      }
      setStagedRows(parsed.map((row, idx) => validateRow(entity, row, idx)));
      toast.info('File parsed', `Loaded ${parsed.length} rows for validation.`);
    } catch {
      toast.error('Upload failed', 'Please upload a valid .xlsx or .csv file.');
    }
  };

  const updateCell = (idx: number, key: string, value: string) => {
    setStagedRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const nextData = { ...row.data, [key]: value };
        return validateRow(entity, nextData, i);
      })
    );
  };

  const validImportable = stagedRows.filter((r) => r.errors.length === 0 && !r.isDuplicate);
  const invalidCount = stagedRows.filter((r) => r.errors.length > 0).length;
  const duplicateCount = stagedRows.filter((r) => r.isDuplicate).length;

  const handleConfirmImport = () => {
    if (validImportable.length === 0) {
      toast.warning('No valid new rows to import');
      return;
    }

    let imported = 0;
    if (entity === 'products') {
      imported = bulkImportProducts(
        validImportable.map((r) => {
          const pp = safeNum(r.data.purchasePrice, 0);
          const tr = safeNum(r.data.transportCostPerUnit, 0);
          const pk = safeNum(r.data.packagingCostPerUnit, 0);
          return {
            name: String(r.data.name).trim(),
            sku: String(r.data.sku).trim(),
            categoryId: categories[0]?.id ?? 'cat-personal',
            unit: String(r.data.unit || settings.defaultUnit),
            purchasePrice: pp,
            averageCost: pp + tr + pk,
            lastSupplierDiscountPerUnit: 0,
            nonRecoverableTaxPerUnit: 0,
            transportCostPerUnit: tr,
            packagingCostPerUnit: pk,
            loadingCostPerUnit: 0,
            otherDirectCostPerUnit: 0,
            sellingPrice: safeNum(r.data.sellingPrice, 0),
            defaultDiscount: 0,
            targetMargin: settings.defaultProfitMargin,
            openingStock: safeNum(r.data.currentStock, 0),
            currentStock: safeNum(r.data.currentStock, 0),
            lowStockThreshold: safeNum(r.data.lowStockThreshold, 10),
            allocatedOverheadPerUnit: 0,
          };
        })
      );
    } else if (entity === 'customers' || entity === 'suppliers') {
      imported = bulkImportParties(
        validImportable.map((r) => ({
          name: String(r.data.name).trim(),
          type: entity === 'customers' ? 'customer' : 'supplier',
          phone: String(r.data.phone ?? ''),
          email: String(r.data.email ?? '') || undefined,
          address: String(r.data.address ?? '') || undefined,
          openingBalance: safeNum(r.data.openingBalance, 0),
        }))
      );
    } else if (entity === 'expenses') {
      imported = bulkImportExpenses(
        validImportable.map((r) => ({
          name: String(r.data.name).trim(),
          category: (String(r.data.category || 'Other') as ExpenseCategoryName),
          amount: safeNum(r.data.amount, 0),
          date: String(r.data.date || new Date().toISOString().slice(0, 10)),
          paymentMethod: (String(r.data.paymentMethod || 'cash') as PaymentMethod),
          vendor: String(r.data.vendor ?? '') || undefined,
          isRecurring: false,
          expenseType: 'indirect',
          costBehavior: 'variable',
          includedInInventoryCost: false,
        }))
      );
    }

    toast.success(
      'Import complete',
      `Imported ${imported} new ${entity}. Duplicates (${duplicateCount}) were safely skipped without overwriting.`
    );
    setStagedRows([]);
    setFileName('');
  };

  const handleFullExport = () => {
    const prof = calculateProductProfitabilityList(products, sales, salesReturns, settings);
    exportMultiSheetExcel(
      [
        {
          name: 'Products',
          rows: products.map((p) => ({
            SKU: p.sku,
            Name: p.name,
            Unit: p.unit,
            PurchasePrice: p.purchasePrice,
            AverageLandedCost: p.averageCost,
            SellingPrice: p.sellingPrice,
            CurrentStock: p.currentStock,
          })),
        },
        {
          name: 'Sales',
          rows: sales.map((s) => ({
            Invoice: s.invoiceNumber,
            Date: s.saleDate,
            Customer: s.customerName,
            Total: s.totalAmount,
            COGS: s.totalCogs,
            GrossProfit: s.grossProfit,
            Status: s.paymentStatus,
          })),
        },
        {
          name: 'Purchases',
          rows: purchases.map((p) => ({
            Bill: p.invoiceNumber,
            Date: p.purchaseDate,
            Supplier: p.supplierName,
            Total: p.totalAmount,
            Status: p.paymentStatus,
          })),
        },
        {
          name: 'Expenses',
          rows: expenses.map((e) => ({
            Date: e.date,
            Name: e.name,
            Category: e.category,
            Amount: e.amount,
            IncludedInInventoryCost: e.includedInInventoryCost,
          })),
        },
        {
          name: 'ProductProfitability',
          rows: prof.map((r) => ({
            Product: r.product.name,
            UnitsSold: r.unitsSold,
            Revenue: r.revenue,
            ActualProfit: r.actualProfit,
            MarginPct: r.profitMargin,
            Status: r.status,
          })),
        },
      ],
      `ProfitSathi-Complete-Business-${activeBusiness.name.replace(/\s+/g, '-')}.xlsx`
    );
    toast.success('Complete business Excel workbook downloaded');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Import & Export Center"
        subtitle="Safely import spreadsheets with validation & duplicate detection, or export reports in Excel, CSV, and PDF"
      />

      {/* 6-Step Import Workflow */}
      <Card>
        <CardHeader
          title="Import Business Data (Excel / CSV)"
          subtitle="Step 1: Download template → Step 2: Upload file → Step 3–5: Fix any errors inline → Step 6: Confirm import"
        />

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3 items-end">
          <Select
            label="Data Type to Import"
            value={entity}
            onChange={(e) => {
              setEntity(e.target.value as ImportEntity);
              setStagedRows([]);
              setFileName('');
            }}
          >
            <option value="products">Products</option>
            <option value="customers">Customers</option>
            <option value="suppliers">Suppliers</option>
            <option value="expenses">Expenses</option>
          </Select>

          <Button
            variant="outline"
            leftIcon={<Download className="h-4 w-4" />}
            onClick={() => {
              exportToExcel(SAMPLE_TEMPLATES[entity], `ProfitSathi-Sample-${entity}`, entity);
              toast.success('Sample Excel template downloaded');
            }}
          >
            1. Download Sample Template
          </Button>

          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#087F5B] px-4 py-2 text-sm font-medium text-white hover:bg-[#065F46]">
            <Upload className="h-4 w-4" />
            <span>2. Upload Excel / CSV</span>
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        {/* Staged Validation Preview */}
        {stagedRows.length > 0 ? (
          <div className="mt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F6F8FA] dark:bg-slate-900/60 px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">File: {fileName}</span>
                <Badge variant="success">{validImportable.length} ready</Badge>
                {invalidCount > 0 ? <Badge variant="danger">{invalidCount} invalid</Badge> : null}
                {duplicateCount > 0 ? (
                  <Badge variant="warning">{duplicateCount} duplicates (will be skipped)</Badge>
                ) : null}
              </div>
              <Button
                size="sm"
                leftIcon={<CheckCircle2 className="h-4 w-4" />}
                disabled={validImportable.length === 0}
                onClick={handleConfirmImport}
              >
                Confirm Import ({validImportable.length} rows)
              </Button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#E4E7EC] dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[#667085]">
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Validation</th>
                    {Object.keys(stagedRows[0].data).map((k) => (
                      <th key={k} className="px-3 py-2">{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
                  {stagedRows.map((row, idx) => (
                    <tr
                      key={idx}
                      className={
                        row.errors.length > 0
                          ? 'bg-red-50/70 dark:bg-red-950/20'
                          : row.isDuplicate
                            ? 'bg-amber-50/60 dark:bg-amber-950/20'
                            : ''
                      }
                    >
                      <td className="px-3 py-2 font-mono">{row.rowIndex}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {row.errors.length > 0 ? (
                          <span className="inline-flex items-center gap-1 text-[#DC2626] font-medium">
                            <AlertCircle className="h-3.5 w-3.5" />
                            {row.errors.join(', ')}
                          </span>
                        ) : row.isDuplicate ? (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Duplicate (skipped)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#16A34A] font-medium">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Valid
                          </span>
                        )}
                      </td>
                      {Object.entries(row.data).map(([k, v]) => (
                        <td key={k} className="px-2 py-1.5">
                          <input
                            type="text"
                            value={String(v ?? '')}
                            onChange={(e) => updateCell(idx, k, e.target.value)}
                            className="w-28 rounded border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-2 py-1 text-xs"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Card>

      {/* Export Center */}
      <Card>
        <CardHeader
          title="Export Business Data & Financial Reports"
          subtitle="Download clean spreadsheets or print-ready PDF statements anytime"
          action={
            <Button size="sm" leftIcon={<FileSpreadsheet className="h-4 w-4" />} onClick={handleFullExport}>
              Download Complete Business Excel
            </Button>
          }
        />

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: 'Product Catalog',
              count: `${products.length} products`,
              onExcel: () => exportToExcel(products.map((p) => ({ SKU: p.sku, Name: p.name, Purchase: p.purchasePrice, LandedCost: p.averageCost, Selling: p.sellingPrice, Stock: p.currentStock })), 'Products'),
              onCsv: () => exportToCSV(products.map((p) => ({ SKU: p.sku, Name: p.name, Selling: p.sellingPrice, Stock: p.currentStock })), 'Products'),
            },
            {
              title: 'Sales Ledger',
              count: `${sales.length} invoices`,
              onExcel: () => exportToExcel(sales.map((s) => ({ Invoice: s.invoiceNumber, Date: s.saleDate, Customer: s.customerName, Total: s.totalAmount, COGS: s.totalCogs, GrossProfit: s.grossProfit })), 'Sales'),
              onCsv: () => exportToCSV(sales.map((s) => ({ Invoice: s.invoiceNumber, Date: s.saleDate, Customer: s.customerName, Total: s.totalAmount })), 'Sales'),
            },
            {
              title: 'Purchases Ledger',
              count: `${purchases.length} bills`,
              onExcel: () => exportToExcel(purchases.map((p) => ({ Bill: p.invoiceNumber, Date: p.purchaseDate, Supplier: p.supplierName, Total: p.totalAmount, Paid: p.amountPaid })), 'Purchases'),
              onCsv: () => exportToCSV(purchases.map((p) => ({ Bill: p.invoiceNumber, Date: p.purchaseDate, Supplier: p.supplierName, Total: p.totalAmount })), 'Purchases'),
            },
            {
              title: 'Expenses Ledger',
              count: `${expenses.length} records`,
              onExcel: () => exportToExcel(expenses.map((e) => ({ Date: e.date, Name: e.name, Category: e.category, Amount: e.amount })), 'Expenses'),
              onCsv: () => exportToCSV(expenses.map((e) => ({ Date: e.date, Name: e.name, Category: e.category, Amount: e.amount })), 'Expenses'),
            },
          ].map((item) => (
            <div key={item.title} className="rounded-xl border border-[#E4E7EC] dark:border-slate-800 p-4">
              <p className="text-sm font-semibold">{item.title}</p>
              <p className="text-xs text-[#667085]">{item.count}</p>
              <div className="mt-3 flex gap-2">
                <Button size="xs" variant="secondary" onClick={() => { item.onExcel(); toast.success(`${item.title} Excel exported`); }}>
                  Excel
                </Button>
                <Button size="xs" variant="outline" onClick={() => { item.onCsv(); toast.success(`${item.title} CSV exported`); }}>
                  CSV
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-[#E4E7EC] dark:border-slate-800 pt-4">
          <Button
            size="sm"
            variant="outline"
            leftIcon={<FileText className="h-4 w-4" />}
            onClick={() => {
              const pnl = calculateProfitAndLoss(sales, salesReturns, expenses, otherIncomes, dateRange);
              exportProfitLossPDF(pnl, activeBusiness.name, `${dateRange.startDate} to ${dateRange.endDate}`);
              toast.success('Profit & Loss PDF exported');
            }}
          >
            Export Profit &amp; Loss PDF
          </Button>
        </div>
      </Card>
    </div>
  );
}
