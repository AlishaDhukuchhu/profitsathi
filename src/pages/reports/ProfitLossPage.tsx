import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Cell,
} from 'recharts';
import {
  ChevronDown,
  ChevronRight,
  Download,
  Printer,
  Info,
  Layers,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { calculateProfitAndLoss } from '../../lib/calculations/engine';
import {
  formatDateStr,
  formatNPR,
  formatPercent,
  getPreviousDateRange,
} from '../../lib/format';
import { exportProfitLossPDF, exportToExcel } from '../../lib/export';
import type { DateRangePreset } from '../../types';
import { Badge, Button, Card, CardHeader, PageHeader } from '../../components/ui/Primitives';

const PRESETS: { value: DateRangePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'this_week', label: 'This Week' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'this_quarter', label: 'This Quarter' },
  { value: 'this_year', label: 'This Year' },
  { value: 'financial_year', label: 'Financial Year' },
  { value: 'all_time', label: 'All Time (6M)' },
];

export function ProfitLossPage() {
  const {
    activeBusiness,
    sales,
    salesReturns,
    expenses,
    otherIncomes,
    settings,
    dateRange,
    setDateRangePreset,
    setCustomDateRange,
  } = useApp();
  const toast = useToast();

  const [expandSales, setExpandSales] = useState(true);
  const [expandCogs, setExpandCogs] = useState(false);
  const [expandIncome, setExpandIncome] = useState(false);
  const [expandExpenses, setExpandExpenses] = useState(true);
  const [showStockBasedProfit, setShowStockBasedProfit] = useState(false);

  const prevRange = useMemo(() => getPreviousDateRange(dateRange), [dateRange]);

  const pnl = useMemo(
    () => calculateProfitAndLoss(sales, salesReturns, expenses, otherIncomes, dateRange),
    [sales, salesReturns, expenses, otherIncomes, dateRange]
  );

  const prevPnl = useMemo(
    () => calculateProfitAndLoss(sales, salesReturns, expenses, otherIncomes, prevRange),
    [sales, salesReturns, expenses, otherIncomes, prevRange]
  );

  const periodLabel = `${formatDateStr(dateRange.startDate, settings.dateFormat)} – ${formatDateStr(
    dateRange.endDate,
    settings.dateFormat
  )}`;

  const revPct = (amt: number) => (pnl.netSales > 0 ? formatPercent((amt / pnl.netSales) * 100) : '—');

  const compareChartData = [
    { name: 'Net Sales', Current: pnl.netSales, Previous: prevPnl.netSales },
    { name: 'COGS', Current: pnl.costOfGoodsSold, Previous: prevPnl.costOfGoodsSold },
    { name: 'Gross Profit', Current: pnl.grossProfit, Previous: prevPnl.grossProfit },
    { name: 'Op. Expenses', Current: pnl.operatingExpensesTotal, Previous: prevPnl.operatingExpensesTotal },
    { name: 'Net Profit', Current: pnl.netProfit, Previous: prevPnl.netProfit },
  ];

  const handleExportExcel = () => {
    const rows = [
      { Section: 'Net Sales (+)', Current: pnl.netSales, Previous: prevPnl.netSales, '% of Revenue': '100%' },
      { Section: '  Gross Sales', Current: pnl.grossSales, Previous: prevPnl.grossSales, '% of Revenue': revPct(pnl.grossSales) },
      { Section: '  Sales Discounts (-)', Current: -pnl.salesDiscounts, Previous: -prevPnl.salesDiscounts, '% of Revenue': revPct(pnl.salesDiscounts) },
      { Section: '  Sales Returns (-)', Current: -pnl.salesReturns, Previous: -prevPnl.salesReturns, '% of Revenue': revPct(pnl.salesReturns) },
      { Section: 'Cost of Goods Sold (-)', Current: pnl.costOfGoodsSold, Previous: prevPnl.costOfGoodsSold, '% of Revenue': revPct(pnl.costOfGoodsSold) },
      { Section: 'Gross Profit', Current: pnl.grossProfit, Previous: prevPnl.grossProfit, '% of Revenue': formatPercent(pnl.grossProfitMargin) },
      { Section: 'Other Income (+)', Current: pnl.otherIncomeTotal, Previous: prevPnl.otherIncomeTotal, '% of Revenue': revPct(pnl.otherIncomeTotal) },
      { Section: 'Operating Expenses (-)', Current: pnl.operatingExpensesTotal, Previous: prevPnl.operatingExpensesTotal, '% of Revenue': formatPercent(pnl.expenseToRevenueRatio) },
      ...pnl.expensesByCategory.map((e) => ({
        Section: `  ${e.category}`,
        Current: e.amount,
        Previous: prevPnl.expensesByCategory.find((p) => p.category === e.category)?.amount ?? 0,
        '% of Revenue': formatPercent(e.percentOfRevenue),
      })),
      { Section: 'Net Profit / Loss', Current: pnl.netProfit, Previous: prevPnl.netProfit, '% of Revenue': formatPercent(pnl.netProfitMargin) },
    ];
    exportToExcel(rows, `ProfitSathi-PnL-${dateRange.startDate}`, 'Profit & Loss');
    toast.success('Profit & Loss Excel downloaded');
  };

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title="Profit & Loss Report"
          subtitle={`Reconciled directly from stored sales, returns, locked historical COGS, other income, and operating expenses`}
          badge={<Badge variant={pnl.netProfit >= 0 ? 'success' : 'danger'}>{pnl.netProfit >= 0 ? 'Net Profit' : 'Net Loss'}</Badge>}
          actions={
            <>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Printer className="h-4 w-4" />}
                onClick={() => {
                  exportProfitLossPDF(pnl, activeBusiness.name, periodLabel);
                  toast.success('PDF statement downloaded');
                }}
              >
                Print / Export PDF
              </Button>
              <Button size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={handleExportExcel}>
                Download Excel
              </Button>
            </>
          }
        />

        {/* Date Filter Toolbar */}
        <Card padding="sm" className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-1 max-w-full pb-1 sm:pb-0">
              {PRESETS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => setDateRangePreset(p.value)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    dateRange.preset === p.value
                      ? 'bg-[#087F5B] text-white'
                      : 'text-[#667085] hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs w-full sm:w-auto">
              <input
                type="date"
                value={dateRange.startDate}
                onChange={(e) => setCustomDateRange(e.target.value, dateRange.endDate)}
                className="rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-2 py-1"
              />
              <span className="text-[#667085]">to</span>
              <input
                type="date"
                value={dateRange.endDate}
                onChange={(e) => setCustomDateRange(dateRange.startDate, e.target.value)}
                className="rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-2 py-1"
              />
            </div>
          </div>
        </Card>
      </div>

      {/* Margin Summary Strip */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Card padding="sm">
          <p className="text-xs text-[#667085]">Net Sales</p>
          <p className="mt-1 text-xl font-bold tabular-nums">{formatNPR(pnl.netSales)}</p>
          <p className="text-[11px] text-[#667085]">Prev: {formatNPR(prevPnl.netSales)}</p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-[#667085]">Gross Profit Margin</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#087F5B]">{formatPercent(pnl.grossProfitMargin)}</p>
          <p className="text-[11px] text-[#667085]">{formatNPR(pnl.grossProfit)} gross profit</p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-[#667085]">Operating Expense Ratio</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#F59E0B]">{formatPercent(pnl.expenseToRevenueRatio)}</p>
          <p className="text-[11px] text-[#667085]">{formatNPR(pnl.operatingExpensesTotal)} total OpEx</p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-[#667085]">Net Profit Margin</p>
          <p className={`mt-1 text-xl font-bold tabular-nums ${pnl.netProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
            {formatPercent(pnl.netProfitMargin)}
          </p>
          <p className="text-[11px] text-[#667085]">{formatNPR(pnl.netProfit, { showSign: true })} net</p>
        </Card>
      </div>

      {/* Official Expandable P&L Statement */}
      <Card padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E7EC] dark:border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-base font-bold">{activeBusiness.name} — Profit &amp; Loss Statement</h2>
            <p className="text-xs text-[#667085]">{periodLabel}</p>
          </div>

          <label className="no-print inline-flex items-center gap-2 rounded-xl border border-[#E4E7EC] dark:border-slate-700 px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
            <input
              type="checkbox"
              checked={showStockBasedProfit}
              onChange={(e) => setShowStockBasedProfit(e.target.checked)}
              className="rounded border-slate-300 text-[#087F5B]"
            />
            <Layers className="h-3.5 w-3.5 text-[#087F5B]" />
            Show Stock-Based Profit Breakdown
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-xs font-semibold text-[#667085]">
                <th className="px-5 py-3">Account / Particulars</th>
                <th className="px-4 py-3 text-right">Current Period</th>
                <th className="px-4 py-3 text-right">% of Net Sales</th>
                <th className="px-5 py-3 text-right">Previous Period</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
              {/* 1. Net Sales (+) */}
              <tr
                onClick={() => setExpandSales((v) => !v)}
                className="cursor-pointer bg-white dark:bg-[#111922] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <td className="px-5 py-3.5 flex items-center gap-2">
                  {expandSales ? <ChevronDown className="h-4 w-4 text-[#667085]" /> : <ChevronRight className="h-4 w-4 text-[#667085]" />}
                  <span>Net Sales (+)</span>
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums">{formatNPR(pnl.netSales, { showDecimals: true })}</td>
                <td className="px-4 py-3.5 text-right tabular-nums text-xs text-[#667085]">100.0%</td>
                <td className="px-5 py-3.5 text-right tabular-nums text-[#667085]">{formatNPR(prevPnl.netSales, { showDecimals: true })}</td>
              </tr>
              {expandSales ? (
                <>
                  <tr className="text-xs text-[#475467] dark:text-slate-300 bg-slate-50/40 dark:bg-slate-900/20">
                    <td className="pl-12 pr-4 py-2">Gross Sales ({pnl.salesCount} invoices)</td>
                    <td className="px-4 py-2 text-right tabular-nums">{formatNPR(pnl.grossSales, { showDecimals: true })}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{revPct(pnl.grossSales)}</td>
                    <td className="px-5 py-2 text-right tabular-nums">{formatNPR(prevPnl.grossSales, { showDecimals: true })}</td>
                  </tr>
                  <tr className="text-xs text-[#475467] dark:text-slate-300 bg-slate-50/40 dark:bg-slate-900/20">
                    <td className="pl-12 pr-4 py-2">Less: Customer Discounts</td>
                    <td className="px-4 py-2 text-right tabular-nums text-[#DC2626]">- {formatNPR(pnl.salesDiscounts, { showDecimals: true })}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{revPct(pnl.salesDiscounts)}</td>
                    <td className="px-5 py-2 text-right tabular-nums">- {formatNPR(prevPnl.salesDiscounts, { showDecimals: true })}</td>
                  </tr>
                  <tr className="text-xs text-[#475467] dark:text-slate-300 bg-slate-50/40 dark:bg-slate-900/20">
                    <td className="pl-12 pr-4 py-2">Less: Sales Returns ({pnl.returnsCount})</td>
                    <td className="px-4 py-2 text-right tabular-nums text-[#DC2626]">- {formatNPR(pnl.salesReturns, { showDecimals: true })}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{revPct(pnl.salesReturns)}</td>
                    <td className="px-5 py-2 text-right tabular-nums">- {formatNPR(prevPnl.salesReturns, { showDecimals: true })}</td>
                  </tr>
                </>
              ) : null}

              {/* 2. Cost of Goods Sold (-) */}
              <tr
                onClick={() => setExpandCogs((v) => !v)}
                className="cursor-pointer font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <td className="px-5 py-3.5 flex items-center gap-2">
                  {expandCogs ? <ChevronDown className="h-4 w-4 text-[#667085]" /> : <ChevronRight className="h-4 w-4 text-[#667085]" />}
                  <span>Cost of Goods Sold (-)</span>
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums text-[#DC2626]">
                  - {formatNPR(pnl.costOfGoodsSold, { showDecimals: true })}
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums text-xs text-[#667085]">{revPct(pnl.costOfGoodsSold)}</td>
                <td className="px-5 py-3.5 text-right tabular-nums text-[#667085]">- {formatNPR(prevPnl.costOfGoodsSold, { showDecimals: true })}</td>
              </tr>
              {expandCogs ? (
                <>
                  <tr className="text-xs text-[#475467] dark:text-slate-300 bg-slate-50/40 dark:bg-slate-900/20">
                    <td className="pl-12 pr-4 py-2">Landed Cost of Sold Goods (Locked Historical Cost)</td>
                    <td className="px-4 py-2 text-right tabular-nums">{formatNPR(pnl.grossCogs, { showDecimals: true })}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{revPct(pnl.grossCogs)}</td>
                    <td className="px-5 py-2 text-right tabular-nums">{formatNPR(prevPnl.grossCogs, { showDecimals: true })}</td>
                  </tr>
                  <tr className="text-xs text-[#475467] dark:text-slate-300 bg-slate-50/40 dark:bg-slate-900/20">
                    <td className="pl-12 pr-4 py-2">Less: COGS Reversed from Customer Returns</td>
                    <td className="px-4 py-2 text-right tabular-nums text-[#16A34A]">- {formatNPR(pnl.cogsReversedFromReturns, { showDecimals: true })}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{revPct(pnl.cogsReversedFromReturns)}</td>
                    <td className="px-5 py-2 text-right tabular-nums">- {formatNPR(prevPnl.cogsReversedFromReturns, { showDecimals: true })}</td>
                  </tr>
                </>
              ) : null}

              {/* Gross Profit Subtotal */}
              <tr className="bg-[#E7F5EF]/50 dark:bg-emerald-950/25 font-bold">
                <td className="px-5 py-3.5 text-[#065F46] dark:text-emerald-300">Gross Profit</td>
                <td className="px-4 py-3.5 text-right tabular-nums text-[#065F46] dark:text-emerald-300">
                  {formatNPR(pnl.grossProfit, { showDecimals: true })}
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums text-xs text-[#065F46] dark:text-emerald-300">
                  {formatPercent(pnl.grossProfitMargin)}
                </td>
                <td className="px-5 py-3.5 text-right tabular-nums text-[#667085]">
                  {formatNPR(prevPnl.grossProfit, { showDecimals: true })}
                </td>
              </tr>

              {/* 3. Other Income (+) */}
              <tr
                onClick={() => setExpandIncome((v) => !v)}
                className="cursor-pointer font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <td className="px-5 py-3.5 flex items-center gap-2">
                  {expandIncome ? <ChevronDown className="h-4 w-4 text-[#667085]" /> : <ChevronRight className="h-4 w-4 text-[#667085]" />}
                  <span>Other Income (+)</span>
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums text-[#16A34A]">
                  + {formatNPR(pnl.otherIncomeTotal, { showDecimals: true })}
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums text-xs text-[#667085]">{revPct(pnl.otherIncomeTotal)}</td>
                <td className="px-5 py-3.5 text-right tabular-nums text-[#667085]">+ {formatNPR(prevPnl.otherIncomeTotal, { showDecimals: true })}</td>
              </tr>
              {expandIncome
                ? pnl.otherIncomeByCategory.map((inc) => (
                    <tr key={inc.category} className="text-xs text-[#475467] dark:text-slate-300 bg-slate-50/40 dark:bg-slate-900/20">
                      <td className="pl-12 pr-4 py-2">{inc.category}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatNPR(inc.amount, { showDecimals: true })}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{revPct(inc.amount)}</td>
                      <td className="px-5 py-2 text-right tabular-nums">
                        {formatNPR(prevPnl.otherIncomeByCategory.find((p) => p.category === inc.category)?.amount ?? 0, { showDecimals: true })}
                      </td>
                    </tr>
                  ))
                : null}

              {/* 4. Operating Expenses (-) */}
              <tr
                onClick={() => setExpandExpenses((v) => !v)}
                className="cursor-pointer font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <td className="px-5 py-3.5 flex items-center gap-2">
                  {expandExpenses ? <ChevronDown className="h-4 w-4 text-[#667085]" /> : <ChevronRight className="h-4 w-4 text-[#667085]" />}
                  <span>Operating Expenses (-)</span>
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums text-[#DC2626]">
                  - {formatNPR(pnl.operatingExpensesTotal, { showDecimals: true })}
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums text-xs text-[#667085]">
                  {formatPercent(pnl.expenseToRevenueRatio)}
                </td>
                <td className="px-5 py-3.5 text-right tabular-nums text-[#667085]">
                  - {formatNPR(prevPnl.operatingExpensesTotal, { showDecimals: true })}
                </td>
              </tr>
              {expandExpenses
                ? pnl.expensesByCategory.map((e) => (
                    <tr key={e.category} className="text-xs text-[#475467] dark:text-slate-300 bg-slate-50/40 dark:bg-slate-900/20">
                      <td className="pl-12 pr-4 py-2">{e.category}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatNPR(e.amount, { showDecimals: true })}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatPercent(e.percentOfRevenue)}</td>
                      <td className="px-5 py-2 text-right tabular-nums">
                        {formatNPR(prevPnl.expensesByCategory.find((p) => p.category === e.category)?.amount ?? 0, { showDecimals: true })}
                      </td>
                    </tr>
                  ))
                : null}

              {/* Net Profit / Net Loss Total */}
              <tr
                className={`text-base font-bold ${
                  pnl.netProfit >= 0
                    ? 'bg-[#087F5B] text-white'
                    : 'bg-[#DC2626] text-white'
                }`}
              >
                <td className="px-5 py-4">
                  {pnl.netProfit >= 0 ? 'Net Profit' : 'Net Loss'}
                </td>
                <td className="px-4 py-4 text-right tabular-nums">
                  {formatNPR(pnl.netProfit, { showDecimals: true, showSign: true })}
                </td>
                <td className="px-4 py-4 text-right tabular-nums text-xs">
                  {formatPercent(pnl.netProfitMargin)}
                </td>
                <td className="px-5 py-4 text-right tabular-nums text-sm opacity-90">
                  {formatNPR(prevPnl.netProfit, { showDecimals: true, showSign: true })}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {pnl.excludedCapitalizedExpenses > 0 ? (
          <div className="flex items-center gap-2 border-t border-[#E4E7EC] dark:border-slate-800 bg-blue-50/60 dark:bg-blue-950/20 px-5 py-3 text-xs text-blue-900 dark:text-blue-200">
            <Info className="h-4 w-4 shrink-0 text-[#2563EB]" />
            <span>
              Anti-double-counting safeguard: <strong>{formatNPR(pnl.excludedCapitalizedExpenses)}</strong>{' '}
              in inbound purchase freight already capitalized into inventory landed cost / COGS was
              automatically excluded from Operating Expenses.
            </span>
          </div>
        ) : null}
      </Card>

      {/* Stock-Based Profit Breakdown (Toggleable Section 20) */}
      {showStockBasedProfit ? (
        <Card padding="none" className="overflow-hidden">
          <div className="p-5 pb-3">
            <CardHeader
              title="Stock-Based Product Profit Breakdown"
              subtitle="Product-by-product reconciliation of Net Sales, Historical COGS, and Gross Profit"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-y border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[#667085]">
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-3 py-2.5 text-right">Net Units Sold</th>
                  <th className="px-3 py-2.5 text-right">Net Sales</th>
                  <th className="px-3 py-2.5 text-right">Cost of Goods Sold</th>
                  <th className="px-3 py-2.5 text-right">Gross Profit</th>
                  <th className="px-4 py-2.5 text-right">Gross Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
                {pnl.productBreakdown.map((row) => (
                  <tr key={row.productId}>
                    <td className="px-4 py-2.5 font-semibold">{row.productName}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{row.netUnitsSold}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatNPR(row.netSales)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatNPR(row.cogs)}</td>
                    <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${row.grossProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                      {formatNPR(row.grossProfit, { showSign: true })}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatPercent(row.grossMarginPercent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {/* Visual Current vs Previous Period Comparison */}
      <Card>
        <CardHeader
          title="Current vs Previous Period Comparison"
          subtitle="Side-by-side revenue, COGS, expenses, and net profit"
        />
        <div className="mt-4 h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={compareChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" opacity={0.6} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#667085' }} />
              <YAxis tick={{ fontSize: 11, fill: '#667085' }} tickFormatter={(v) => formatNPR(v, { compact: true })} />
              <RechartsTooltip formatter={(v: number) => formatNPR(v)} />
              <Bar dataKey="Previous" fill="#CBD5E1" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Current" radius={[6, 6, 0, 0]}>
                {compareChartData.map((entry, idx) => (
                  <Cell key={idx} fill={entry.Current >= 0 ? '#087F5B' : '#DC2626'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
