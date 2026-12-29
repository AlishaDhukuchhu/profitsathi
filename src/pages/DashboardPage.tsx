import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  ReferenceLine,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Percent,
  Boxes,
  DollarSign,
  Plus,
  ArrowRight,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Calculator,
  CalendarClock,
  Tag,
  Package,
  Sparkles,
} from 'lucide-react';
import { format, parseISO, startOfWeek, subMonths, startOfMonth, endOfMonth } from 'date-fns';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import {
  calculateInventoryValuation,
  calculateProductProfitabilityList,
  calculateProfitAndLoss,
  calculateProfitCalculator,
  calculateRecommendedPriceForMargin,
  decAdd,
  decSub,
  roundCurrency,
} from '../lib/calculations/engine';
import { assessBusinessHealth } from '../lib/calculations/insights';
import {
  formatDateStr,
  formatNPR,
  formatPercent,
  getPreviousDateRange,
  isDateInRange,
  safeNum,
} from '../lib/format';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Input,
  ProfitabilityBadge,
  StatCard,
} from '../components/ui/Primitives';

const DONUT_COLORS = ['#087F5B', '#2563EB', '#F59E0B', '#7C3AED', '#0284C7', '#DC2626', '#64748B'];

function pctChange(current: number, previous: number): number | null {
  if (Math.abs(previous) < 0.01) return current === 0 ? 0 : null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function DashboardPage() {
  const {
    activeBusiness,
    settings,
    dateRange,
    setDateRangePreset,
    products,
    categories,
    sales,
    salesReturns,
    expenses,
    otherIncomes,
    addProduct,
    tr,
  } = useApp();
  const toast = useToast();
  const navigate = useNavigate();

  const [trendGranularity, setTrendGranularity] = useState<'daily' | 'weekly' | 'monthly'>('monthly');

  // Quick Profit Check Widget State (Section 30)
  const [quickName, setQuickName] = useState('New Retail Item');
  const [quickPurchase, setQuickPurchase] = useState('500');
  const [quickSelling, setQuickSelling] = useState('650');
  const [quickExtra, setQuickExtra] = useState('85');
  const [quickMarginTarget, setQuickMarginTarget] = useState(String(settings.defaultProfitMargin));

  const prevRange = useMemo(() => getPreviousDateRange(dateRange), [dateRange]);

  // Core Reconciled P&L for Current & Previous Period
  const currentPnl = useMemo(
    () => calculateProfitAndLoss(sales, salesReturns, expenses, otherIncomes, dateRange),
    [sales, salesReturns, expenses, otherIncomes, dateRange]
  );

  const previousPnl = useMemo(
    () => calculateProfitAndLoss(sales, salesReturns, expenses, otherIncomes, prevRange),
    [sales, salesReturns, expenses, otherIncomes, prevRange]
  );

  const inventorySummary = useMemo(() => calculateInventoryValuation(products), [products]);

  const productProfits = useMemo(
    () => calculateProductProfitabilityList(products, sales, salesReturns, settings, dateRange),
    [products, sales, salesReturns, settings, dateRange]
  );

  const businessHealth = useMemo(
    () => assessBusinessHealth(currentPnl, productProfits, products, settings),
    [currentPnl, productProfits, products, settings]
  );

  // Chart A: Revenue vs Profit (Daily / Weekly / Monthly)
  const revenueProfitSeries = useMemo(() => {
    const filteredSales =
      trendGranularity === 'monthly'
        ? sales
        : sales.filter((s) => isDateInRange(s.saleDate, dateRange));
    const filteredExpenses =
      trendGranularity === 'monthly'
        ? expenses.filter((e) => !e.includedInInventoryCost)
        : expenses.filter((e) => !e.includedInInventoryCost && isDateInRange(e.date, dateRange));

    const buckets = new Map<
      string,
      { key: string; label: string; revenue: number; grossProfit: number; expenses: number }
    >();

    const getBucket = (iso: string) => {
      const d = parseISO(iso);
      if (trendGranularity === 'daily') {
        return { key: iso, label: format(d, 'MMM dd') };
      }
      if (trendGranularity === 'weekly') {
        const wk = startOfWeek(d, { weekStartsOn: 0 });
        return { key: format(wk, 'yyyy-MM-dd'), label: `Wk ${format(wk, 'MMM dd')}` };
      }
      return { key: format(d, 'yyyy-MM'), label: format(d, 'MMM yy') };
    };

    for (const s of filteredSales) {
      const b = getBucket(s.saleDate);
      const cur = buckets.get(b.key) ?? {
        key: b.key,
        label: b.label,
        revenue: 0,
        grossProfit: 0,
        expenses: 0,
      };
      cur.revenue = decAdd(cur.revenue, s.netSalesRevenue);
      cur.grossProfit = decAdd(cur.grossProfit, s.grossProfit);
      buckets.set(b.key, cur);
    }

    for (const e of filteredExpenses) {
      const b = getBucket(e.date);
      const cur = buckets.get(b.key) ?? {
        key: b.key,
        label: b.label,
        revenue: 0,
        grossProfit: 0,
        expenses: 0,
      };
      cur.expenses = decAdd(cur.expenses, e.amount);
      buckets.set(b.key, cur);
    }

    return Array.from(buckets.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-12)
      .map((item) => ({
        label: item.label,
        revenue: roundCurrency(item.revenue),
        grossProfit: roundCurrency(item.grossProfit),
        netProfit: roundCurrency(decSub(item.grossProfit, item.expenses)),
      }));
  }, [sales, expenses, dateRange, trendGranularity]);

  // Chart B: Expense Breakdown Donut
  const expenseDonutData = useMemo(() => {
    const top = currentPnl.expensesByCategory.slice(0, 6);
    const rest = currentPnl.expensesByCategory.slice(6);
    const otherSum = rest.reduce((acc, r) => decAdd(acc, r.amount), 0);
    const combined =
      otherSum > 0 ? [...top, { category: 'Other', amount: roundCurrency(otherSum), percentOfRevenue: 0 }] : top;
    return combined;
  }, [currentPnl.expensesByCategory]);

  // Chart C: Profit by Product (Top 4 most profitable + Bottom 3 least profitable)
  const profitByProductData = useMemo(() => {
    const withSales = productProfits.filter((r) => r.unitsSold > 0);
    const base = withSales.length >= 4 ? withSales : productProfits;
    const sorted = [...base].sort((a, b) => b.actualProfit - a.actualProfit);
    const top = sorted.slice(0, 5);
    const bottom = sorted
      .slice(-3)
      .filter((b) => !top.some((t) => t.product.id === b.product.id));
    return [...top, ...bottom].map((r) => ({
      name: r.product.name.length > 16 ? `${r.product.name.slice(0, 16)}…` : r.product.name,
      fullName: r.product.name,
      profit: r.unitsSold > 0 ? r.actualProfit : r.unitActualProfit,
      margin: r.profitMargin,
    }));
  }, [productProfits]);

  // Chart D: 6-Month Profit & Loss Trend
  const monthlyTrendData = useMemo(() => {
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const m = subMonths(now, i);
      const range = {
        preset: 'custom' as const,
        startDate: format(startOfMonth(m), 'yyyy-MM-dd'),
        endDate: format(endOfMonth(m), 'yyyy-MM-dd'),
      };
      const pnl = calculateProfitAndLoss(sales, salesReturns, expenses, otherIncomes, range);
      months.push({
        month: format(m, 'MMM yy'),
        netProfit: pnl.netProfit,
        revenue: pnl.netSales,
      });
    }
    return months;
  }, [sales, salesReturns, expenses, otherIncomes]);

  // Actionable Dashboard Lists
  const top5Profitable = useMemo(
    () =>
      [...productProfits]
        .filter((r) => (r.unitsSold > 0 ? r.actualProfit > 0 : r.unitActualProfit > 0))
        .sort((a, b) => b.actualProfit - a.actualProfit)
        .slice(0, 5),
    [productProfits]
  );

  const lossMakingList = useMemo(
    () =>
      productProfits
        .filter((r) => r.status === 'loss_making')
        .sort((a, b) => a.unitActualProfit - b.unitActualProfit),
    [productProfits]
  );

  const lowStockList = useMemo(
    () =>
      products
        .filter((p) => !p.archived && p.currentStock <= p.lowStockThreshold)
        .sort((a, b) => a.currentStock - b.currentStock)
        .slice(0, 6),
    [products]
  );

  const upcomingExpenses = useMemo(() => {
    const seen = new Set<string>();
    return expenses
      .filter((e) => e.isRecurring && e.nextDueDate)
      .filter((e) => {
        if (seen.has(e.name)) return false;
        seen.add(e.name);
        return true;
      })
      .sort((a, b) => (a.nextDueDate ?? '').localeCompare(b.nextDueDate ?? ''))
      .slice(0, 5);
  }, [expenses]);

  const pricingRecs = useMemo(() => {
    return productProfits
      .filter((r) => r.status === 'loss_making' || r.status === 'low_margin')
      .slice(0, 4)
      .map((r) => {
        const target = r.product.targetMargin || settings.defaultProfitMargin;
        const rec = calculateRecommendedPriceForMargin(r.actualCostPerUnit, target);
        return { row: r, target, rec };
      });
  }, [productProfits, settings.defaultProfitMargin]);

  const recentTransactions = useMemo(() => {
    const saleEntries = sales.slice(0, 5).map((s) => ({
      id: s.id,
      date: s.saleDate,
      title: `${s.invoiceNumber} — ${s.customerName}`,
      type: 'Sale' as const,
      amount: s.totalAmount,
      positive: true,
      to: `/sales/${s.id}`,
    }));
    const expEntries = expenses
      .filter((e) => !e.includedInInventoryCost)
      .slice(0, 4)
      .map((e) => ({
        id: e.id,
        date: e.date,
        title: `${e.name} (${e.category})`,
        type: 'Expense' as const,
        amount: e.amount,
        positive: false,
        to: '/expenses',
      }));
    return [...saleEntries, ...expEntries]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 6);
  }, [sales, expenses]);

  // Quick Profit Check live result
  const quickCalc = useMemo(() => {
    return calculateProfitCalculator(
      {
        productName: quickName,
        quantityPurchased: 1,
        purchasePricePerUnit: safeNum(quickPurchase),
        sellingPricePerUnit: safeNum(quickSelling),
        transportation: safeNum(quickExtra),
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
        targetMarginPercent: Math.min(95, Math.max(0, safeNum(quickMarginTarget, 20))),
        targetMarkupPercent: 25,
      },
      settings.lowMarginThreshold
    );
  }, [quickName, quickPurchase, quickSelling, quickExtra, quickMarginTarget, settings.lowMarginThreshold]);

  const handleSaveQuickProduct = () => {
    const name = quickName.trim();
    if (!name) {
      toast.error('Enter a product name first');
      return;
    }
    const purchasePrice = safeNum(quickPurchase);
    const sellingPrice = safeNum(quickSelling);
    const extraCost = safeNum(quickExtra);
    if (purchasePrice < 0 || sellingPrice < 0) {
      toast.error('Prices cannot be negative');
      return;
    }
    const created = addProduct({
      name,
      sku: `SKU-${Date.now().toString().slice(-5)}`,
      categoryId: categories[0]?.id ?? 'cat-general',
      unit: settings.defaultUnit,
      purchasePrice,
      averageCost: roundCurrency(purchasePrice + extraCost),
      lastSupplierDiscountPerUnit: 0,
      nonRecoverableTaxPerUnit: 0,
      transportCostPerUnit: extraCost,
      packagingCostPerUnit: 0,
      loadingCostPerUnit: 0,
      otherDirectCostPerUnit: 0,
      sellingPrice,
      defaultDiscount: 0,
      targetMargin: safeNum(quickMarginTarget, settings.defaultProfitMargin),
      openingStock: 10,
      currentStock: 10,
      lowStockThreshold: 5,
      allocatedOverheadPerUnit: 0,
    });
    toast.success('Product saved to catalog', `${created.name} added with landed cost ${formatNPR(created.averageCost)}`);
    navigate(`/products/${created.id}`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#087F5B] dark:text-emerald-400">
            {tr('dashboard.welcome')}, {activeBusiness.ownerName} • {activeBusiness.name}
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[#182230] dark:text-white">
            {tr('dashboard.title')}
          </h1>
          <p className="mt-0.5 text-xs text-[#667085] dark:text-slate-400">
            Showing real financial performance from {formatDateStr(dateRange.startDate, settings.dateFormat)} to{' '}
            {formatDateStr(dateRange.endDate, settings.dateFormat)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex max-w-full overflow-x-auto no-scrollbar rounded-xl border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] p-0.5 text-xs">
            {(
              [
                ['this_month', 'This Month'],
                ['last_month', 'Last Month'],
                ['this_quarter', 'Quarter'],
                ['all_time', '6 Months'],
              ] as const
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDateRangePreset(preset)}
                className={`rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                  dateRange.preset === preset
                    ? 'bg-[#087F5B] text-white'
                    : 'text-[#667085] hover:text-[#182230] dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <Button
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => navigate('/sales/new')}
          >
            {tr('dashboard.addTransaction')}
          </Button>
        </div>
      </div>

      {/* Top 6 KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:gap-4 min-[420px]:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard
          label={tr('kpi.totalRevenue')}
          value={formatNPR(currentPnl.netSales)}
          icon={<DollarSign className="h-4 w-4" />}
          tone="info"
          changePct={pctChange(currentPnl.netSales, previousPnl.netSales)}
          comparisonLabel={`vs ${formatNPR(previousPnl.netSales, { compact: true })}`}
          helpText="Net sales revenue after discounts and customer returns (excluding recoverable VAT)."
        />
        <StatCard
          label={tr('kpi.grossProfit')}
          value={formatNPR(currentPnl.grossProfit)}
          icon={<TrendingUp className="h-4 w-4" />}
          tone={currentPnl.grossProfit >= 0 ? 'profit' : 'loss'}
          changePct={pctChange(currentPnl.grossProfit, previousPnl.grossProfit)}
          comparisonLabel={`${formatPercent(currentPnl.grossProfitMargin)} gross margin`}
          helpText="Net Sales minus Cost of Goods Sold (using historical landed cost of units actually sold)."
        />
        <StatCard
          label={tr('kpi.netProfit')}
          value={formatNPR(currentPnl.netProfit)}
          icon={currentPnl.netProfit >= 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
          tone={currentPnl.netProfit >= 0 ? 'profit' : 'loss'}
          changePct={pctChange(currentPnl.netProfit, previousPnl.netProfit)}
          comparisonLabel={`vs ${formatNPR(previousPnl.netProfit, { compact: true })}`}
          helpText="True bottom-line money earned: Gross Profit + Other Income - Operating Expenses."
        />
        <StatCard
          label={tr('kpi.totalExpenses')}
          value={formatNPR(currentPnl.operatingExpensesTotal)}
          icon={<Wallet className="h-4 w-4" />}
          tone="warning"
          inverseTrend
          changePct={pctChange(currentPnl.operatingExpensesTotal, previousPnl.operatingExpensesTotal)}
          comparisonLabel={`${formatPercent(currentPnl.expenseToRevenueRatio)} of revenue`}
          helpText="Shop operating expenses (rent, salary, electricity, delivery, packaging). Excludes inbound freight already counted in COGS."
        />
        <StatCard
          label={tr('kpi.profitMargin')}
          value={formatPercent(currentPnl.netProfitMargin)}
          icon={<Percent className="h-4 w-4" />}
          tone={
            currentPnl.netProfitMargin < 0
              ? 'loss'
              : currentPnl.netProfitMargin < settings.lowMarginThreshold
                ? 'warning'
                : 'profit'
          }
          changePct={
            previousPnl.salesCount > 0
              ? currentPnl.netProfitMargin - previousPnl.netProfitMargin
              : null
          }
          comparisonLabel={`Target: ${settings.defaultProfitMargin}%`}
          helpText={tr('help.profitMargin')}
        />
        <StatCard
          label={tr('kpi.inventoryValue')}
          value={formatNPR(inventorySummary.totalInventoryValue)}
          icon={<Boxes className="h-4 w-4" />}
          tone="neutral"
          comparisonLabel={`${inventorySummary.totalUnits} units • ${inventorySummary.lowStockCount} low`}
          helpText="Weighted-average landed cost of unsold goods currently in stock. Unsold stock is an asset, not an expense."
        />
      </div>

      {/* Transparent Business Health + Quick Profit Check Row */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Business Health */}
        <Card className="xl:col-span-7">
          <CardHeader
            title={tr('dashboard.businessHealth')}
            subtitle="Transparent evaluation based on your real margins, expenses, and product pricing — no hidden scores"
            action={
              <Badge
                variant={
                  businessHealth.statusColor === 'profit'
                    ? 'success'
                    : businessHealth.statusColor === 'warn'
                      ? 'warning'
                      : businessHealth.statusColor === 'loss'
                        ? 'danger'
                        : 'info'
                }
              >
                {businessHealth.status}
              </Badge>
            }
          />
          <p className="mt-3 rounded-xl bg-[#F6F8FA] dark:bg-slate-900/70 px-3.5 py-2.5 text-xs leading-relaxed text-[#182230] dark:text-slate-200">
            {businessHealth.summaryExplanation}
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {businessHealth.indicators.map((ind) => {
              const Icon =
                ind.status === 'good'
                  ? CheckCircle2
                  : ind.status === 'danger'
                    ? AlertCircle
                    : AlertTriangle;
              const toneCls =
                ind.status === 'good'
                  ? 'text-[#16A34A]'
                  : ind.status === 'danger'
                    ? 'text-[#DC2626]'
                    : ind.status === 'warning'
                      ? 'text-[#F59E0B]'
                      : 'text-[#667085]';
              return (
                <div
                  key={ind.label}
                  className="rounded-xl border border-[#E4E7EC] dark:border-slate-800 p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#667085] dark:text-slate-400">
                      {ind.label}
                    </span>
                    <Icon className={`h-4 w-4 ${toneCls}`} />
                  </div>
                  <p className="mt-1 text-base font-bold tabular-nums text-[#182230] dark:text-white">
                    {ind.value}
                  </p>
                  <p className="mt-1 text-[11px] leading-snug text-[#667085] dark:text-slate-400">
                    {ind.explanation}
                  </p>
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-[#E4E7EC] dark:border-slate-800 pt-3">
            <span className="text-xs text-[#667085]">
              Want specific steps to boost your shop&apos;s profit?
            </span>
            <Link
              to="/insights"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] hover:underline"
            >
              <Sparkles className="h-3.5 w-3.5" />
              View Smart Insights
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Card>

        {/* Quick Profit Check Workflow (Section 30) */}
        <Card className="xl:col-span-5">
          <CardHeader
            title={tr('dashboard.quickProfitCheck')}
            subtitle="Test any product's real profit in 10 seconds before buying or pricing"
            action={
              <Link
                to="/profit-calculator"
                className="text-xs font-semibold text-[#087F5B] hover:underline"
              >
                Full Calculator →
              </Link>
            }
          />
          <div className="mt-4 space-y-3">
            <Input
              label="Product Name"
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              placeholder="e.g., Herbal Shampoo 340ml"
            />
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <Input
                label="Purchase (Rs.)"
                type="number"
                min="0"
                value={quickPurchase}
                onChange={(e) => setQuickPurchase(e.target.value)}
              />
              <Input
                label="Selling (Rs.)"
                type="number"
                min="0"
                value={quickSelling}
                onChange={(e) => setQuickSelling(e.target.value)}
              />
              <Input
                label="Extra Cost/u"
                type="number"
                min="0"
                helpText="Transport + packaging + shop overhead per unit"
                value={quickExtra}
                onChange={(e) => setQuickExtra(e.target.value)}
              />
            </div>

            <div className="rounded-xl border border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 p-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-medium text-[#667085]">Actual Profit / Unit</p>
                  <p
                    className={`text-lg font-bold tabular-nums ${
                      quickCalc.actualProfitPerUnit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                    }`}
                  >
                    {formatNPR(quickCalc.actualProfitPerUnit, { showDecimals: true, showSign: true })}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-medium text-[#667085]">Actual Margin</p>
                  <div className="mt-0.5 flex items-center justify-end gap-1.5">
                    <span className="text-sm font-bold tabular-nums">
                      {formatPercent(quickCalc.profitMarginPercent)}
                    </span>
                    <ProfitabilityBadge status={quickCalc.status} />
                  </div>
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between border-t border-[#E4E7EC] dark:border-slate-700 pt-2.5 text-xs">
                <span className="text-[#667085]">
                  Recommended for{' '}
                  <input
                    type="number"
                    min="1"
                    max="90"
                    value={quickMarginTarget}
                    onChange={(e) => setQuickMarginTarget(e.target.value)}
                    className="w-11 rounded border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-slate-900 px-1 py-0.5 text-center font-semibold"
                  />
                  % margin:
                </span>
                <span className="font-bold tabular-nums text-[#087F5B]">
                  {quickCalc.recommendedPriceForTargetMargin
                    ? formatNPR(quickCalc.recommendedPriceForTargetMargin, { showDecimals: true })
                    : '—'}
                </span>
              </div>
            </div>

            <div className="flex flex-col min-[380px]:flex-row gap-2">
              <Button
                className="flex-1"
                size="sm"
                leftIcon={<Package className="h-3.5 w-3.5" />}
                onClick={handleSaveQuickProduct}
              >
                Save as Product
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Calculator className="h-3.5 w-3.5" />}
                onClick={() => navigate('/profit-calculator')}
              >
                Add Detailed Costs
              </Button>
            </div>
          </div>
        </Card>
      </div>

      {/* Charts Row 1: Revenue vs Profit + Expense Breakdown */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="xl:col-span-8">
          <CardHeader
            title="Revenue vs Profit"
            subtitle="Interactive comparison of net sales, gross profit, and net profit"
            action={
              <div className="inline-flex rounded-lg border border-[#E4E7EC] dark:border-slate-700 p-0.5 text-xs">
                {(['daily', 'weekly', 'monthly'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setTrendGranularity(g)}
                    className={`rounded-md px-2.5 py-1 capitalize font-medium ${
                      trendGranularity === g
                        ? 'bg-[#E7F5EF] text-[#065F46] dark:bg-emerald-950 dark:text-emerald-300'
                        : 'text-[#667085] hover:text-[#182230]'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            }
          />
          <div className="mt-4 h-60 sm:h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={revenueProfitSeries} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" opacity={0.6} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#667085' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#667085' }}
                  tickFormatter={(v) => formatNPR(v, { compact: true })}
                />
                <RechartsTooltip
                  formatter={(value: number, name: string) => [
                    formatNPR(value),
                    name === 'revenue'
                      ? 'Net Sales'
                      : name === 'grossProfit'
                        ? 'Gross Profit'
                        : 'Net Profit',
                  ]}
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #E4E7EC',
                    fontSize: 12,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="#2563EB"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="grossProfit"
                  stroke="#087F5B"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="netProfit"
                  stroke="#16A34A"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-5 text-xs text-[#667085]">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" /> Net Sales
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#087F5B]" /> Gross Profit
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" /> Net Profit
            </span>
          </div>
        </Card>

        <Card className="xl:col-span-4">
          <CardHeader
            title="Expense Breakdown"
            subtitle={`Operating expenses (${formatNPR(currentPnl.operatingExpensesTotal)})`}
            action={
              <Link to="/expenses" className="text-xs font-medium text-[#087F5B] hover:underline">
                Details
              </Link>
            }
          />
          {expenseDonutData.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-xs text-[#667085]">
              No operating expenses in this period.
            </div>
          ) : (
            <>
              <div className="mt-2 h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expenseDonutData}
                      dataKey="amount"
                      nameKey="category"
                      innerRadius={56}
                      outerRadius={84}
                      paddingAngle={2}
                    >
                      {expenseDonutData.map((entry, i) => (
                        <Cell key={entry.category} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />
                      ))}
                    </Pie>
                    <RechartsTooltip formatter={(v: number) => formatNPR(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-1.5">
                {expenseDonutData.map((item, i) => (
                  <div key={item.category} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-[#475467] dark:text-slate-300">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: DONUT_COLORS[i % DONUT_COLORS.length] }}
                      />
                      {item.category}
                    </span>
                    <span className="font-semibold tabular-nums">{formatNPR(item.amount)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Charts Row 2: Profit by Product + Monthly Profit Trend */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader
            title="Profit by Product"
            subtitle="Most profitable vs least profitable products (after allocated overhead)"
            action={
              <Link
                to="/product-profitability"
                className="text-xs font-medium text-[#087F5B] hover:underline"
              >
                Full Analysis →
              </Link>
            }
          />
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={profitByProductData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" opacity={0.6} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#667085' }}
                  tickFormatter={(v) => formatNPR(v, { compact: true })}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={108}
                  tick={{ fontSize: 10, fill: '#475467' }}
                />
                <ReferenceLine x={0} stroke="#94A3B8" />
                <RechartsTooltip
                  formatter={(v: number) => [formatNPR(v), 'Actual Profit']}
                  contentStyle={{ borderRadius: 12, border: '1px solid #E4E7EC', fontSize: 12 }}
                />
                <Bar dataKey="profit" radius={[0, 6, 6, 0]}>
                  {profitByProductData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={entry.profit >= 0 ? '#087F5B' : '#DC2626'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader
            title="Monthly Profit Trend (6 Months)"
            subtitle="Reconciled monthly net profit and loss"
            action={
              <Link
                to="/reports/profit-loss"
                className="text-xs font-medium text-[#087F5B] hover:underline"
              >
                P&amp;L Statement →
              </Link>
            }
          />
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrendData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" opacity={0.6} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#667085' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#667085' }}
                  tickFormatter={(v) => formatNPR(v, { compact: true })}
                />
                <ReferenceLine y={0} stroke="#94A3B8" />
                <RechartsTooltip
                  formatter={(v: number) => [formatNPR(v), 'Net Profit']}
                  contentStyle={{ borderRadius: 12, border: '1px solid #E4E7EC', fontSize: 12 }}
                />
                <Bar dataKey="netProfit" radius={[6, 6, 0, 0]}>
                  {monthlyTrendData.map((m, idx) => (
                    <Cell key={idx} fill={m.netProfit >= 0 ? '#16A34A' : '#DC2626'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Actionable Operational Sections (6 Panels) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-3">
        {/* Top 5 Profitable Products */}
        <Card>
          <CardHeader
            title="Top 5 Profitable Products"
            subtitle="Highest actual profit contributors"
            action={
              <Link to="/product-profitability" className="text-xs text-[#087F5B] hover:underline">
                View all
              </Link>
            }
          />
          <div className="mt-4 divide-y divide-[#E4E7EC] dark:divide-slate-800">
            {top5Profitable.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#667085]">No profitable sales in period.</p>
            ) : (
              top5Profitable.map((r) => (
                <Link
                  key={r.product.id}
                  to={`/products/${r.product.id}`}
                  className="flex items-center justify-between gap-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg px-1.5 -mx-1.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#182230] dark:text-slate-100">
                      {r.product.name}
                    </p>
                    <p className="text-[11px] text-[#667085]">
                      {r.unitsSold} sold • {formatPercent(r.profitMargin)} margin
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-bold tabular-nums text-[#16A34A]">
                    +{formatNPR(r.unitsSold > 0 ? r.actualProfit : r.unitActualProfit)}
                  </span>
                </Link>
              ))
            )}
          </div>
        </Card>

        {/* Loss-Making Products */}
        <Card>
          <CardHeader
            title="Loss-Making Products"
            subtitle="Selling below landed cost + overhead"
            action={
              <Badge variant={lossMakingList.length > 0 ? 'danger' : 'success'}>
                {lossMakingList.length} items
              </Badge>
            }
          />
          <div className="mt-4 divide-y divide-[#E4E7EC] dark:divide-slate-800">
            {lossMakingList.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#16A34A]">
                Great news! No products are selling at a loss.
              </p>
            ) : (
              lossMakingList.map((r) => (
                <div
                  key={r.product.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/products/${r.product.id}`}
                      className="truncate block text-xs font-semibold text-[#182230] dark:text-slate-100 hover:text-[#087F5B]"
                    >
                      {r.product.name}
                    </Link>
                    <p className="text-[11px] text-[#667085]">
                      Price {formatNPR(r.netSellingPricePerUnit)} vs Cost {formatNPR(r.actualCostPerUnit)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-bold tabular-nums text-[#DC2626]">
                      {formatNPR(r.unitActualProfit)}/u
                    </p>
                    <Link
                      to={`/smart-pricing?productId=${r.product.id}`}
                      className="text-[11px] font-medium text-[#087F5B] hover:underline"
                    >
                      Fix price →
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Low-Stock Products */}
        <Card>
          <CardHeader
            title="Low-Stock & Out-of-Stock"
            subtitle="Items needing reorder attention"
            action={
              <Link to="/inventory" className="text-xs text-[#087F5B] hover:underline">
                Inventory
              </Link>
            }
          />
          <div className="mt-4 divide-y divide-[#E4E7EC] dark:divide-slate-800">
            {lowStockList.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#667085]">All products are well stocked.</p>
            ) : (
              lowStockList.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <Link
                      to={`/products/${p.id}`}
                      className="truncate block text-xs font-semibold hover:text-[#087F5B]"
                    >
                      {p.name}
                    </Link>
                    <p className="text-[11px] text-[#667085]">
                      Alert below {p.lowStockThreshold} {p.unit}
                    </p>
                  </div>
                  <Badge variant={p.currentStock <= 0 ? 'danger' : 'warning'}>
                    {p.currentStock <= 0 ? 'Out of Stock' : `${p.currentStock} left`}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Recent Transactions */}
        <Card>
          <CardHeader
            title="Recent Transactions"
            subtitle="Latest sales & operating expenses"
            action={
              <Link to="/sales" className="text-xs text-[#087F5B] hover:underline">
                All sales
              </Link>
            }
          />
          <div className="mt-4 divide-y divide-[#E4E7EC] dark:divide-slate-800">
            {recentTransactions.map((tx) => (
              <Link
                key={tx.id}
                to={tx.to}
                className="flex items-center justify-between gap-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg px-1.5 -mx-1.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{tx.title}</p>
                  <p className="text-[11px] text-[#667085]">
                    {tx.type} • {formatDateStr(tx.date, settings.dateFormat)}
                  </p>
                </div>
                <span
                  className={`shrink-0 text-xs font-bold tabular-nums ${
                    tx.positive ? 'text-[#16A34A]' : 'text-[#DC2626]'
                  }`}
                >
                  {tx.positive ? '+' : '-'}
                  {formatNPR(tx.amount)}
                </span>
              </Link>
            ))}
          </div>
        </Card>

        {/* Upcoming Recurring Expenses */}
        <Card>
          <CardHeader
            title="Upcoming Expenses"
            subtitle="Scheduled monthly shop overheads"
            action={
              <Link to="/expenses" className="text-xs text-[#087F5B] hover:underline">
                Manage
              </Link>
            }
          />
          <div className="mt-4 divide-y divide-[#E4E7EC] dark:divide-slate-800">
            {upcomingExpenses.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#667085]">No recurring expenses scheduled.</p>
            ) : (
              upcomingExpenses.map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 dark:bg-amber-950/50 text-[#F59E0B]">
                      <CalendarClock className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{e.name}</p>
                      <p className="text-[11px] text-[#667085]">
                        Due {formatDateStr(e.nextDueDate, settings.dateFormat)} • {e.category}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-bold tabular-nums">
                    {formatNPR(e.amount)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Pricing Recommendations */}
        <Card>
          <CardHeader
            title="Pricing Recommendations"
            subtitle="Actionable margin fixes from Smart Pricing"
            action={
              <Link to="/smart-pricing" className="text-xs text-[#087F5B] hover:underline">
                Smart Pricing
              </Link>
            }
          />
          <div className="mt-4 divide-y divide-[#E4E7EC] dark:divide-slate-800">
            {pricingRecs.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#16A34A]">
                All products currently meet your profit margin targets!
              </p>
            ) : (
              pricingRecs.map(({ row, target, rec }) => (
                <div key={row.product.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-semibold">{row.product.name}</p>
                    <ProfitabilityBadge status={row.status} />
                  </div>
                  <p className="mt-1 text-[11px] text-[#667085]">
                    Current: <strong className="text-[#182230] dark:text-slate-200">{formatNPR(row.netSellingPricePerUnit)}</strong>
                    {' → '}
                    Suggested ({target}%):{' '}
                    <strong className="text-[#087F5B]">{rec ? formatNPR(rec) : '—'}</strong>
                  </p>
                  <Link
                    to={`/smart-pricing?productId=${row.product.id}`}
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#087F5B] hover:underline"
                  >
                    <Tag className="h-3 w-3" />
                    Test pricing scenario
                  </Link>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
