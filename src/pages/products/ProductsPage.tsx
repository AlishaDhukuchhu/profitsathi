import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  Eye,
  Pencil,
  Copy,
  Archive,
  Trash2,
  Package,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { calculateProductProfitabilityList } from '../../lib/calculations/engine';
import { formatNPR, formatPercent } from '../../lib/format';
import { exportToExcel } from '../../lib/export';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  ProfitabilityBadge,
} from '../../components/ui/Primitives';
import { ConfirmDialog } from '../../components/ui/Modal';

export function ProductsPage() {
  const {
    products,
    categories,
    suppliers,
    sales,
    salesReturns,
    settings,
    duplicateProduct,
    archiveProduct,
    deleteProduct,
  } = useApp();
  const toast = useToast();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [profitFilter, setProfitFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<'name' | 'profit' | 'margin' | 'price' | 'stock'>('profit');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const supplierMap = useMemo(() => new Map(suppliers.map((s) => [s.id, s])), [suppliers]);

  const profMap = useMemo(() => {
    const rows = calculateProductProfitabilityList(products, sales, salesReturns, settings);
    return new Map(rows.map((r) => [r.product.id, r]));
  }, [products, sales, salesReturns, settings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => (showArchived ? p.archived : !p.archived))
      .filter((p) => {
        if (q) {
          const hit =
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            (p.barcode && p.barcode.toLowerCase().includes(q));
          if (!hit) return false;
        }
        if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
        if (supplierFilter !== 'all' && p.supplierId !== supplierFilter) return false;

        const row = profMap.get(p.id);
        if (profitFilter !== 'all' && row?.status !== profitFilter) return false;

        if (stockFilter === 'in_stock' && p.currentStock <= p.lowStockThreshold) return false;
        if (
          stockFilter === 'low_stock' &&
          (p.currentStock <= 0 || p.currentStock > p.lowStockThreshold)
        )
          return false;
        if (stockFilter === 'out_of_stock' && p.currentStock > 0) return false;
        return true;
      })
      .sort((a, b) => {
        const ra = profMap.get(a.id);
        const rb = profMap.get(b.id);
        switch (sortBy) {
          case 'profit':
            return (rb?.unitActualProfit ?? 0) - (ra?.unitActualProfit ?? 0);
          case 'margin':
            return (rb?.unitProfitMargin ?? 0) - (ra?.unitProfitMargin ?? 0);
          case 'price':
            return b.sellingPrice - a.sellingPrice;
          case 'stock':
            return a.currentStock - b.currentStock;
          case 'name':
          default:
            return a.name.localeCompare(b.name);
        }
      });
  }, [
    products,
    showArchived,
    search,
    categoryFilter,
    supplierFilter,
    profitFilter,
    stockFilter,
    sortBy,
    profMap,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleExport = () => {
    const rows = filtered.map((p) => {
      const r = profMap.get(p.id);
      return {
        SKU: p.sku,
        'Product Name': p.name,
        Category: categoryMap.get(p.categoryId)?.name ?? 'Uncategorized',
        Supplier: p.supplierId ? supplierMap.get(p.supplierId)?.name ?? '' : '',
        Unit: p.unit,
        'Purchase Price (Rs.)': p.purchasePrice,
        'Landed Cost (Rs.)': p.averageCost,
        'Overhead / Unit (Rs.)': p.allocatedOverheadPerUnit,
        'Selling Price (Rs.)': p.sellingPrice,
        'Actual Profit / Unit (Rs.)': r?.unitActualProfit ?? 0,
        'Profit Margin (%)': r?.unitProfitMargin ?? 0,
        'Current Stock': p.currentStock,
        Status: r?.status ?? 'insufficient_data',
      };
    });
    exportToExcel(rows, 'ProfitSathi-Products', 'Products');
    toast.success('Products exported', `Downloaded ${rows.length} products to Excel.`);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const res = deleteProduct(deleteTarget.id);
    if (res.ok) {
      toast.success('Product deleted', `${deleteTarget.name} was removed.`);
    } else {
      toast.warning('Cannot delete product', res.message);
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Products"
        subtitle="Manage your catalog, landed costs, overhead impact, and real unit profitability"
        badge={<Badge variant="primary">{products.filter((p) => !p.archived).length} active</Badge>}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={handleExport}
            >
              Export Excel
            </Button>
            <Button
              size="sm"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => navigate('/products/new')}
            >
              Add Product
            </Button>
          </>
        }
      />

      {/* Filter Toolbar */}
      <Card padding="sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, SKU or barcode..."
              className="w-full rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] py-2 pl-9 pr-3 text-sm focus:border-[#087F5B] focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-xs font-medium"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={supplierFilter}
            onChange={(e) => {
              setSupplierFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-xs font-medium"
          >
            <option value="all">All Suppliers</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={profitFilter}
            onChange={(e) => {
              setProfitFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-xs font-medium"
          >
            <option value="all">All Profitability</option>
            <option value="profitable">Profitable</option>
            <option value="low_margin">Low Margin</option>
            <option value="break_even">Break-even</option>
            <option value="loss_making">Loss-making</option>
          </select>

          <select
            value={stockFilter}
            onChange={(e) => {
              setStockFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-xs font-medium"
          >
            <option value="all">All Stock Status</option>
            <option value="in_stock">Healthy Stock</option>
            <option value="low_stock">Low Stock</option>
            <option value="out_of_stock">Out of Stock</option>
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E7EC] dark:border-slate-800 pt-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[#667085]">Sort by:</span>
            {(
              [
                ['profit', 'Actual Profit'],
                ['margin', 'Profit Margin'],
                ['price', 'Selling Price'],
                ['stock', 'Lowest Stock'],
                ['name', 'Name'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setSortBy(k)}
                className={`rounded-md px-2 py-1 font-medium ${
                  sortBy === k
                    ? 'bg-[#E7F5EF] text-[#065F46] dark:bg-emerald-950 dark:text-emerald-300'
                    : 'text-[#667085] hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs text-[#667085] cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => {
                setShowArchived(e.target.checked);
                setPage(1);
              }}
              className="rounded border-slate-300 text-[#087F5B]"
            />
            Show archived products ({products.filter((p) => p.archived).length})
          </label>
        </div>
      </Card>

      {/* Products Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title="No matching products found"
          description="Try clearing a filter or add a new product to start tracking its real landed cost and profit."
          action={
            <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => navigate('/products/new')}>
              Add Product
            </Button>
          }
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                  <th className="px-4 py-3">Product</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3 text-right">Purchase / Landed</th>
                  <th className="px-3 py-3 text-right">Selling Price</th>
                  <th className="px-3 py-3 text-right">Actual Profit / u</th>
                  <th className="px-3 py-3 text-right">Margin</th>
                  <th className="px-3 py-3 text-right">Stock</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800 text-sm">
                {paged.map((p) => {
                  const row = profMap.get(p.id);
                  const cat = categoryMap.get(p.categoryId);
                  const unitProfit = row?.unitActualProfit ?? 0;
                  const unitMargin = row?.unitProfitMargin ?? 0;
                  return (
                    <tr
                      key={p.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {p.imageUrl ? (
                            <img
                              src={p.imageUrl}
                              alt={p.name}
                              className="h-9 w-9 rounded-lg object-cover border border-[#E4E7EC]"
                            />
                          ) : (
                            <div
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                              style={{ backgroundColor: cat?.color ?? '#087F5B' }}
                            >
                              {p.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <Link
                              to={`/products/${p.id}`}
                              className="font-semibold text-[#182230] dark:text-slate-100 hover:text-[#087F5B] block truncate max-w-[230px]"
                            >
                              {p.name}
                            </Link>
                            <p className="text-[11px] text-[#667085] font-mono">{p.sku}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-[#475467] dark:text-slate-300">
                        {cat?.name ?? 'General'}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        <p className="text-xs font-semibold text-[#182230] dark:text-slate-100">
                          {formatNPR(p.averageCost, { showDecimals: true })}
                        </p>
                        <p className="text-[11px] text-[#667085]">
                          Base {formatNPR(p.purchasePrice)}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums">
                        {formatNPR(p.sellingPrice, { showDecimals: true })}
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-bold tabular-nums ${
                          unitProfit > 0
                            ? 'text-[#16A34A]'
                            : unitProfit < 0
                              ? 'text-[#DC2626]'
                              : 'text-[#667085]'
                        }`}
                      >
                        {formatNPR(unitProfit, { showDecimals: true, showSign: true })}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums text-xs">
                        {formatPercent(unitMargin)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${
                            p.currentStock <= 0
                              ? 'bg-red-50 text-[#DC2626] dark:bg-red-950/60'
                              : p.currentStock <= p.lowStockThreshold
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60'
                                : 'text-[#182230] dark:text-slate-200'
                          }`}
                        >
                          {p.currentStock} {p.unit}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        {row ? <ProfitabilityBadge status={row.status} /> : <Badge>—</Badge>}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => navigate(`/products/${p.id}`)}
                            title="View Details"
                            className="rounded-lg p-1.5 text-[#667085] hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#087F5B]"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/products/${p.id}/edit`)}
                            title="Edit Product"
                            className="rounded-lg p-1.5 text-[#667085] hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#2563EB]"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const copy = duplicateProduct(p.id);
                              if (copy) toast.success('Product duplicated', `Created ${copy.name}`);
                            }}
                            title="Duplicate"
                            className="rounded-lg p-1.5 text-[#667085] hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              archiveProduct(p.id, !p.archived);
                              toast.info(
                                p.archived ? 'Product restored' : 'Product archived',
                                p.name
                              );
                            }}
                            title={p.archived ? 'Restore' : 'Archive'}
                            className="rounded-lg p-1.5 text-[#667085] hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            {p.archived ? (
                              <RotateCcw className="h-4 w-4" />
                            ) : (
                              <Archive className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ id: p.id, name: p.name })}
                            title="Delete"
                            className="rounded-lg p-1.5 text-[#667085] hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E7EC] dark:border-slate-800 px-4 py-3 text-xs text-[#667085]">
            <span>
              Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of{' '}
              {filtered.length} products
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                size="xs"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="px-2 font-medium">
                Page {page} / {totalPages}
              </span>
              <Button
                size="xs"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Product"
        description={`Are you sure you want to permanently delete "${deleteTarget?.name}"? Products with existing sales or purchase history cannot be deleted and should be archived instead.`}
        confirmLabel="Delete Product"
      />
    </div>
  );
}
