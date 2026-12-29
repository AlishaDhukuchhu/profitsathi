import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Search, TrendingUp, AlertCircle, AlertTriangle, Percent, Coins } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { calculateProductProfitabilityList } from '../../lib/calculations/engine';
import { formatNPR, formatPercent } from '../../lib/format';
import { exportToExcel } from '../../lib/export';
import type { ProfitabilityStatus } from '../../types';
import {
  Button,
  Card,
  PageHeader,
  ProfitabilityBadge,
  StatCard,
} from '../../components/ui/Primitives';

export function ProductProfitabilityPage() {
  const { products, categories, suppliers, sales, salesReturns, settings, dateRange, updateSettings } = useApp();
  const toast = useToast();

  const [statusFilter, setStatusFilter] = useState<'all' | ProfitabilityStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [useGlobalDate, setUseGlobalDate] = useState(false);

  const rows = useMemo(
    () =>
      calculateProductProfitabilityList(
        products,
        sales,
        salesReturns,
        settings,
        useGlobalDate ? dateRange : undefined
      ),
    [products, sales, salesReturns, settings, dateRange, useGlobalDate]
  );

  const summary = useMemo(() => {
    const profitable = rows.filter((r) => r.status === 'profitable').length;
    const lossMaking = rows.filter((r) => r.status === 'loss_making').length;
    const lowMargin = rows.filter((r) => r.status === 'low_margin').length;
    const totalContribution = rows.reduce((acc, r) => acc + r.actualProfit, 0);
    const totalRevenue = rows.reduce((acc, r) => acc + r.revenue, 0);
    const avgMargin = totalRevenue > 0 ? (totalContribution / totalRevenue) * 100 : 0;
    return { profitable, lossMaking, lowMargin, totalContribution, avgMargin };
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => {
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        if (categoryFilter !== 'all' && r.product.categoryId !== categoryFilter) return false;
        if (supplierFilter !== 'all' && r.product.supplierId !== supplierFilter) return false;
        if (q && !r.product.name.toLowerCase().includes(q) && !r.product.sku.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.actualProfit - a.actualProfit);
  }, [rows, statusFilter, categoryFilter, supplierFilter, search]);

  const handleExport = () => {
    exportToExcel(
      filtered.map((r) => ({
        Product: r.product.name,
        SKU: r.product.sku,
        'Units Sold': r.unitsSold,
        'Revenue (Rs.)': r.revenue,
        'Landed Cost / COGS (Rs.)': r.historicalCogs,
        'Allocated Expenses (Rs.)': r.allocatedExpensesForPeriod,
        'Gross Profit (Rs.)': r.grossProfit,
        'Actual Profit (Rs.)': r.actualProfit,
        'Profit Margin (%)': r.profitMargin,
        Status: r.status,
      })),
      'ProfitSathi-Product-Profitability',
      'Product Profitability'
    );
    toast.success('Profitability report exported');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Profitability"
        subtitle="See which products truly make money after landed acquisition costs and allocated shop overhead"
        actions={
          <>
            <div className="inline-flex rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setUseGlobalDate(false)}
                className={`rounded-md px-2.5 py-1.5 font-medium ${!useGlobalDate ? 'bg-[#087F5B] text-white' : 'text-[#667085]'}`}
              >
                All-Time (6M)
              </button>
              <button
                type="button"
                onClick={() => setUseGlobalDate(true)}
                className={`rounded-md px-2.5 py-1.5 font-medium ${useGlobalDate ? 'bg-[#087F5B] text-white' : 'text-[#667085]'}`}
              >
                Selected Range
              </button>
            </div>
            <Button variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={handleExport}>
              Export Excel
            </Button>
          </>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Profitable Products" value={String(summary.profitable)} icon={<TrendingUp className="h-4 w-4" />} tone="profit" />
        <StatCard label="Loss-Making Products" value={String(summary.lossMaking)} icon={<AlertCircle className="h-4 w-4" />} tone="loss" />
        <StatCard label="Low-Margin Products" value={String(summary.lowMargin)} icon={<AlertTriangle className="h-4 w-4" />} tone="warning" comparisonLabel={`Threshold < ${settings.lowMarginThreshold}%`} />
        <StatCard label="Average Profit Margin" value={formatPercent(summary.avgMargin)} icon={<Percent className="h-4 w-4" />} tone="info" />
        <StatCard label="Total Product Contribution" value={formatNPR(summary.totalContribution)} icon={<Coins className="h-4 w-4" />} tone={summary.totalContribution >= 0 ? 'profit' : 'loss'} />
      </div>

      {/* Filters + Configurable Low Margin Threshold */}
      <Card padding="sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'All Products'],
                ['profitable', 'Profitable'],
                ['low_margin', 'Low Margin'],
                ['loss_making', 'Loss-Making'],
                ['break_even', 'Break-even'],
              ] as const
            ).map(([st, label]) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  statusFilter === st
                    ? 'bg-[#087F5B] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-[#475467] dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5 text-[#667085]">
              Low-margin alert below:
              <input
                type="number"
                min="1"
                max="50"
                value={settings.lowMarginThreshold}
                onChange={(e) =>
                  updateSettings({
                    lowMarginThreshold: Math.max(1, Math.min(50, Number(e.target.value) || 12)),
                  })
                }
                className="w-14 rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-2 py-1 text-center font-semibold text-[#182230] dark:text-white"
              />
              %
            </label>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 border-t border-[#E4E7EC] dark:border-slate-800 pt-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product..."
              className="w-full rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] py-1.5 pl-9 pr-3 text-xs"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-1.5 text-xs"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            className="rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-1.5 text-xs"
          >
            <option value="all">All Suppliers</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
      </Card>

      {/* Product Profitability Table */}
      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                <th className="px-4 py-3">Product</th>
                <th className="px-3 py-3 text-right">Units Sold</th>
                <th className="px-3 py-3 text-right">Revenue</th>
                <th className="px-3 py-3 text-right">Landed Cost</th>
                <th className="px-3 py-3 text-right">Allocated Exp.</th>
                <th className="px-3 py-3 text-right">Gross Profit</th>
                <th className="px-3 py-3 text-right">Actual Profit</th>
                <th className="px-3 py-3 text-right">Margin</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800 text-xs">
              {filtered.map((r) => (
                <tr key={r.product.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3">
                    <Link
                      to={`/products/${r.product.id}`}
                      className="font-semibold text-[#182230] dark:text-slate-100 hover:text-[#087F5B]"
                    >
                      {r.product.name}
                    </Link>
                    <p className="text-[11px] text-[#667085]">
                      Unit profit: {formatNPR(r.unitActualProfit, { showDecimals: true, showSign: true })} / {r.product.unit}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-right font-medium tabular-nums">{r.unitsSold}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{formatNPR(r.revenue)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{formatNPR(r.historicalCogs)}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-amber-700 dark:text-amber-300">
                    {formatNPR(r.allocatedExpensesForPeriod)}
                  </td>
                  <td className="px-3 py-3 text-right font-medium tabular-nums">
                    {formatNPR(r.grossProfit)}
                  </td>
                  <td
                    className={`px-3 py-3 text-right font-bold tabular-nums ${
                      r.actualProfit > 0
                        ? 'text-[#16A34A]'
                        : r.actualProfit < 0
                          ? 'text-[#DC2626]'
                          : 'text-[#667085]'
                    }`}
                  >
                    {formatNPR(r.actualProfit, { showSign: true })}
                  </td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums">
                    {formatPercent(r.profitMargin)}
                  </td>
                  <td className="px-4 py-3">
                    <ProfitabilityBadge status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
