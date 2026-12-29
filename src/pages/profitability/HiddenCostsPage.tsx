import React, { useMemo, useState } from 'react';
import { EyeOff, AlertTriangle, CheckCircle2, Info, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import {
  calculateProfitMargin,
  decAdd,
  decSub,
  roundCurrency,
} from '../../lib/calculations/engine';
import { formatNPR, formatPercent, safeNum } from '../../lib/format';
import type { AllocationMethod } from '../../types';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Input,
  PageHeader,
  Select,
} from '../../components/ui/Primitives';

type HiddenCostType = 'fixed' | 'variable' | 'one_time';

interface HiddenCostItem {
  id: string;
  category: string;
  enabled: boolean;
  amount: number;
  costType: HiddenCostType;
  alreadyAllocated: boolean;
}

const DEFAULT_HIDDEN_COSTS: HiddenCostItem[] = [
  { id: 'hc-transport', category: 'Transportation', enabled: true, amount: 3000, costType: 'variable', alreadyAllocated: false },
  { id: 'hc-delivery', category: 'Delivery', enabled: true, amount: 1200, costType: 'variable', alreadyAllocated: false },
  { id: 'hc-packaging', category: 'Packaging', enabled: true, amount: 1500, costType: 'variable', alreadyAllocated: false },
  { id: 'hc-storage', category: 'Storage', enabled: false, amount: 800, costType: 'fixed', alreadyAllocated: false },
  { id: 'hc-electricity', category: 'Electricity', enabled: true, amount: 1200, costType: 'fixed', alreadyAllocated: false },
  { id: 'hc-rent', category: 'Rent', enabled: true, amount: 4000, costType: 'fixed', alreadyAllocated: false },
  { id: 'hc-salary', category: 'Employee salaries', enabled: false, amount: 3500, costType: 'fixed', alreadyAllocated: false },
  { id: 'hc-marketing', category: 'Marketing', enabled: false, amount: 1000, costType: 'one_time', alreadyAllocated: false },
  { id: 'hc-payment', category: 'Payment processing fees', enabled: true, amount: 450, costType: 'variable', alreadyAllocated: false },
  { id: 'hc-damage', category: 'Product damage', enabled: true, amount: 600, costType: 'variable', alreadyAllocated: false },
  { id: 'hc-wastage', category: 'Product wastage', enabled: false, amount: 400, costType: 'variable', alreadyAllocated: false },
  { id: 'hc-expired', category: 'Expired products', enabled: false, amount: 500, costType: 'one_time', alreadyAllocated: false },
  { id: 'hc-discounts', category: 'Discounts', enabled: false, amount: 1000, costType: 'variable', alreadyAllocated: false },
  { id: 'hc-commission', category: 'Marketplace commissions', enabled: false, amount: 1500, costType: 'variable', alreadyAllocated: false },
  { id: 'hc-other', category: 'Other costs', enabled: false, amount: 0, costType: 'one_time', alreadyAllocated: false },
];

export function HiddenCostsPage() {
  const { products, updateProduct } = useApp();
  const toast = useToast();

  const activeProducts = useMemo(() => products.filter((p) => !p.archived), [products]);
  const [selectedProductId, setSelectedProductId] = useState(activeProducts[0]?.id ?? '');
  const selectedProduct = activeProducts.find((p) => p.id === selectedProductId) ?? activeProducts[0];

  const [batchQty, setBatchQty] = useState(100);
  const [allocationMethod, setAllocationMethod] = useState<AllocationMethod>('equal_per_unit');
  const [customSharePct, setCustomSharePct] = useState(100);
  const [customAllocAmount, setCustomAllocAmount] = useState(8000);
  const [items, setItems] = useState<HiddenCostItem[]>(DEFAULT_HIDDEN_COSTS);
  const [newCategory, setNewCategory] = useState('');

  const updateItem = (id: string, patch: Partial<HiddenCostItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const addCustomCost = () => {
    if (!newCategory.trim()) return;
    setItems((prev) => [
      ...prev,
      {
        id: `hc-custom-${Date.now()}`,
        category: newCategory.trim(),
        enabled: true,
        amount: 500,
        costType: 'one_time',
        alreadyAllocated: false,
      },
    ]);
    setNewCategory('');
  };

  const analysis = useMemo(() => {
    const enabledItems = items.filter((i) => i.enabled && !i.alreadyAllocated);
    const alreadyAllocatedItems = items.filter((i) => i.enabled && i.alreadyAllocated);
    const totalHiddenPool = enabledItems.reduce((acc, i) => decAdd(acc, Math.max(0, i.amount)), 0);
    const alreadyAllocatedTotal = alreadyAllocatedItems.reduce(
      (acc, i) => decAdd(acc, Math.max(0, i.amount)),
      0
    );

    const qty = Math.max(1, batchQty);
    const basePurchase = selectedProduct?.purchasePrice ?? 500;
    const selling = selectedProduct?.sellingPrice ?? 650;

    let allocatedToProduct = totalHiddenPool;
    if (allocationMethod === 'custom_percentage') {
      allocatedToProduct = roundCurrency((totalHiddenPool * Math.min(100, Math.max(0, customSharePct))) / 100);
    } else if (allocationMethod === 'custom_amount') {
      allocatedToProduct = Math.min(totalHiddenPool, Math.max(0, customAllocAmount));
    } else if (allocationMethod === 'purchase_value' || allocationMethod === 'revenue_contribution') {
      // Proportional weight of this product vs top store portfolio
      const portfolioBasis = activeProducts.reduce(
        (acc, p) =>
          acc +
          (allocationMethod === 'purchase_value'
            ? p.purchasePrice * Math.max(10, p.currentStock)
            : p.sellingPrice * Math.max(10, p.currentStock)),
        0
      );
      const thisBasis =
        allocationMethod === 'purchase_value' ? basePurchase * qty : selling * qty;
      const share = portfolioBasis > 0 ? Math.min(1, thisBasis / portfolioBasis) : 1;
      allocatedToProduct = roundCurrency(totalHiddenPool * share);
    }

    const unallocatedExpenses = roundCurrency(Math.max(0, decSub(totalHiddenPool, allocatedToProduct)));
    const hiddenPerUnit = roundCurrency(allocatedToProduct / qty);
    const pctSellingConsumed = selling > 0 ? roundCurrency((hiddenPerUnit / selling) * 100) : 0;

    const profitBeforeHidden = roundCurrency(decSub(selling, basePurchase));
    const marginBeforeHidden = calculateProfitMargin(profitBeforeHidden, selling);

    const profitAfterHidden = roundCurrency(decSub(profitBeforeHidden, hiddenPerUnit));
    const marginAfterHidden = calculateProfitMargin(profitAfterHidden, selling);
    const marginImpact = roundCurrency(marginAfterHidden - marginBeforeHidden);

    return {
      totalHiddenPool: roundCurrency(totalHiddenPool),
      allocatedToProduct: roundCurrency(allocatedToProduct),
      unallocatedExpenses,
      alreadyAllocatedTotal: roundCurrency(alreadyAllocatedTotal),
      hiddenPerUnit,
      pctSellingConsumed,
      profitBeforeHidden,
      marginBeforeHidden,
      profitAfterHidden,
      marginAfterHidden,
      marginImpact,
      basePurchase,
      selling,
    };
  }, [
    items,
    batchQty,
    selectedProduct,
    allocationMethod,
    customSharePct,
    customAllocAmount,
    activeProducts,
  ]);

  const handleApplyToProduct = () => {
    if (!selectedProduct) return;
    updateProduct(selectedProduct.id, {
      allocatedOverheadPerUnit: analysis.hiddenPerUnit,
    });
    toast.success(
      'Hidden cost applied to product estimate',
      `${selectedProduct.name} now reflects ${formatNPR(analysis.hiddenPerUnit, { showDecimals: true })}/unit allocated hidden cost.`
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hidden Cost Calculator"
        subtitle="Uncover forgotten shop costs (delivery, damage, expiry, eSewa/payment fees, rent) that quietly eat your profit"
        badge={<Badge variant="warning">Profit Reality Check</Badge>}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Product & Cost Checklist */}
        <div className="space-y-5 xl:col-span-7">
          <Card>
            <CardHeader
              title="1. Select Product & Allocation Method"
              subtitle="Choose how selected hidden costs should be assigned to this batch"
            />
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Select
                label="Product"
                value={selectedProduct?.id ?? ''}
                onChange={(e) => setSelectedProductId(e.target.value)}
              >
                {activeProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Sell {formatNPR(p.sellingPrice)})
                  </option>
                ))}
              </Select>
              <Input
                label="Units in Batch"
                type="number"
                min="1"
                value={batchQty}
                onChange={(e) => setBatchQty(Math.max(1, safeNum(e.target.value, 1)))}
              />
              <Select
                label="Allocation Basis"
                value={allocationMethod}
                onChange={(e) => setAllocationMethod(e.target.value as AllocationMethod)}
              >
                <option value="equal_per_unit">Equally per unit (100% to batch)</option>
                <option value="expected_units">Based on product quantity</option>
                <option value="purchase_value">Based on purchase value share</option>
                <option value="revenue_contribution">Based on sales revenue share</option>
                <option value="custom_percentage">Custom percentage</option>
                <option value="custom_amount">Custom amount</option>
              </Select>
            </div>

            {allocationMethod === 'custom_percentage' ? (
              <div className="mt-3 max-w-xs">
                <Input
                  label="Percentage allocated to this product"
                  type="number"
                  min="0"
                  max="100"
                  suffixText="%"
                  value={customSharePct}
                  onChange={(e) => setCustomSharePct(safeNum(e.target.value, 0))}
                />
              </div>
            ) : null}

            {allocationMethod === 'custom_amount' ? (
              <div className="mt-3 max-w-xs">
                <Input
                  label="Custom allocated amount"
                  type="number"
                  min="0"
                  prefixText="Rs."
                  value={customAllocAmount}
                  onChange={(e) => setCustomAllocAmount(safeNum(e.target.value, 0))}
                />
              </div>
            ) : null}
          </Card>

          <Card>
            <CardHeader
              title="2. Select Applicable Hidden Costs"
              subtitle="Toggle costs you normally forget. Mark 'Already Allocated' to prevent duplicate counting."
            />

            <div className="mt-4 space-y-2">
              {items.map((it) => (
                <div
                  key={it.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 text-xs transition-colors ${
                    it.enabled && !it.alreadyAllocated
                      ? 'border-[#087F5B]/40 bg-[#E7F5EF]/30 dark:bg-emerald-950/20'
                      : 'border-[#E4E7EC] dark:border-slate-800'
                  }`}
                >
                  <label className="flex w-full sm:w-auto sm:min-w-[165px] flex-1 items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={it.enabled}
                      onChange={(e) => updateItem(it.id, { enabled: e.target.checked })}
                      className="rounded border-slate-300 text-[#087F5B]"
                    />
                    <span className="font-medium text-[#182230] dark:text-slate-100">
                      {it.category}
                    </span>
                  </label>

                  <select
                    value={it.costType}
                    onChange={(e) =>
                      updateItem(it.id, { costType: e.target.value as HiddenCostType })
                    }
                    className="rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-2 py-1 text-[11px]"
                  >
                    <option value="fixed">Fixed</option>
                    <option value="variable">Variable</option>
                    <option value="one_time">One-time</option>
                  </select>

                  <div className="relative w-28">
                    <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-[#667085]">
                      Rs.
                    </span>
                    <input
                      type="number"
                      min="0"
                      value={it.amount}
                      onChange={(e) =>
                        updateItem(it.id, { amount: Math.max(0, safeNum(e.target.value, 0)) })
                      }
                      className="w-full rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] py-1 pl-7 pr-2 text-right font-semibold tabular-nums"
                    />
                  </div>

                  <label
                    className="flex items-center gap-1 text-[11px] text-[#667085] cursor-pointer"
                    title="Prevents duplicate allocation of an expense already counted elsewhere"
                  >
                    <input
                      type="checkbox"
                      checked={it.alreadyAllocated}
                      onChange={(e) =>
                        updateItem(it.id, { alreadyAllocated: e.target.checked })
                      }
                      className="rounded border-slate-300"
                    />
                    Already counted
                  </label>

                  {it.id.startsWith('hc-custom-') ? (
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}
                      className="p-1 text-[#667085] hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-col sm:flex-row gap-2 border-t border-[#E4E7EC] dark:border-slate-800 pt-3">
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Add another hidden cost (e.g., Cold Storage Fee)"
                className="flex-1 rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-1.5 text-xs"
              />
              <Button size="sm" variant="outline" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={addCustomCost}>
                Add Cost
              </Button>
            </div>
          </Card>
        </div>

        {/* Right: Hidden Cost Impact Summary */}
        <div className="xl:col-span-5">
          <div className="xl:sticky xl:top-20 space-y-4">
            <Card>
              <div className="flex items-center gap-2">
                <EyeOff className="h-4 w-4 text-[#F59E0B]" />
                <h2 className="text-base font-bold">Hidden Cost Impact</h2>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-[#E4E7EC] dark:border-slate-800 p-3">
                  <p className="text-[#667085]">Allocated Hidden Costs</p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-[#F59E0B]">
                    {formatNPR(analysis.allocatedToProduct)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E4E7EC] dark:border-slate-800 p-3">
                  <p className="text-[#667085]">Hidden Cost / Unit</p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-[#DC2626]">
                    {formatNPR(analysis.hiddenPerUnit, { showDecimals: true })}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E4E7EC] dark:border-slate-800 p-3">
                  <p className="text-[#667085]">Selling Price Consumed</p>
                  <p className="mt-1 text-lg font-bold tabular-nums">
                    {formatPercent(analysis.pctSellingConsumed)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E4E7EC] dark:border-slate-800 p-3">
                  <p className="text-[#667085]">Unallocated Expenses</p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-[#667085]">
                    {formatNPR(analysis.unallocatedExpenses)}
                  </p>
                </div>
              </div>

              {/* Before vs After Comparison */}
              <div className="mt-4 rounded-2xl border border-[#E4E7EC] dark:border-slate-800 overflow-hidden">
                <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC] dark:divide-slate-800 text-center">
                  <div className="p-4 bg-slate-50/70 dark:bg-slate-900/50">
                    <p className="text-[11px] font-medium text-[#667085]">BEFORE Hidden Costs</p>
                    <p className="mt-1 text-xl font-bold tabular-nums text-[#182230] dark:text-white">
                      {formatNPR(analysis.profitBeforeHidden, { showDecimals: true })}
                    </p>
                    <p className="mt-0.5 text-xs text-[#667085]">
                      {formatPercent(analysis.marginBeforeHidden)} margin
                    </p>
                  </div>
                  <div className="p-4 bg-white dark:bg-[#111922]">
                    <p className="text-[11px] font-medium text-[#667085]">AFTER Hidden Costs</p>
                    <p
                      className={`mt-1 text-xl font-bold tabular-nums ${
                        analysis.profitAfterHidden >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                      }`}
                    >
                      {formatNPR(analysis.profitAfterHidden, { showDecimals: true, showSign: true })}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      {formatPercent(analysis.marginAfterHidden)} margin ({analysis.marginImpact > 0 ? '+' : ''}
                      {analysis.marginImpact.toFixed(1)} pts)
                    </p>
                  </div>
                </div>
              </div>

              {analysis.alreadyAllocatedTotal > 0 ? (
                <div className="mt-3 flex items-start gap-2 rounded-xl bg-blue-50 dark:bg-blue-950/30 p-3 text-xs text-blue-900 dark:text-blue-200">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                  <span>
                    Excluded <strong>{formatNPR(analysis.alreadyAllocatedTotal)}</strong> marked as
                    already allocated to prevent double-counting.
                  </span>
                </div>
              ) : null}

              <div
                className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-xs ${
                  analysis.profitAfterHidden < 0
                    ? 'bg-red-50 text-[#DC2626] dark:bg-red-950/30'
                    : 'bg-[#E7F5EF]/60 text-[#065F46] dark:bg-emerald-950/30 dark:text-emerald-300'
                }`}
              >
                {analysis.profitAfterHidden < 0 ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <span>
                  {analysis.profitAfterHidden < 0
                    ? `Warning: After hidden costs, ${selectedProduct?.name ?? 'this product'} loses ${formatNPR(Math.abs(analysis.profitAfterHidden), { showDecimals: true })} per unit!`
                    : `Hidden costs take ${formatPercent(analysis.pctSellingConsumed)} of the selling price. You keep ${formatNPR(analysis.profitAfterHidden, { showDecimals: true })} real profit per unit.`}
                </span>
              </div>

              <Button className="mt-4 w-full" onClick={handleApplyToProduct}>
                Apply {formatNPR(analysis.hiddenPerUnit, { showDecimals: true })}/u to {selectedProduct?.name ?? 'Product'}
              </Button>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
