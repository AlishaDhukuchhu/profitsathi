import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Printer, Search, ArrowUpDown } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import {
  calculatePartyBalances,
  calculateProductProfitabilityList,
  roundCurrency,
} from '../../lib/calculations/engine';
import { formatNPR, formatPercent, isDateInRange } from '../../lib/format';
import { exportTableToPDF, exportToExcel } from '../../lib/export';
import { Button, Card, PageHeader } from '../../components/ui/Primitives';

interface ReportColumn {
  key: string;
  label: string;
  align?: 'left' | 'right';
}

interface ReportDataset {
  title: string;
  subtitle: string;
  columns: ReportColumn[];
  rows: Record<string, string | number>[];
  summary: { label: string; value: string }[];
}

export function ReportDetailPage({ forcedSlug }: { forcedSlug?: string }) {
  const params = useParams();
  const slug = forcedSlug ?? params.reportType ?? 'sales';
  const navigate = useNavigate();
  const toast = useToast();

  const {
    activeBusiness,
    products,
    categories,
    parties,
    sales,
    salesReturns,
    purchases,
    purchaseReturns,
    expenses,
    otherIncomes,
    payments,
    inventoryMovements,
    settings,
    dateRange,
  } = useApp();

  const [useDateFilter, setUseDateFilter] = useState(false);
  const [search, setSearch] = useState('');
  const [sortCol, setSortCol] = useState<string>('');
  const [sortAsc, setSortAsc] = useState(false);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const dataset = useMemo<ReportDataset>(() => {
    const fSales = useDateFilter ? sales.filter((s) => isDateInRange(s.saleDate, dateRange)) : sales;
    const fPurchases = useDateFilter
      ? purchases.filter((p) => isDateInRange(p.purchaseDate, dateRange))
      : purchases;
    const fExpenses = useDateFilter
      ? expenses.filter((e) => !e.includedInInventoryCost && isDateInRange(e.date, dateRange))
      : expenses.filter((e) => !e.includedInInventoryCost);
    const fIncome = useDateFilter
      ? otherIncomes.filter((i) => isDateInRange(i.date, dateRange))
      : otherIncomes;

    const profRows = calculateProductProfitabilityList(
      products,
      sales,
      salesReturns,
      settings,
      useDateFilter ? dateRange : undefined
    );

    const partyBalances = calculatePartyBalances(
      parties.map((p) => p.id),
      new Map(parties.map((p) => [p.id, p.openingBalance])),
      sales,
      salesReturns,
      purchases,
      payments
    );

    switch (slug) {
      case 'sales': {
        const total = fSales.reduce((a, b) => a + b.totalAmount, 0);
        const profit = fSales.reduce((a, b) => a + b.grossProfit, 0);
        return {
          title: 'Sales Report',
          subtitle: 'Detailed sales invoices with locked historical COGS and gross profit',
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'invoice', label: 'Invoice #' },
            { key: 'customer', label: 'Customer' },
            { key: 'method', label: 'Method' },
            { key: 'revenue', label: 'Net Sales (Rs.)', align: 'right' },
            { key: 'cogs', label: 'COGS (Rs.)', align: 'right' },
            { key: 'profit', label: 'Gross Profit (Rs.)', align: 'right' },
            { key: 'status', label: 'Status' },
          ],
          rows: fSales.map((s) => ({
            date: s.saleDate,
            invoice: s.invoiceNumber,
            customer: s.customerName,
            method: s.paymentMethod,
            revenue: s.netSalesRevenue,
            cogs: s.totalCogs,
            profit: s.grossProfit,
            status: s.paymentStatus,
          })),
          summary: [
            { label: 'Invoices', value: String(fSales.length) },
            { label: 'Total Sales', value: formatNPR(total) },
            { label: 'Gross Profit', value: formatNPR(profit) },
          ],
        };
      }

      case 'purchases': {
        const total = fPurchases.reduce((a, b) => a + b.totalAmount, 0);
        const due = fPurchases.reduce((a, b) => a + Math.max(0, b.totalAmount - b.amountPaid), 0);
        return {
          title: 'Purchase Report',
          subtitle: 'All supplier stock purchases including direct freight and packaging',
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'bill', label: 'Bill #' },
            { key: 'supplier', label: 'Supplier' },
            { key: 'direct', label: 'Direct Costs', align: 'right' },
            { key: 'total', label: 'Total (Rs.)', align: 'right' },
            { key: 'paid', label: 'Paid (Rs.)', align: 'right' },
            { key: 'status', label: 'Status' },
          ],
          rows: fPurchases.map((p) => ({
            date: p.purchaseDate,
            bill: p.invoiceNumber,
            supplier: p.supplierName,
            direct: p.transportCost + p.packagingCost + p.loadingCost + p.additionalCharges,
            total: p.totalAmount,
            paid: p.amountPaid,
            status: p.paymentStatus,
          })),
          summary: [
            { label: 'Bills', value: String(fPurchases.length) },
            { label: 'Total Purchases', value: formatNPR(total) },
            { label: 'Payable Due', value: formatNPR(due) },
          ],
        };
      }

      case 'sales-returns':
        return {
          title: 'Sales Return Report',
          subtitle: 'Customer refunds and reversed historical COGS',
          columns: [
            { key: 'date', label: 'Return Date' },
            { key: 'invoice', label: 'Invoice #' },
            { key: 'customer', label: 'Customer' },
            { key: 'refund', label: 'Refund (Rs.)', align: 'right' },
            { key: 'cogs', label: 'COGS Reversed', align: 'right' },
            { key: 'reason', label: 'Reason' },
          ],
          rows: salesReturns.map((r) => ({
            date: r.returnDate,
            invoice: r.invoiceNumber,
            customer: r.customerName,
            refund: r.totalRefundAmount,
            cogs: r.totalCogsReversed,
            reason: r.reason ?? '—',
          })),
          summary: [
            { label: 'Returns', value: String(salesReturns.length) },
            { label: 'Total Refunded', value: formatNPR(salesReturns.reduce((a, b) => a + b.totalRefundAmount, 0)) },
          ],
        };

      case 'purchase-returns':
        return {
          title: 'Purchase Return Report',
          subtitle: 'Stock returned back to suppliers',
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'bill', label: 'Bill #' },
            { key: 'supplier', label: 'Supplier' },
            { key: 'amount', label: 'Return Value (Rs.)', align: 'right' },
            { key: 'reason', label: 'Reason' },
          ],
          rows: purchaseReturns.map((r) => ({
            date: r.returnDate,
            bill: r.invoiceNumber,
            supplier: r.supplierName,
            amount: r.totalReturnAmount,
            reason: r.reason ?? '—',
          })),
          summary: [
            { label: 'Returns', value: String(purchaseReturns.length) },
            { label: 'Total Value', value: formatNPR(purchaseReturns.reduce((a, b) => a + b.totalReturnAmount, 0)) },
          ],
        };

      case 'day-book':
      case 'all-transactions': {
        const entries = [
          ...fSales.map((s) => ({
            date: s.saleDate,
            type: 'Sale',
            ref: s.invoiceNumber,
            party: s.customerName,
            method: s.paymentMethod,
            inflow: s.amountPaid,
            outflow: 0,
          })),
          ...fPurchases.map((p) => ({
            date: p.purchaseDate,
            type: 'Purchase',
            ref: p.invoiceNumber,
            party: p.supplierName,
            method: p.paymentMethod,
            inflow: 0,
            outflow: p.amountPaid,
          })),
          ...fExpenses.map((e) => ({
            date: e.date,
            type: 'Expense',
            ref: e.category,
            party: e.vendor ?? e.name,
            method: e.paymentMethod,
            inflow: 0,
            outflow: e.amount,
          })),
          ...fIncome.map((i) => ({
            date: i.date,
            type: 'Other Income',
            ref: i.category,
            party: i.title,
            method: i.paymentMethod,
            inflow: i.amount,
            outflow: 0,
          })),
        ].sort((a, b) => b.date.localeCompare(a.date));

        const totalIn = entries.reduce((a, b) => a + b.inflow, 0);
        const totalOut = entries.reduce((a, b) => a + b.outflow, 0);
        return {
          title: slug === 'day-book' ? 'Day Book' : 'All Transactions Ledger',
          subtitle: 'Complete chronological money inflows and outflows',
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'type', label: 'Type' },
            { key: 'ref', label: 'Reference' },
            { key: 'party', label: 'Party / Description' },
            { key: 'method', label: 'Method' },
            { key: 'inflow', label: 'Cash In (Rs.)', align: 'right' },
            { key: 'outflow', label: 'Cash Out (Rs.)', align: 'right' },
          ],
          rows: entries,
          summary: [
            { label: 'Entries', value: String(entries.length) },
            { label: 'Total Inflow', value: formatNPR(totalIn) },
            { label: 'Total Outflow', value: formatNPR(totalOut) },
            { label: 'Net Flow', value: formatNPR(totalIn - totalOut, { showSign: true }) },
          ],
        };
      }

      case 'product-performance':
      case 'loss-making-products': {
        const list =
          slug === 'loss-making-products'
            ? profRows.filter((r) => r.status === 'loss_making')
            : [...profRows].sort((a, b) => b.revenue - a.revenue);
        return {
          title: slug === 'loss-making-products' ? 'Loss-Making Products Report' : 'Product Performance Report',
          subtitle:
            slug === 'loss-making-products'
              ? 'Products priced below actual unit cost (landed cost + allocated overhead)'
              : 'Sales volume, revenue, actual profit, and margin across your product catalog',
          columns: [
            { key: 'product', label: 'Product' },
            { key: 'sku', label: 'SKU' },
            { key: 'units', label: 'Units Sold', align: 'right' },
            { key: 'revenue', label: 'Revenue (Rs.)', align: 'right' },
            { key: 'actualProfit', label: 'Actual Profit (Rs.)', align: 'right' },
            { key: 'margin', label: 'Margin (%)', align: 'right' },
            { key: 'status', label: 'Status' },
          ],
          rows: list.map((r) => ({
            product: r.product.name,
            sku: r.product.sku,
            units: r.unitsSold,
            revenue: r.revenue,
            actualProfit: r.actualProfit,
            margin: r.profitMargin,
            status: r.status,
          })),
          summary: [
            { label: 'Products', value: String(list.length) },
            { label: 'Total Revenue', value: formatNPR(list.reduce((a, b) => a + b.revenue, 0)) },
            { label: 'Total Actual Profit', value: formatNPR(list.reduce((a, b) => a + b.actualProfit, 0)) },
          ],
        };
      }

      case 'product-cost-breakdown':
        return {
          title: 'Product Cost Breakdown Report',
          subtitle: 'Purchase price, direct transport/packaging, allocated overhead, and break-even price per SKU',
          columns: [
            { key: 'product', label: 'Product' },
            { key: 'purchase', label: 'Purchase (Rs.)', align: 'right' },
            { key: 'direct', label: 'Direct Costs', align: 'right' },
            { key: 'landed', label: 'Landed Cost', align: 'right' },
            { key: 'overhead', label: 'Overhead / u', align: 'right' },
            { key: 'actual', label: 'Actual Cost', align: 'right' },
            { key: 'selling', label: 'Selling Price', align: 'right' },
          ],
          rows: profRows.map((r) => ({
            product: r.product.name,
            purchase: r.product.purchasePrice,
            direct: roundCurrency(r.landedCostPerUnit - r.product.purchasePrice),
            landed: r.landedCostPerUnit,
            overhead: r.allocatedOverheadPerUnit,
            actual: r.actualCostPerUnit,
            selling: r.netSellingPricePerUnit,
          })),
          summary: [{ label: 'Active SKUs', value: String(profRows.length) }],
        };

      case 'category-profitability': {
        const catAgg = new Map<string, { name: string; skus: number; revenue: number; profit: number }>();
        for (const r of profRows) {
          const name = categoryMap.get(r.product.categoryId) ?? 'General';
          const cur = catAgg.get(r.product.categoryId) ?? { name, skus: 0, revenue: 0, profit: 0 };
          cur.skus += 1;
          cur.revenue += r.revenue;
          cur.profit += r.actualProfit;
          catAgg.set(r.product.categoryId, cur);
        }
        const rows = Array.from(catAgg.values()).map((c) => ({
          category: c.name,
          skus: c.skus,
          revenue: roundCurrency(c.revenue),
          profit: roundCurrency(c.profit),
          margin: c.revenue > 0 ? Number(((c.profit / c.revenue) * 100).toFixed(1)) : 0,
        }));
        return {
          title: 'Category Profitability Report',
          subtitle: 'Compare revenue, actual profit, and margin across store departments',
          columns: [
            { key: 'category', label: 'Category' },
            { key: 'skus', label: 'Products', align: 'right' },
            { key: 'revenue', label: 'Revenue (Rs.)', align: 'right' },
            { key: 'profit', label: 'Actual Profit (Rs.)', align: 'right' },
            { key: 'margin', label: 'Avg Margin (%)', align: 'right' },
          ],
          rows,
          summary: [{ label: 'Categories', value: String(rows.length) }],
        };
      }

      case 'pricing-history': {
        const histRows = products.flatMap((p) =>
          p.priceHistory.map((h) => ({
            date: h.date,
            product: p.name,
            sku: p.sku,
            cost: h.averageCost,
            price: h.sellingPrice,
            note: h.note ?? '—',
          }))
        );
        return {
          title: 'Pricing History Report',
          subtitle: 'Audit log of selling price and landed cost revisions',
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'product', label: 'Product' },
            { key: 'sku', label: 'SKU' },
            { key: 'cost', label: 'Landed Cost (Rs.)', align: 'right' },
            { key: 'price', label: 'Selling Price (Rs.)', align: 'right' },
            { key: 'note', label: 'Note' },
          ],
          rows: histRows,
          summary: [{ label: 'Price Records', value: String(histRows.length) }],
        };
      }

      case 'inventory':
      case 'stock-valuation':
      case 'low-stock': {
        const list =
          slug === 'low-stock'
            ? products.filter((p) => !p.archived && p.currentStock <= p.lowStockThreshold)
            : products.filter((p) => !p.archived);
        const totalVal = list.reduce((a, p) => a + Math.max(0, p.currentStock) * p.averageCost, 0);
        return {
          title:
            slug === 'low-stock'
              ? 'Low-Stock & Out-of-Stock Report'
              : slug === 'stock-valuation'
                ? 'Stock Valuation Report'
                : 'Inventory Summary Report',
          subtitle: 'Weighted average landed cost valuation of current stock on hand',
          columns: [
            { key: 'product', label: 'Product' },
            { key: 'sku', label: 'SKU' },
            { key: 'stock', label: 'Stock Qty', align: 'right' },
            { key: 'avgCost', label: 'Avg Cost (Rs.)', align: 'right' },
            { key: 'stockVal', label: 'Stock Value (Rs.)', align: 'right' },
            { key: 'potential', label: 'Potential Profit', align: 'right' },
          ],
          rows: list.map((p) => ({
            product: p.name,
            sku: p.sku,
            stock: p.currentStock,
            avgCost: p.averageCost,
            stockVal: roundCurrency(Math.max(0, p.currentStock) * p.averageCost),
            potential: roundCurrency(Math.max(0, p.currentStock) * (p.sellingPrice - p.averageCost)),
          })),
          summary: [
            { label: 'SKUs', value: String(list.length) },
            { label: 'Total Stock Value', value: formatNPR(totalVal) },
          ],
        };
      }

      case 'stock-movement':
      case 'damaged-expired': {
        const list =
          slug === 'damaged-expired'
            ? inventoryMovements.filter((m) => m.type === 'damaged' || m.type === 'expired')
            : inventoryMovements;
        return {
          title: slug === 'damaged-expired' ? 'Damaged & Expired Stock Report' : 'Stock Movement Report',
          subtitle: 'Audit trail of stock additions, deductions, and write-offs',
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'product', label: 'Product' },
            { key: 'type', label: 'Movement Type' },
            { key: 'change', label: 'Qty Change', align: 'right' },
            { key: 'cost', label: 'Unit Cost (Rs.)', align: 'right' },
            { key: 'valueImpact', label: 'Value Impact (Rs.)', align: 'right' },
            { key: 'reason', label: 'Reason' },
          ],
          rows: list.map((m) => ({
            date: m.date,
            product: m.productName,
            type: m.type,
            change: m.quantityChange,
            cost: m.unitCost,
            valueImpact: roundCurrency(m.quantityChange * m.unitCost),
            reason: m.reason ?? '—',
          })),
          summary: [{ label: 'Movements', value: String(list.length) }],
        };
      }

      case 'expenses':
        return {
          title: 'Operating Expense Report',
          subtitle: 'All P&L operating expenses (excluding inbound freight capitalized into inventory)',
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'name', label: 'Expense' },
            { key: 'category', label: 'Category' },
            { key: 'vendor', label: 'Vendor' },
            { key: 'method', label: 'Method' },
            { key: 'amount', label: 'Amount (Rs.)', align: 'right' },
          ],
          rows: fExpenses.map((e) => ({
            date: e.date,
            name: e.name,
            category: e.category,
            vendor: e.vendor ?? '—',
            method: e.paymentMethod,
            amount: e.amount,
          })),
          summary: [
            { label: 'Records', value: String(fExpenses.length) },
            { label: 'Total Operating Expenses', value: formatNPR(fExpenses.reduce((a, b) => a + b.amount, 0)) },
          ],
        };

      case 'other-income':
        return {
          title: 'Other Income Report',
          subtitle: 'Rebates, commissions, and miscellaneous income',
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'title', label: 'Title' },
            { key: 'category', label: 'Category' },
            { key: 'method', label: 'Method' },
            { key: 'amount', label: 'Amount (Rs.)', align: 'right' },
          ],
          rows: fIncome.map((i) => ({
            date: i.date,
            title: i.title,
            category: i.category,
            method: i.paymentMethod,
            amount: i.amount,
          })),
          summary: [
            { label: 'Total Other Income', value: formatNPR(fIncome.reduce((a, b) => a + b.amount, 0)) },
          ],
        };

      case 'receivables': {
        const unpaid = sales.filter((s) => s.totalAmount - s.amountPaid > 0.5);
        return {
          title: 'Customer Receivables Report',
          subtitle: 'Unpaid and partially paid customer invoices',
          columns: [
            { key: 'date', label: 'Invoice Date' },
            { key: 'invoice', label: 'Invoice #' },
            { key: 'customer', label: 'Customer' },
            { key: 'total', label: 'Billed (Rs.)', align: 'right' },
            { key: 'paid', label: 'Paid (Rs.)', align: 'right' },
            { key: 'due', label: 'Due (Rs.)', align: 'right' },
          ],
          rows: unpaid.map((s) => ({
            date: s.saleDate,
            invoice: s.invoiceNumber,
            customer: s.customerName,
            total: s.totalAmount,
            paid: s.amountPaid,
            due: roundCurrency(s.totalAmount - s.amountPaid),
          })),
          summary: [
            { label: 'Open Invoices', value: String(unpaid.length) },
            { label: 'Total Receivable', value: formatNPR(unpaid.reduce((a, s) => a + (s.totalAmount - s.amountPaid), 0)) },
          ],
        };
      }

      case 'payables': {
        const unpaid = purchases.filter((p) => p.totalAmount - p.amountPaid > 0.5);
        return {
          title: 'Supplier Payables Report',
          subtitle: 'Unpaid and partially settled supplier purchase bills',
          columns: [
            { key: 'date', label: 'Bill Date' },
            { key: 'bill', label: 'Bill #' },
            { key: 'supplier', label: 'Supplier' },
            { key: 'total', label: 'Bill Total (Rs.)', align: 'right' },
            { key: 'paid', label: 'Paid (Rs.)', align: 'right' },
            { key: 'due', label: 'Payable (Rs.)', align: 'right' },
          ],
          rows: unpaid.map((p) => ({
            date: p.purchaseDate,
            bill: p.invoiceNumber,
            supplier: p.supplierName,
            total: p.totalAmount,
            paid: p.amountPaid,
            due: roundCurrency(p.totalAmount - p.amountPaid),
          })),
          summary: [
            { label: 'Open Bills', value: String(unpaid.length) },
            { label: 'Total Payable', value: formatNPR(unpaid.reduce((a, p) => a + (p.totalAmount - p.amountPaid), 0)) },
          ],
        };
      }

      case 'cash-flow': {
        const byMethod = new Map<string, { method: string; inflow: number; outflow: number }>();
        const addFlow = (method: string, inflow: number, outflow: number) => {
          const cur = byMethod.get(method) ?? { method, inflow: 0, outflow: 0 };
          cur.inflow += inflow;
          cur.outflow += outflow;
          byMethod.set(method, cur);
        };
        fSales.forEach((s) => addFlow(s.paymentMethod, s.amountPaid, 0));
        fIncome.forEach((i) => addFlow(i.paymentMethod, i.amount, 0));
        fPurchases.forEach((p) => addFlow(p.paymentMethod, 0, p.amountPaid));
        fExpenses.forEach((e) => addFlow(e.paymentMethod, 0, e.amount));
        payments.forEach((pm) =>
          addFlow(pm.paymentMethod, pm.direction === 'received' ? pm.amount : 0, pm.direction === 'paid' ? pm.amount : 0)
        );
        const rows = Array.from(byMethod.values()).map((r) => ({
          method: r.method.replace('_', ' ').toUpperCase(),
          inflow: roundCurrency(r.inflow),
          outflow: roundCurrency(r.outflow),
          net: roundCurrency(r.inflow - r.outflow),
        }));
        const totalIn = rows.reduce((a, b) => a + b.inflow, 0);
        const totalOut = rows.reduce((a, b) => a + b.outflow, 0);
        return {
          title: 'Cash Flow Summary (By Payment Channel)',
          subtitle: 'Actual cash, eSewa, Khalti, and bank inflows vs outflows',
          columns: [
            { key: 'method', label: 'Payment Channel' },
            { key: 'inflow', label: 'Total Inflow (Rs.)', align: 'right' },
            { key: 'outflow', label: 'Total Outflow (Rs.)', align: 'right' },
            { key: 'net', label: 'Net Cash Flow (Rs.)', align: 'right' },
          ],
          rows,
          summary: [
            { label: 'Total Cash In', value: formatNPR(totalIn) },
            { label: 'Total Cash Out', value: formatNPR(totalOut) },
            { label: 'Net Cash Flow', value: formatNPR(totalIn - totalOut, { showSign: true }) },
          ],
        };
      }

      case 'customer-balances':
      case 'supplier-balances':
      case 'all-party-balances':
      default: {
        const list = parties.filter((p) => {
          if (slug === 'customer-balances') return p.type !== 'supplier';
          if (slug === 'supplier-balances') return p.type !== 'customer';
          return true;
        });
        return {
          title:
            slug === 'customer-balances'
              ? 'Customer Balances Report'
              : slug === 'supplier-balances'
                ? 'Supplier Balances Report'
                : 'All Party Balances Report',
          subtitle: 'Reconciled receivables and payables across customer & supplier accounts',
          columns: [
            { key: 'name', label: 'Party Name' },
            { key: 'type', label: 'Type' },
            { key: 'phone', label: 'Phone' },
            { key: 'receivable', label: 'Receivable (Rs.)', align: 'right' },
            { key: 'payable', label: 'Payable (Rs.)', align: 'right' },
          ],
          rows: list.map((p) => {
            const b = partyBalances.get(p.id);
            return {
              name: p.name,
              type: p.type,
              phone: p.phone || '—',
              receivable: b?.receivable ?? 0,
              payable: b?.payable ?? 0,
            };
          }),
          summary: [{ label: 'Parties', value: String(list.length) }],
        };
      }
    }
  }, [
    slug,
    useDateFilter,
    dateRange,
    sales,
    salesReturns,
    purchases,
    purchaseReturns,
    expenses,
    otherIncomes,
    payments,
    products,
    parties,
    inventoryMovements,
    settings,
    categoryMap,
  ]);

  const displayedRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = dataset.rows;
    if (q) {
      list = list.filter((row) =>
        Object.values(row).some((v) => String(v).toLowerCase().includes(q))
      );
    }
    if (sortCol) {
      list = [...list].sort((a, b) => {
        const va = a[sortCol];
        const vb = b[sortCol];
        if (typeof va === 'number' && typeof vb === 'number') {
          return sortAsc ? va - vb : vb - va;
        }
        return sortAsc
          ? String(va).localeCompare(String(vb))
          : String(vb).localeCompare(String(va));
      });
    }
    return list;
  }, [dataset.rows, search, sortCol, sortAsc]);

  const toggleSort = (key: string) => {
    if (sortCol === key) setSortAsc((v) => !v);
    else {
      setSortCol(key);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={dataset.title}
        subtitle={dataset.subtitle}
        actions={
          <>
            <Button variant="outline" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/reports')}>
              Reports Center
            </Button>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Printer className="h-4 w-4" />}
              onClick={() => {
                exportTableToPDF({
                  title: dataset.title,
                  subtitle: dataset.subtitle,
                  businessName: activeBusiness.name,
                  headers: dataset.columns.map((c) => c.label),
                  rows: displayedRows.map((r) => dataset.columns.map((c) => r[c.key] ?? '')),
                  summaryPairs: dataset.summary,
                  filename: `ProfitSathi-${slug}.pdf`,
                });
                toast.success('PDF report downloaded');
              }}
            >
              Print PDF
            </Button>
            <Button
              size="sm"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={() => {
                exportToExcel(displayedRows, `ProfitSathi-${slug}`, dataset.title);
                toast.success('Excel report downloaded');
              }}
            >
              Export Excel
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-4">
        {dataset.summary.map((s) => (
          <Card key={s.label} padding="sm">
            <p className="text-xs text-[#667085]">{s.label}</p>
            <p className="mt-1 text-lg font-bold tabular-nums">{s.value}</p>
          </Card>
        ))}
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E7EC] dark:border-slate-800 p-4">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#667085]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter rows..."
              className="w-full rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-[#667085] cursor-pointer">
            <input
              type="checkbox"
              checked={useDateFilter}
              onChange={(e) => setUseDateFilter(e.target.checked)}
            />
            Apply topbar date range ({dateRange.startDate} to {dateRange.endDate})
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[#667085]">
                {dataset.columns.map((col) => (
                  <th
                    key={col.key}
                    onClick={() => toggleSort(col.key)}
                    className={`cursor-pointer px-4 py-3 font-semibold hover:text-[#182230] ${
                      col.align === 'right' ? 'text-right' : ''
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      {col.label}
                      <ArrowUpDown className="h-3 w-3 opacity-50" />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
              {displayedRows.length === 0 ? (
                <tr>
                  <td colSpan={dataset.columns.length} className="px-4 py-10 text-center text-[#667085]">
                    No matching records for this report.
                  </td>
                </tr>
              ) : (
                displayedRows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    {dataset.columns.map((col) => {
                      const val = row[col.key];
                      const isMoney =
                        typeof val === 'number' &&
                        (col.label.includes('Rs.') ||
                          col.label.includes('Cost') ||
                          col.label.includes('Price') ||
                          col.label.includes('Profit'));
                      const isPct = typeof val === 'number' && col.label.includes('%');
                      return (
                        <td
                          key={col.key}
                          className={`px-4 py-2.5 ${col.align === 'right' ? 'text-right tabular-nums font-medium' : ''}`}
                        >
                          {isMoney
                            ? formatNPR(val as number)
                            : isPct
                              ? formatPercent(val as number)
                              : String(val ?? '—')}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
