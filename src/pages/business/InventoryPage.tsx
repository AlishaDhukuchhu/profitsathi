import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Boxes,
  Package,
  AlertTriangle,
  AlertCircle,
  Clock,
  DollarSign,
  PlusCircle,
  History,
  Download,
  Search,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { calculateInventoryValuation, roundCurrency } from '../../lib/calculations/engine';
import { formatDateStr, formatNPR, safeNum } from '../../lib/format';
import { exportToExcel } from '../../lib/export';
import type { InventoryMovementType } from '../../types';
import {
  Badge,
  Button,
  Card,
  Input,
  PageHeader,
  Select,
  StatCard,
} from '../../components/ui/Primitives';
import { Modal } from '../../components/ui/Modal';

export function InventoryPage() {
  const { products, categories, inventoryMovements, settings, recordStockAdjustment } = useApp();
  const toast = useToast();

  const [tab, setTab] = useState<'stock' | 'history'>('stock');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'healthy' | 'low' | 'out' | 'expiring'>('all');

  const [adjOpen, setAdjOpen] = useState(false);
  const [adjProductId, setAdjProductId] = useState('');
  const [adjType, setAdjType] = useState<
    Extract<InventoryMovementType, 'adjustment_add' | 'adjustment_remove' | 'damaged' | 'expired'>
  >('adjustment_add');
  const [adjQty, setAdjQty] = useState('5');
  const [adjDate, setAdjDate] = useState(new Date().toISOString().slice(0, 10));
  const [adjReason, setAdjReason] = useState('');

  const activeProducts = useMemo(() => products.filter((p) => !p.archived), [products]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const valuation = useMemo(() => calculateInventoryValuation(activeProducts), [activeProducts]);

  const filteredStock = useMemo(() => {
    const q = search.trim().toLowerCase();
    const nowMs = Date.now();
    const thirtyDays = 30 * 24 * 60 * 60 * 1000;

    return activeProducts
      .filter((p) => {
        if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) return false;
        if (statusFilter === 'out' && p.currentStock > 0) return false;
        if (statusFilter === 'low' && (p.currentStock <= 0 || p.currentStock > p.lowStockThreshold)) return false;
        if (statusFilter === 'healthy' && p.currentStock <= p.lowStockThreshold) return false;
        if (statusFilter === 'expiring') {
          if (!p.expiryDate) return false;
          if (new Date(p.expiryDate).getTime() - nowMs > thirtyDays) return false;
        }
        return true;
      })
      .sort((a, b) => a.currentStock - b.currentStock);
  }, [activeProducts, search, statusFilter]);

  const openAdjustment = (productId?: string) => {
    setAdjProductId(productId ?? activeProducts[0]?.id ?? '');
    setAdjType('adjustment_add');
    setAdjQty('5');
    setAdjReason('');
    setAdjOpen(true);
  };

  const handleSaveAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    const res = recordStockAdjustment({
      productId: adjProductId,
      type: adjType,
      quantity: safeNum(adjQty, 0),
      date: adjDate,
      reason: adjReason.trim() || undefined,
    });
    if (!res.ok) {
      toast.error('Stock adjustment failed', res.error);
      return;
    }
    toast.success('Inventory updated', 'Stock count and movement log updated cleanly.');
    setAdjOpen(false);
  };

  const handleExport = () => {
    exportToExcel(
      filteredStock.map((p) => ({
        Product: p.name,
        SKU: p.sku,
        Category: categoryMap.get(p.categoryId) ?? 'General',
        'Available Stock': p.currentStock,
        Unit: p.unit,
        'Average Cost (Rs.)': p.averageCost,
        'Selling Price (Rs.)': p.sellingPrice,
        'Stock Value (Rs.)': roundCurrency(p.currentStock * p.averageCost),
        'Potential Gross Profit (Rs.)': roundCurrency(
          p.currentStock * (p.sellingPrice - p.averageCost)
        ),
        'Expiry Date': p.expiryDate ?? '',
      })),
      'ProfitSathi-Inventory',
      'Inventory'
    );
    toast.success('Inventory exported to Excel');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Management"
        subtitle="Real-time stock valuation using weighted average landed cost, expiry alerts, and movement ledger"
        actions={
          <>
            <Button variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={handleExport}>
              Export Excel
            </Button>
            <Button size="sm" leftIcon={<PlusCircle className="h-4 w-4" />} onClick={() => openAdjustment()}>
              Adjust / Record Stock
            </Button>
          </>
        }
      />

      {/* 6 Inventory KPI Cards */}
      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 lg:grid-cols-6">
        <StatCard label="Inventory Value" value={formatNPR(valuation.totalInventoryValue)} icon={<DollarSign className="h-4 w-4" />} tone="profit" />
        <StatCard label="Total Products" value={String(valuation.totalProducts)} icon={<Package className="h-4 w-4" />} tone="info" />
        <StatCard label="Available Units" value={valuation.totalUnits.toLocaleString('en-IN')} icon={<Boxes className="h-4 w-4" />} tone="neutral" />
        <StatCard label="Low Stock" value={String(valuation.lowStockCount)} icon={<AlertTriangle className="h-4 w-4" />} tone="warning" />
        <StatCard label="Out of Stock" value={String(valuation.outOfStockCount)} icon={<AlertCircle className="h-4 w-4" />} tone="loss" />
        <StatCard label="Expiring (≤30d)" value={String(valuation.expiringSoonCount)} icon={<Clock className="h-4 w-4" />} tone="warning" />
      </div>

      {/* Tabs + Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab('stock')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium ${tab === 'stock' ? 'bg-[#087F5B] text-white' : 'text-[#667085]'}`}
          >
            <Boxes className="h-3.5 w-3.5" />
            Current Stock ({activeProducts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium ${tab === 'history' ? 'bg-[#087F5B] text-white' : 'text-[#667085]'}`}
          >
            <History className="h-3.5 w-3.5" />
            Stock Movement History ({inventoryMovements.length})
          </button>
        </div>

        {tab === 'stock' ? (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#667085]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU or name..."
                className="w-full sm:w-48 rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] py-1.5 pl-8 pr-3 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] px-3 py-1.5 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="healthy">In Stock</option>
              <option value="low">Low Stock</option>
              <option value="out">Out of Stock</option>
              <option value="expiring">Expiring Soon</option>
            </select>
          </div>
        ) : null}
      </div>

      {tab === 'stock' ? (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                  <th className="px-4 py-3">Product / SKU</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3 text-right">Available Stock</th>
                  <th className="px-3 py-3 text-right">Avg Landed Cost</th>
                  <th className="px-3 py-3 text-right">Selling Price</th>
                  <th className="px-3 py-3 text-right">Stock Value</th>
                  <th className="px-3 py-3 text-right">Potential Gross Profit</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
                {filteredStock.map((p) => {
                  const stockVal = roundCurrency(Math.max(0, p.currentStock) * p.averageCost);
                  const potentialProfit = roundCurrency(
                    Math.max(0, p.currentStock) * (p.sellingPrice - p.averageCost)
                  );
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <Link to={`/products/${p.id}`} className="font-semibold hover:text-[#087F5B]">
                          {p.name}
                        </Link>
                        <p className="text-[11px] text-[#667085]">
                          {p.sku}
                          {p.expiryDate ? ` • Exp: ${p.expiryDate}` : ''}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-[#667085]">{categoryMap.get(p.categoryId) ?? 'General'}</td>
                      <td className="px-3 py-3 text-right font-bold tabular-nums">
                        {p.currentStock} {p.unit}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatNPR(p.averageCost, { showDecimals: true })}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatNPR(p.sellingPrice, { showDecimals: true })}</td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatNPR(stockVal)}</td>
                      <td className={`px-3 py-3 text-right font-semibold tabular-nums ${potentialProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                        {formatNPR(potentialProfit, { showSign: true })}
                      </td>
                      <td className="px-3 py-3">
                        {p.currentStock <= 0 ? (
                          <Badge variant="danger">Out of Stock</Badge>
                        ) : p.currentStock <= p.lowStockThreshold ? (
                          <Badge variant="warning">Low Stock</Badge>
                        ) : (
                          <Badge variant="success">In Stock</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button size="xs" variant="outline" onClick={() => openAdjustment(p.id)}>
                          Adjust
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-3 py-3">Product</th>
                  <th className="px-3 py-3">Type</th>
                  <th className="px-3 py-3 text-right">Change</th>
                  <th className="px-3 py-3 text-right">Stock After</th>
                  <th className="px-3 py-3 text-right">Unit Cost</th>
                  <th className="px-4 py-3">Reference / Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
                {inventoryMovements.slice(0, 60).map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 text-[#667085]">{formatDateStr(m.date, settings.dateFormat)}</td>
                    <td className="px-3 py-2.5 font-medium">{m.productName}</td>
                    <td className="px-3 py-2.5">
                      <Badge
                        variant={
                          m.type === 'purchase' || m.type === 'sale_return' || m.type === 'adjustment_add'
                            ? 'success'
                            : m.type === 'damaged' || m.type === 'expired'
                              ? 'danger'
                              : 'info'
                        }
                      >
                        {m.type.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${m.quantityChange >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                      {m.quantityChange >= 0 ? '+' : ''}
                      {m.quantityChange}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{m.newStock}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatNPR(m.unitCost)}</td>
                    <td className="px-4 py-2.5 text-[#667085]">
                      {m.referenceNumber ? `${m.referenceNumber} — ` : ''}
                      {m.reason ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Stock Adjustment Modal */}
      <Modal
        open={adjOpen}
        onClose={() => setAdjOpen(false)}
        title="Record Stock Adjustment"
        subtitle="Add stock, remove stock, or log damaged/expired units"
        size="sm"
      >
        <form onSubmit={handleSaveAdjustment} className="space-y-4">
          <Select label="Product" value={adjProductId} onChange={(e) => setAdjProductId(e.target.value)}>
            {activeProducts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (Available: {p.currentStock} {p.unit})
              </option>
            ))}
          </Select>
          <Select
            label="Adjustment Type"
            value={adjType}
            onChange={(e) => setAdjType(e.target.value as typeof adjType)}
          >
            <option value="adjustment_add">Add Stock (+)</option>
            <option value="adjustment_remove">Remove Stock (-)</option>
            <option value="damaged">Damaged Stock (-)</option>
            <option value="expired">Expired Stock (-)</option>
          </Select>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Quantity" type="number" min="1" required value={adjQty} onChange={(e) => setAdjQty(e.target.value)} />
            <Input label="Date" type="date" required value={adjDate} onChange={(e) => setAdjDate(e.target.value)} />
          </div>
          <Input
            label="Reason / Note"
            placeholder="e.g., Physical stock count correction or damaged pack"
            value={adjReason}
            onChange={(e) => setAdjReason(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setAdjOpen(false)}>Cancel</Button>
            <Button type="submit">Save Adjustment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
