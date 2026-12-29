import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  Cell,
  CartesianGrid,
} from 'recharts';
import {
  Calculator,
  Save,
  PackagePlus,
  RotateCcw,
  Tag,
  Download,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { calculateProfitCalculator, roundCurrency } from '../../lib/calculations/engine';
import { formatNPR, formatPercent, safeNum } from '../../lib/format';
import { exportTableToPDF } from '../../lib/export';
import type { ProfitCalculatorInput } from '../../types';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  HelpTooltip,
  Input,
  PageHeader,
  ProfitabilityBadge,
} from '../../components/ui/Primitives';

const SHAMPOO_EXAMPLE: ProfitCalculatorInput = {
  productName: 'Shampoo (340ml Example)',
  quantityPurchased: 100,
  expectedUnitsSold: 100,
  purchasePricePerUnit: 500,
  sellingPricePerUnit: 650,
  transportation: 3000,
  packaging: 1500,
  loadingUnloading: 0,
  supplierCharges: 0,
  nonRecoverableTaxes: 0,
  otherDirectCosts: 0,
  shopRent: 4000,
  electricity: 0,
  internet: 0,
  employeeSalary: 0,
  marketing: 0,
  delivery: 0,
  otherOverhead: 0,
  supplierDiscount: 0,
  customerDiscountPerUnit: 0,
  targetMarginPercent: 20,
  targetMarkupPercent: 25,
};

const BLANK_INPUT: ProfitCalculatorInput = {
  productName: '',
  quantityPurchased: 50,
  expectedUnitsSold: 50,
  purchasePricePerUnit: 0,
  sellingPricePerUnit: 0,
  transportation: 0,
  packaging: 0,
  loadingUnloading: 0,
  supplierCharges: 0,
  nonRecoverableTaxes: 0,
  otherDirectCosts: 0,
  shopRent: 0,
  electricity: 0,
  internet: 0,
  employeeSalary: 0,
  marketing: 0,
  delivery: 0,
  otherOverhead: 0,
  supplierDiscount: 0,
  customerDiscountPerUnit: 0,
  targetMarginPercent: 20,
  targetMarkupPercent: 25,
};

export function ProfitCalculatorPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const {
    activeBusiness,
    products,
    categories,
    settings,
    savedCalculations,
    saveProfitCalculation,
    deleteProfitCalculation,
    addProduct,
    tr,
  } = useApp();

  const [input, setInput] = useState<ProfitCalculatorInput>(SHAMPOO_EXAMPLE);
  const [showIndirect, setShowIndirect] = useState(true);
  const [showDiscounts, setShowDiscounts] = useState(false);

  // If ?productId= is passed, preload that product's cost structure
  useEffect(() => {
    const pid = searchParams.get('productId');
    if (!pid) return;
    const p = products.find((item) => item.id === pid);
    if (!p) return;
    const qty = Math.max(10, p.currentStock || 50);
    setInput({
      productName: p.name,
      quantityPurchased: qty,
      expectedUnitsSold: qty,
      purchasePricePerUnit: p.purchasePrice,
      sellingPricePerUnit: p.sellingPrice,
      transportation: roundCurrency(p.transportCostPerUnit * qty),
      packaging: roundCurrency(p.packagingCostPerUnit * qty),
      loadingUnloading: roundCurrency(p.loadingCostPerUnit * qty),
      supplierCharges: 0,
      nonRecoverableTaxes: roundCurrency(p.nonRecoverableTaxPerUnit * qty),
      otherDirectCosts: roundCurrency(p.otherDirectCostPerUnit * qty),
      shopRent: roundCurrency(p.allocatedOverheadPerUnit * qty),
      electricity: 0,
      internet: 0,
      employeeSalary: 0,
      marketing: 0,
      delivery: 0,
      otherOverhead: 0,
      supplierDiscount: roundCurrency(p.lastSupplierDiscountPerUnit * qty),
      customerDiscountPerUnit: p.defaultDiscount,
      targetMarginPercent: p.targetMargin || settings.defaultProfitMargin,
      targetMarkupPercent: 25,
    });
  }, [searchParams, products, settings.defaultProfitMargin]);

  const result = useMemo(
    () => calculateProfitCalculator(input, settings.lowMarginThreshold),
    [input, settings.lowMarginThreshold]
  );

  const updateField = (field: keyof ProfitCalculatorInput, raw: string) => {
    if (field === 'productName') {
      setInput((prev) => ({ ...prev, productName: raw }));
      return;
    }
    const num = Math.max(0, safeNum(raw, 0));
    setInput((prev) => ({
      ...prev,
      [field]: num,
      ...(field === 'quantityPurchased' ? { expectedUnitsSold: num } : {}),
    }));
  };

  const loadExistingProduct = (productId: string) => {
    if (!productId) return;
    const p = products.find((item) => item.id === productId);
    if (!p) return;
    const qty = 100;
    setInput({
      productName: p.name,
      quantityPurchased: qty,
      expectedUnitsSold: qty,
      purchasePricePerUnit: p.purchasePrice,
      sellingPricePerUnit: p.sellingPrice,
      transportation: roundCurrency(p.transportCostPerUnit * qty),
      packaging: roundCurrency(p.packagingCostPerUnit * qty),
      loadingUnloading: roundCurrency(p.loadingCostPerUnit * qty),
      supplierCharges: 0,
      nonRecoverableTaxes: roundCurrency(p.nonRecoverableTaxPerUnit * qty),
      otherDirectCosts: roundCurrency(p.otherDirectCostPerUnit * qty),
      shopRent: roundCurrency(p.allocatedOverheadPerUnit * qty),
      electricity: 0,
      internet: 0,
      employeeSalary: 0,
      marketing: 0,
      delivery: 0,
      otherOverhead: 0,
      supplierDiscount: roundCurrency(p.lastSupplierDiscountPerUnit * qty),
      customerDiscountPerUnit: p.defaultDiscount,
      targetMarginPercent: p.targetMargin || settings.defaultProfitMargin,
      targetMarkupPercent: 25,
    });
    toast.info('Product loaded', `Loaded 100-unit cost model for ${p.name}`);
  };

  const breakdownChartData = useMemo(() => {
    const b = result.perUnitBreakdown;
    const items = [
      { name: 'Purchase', amount: b.purchaseCost, color: '#2563EB' },
      { name: 'Transport', amount: b.transportation, color: '#0284C7' },
      { name: 'Packaging', amount: b.packaging, color: '#7C3AED' },
      {
        name: 'Other Direct',
        amount: roundCurrency(
          b.loadingUnloading + b.supplierCharges + b.nonRecoverableTaxes + b.otherDirectCosts
        ),
        color: '#64748B',
      },
      { name: 'Overhead', amount: b.allocatedOverhead, color: '#F59E0B' },
      {
        name: result.actualProfitPerUnit >= 0 ? 'Actual Profit' : 'Loss',
        amount: result.actualProfitPerUnit,
        color: result.actualProfitPerUnit >= 0 ? '#16A34A' : '#DC2626',
      },
    ].filter((x) => x.amount !== 0);
    return items;
  }, [result]);

  const handleSaveCalculation = () => {
    const label = input.productName.trim() || `Calculation (${formatNPR(result.actualProfitPerUnit)}/u)`;
    saveProfitCalculation({
      name: label,
      input,
      summary: {
        landedCostPerUnit: result.landedCostPerUnit,
        actualCostPerUnit: result.actualCostPerUnit,
        netSellingPrice: result.netSellingPrice,
        actualProfitPerUnit: result.actualProfitPerUnit,
        totalExpectedProfit: result.totalExpectedProfit,
        profitMargin: result.profitMarginPercent,
        breakEvenPrice: result.breakEvenSellingPrice,
      },
    });
    toast.success('Calculation saved', `"${label}" added to your saved calculations.`);
  };

  const handleSaveAsProduct = () => {
    if (!result.isValid) {
      toast.error('Please fix validation errors first', result.validationErrors[0]);
      return;
    }
    const name = input.productName.trim() || 'Calculated Product';
    const created = addProduct({
      name,
      sku: `CALC-${Date.now().toString().slice(-5)}`,
      categoryId: categories[0]?.id ?? 'cat-personal',
      unit: settings.defaultUnit,
      purchasePrice: input.purchasePricePerUnit,
      averageCost: result.landedCostPerUnit,
      lastSupplierDiscountPerUnit:
        input.quantityPurchased > 0 ? roundCurrency(input.supplierDiscount / input.quantityPurchased) : 0,
      nonRecoverableTaxPerUnit: result.perUnitBreakdown.nonRecoverableTaxes,
      transportCostPerUnit: result.perUnitBreakdown.transportation,
      packagingCostPerUnit: result.perUnitBreakdown.packaging,
      loadingCostPerUnit: result.perUnitBreakdown.loadingUnloading,
      otherDirectCostPerUnit: roundCurrency(
        result.perUnitBreakdown.supplierCharges + result.perUnitBreakdown.otherDirectCosts
      ),
      sellingPrice: input.sellingPricePerUnit,
      defaultDiscount: input.customerDiscountPerUnit,
      targetMargin: input.targetMarginPercent,
      openingStock: input.quantityPurchased,
      currentStock: input.quantityPurchased,
      lowStockThreshold: Math.max(5, Math.round(input.quantityPurchased * 0.2)),
      allocatedOverheadPerUnit: result.allocatedOverheadPerUnit,
    });
    toast.success('Saved to Product Catalog', `${created.name} created with actual cost ${formatNPR(result.actualCostPerUnit)}/unit.`);
    navigate(`/products/${created.id}`);
  };

  const handleExportPDF = () => {
    exportTableToPDF({
      title: `Profit Calculation — ${input.productName || 'Product Analysis'}`,
      subtitle: `Batch size: ${input.quantityPurchased} units | Generated by ProfitSathi`,
      businessName: activeBusiness.name,
      headers: ['Cost / Revenue Component', 'Per Unit (NPR)', `Total (${input.quantityPurchased} units)`],
      rows: [
        ['Purchase Cost (Net)', formatNPR(result.perUnitBreakdown.purchaseCost, { showDecimals: true }), formatNPR(result.netPurchaseCost)],
        ['Transportation', formatNPR(result.perUnitBreakdown.transportation, { showDecimals: true }), formatNPR(input.transportation)],
        ['Packaging', formatNPR(result.perUnitBreakdown.packaging, { showDecimals: true }), formatNPR(input.packaging)],
        ['Other Direct Costs', formatNPR(result.landedCostPerUnit - result.perUnitBreakdown.purchaseCost - result.perUnitBreakdown.transportation - result.perUnitBreakdown.packaging, { showDecimals: true }), formatNPR(result.totalDirectCosts - input.transportation - input.packaging)],
        ['Landed Cost', formatNPR(result.landedCostPerUnit, { showDecimals: true }), formatNPR(result.totalLandedCost)],
        ['Allocated Overhead', formatNPR(result.allocatedOverheadPerUnit, { showDecimals: true }), formatNPR(result.totalIndirectOverhead)],
        ['Actual Total Cost', formatNPR(result.actualCostPerUnit, { showDecimals: true }), formatNPR(result.totalExpectedCost)],
        ['Net Selling Price', formatNPR(result.netSellingPrice, { showDecimals: true }), formatNPR(result.totalExpectedRevenue)],
        ['Actual Profit', formatNPR(result.actualProfitPerUnit, { showDecimals: true, showSign: true }), formatNPR(result.totalExpectedProfit, { showSign: true })],
      ],
      summaryPairs: [
        { label: 'Actual Cost / Unit', value: formatNPR(result.actualCostPerUnit, { showDecimals: true }) },
        { label: 'Actual Profit / Unit', value: formatNPR(result.actualProfitPerUnit, { showDecimals: true }) },
        { label: 'Profit Margin', value: formatPercent(result.profitMarginPercent) },
        { label: 'Break-even Price', value: formatNPR(result.breakEvenSellingPrice, { showDecimals: true }) },
      ],
      filename: `ProfitSathi-Calc-${(input.productName || 'Product').replace(/\s+/g, '-')}.pdf`,
    });
    toast.success('PDF downloaded');
  };

  const profitDrop = roundCurrency(result.basicProfitPerUnit - result.actualProfitPerUnit);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Smart Profit Calculator"
        subtitle="Discover what you actually earn per unit after transport, packaging, discounts, and shop overheads"
        badge={<Badge variant="primary">Real-time Engine</Badge>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              defaultValue=""
              onChange={(e) => loadExistingProduct(e.target.value)}
              className="w-full sm:w-auto max-w-full rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] px-3 py-1.5 text-xs font-medium"
            >
              <option value="">Load existing product...</option>
              {products
                .filter((p) => !p.archived)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
              onClick={() => {
                setInput(SHAMPOO_EXAMPLE);
                toast.info('Loaded Shampoo Example', '100 units @ Rs. 500 purchase, Rs. 650 selling');
              }}
            >
              Shampoo Example
            </Button>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => setInput(BLANK_INPUT)}
            >
              Reset
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT COLUMN: Structured Progressive Inputs */}
        <div className="space-y-5 xl:col-span-7">
          {/* A. Product Information */}
          <Card>
            <CardHeader
              title="A. Product Information"
              subtitle="Enter basic purchase batch size and pricing"
            />
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Input
                  label="Product Name"
                  value={input.productName}
                  onChange={(e) => updateField('productName', e.target.value)}
                  placeholder="e.g., Shampoo 340ml"
                />
              </div>
              <Input
                label="Quantity Purchased"
                type="number"
                min="1"
                value={input.quantityPurchased}
                onChange={(e) => updateField('quantityPurchased', e.target.value)}
              />
              <Input
                label="Purchase Price per Unit"
                type="number"
                min="0"
                step="0.01"
                prefixText="Rs."
                value={input.purchasePricePerUnit}
                onChange={(e) => updateField('purchasePricePerUnit', e.target.value)}
              />
              <Input
                label="Selling Price per Unit"
                type="number"
                min="0"
                step="0.01"
                prefixText="Rs."
                value={input.sellingPricePerUnit}
                onChange={(e) => updateField('sellingPricePerUnit', e.target.value)}
              />
              <div className="flex items-end">
                <div className="w-full rounded-lg border border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 px-3 py-2">
                  <p className="text-[11px] text-[#667085]">Gross Purchase Batch Cost</p>
                  <p className="text-sm font-bold tabular-nums">{formatNPR(result.grossPurchaseCost)}</p>
                </div>
              </div>
            </div>
          </Card>

          {/* B. Direct Costs */}
          <Card>
            <CardHeader
              title="B. Direct Costs (Total for Batch)"
              subtitle="Costs required to bring this batch into your shop — automatically divided across units"
              helpText={tr('help.landedCost')}
            />
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="Transportation"
                type="number"
                min="0"
                prefixText="Rs."
                hint={input.quantityPurchased > 0 ? `${formatNPR(result.perUnitBreakdown.transportation, { showDecimals: true })}/unit` : undefined}
                value={input.transportation}
                onChange={(e) => updateField('transportation', e.target.value)}
              />
              <Input
                label="Packaging"
                type="number"
                min="0"
                prefixText="Rs."
                hint={input.quantityPurchased > 0 ? `${formatNPR(result.perUnitBreakdown.packaging, { showDecimals: true })}/unit` : undefined}
                value={input.packaging}
                onChange={(e) => updateField('packaging', e.target.value)}
              />
              <Input
                label="Loading & Unloading"
                type="number"
                min="0"
                prefixText="Rs."
                value={input.loadingUnloading}
                onChange={(e) => updateField('loadingUnloading', e.target.value)}
              />
              <Input
                label="Supplier Charges"
                type="number"
                min="0"
                prefixText="Rs."
                value={input.supplierCharges}
                onChange={(e) => updateField('supplierCharges', e.target.value)}
              />
              <Input
                label="Non-Recoverable Tax"
                type="number"
                min="0"
                prefixText="Rs."
                helpText="Do NOT include recoverable VAT credit here."
                value={input.nonRecoverableTaxes}
                onChange={(e) => updateField('nonRecoverableTaxes', e.target.value)}
              />
              <Input
                label="Other Direct Costs"
                type="number"
                min="0"
                prefixText="Rs."
                value={input.otherDirectCosts}
                onChange={(e) => updateField('otherDirectCosts', e.target.value)}
              />
            </div>
          </Card>

          {/* C. Indirect Overhead Expenses */}
          <Card>
            <div className="flex items-center justify-between">
              <CardHeader
                title="C. Indirect Expenses (Allocated Share for Batch)"
                subtitle={`Total allocated overhead: ${formatNPR(result.totalIndirectOverhead)} (${formatNPR(result.allocatedOverheadPerUnit, { showDecimals: true })}/unit)`}
              />
              <button
                type="button"
                onClick={() => setShowIndirect((v) => !v)}
                className="rounded-lg p-1.5 text-[#667085] hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {showIndirect ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
            </div>
            {showIndirect ? (
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="Shop Rent Share"
                  type="number"
                  min="0"
                  prefixText="Rs."
                  value={input.shopRent}
                  onChange={(e) => updateField('shopRent', e.target.value)}
                />
                <Input
                  label="Electricity"
                  type="number"
                  min="0"
                  prefixText="Rs."
                  value={input.electricity}
                  onChange={(e) => updateField('electricity', e.target.value)}
                />
                <Input
                  label="Internet"
                  type="number"
                  min="0"
                  prefixText="Rs."
                  value={input.internet}
                  onChange={(e) => updateField('internet', e.target.value)}
                />
                <Input
                  label="Employee Salary Share"
                  type="number"
                  min="0"
                  prefixText="Rs."
                  value={input.employeeSalary}
                  onChange={(e) => updateField('employeeSalary', e.target.value)}
                />
                <Input
                  label="Marketing"
                  type="number"
                  min="0"
                  prefixText="Rs."
                  value={input.marketing}
                  onChange={(e) => updateField('marketing', e.target.value)}
                />
                <Input
                  label="Delivery"
                  type="number"
                  min="0"
                  prefixText="Rs."
                  value={input.delivery}
                  onChange={(e) => updateField('delivery', e.target.value)}
                />
                <Input
                  label="Other Overhead"
                  type="number"
                  min="0"
                  prefixText="Rs."
                  value={input.otherOverhead}
                  onChange={(e) => updateField('otherOverhead', e.target.value)}
                />
              </div>
            ) : null}
          </Card>

          {/* D & E: Discounts & Profit Targets */}
          <Card>
            <div className="flex items-center justify-between">
              <CardHeader
                title="D & E. Discounts & Target Profit Goals"
                subtitle="Compare Margin vs Markup and factor in supplier/customer discounts"
              />
              <button
                type="button"
                onClick={() => setShowDiscounts((v) => !v)}
                className="text-xs font-medium text-[#087F5B] hover:underline"
              >
                {showDiscounts ? 'Hide discounts' : 'Edit discounts'}
              </button>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Target Profit Margin (%)"
                type="number"
                min="0"
                max="99"
                suffixText="%"
                helpText={tr('help.profitMargin')}
                value={input.targetMarginPercent}
                onChange={(e) => updateField('targetMarginPercent', e.target.value)}
                error={
                  input.targetMarginPercent >= 100
                    ? 'Target margin must be strictly below 100%'
                    : undefined
                }
              />
              <Input
                label="Target Markup (%)"
                type="number"
                min="0"
                max="500"
                suffixText="%"
                helpText={tr('help.markup')}
                value={input.targetMarkupPercent}
                onChange={(e) => updateField('targetMarkupPercent', e.target.value)}
              />
              {showDiscounts ? (
                <>
                  <Input
                    label="Supplier Discount (Total Batch)"
                    type="number"
                    min="0"
                    prefixText="Rs."
                    value={input.supplierDiscount}
                    onChange={(e) => updateField('supplierDiscount', e.target.value)}
                  />
                  <Input
                    label="Customer Discount (Per Unit)"
                    type="number"
                    min="0"
                    prefixText="Rs."
                    value={input.customerDiscountPerUnit}
                    onChange={(e) => updateField('customerDiscountPerUnit', e.target.value)}
                  />
                </>
              ) : null}
            </div>
          </Card>

          {/* Saved Calculations History */}
          {savedCalculations.length > 0 ? (
            <Card>
              <CardHeader
                title="Saved Calculations"
                subtitle="Reload any previous product cost check in one click"
              />
              <div className="mt-3 divide-y divide-[#E4E7EC] dark:divide-slate-800">
                {savedCalculations.map((sc) => (
                  <div key={sc.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setInput(sc.input);
                        toast.info('Loaded saved calculation', sc.name);
                      }}
                      className="text-left hover:text-[#087F5B]"
                    >
                      <p className="font-semibold">{sc.name}</p>
                      <p className="text-[11px] text-[#667085]">
                        Actual Cost {formatNPR(sc.summary.actualCostPerUnit)} • Profit{' '}
                        {formatNPR(sc.summary.actualProfitPerUnit)}/u ({formatPercent(sc.summary.profitMargin)})
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteProfitCalculation(sc.id)}
                      className="rounded-lg p-1.5 text-[#667085] hover:bg-red-50 hover:text-[#DC2626]"
                      title="Remove saved calculation"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>

        {/* RIGHT COLUMN: Live Real-Time Profitability Summary */}
        <div className="xl:col-span-5">
          <div className="xl:sticky xl:top-20 space-y-4">
            <Card>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calculator className="h-4 w-4 text-[#087F5B]" />
                  <h2 className="text-base font-bold">Live Profitability Summary</h2>
                </div>
                <ProfitabilityBadge status={result.status} />
              </div>

              {!result.isValid ? (
                <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-[#DC2626]">
                  {result.validationErrors.map((err) => (
                    <p key={err}>• {err}</p>
                  ))}
                </div>
              ) : null}

              {/* Hero Actual Profit Banner */}
              <div
                className={`mt-4 rounded-2xl border p-4 ${
                  result.actualProfitPerUnit > 0
                    ? 'border-emerald-200 bg-[#E7F5EF]/60 dark:border-emerald-900 dark:bg-emerald-950/30'
                    : result.actualProfitPerUnit < 0
                      ? 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30'
                      : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div className="flex flex-col min-[400px]:flex-row min-[400px]:items-baseline justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1">
                      <span className="text-xs font-medium text-[#475467] dark:text-slate-300">
                        Actual Profit per Unit
                      </span>
                      <HelpTooltip text={tr('help.actualProfit')} />
                    </div>
                    <p
                      className={`mt-1 text-2xl sm:text-3xl font-bold tracking-tight tabular-nums ${
                        result.actualProfitPerUnit > 0
                          ? 'text-[#16A34A]'
                          : result.actualProfitPerUnit < 0
                            ? 'text-[#DC2626]'
                            : 'text-[#182230] dark:text-white'
                      }`}
                    >
                      {formatNPR(result.actualProfitPerUnit, { showDecimals: true, showSign: true })}
                    </p>
                  </div>
                  <div className="min-[400px]:text-right">
                    <span className="text-xs text-[#667085]">Total Expected Profit</span>
                    <p
                      className={`mt-1 text-lg font-bold tabular-nums ${
                        result.totalExpectedProfit >= 0 ? 'text-[#065F46] dark:text-emerald-300' : 'text-[#DC2626]'
                      }`}
                    >
                      {formatNPR(result.totalExpectedProfit, { showSign: true })}
                    </p>
                  </div>
                </div>
              </div>

              {/* Basic vs Actual Profit Reality Check (Exact Spec Callout!) */}
              <div className="mt-4 rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#667085]">Basic profit calculation (Sell - Purchase):</span>
                  <span className="font-bold tabular-nums">
                    {formatNPR(result.basicProfitPerUnit, { showDecimals: true })}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs">
                  <span className="text-[#667085]">Actual profit calculation (After all costs):</span>
                  <span
                    className={`font-bold tabular-nums ${
                      result.actualProfitPerUnit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                    }`}
                  >
                    {formatNPR(result.actualProfitPerUnit, { showDecimals: true })}
                  </span>
                </div>
                {profitDrop > 0.01 ? (
                  <p className="mt-2 flex items-start gap-1.5 border-t border-amber-200/80 dark:border-amber-900/50 pt-2 text-xs font-medium text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                    <span>
                      Your actual profit is{' '}
                      <strong>{formatNPR(profitDrop, { showDecimals: true })}</strong> lower per unit
                      after including additional business costs.
                    </span>
                  </p>
                ) : (
                  <p className="mt-2 flex items-center gap-1.5 border-t border-amber-200/80 pt-2 text-xs text-[#065F46]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    No extra hidden costs reducing unit profit yet.
                  </p>
                )}
              </div>

              {/* 10 Summary Metrics Grid */}
              <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                {[
                  ['Total Purchase Cost', formatNPR(result.netPurchaseCost)],
                  ['Landed Cost / Unit', formatNPR(result.landedCostPerUnit, { showDecimals: true })],
                  ['Allocated Overhead / u', formatNPR(result.allocatedOverheadPerUnit, { showDecimals: true })],
                  ['Actual Total Cost / u', formatNPR(result.actualCostPerUnit, { showDecimals: true })],
                  ['Net Selling Price', formatNPR(result.netSellingPrice, { showDecimals: true })],
                  ['Break-even Price', formatNPR(result.breakEvenSellingPrice, { showDecimals: true })],
                  ['Profit Margin', formatPercent(result.profitMarginPercent)],
                  ['Markup Percentage', formatPercent(result.markupPercent)],
                ].map(([label, val]) => (
                  <div
                    key={label}
                    className="rounded-xl border border-[#E4E7EC] dark:border-slate-800 px-3 py-2"
                  >
                    <p className="text-[11px] text-[#667085]">{label}</p>
                    <p className="mt-0.5 text-sm font-bold tabular-nums">{val}</p>
                  </div>
                ))}
              </div>

              {/* Target Price Recommendations */}
              <div className="mt-4 rounded-xl bg-[#F6F8FA] dark:bg-slate-900/70 p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[#667085]">
                    Price for {input.targetMarginPercent}% Margin:
                  </span>
                  <span className="font-bold tabular-nums text-[#087F5B]">
                    {result.recommendedPriceForTargetMargin !== null
                      ? formatNPR(result.recommendedPriceForTargetMargin, { showDecimals: true })
                      : 'Invalid (>=100%)'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#667085]">
                    Price for {input.targetMarkupPercent}% Markup:
                  </span>
                  <span className="font-bold tabular-nums text-[#2563EB]">
                    {formatNPR(result.recommendedPriceForTargetMarkup, { showDecimals: true })}
                  </span>
                </div>
              </div>

              {/* Visual Cost Breakdown Chart */}
              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold text-[#182230] dark:text-slate-200">
                  Per-Unit Cost &amp; Profit Breakdown
                </p>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={breakdownChartData} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" opacity={0.5} />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#667085' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#667085' }} />
                      <RechartsTooltip
                        formatter={(v: number) => [formatNPR(v, { showDecimals: true }), 'Per Unit']}
                      />
                      <Bar dataKey="amount" radius={[5, 5, 0, 0]}>
                        {breakdownChartData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Action Buttons (Section 8) */}
              <div className="mt-5 grid grid-cols-1 min-[400px]:grid-cols-2 gap-2">
                <Button size="sm" leftIcon={<Save className="h-3.5 w-3.5" />} onClick={handleSaveCalculation}>
                  Save Calculation
                </Button>
                <Button size="sm" variant="secondary" leftIcon={<PackagePlus className="h-3.5 w-3.5" />} onClick={handleSaveAsProduct}>
                  Save as Product
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={<Tag className="h-3.5 w-3.5" />}
                  onClick={() =>
                    navigate(
                      `/smart-pricing?cost=${result.actualCostPerUnit}&price=${result.netSellingPrice}&qty=${input.quantityPurchased}&name=${encodeURIComponent(input.productName || 'Product')}`
                    )
                  }
                >
                  Compare Pricing
                </Button>
                <Button size="sm" variant="outline" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={handleExportPDF}>
                  Export Result
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
