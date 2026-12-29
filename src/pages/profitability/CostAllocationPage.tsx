import React, { useMemo, useState } from 'react';
import { PieChart, CheckCircle2, Info, Trash2, AlertTriangle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import {
  calculateCostAllocation,
  calculateProductProfitabilityList,
  decAdd,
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

export function CostAllocationPage() {
  const {
    products,
    categories,
    sales,
    salesReturns,
    expenses,
    costAllocations,
    settings,
    saveCostAllocation,
    deleteCostAllocation,
  } = useApp();
  const toast = useToast();

  const activeProducts = useMemo(() => products.filter((p) => !p.archived), [products]);
  const profRows = useMemo(
    () => calculateProductProfitabilityList(activeProducts, sales, salesReturns, settings),
    [activeProducts, sales, salesReturns, settings]
  );
  const profById = useMemo(() => new Map(profRows.map((r) => [r.product.id, r])), [profRows]);

  // Indirect operating expenses available for allocation (prevent double-allocating same expense ID!)
  const alreadyAllocatedExpenseIds = useMemo(() => {
    const s = new Set<string>();
    for (const a of costAllocations) {
      for (const id of a.expenseIds) s.add(id);
    }
    return s;
  }, [costAllocations]);

  const allocatableExpenses = useMemo(
    () => expenses.filter((e) => !e.includedInInventoryCost).slice(0, 15),
    [expenses]
  );

  const [sourceMode, setSourceMode] = useState<'custom_pool' | 'stored_expenses'>('custom_pool');
  const [selectedExpenseIds, setSelectedExpenseIds] = useState<string[]>([]);
  const [poolRent, setPoolRent] = useState(20000);
  const [poolElectricity, setPoolElectricity] = useState(3000);
  const [poolInternet, setPoolInternet] = useState(1500);
  const [poolOther, setPoolOther] = useState(0);

  const [batchName, setBatchName] = useState('Monthly Overhead Allocation');
  const [method, setMethod] = useState<AllocationMethod>('revenue_contribution');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>(
    activeProducts.slice(0, 8).map((p) => p.id)
  );
  const [expectedUnitsMap, setExpectedUnitsMap] = useState<Record<string, number>>({});
  const [customValMap, setCustomValMap] = useState<Record<string, number>>({});
  const [applyToCatalog, setApplyToCatalog] = useState(true);

  const totalExpensePool = useMemo(() => {
    if (sourceMode === 'custom_pool') {
      return roundCurrency(decAdd(poolRent, poolElectricity, poolInternet, poolOther));
    }
    return roundCurrency(
      allocatableExpenses
        .filter((e) => selectedExpenseIds.includes(e.id))
        .reduce((acc, e) => decAdd(acc, e.amount), 0)
    );
  }, [sourceMode, poolRent, poolElectricity, poolInternet, poolOther, allocatableExpenses, selectedExpenseIds]);

  const targetProducts = useMemo(() => {
    if (method === 'category' && selectedCategoryId !== 'all') {
      return activeProducts.filter((p) => p.categoryId === selectedCategoryId);
    }
    return activeProducts.filter((p) => selectedProductIds.includes(p.id));
  }, [activeProducts, selectedProductIds, method, selectedCategoryId]);

  const allocationPreview = useMemo(() => {
    const candidates = targetProducts.map((p) => {
      const pr = profById.get(p.id);
      const actualUnits = pr?.unitsSold ?? 0;
      const expectedUnits = expectedUnitsMap[p.id] ?? Math.max(20, actualUnits || p.currentStock || 30);
      return {
        productId: p.id,
        productName: p.name,
        categoryId: p.categoryId,
        expectedUnits,
        actualUnits: Math.max(1, actualUnits),
        purchaseValue: roundCurrency(p.averageCost * expectedUnits),
        revenueContribution: pr?.revenue && pr.revenue > 0 ? pr.revenue : roundCurrency(p.sellingPrice * expectedUnits),
        customPercentage: customValMap[p.id] ?? 0,
        customAmount: customValMap[p.id] ?? 0,
      };
    });
    return calculateCostAllocation(totalExpensePool, candidates, method);
  }, [targetProducts, profById, expectedUnitsMap, customValMap, totalExpensePool, method]);

  const toggleExpense = (id: string) => {
    if (alreadyAllocatedExpenseIds.has(id)) {
      toast.warning('Already allocated', 'This expense is already included in a saved allocation batch.');
      return;
    }
    setSelectedExpenseIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleProduct = (id: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleConfirmAllocation = () => {
    if (totalExpensePool <= 0) {
      toast.error('Enter or select an overhead expense amount first');
      return;
    }
    if (allocationPreview.items.length === 0) {
      toast.error('Select at least one product to allocate overhead to');
      return;
    }
    saveCostAllocation(
      {
        name: batchName.trim() || 'Overhead Allocation',
        periodLabel: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        expenseIds: sourceMode === 'stored_expenses' ? selectedExpenseIds : [],
        totalExpense: totalExpensePool,
        method,
        items: allocationPreview.items,
        allocatedTotal: allocationPreview.allocatedTotal,
        unallocatedRemaining: allocationPreview.unallocatedRemaining,
        appliedToProducts: applyToCatalog,
        notes: 'Estimated managerial cost allocation — never double-counted in P&L.',
      },
      applyToCatalog
    );
    setSelectedExpenseIds([]);
    toast.success(
      'Cost allocation saved',
      applyToCatalog
        ? `Updated allocated overhead per unit on ${allocationPreview.items.length} products.`
        : 'Saved allocation preview without changing product estimates.'
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cost Allocation"
        subtitle="Distribute shared shop overheads (rent, electricity, internet, staff) fairly across your products"
        badge={<Badge variant="primary">No P&amp;L Double-Counting</Badge>}
      />

      <div className="flex items-start gap-3 rounded-2xl border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-3 text-xs text-blue-900 dark:text-blue-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
        <p>
          <strong>Safe Managerial Accounting:</strong> Cost allocations update your per-product
          overhead estimates so you know what selling price to charge. These estimates are kept
          strictly separate from accounting expense transactions and are <strong>never deducted twice</strong> in your Profit &amp; Loss report.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Step 1 & 2: Expense Pool + Product Selection */}
        <div className="space-y-5 xl:col-span-5">
          <Card>
            <CardHeader
              title="1. Define Shared Overhead Pool"
              subtitle={`Total to allocate: ${formatNPR(totalExpensePool)}`}
            />
            <div className="mt-3 flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setSourceMode('custom_pool')}
                className={`flex-1 rounded-lg py-2 font-medium ${
                  sourceMode === 'custom_pool'
                    ? 'bg-[#087F5B] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-[#667085]'
                }`}
              >
                Monthly Overhead Pool
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('stored_expenses')}
                className={`flex-1 rounded-lg py-2 font-medium ${
                  sourceMode === 'stored_expenses'
                    ? 'bg-[#087F5B] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-[#667085]'
                }`}
              >
                Pick Recorded Expenses
              </button>
            </div>

            {sourceMode === 'custom_pool' ? (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Monthly Rent" type="number" min="0" prefixText="Rs." value={poolRent} onChange={(e) => setPoolRent(Math.max(0, safeNum(e.target.value, 0)))} />
                <Input label="Electricity" type="number" min="0" prefixText="Rs." value={poolElectricity} onChange={(e) => setPoolElectricity(Math.max(0, safeNum(e.target.value, 0)))} />
                <Input label="Internet" type="number" min="0" prefixText="Rs." value={poolInternet} onChange={(e) => setPoolInternet(Math.max(0, safeNum(e.target.value, 0)))} />
                <Input label="Other Overheads" type="number" min="0" prefixText="Rs." value={poolOther} onChange={(e) => setPoolOther(Math.max(0, safeNum(e.target.value, 0)))} />
              </div>
            ) : (
              <div className="mt-4 max-h-56 space-y-1.5 overflow-y-auto text-xs">
                {allocatableExpenses.map((e) => {
                  const locked = alreadyAllocatedExpenseIds.has(e.id);
                  const checked = selectedExpenseIds.includes(e.id);
                  return (
                    <label
                      key={e.id}
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                        locked
                          ? 'opacity-50 cursor-not-allowed border-slate-200 dark:border-slate-800'
                          : checked
                            ? 'border-[#087F5B] bg-[#E7F5EF]/40 cursor-pointer'
                            : 'border-[#E4E7EC] dark:border-slate-800 cursor-pointer'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          disabled={locked}
                          checked={checked}
                          onChange={() => toggleExpense(e.id)}
                        />
                        <span className="truncate font-medium">
                          {e.name} {locked ? '(Allocated)' : ''}
                        </span>
                      </span>
                      <span className="font-semibold tabular-nums">{formatNPR(e.amount)}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="2. Allocation Method & Products" />
            <div className="mt-4 space-y-3">
              <Input
                label="Allocation Name"
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
              />
              <Select
                label="Allocation Method"
                value={method}
                onChange={(e) => setMethod(e.target.value as AllocationMethod)}
              >
                <option value="revenue_contribution">By Revenue Contribution</option>
                <option value="expected_units">By Expected Units Sold</option>
                <option value="actual_units">By Actual Units Sold</option>
                <option value="purchase_value">By Purchase Value</option>
                <option value="category">By Product Category</option>
                <option value="custom_percentage">Custom Percentage (%)</option>
                <option value="custom_amount">Custom Amount (Rs.)</option>
              </Select>

              {method === 'category' ? (
                <Select
                  label="Select Category"
                  value={selectedCategoryId}
                  onChange={(e) => setSelectedCategoryId(e.target.value)}
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
              ) : (
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium">Selected Products ({selectedProductIds.length})</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedProductIds(activeProducts.map((p) => p.id))}
                        className="text-[#087F5B] hover:underline"
                      >
                        Select all
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedProductIds([])}
                        className="text-[#667085] hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-[#E4E7EC] dark:border-slate-800 p-2 text-xs">
                    {activeProducts.map((p) => (
                      <label
                        key={p.id}
                        className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedProductIds.includes(p.id)}
                          onChange={() => toggleProduct(p.id)}
                        />
                        <span className="truncate">{p.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Step 3: Live Allocation Preview & Confirmation */}
        <div className="space-y-5 xl:col-span-7">
          <Card>
            <CardHeader
              title="3. Allocation Preview (Before Confirming)"
              subtitle="Review per-product overhead share and per-unit cost impact"
              action={<Badge variant="info">{allocationPreview.items.length} products</Badge>}
            />

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#F6F8FA] dark:bg-slate-900/60 p-3">
                <p className="text-[#667085]">Total Pool</p>
                <p className="mt-1 text-base font-bold tabular-nums">{formatNPR(totalExpensePool)}</p>
              </div>
              <div className="rounded-xl bg-[#E7F5EF]/60 dark:bg-emerald-950/30 p-3">
                <p className="text-[#065F46] dark:text-emerald-300">Allocated Total</p>
                <p className="mt-1 text-base font-bold tabular-nums text-[#087F5B]">
                  {formatNPR(allocationPreview.allocatedTotal)}
                </p>
              </div>
              <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 p-3">
                <p className="text-amber-800 dark:text-amber-300">Unallocated Remainder</p>
                <p className="mt-1 text-base font-bold tabular-nums text-amber-700 dark:text-amber-300">
                  {formatNPR(allocationPreview.unallocatedRemaining)}
                </p>
              </div>
            </div>

            {allocationPreview.warning ? (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B]" />
                {allocationPreview.warning}
              </div>
            ) : null}

            <div className="mt-4 overflow-x-auto rounded-xl border border-[#E4E7EC] dark:border-slate-800">
              <table className="w-full min-w-[540px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[#667085]">
                    <th className="px-3 py-2.5">Product</th>
                    <th className="px-2 py-2.5 text-right">Exp. Units</th>
                    {method === 'custom_percentage' || method === 'custom_amount' ? (
                      <th className="px-2 py-2.5 text-right">
                        {method === 'custom_percentage' ? 'Custom %' : 'Custom Rs.'}
                      </th>
                    ) : null}
                    <th className="px-2 py-2.5 text-right">Share</th>
                    <th className="px-2 py-2.5 text-right">Allocated Total</th>
                    <th className="px-3 py-2.5 text-right">Cost / Unit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
                  {allocationPreview.items.map((item) => (
                    <tr key={item.productId}>
                      <td className="px-3 py-2 font-medium max-w-[180px] truncate">{item.productName}</td>
                      <td className="px-2 py-2 text-right">
                        <input
                          type="number"
                          min="1"
                          value={expectedUnitsMap[item.productId] ?? item.expectedUnits}
                          onChange={(e) =>
                            setExpectedUnitsMap((prev) => ({
                              ...prev,
                              [item.productId]: Math.max(1, safeNum(e.target.value, 1)),
                            }))
                          }
                          className="w-16 rounded border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-1.5 py-0.5 text-right tabular-nums"
                        />
                      </td>
                      {method === 'custom_percentage' || method === 'custom_amount' ? (
                        <td className="px-2 py-2 text-right">
                          <input
                            type="number"
                            min="0"
                            value={customValMap[item.productId] ?? 0}
                            onChange={(e) =>
                              setCustomValMap((prev) => ({
                                ...prev,
                                [item.productId]: Math.max(0, safeNum(e.target.value, 0)),
                              }))
                            }
                            className="w-20 rounded border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-1.5 py-0.5 text-right tabular-nums"
                          />
                        </td>
                      ) : null}
                      <td className="px-2 py-2 text-right tabular-nums">{formatPercent(item.sharePercent)}</td>
                      <td className="px-2 py-2 text-right font-semibold tabular-nums">
                        {formatNPR(item.allocatedAmount)}
                      </td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums text-[#087F5B]">
                        {formatNPR(item.allocatedPerUnit, { showDecimals: true })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyToCatalog}
                  onChange={(e) => setApplyToCatalog(e.target.checked)}
                />
                Apply calculated overhead/unit to selected products&apos; profitability estimates
              </label>
              <Button leftIcon={<CheckCircle2 className="h-4 w-4" />} onClick={handleConfirmAllocation}>
                Confirm &amp; Save Allocation
              </Button>
            </div>
          </Card>

          {/* Saved Allocations History */}
          <Card>
            <CardHeader title="Saved Cost Allocations" subtitle="Previous managerial overhead distribution batches" />
            <div className="mt-3 divide-y divide-[#E4E7EC] dark:divide-slate-800 text-xs">
              {costAllocations.length === 0 ? (
                <p className="py-6 text-center text-[#667085]">No saved cost allocation batches yet.</p>
              ) : (
                costAllocations.map((ca) => (
                  <div key={ca.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex items-start gap-2.5">
                      <PieChart className="mt-0.5 h-4 w-4 text-[#087F5B]" />
                      <div>
                        <p className="font-semibold">{ca.name}</p>
                        <p className="text-[11px] text-[#667085]">
                          {ca.periodLabel} • {formatNPR(ca.allocatedTotal)} across {ca.items.length} products ({ca.method.replace('_', ' ')})
                          {ca.unallocatedRemaining > 0 ? ` • ${formatNPR(ca.unallocatedRemaining)} unallocated` : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        deleteCostAllocation(ca.id);
                        toast.info('Allocation removed');
                      }}
                      className="rounded-lg p-1.5 text-[#667085] hover:bg-red-50 hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
