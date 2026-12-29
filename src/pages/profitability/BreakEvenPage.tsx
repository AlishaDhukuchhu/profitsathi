import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ReferenceLine,
} from 'recharts';
import { Scale, AlertTriangle, CheckCircle2, Store, Package } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  calculateBreakEven,
  calculateBusinessBreakEven,
  calculateProfitAndLoss,
  roundCurrency,
} from '../../lib/calculations/engine';
import { formatNPR, formatPercent, safeNum } from '../../lib/format';
import {
  Badge,
  Card,
  CardHeader,
  Input,
  PageHeader,
  Select,
} from '../../components/ui/Primitives';

export function BreakEvenPage() {
  const [searchParams] = useSearchParams();
  const { products, sales, salesReturns, expenses, otherIncomes, dateRange } = useApp();

  const activeProducts = useMemo(() => products.filter((p) => !p.archived), [products]);
  const [mode, setMode] = useState<'product' | 'business'>('product');

  // Product-level state
  const [selectedProductId, setSelectedProductId] = useState(
    searchParams.get('productId') ?? activeProducts[0]?.id ?? ''
  );
  const selectedProduct = activeProducts.find((p) => p.id === selectedProductId) ?? activeProducts[0];

  const [fixedCosts, setFixedCosts] = useState(12000);
  const [variableCost, setVariableCost] = useState(545);
  const [sellingPrice, setSellingPrice] = useState(650);
  const [expectedUnits, setExpectedUnits] = useState(160);

  // Business-level state (initialized from real P&L!)
  const pnl = useMemo(
    () => calculateProfitAndLoss(sales, salesReturns, expenses, otherIncomes, dateRange),
    [sales, salesReturns, expenses, otherIncomes, dateRange]
  );

  const [bizFixedCosts, setBizFixedCosts] = useState(44000);
  const [bizContributionMarginPct, setBizContributionMarginPct] = useState(24);
  const [bizExpectedRevenue, setBizExpectedRevenue] = useState(250000);

  useEffect(() => {
    if (pnl.operatingExpensesTotal > 0) {
      setBizFixedCosts(Math.round(pnl.operatingExpensesTotal));
    }
    if (pnl.netSales > 0) {
      setBizExpectedRevenue(Math.round(pnl.netSales));
      setBizContributionMarginPct(Math.max(1, Number(pnl.grossProfitMargin.toFixed(1))));
    }
  }, [pnl.operatingExpensesTotal, pnl.netSales, pnl.grossProfitMargin]);

  useEffect(() => {
    if (!selectedProduct) return;
    setVariableCost(selectedProduct.averageCost);
    setSellingPrice(selectedProduct.sellingPrice);
  }, [selectedProduct]);

  const productResult = useMemo(
    () => calculateBreakEven(fixedCosts, sellingPrice, variableCost, expectedUnits),
    [fixedCosts, sellingPrice, variableCost, expectedUnits]
  );

  const businessResult = useMemo(
    () => calculateBusinessBreakEven(bizFixedCosts, bizContributionMarginPct, bizExpectedRevenue),
    [bizFixedCosts, bizContributionMarginPct, bizExpectedRevenue]
  );

  // Interactive Chart Points (Revenue Line vs Total Cost Line)
  const productChartData = useMemo(() => {
    const maxUnits = Math.max(
      expectedUnits * 1.4,
      productResult.breakEvenUnits ? productResult.breakEvenUnits * 1.6 : 200,
      40
    );
    const steps = 12;
    const stepSize = Math.max(1, Math.round(maxUnits / steps));
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const units = i * stepSize;
      const revenue = roundCurrency(units * sellingPrice);
      const totalCost = roundCurrency(fixedCosts + units * variableCost);
      pts.push({
        units,
        revenue,
        totalCost,
        profit: roundCurrency(revenue - totalCost),
      });
    }
    return pts;
  }, [fixedCosts, sellingPrice, variableCost, expectedUnits, productResult.breakEvenUnits]);

  const businessChartData = useMemo(() => {
    const maxRev = Math.max(
      bizExpectedRevenue * 1.4,
      businessResult.breakEvenRevenue ? businessResult.breakEvenRevenue * 1.5 : 300000,
      100000
    );
    const steps = 10;
    const cmRatio = bizContributionMarginPct / 100;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const rev = Math.round((maxRev / steps) * i);
      const totalCost = roundCurrency(bizFixedCosts + rev * (1 - cmRatio));
      pts.push({
        label: formatNPR(rev, { compact: true }),
        revenue: rev,
        totalCost,
      });
    }
    return pts;
  }, [bizFixedCosts, bizContributionMarginPct, bizExpectedRevenue, businessResult.breakEvenRevenue]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Break-even Analysis"
        subtitle="Know exactly how many units or rupees of sales you need to cover all your costs"
        actions={
          <div className="inline-flex rounded-xl border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMode('product')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium ${
                mode === 'product' ? 'bg-[#087F5B] text-white' : 'text-[#667085]'
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              Individual Product
            </button>
            <button
              type="button"
              onClick={() => setMode('business')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium ${
                mode === 'business' ? 'bg-[#087F5B] text-white' : 'text-[#667085]'
              }`}
            >
              <Store className="h-3.5 w-3.5" />
              Whole Shop (Sales Mix)
            </button>
          </div>
        }
      />

      {mode === 'product' ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Controls */}
          <Card className="xl:col-span-4 space-y-4">
            <CardHeader title="Product Break-even Inputs" subtitle="Adjust price or volume to explore scenarios" />
            <Select
              label="Load Product"
              value={selectedProduct?.id ?? ''}
              onChange={(e) => setSelectedProductId(e.target.value)}
            >
              {activeProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
            <Input
              label="Fixed Monthly Costs (Allocated)"
              type="number"
              min="0"
              prefixText="Rs."
              helpText="Fixed overhead share (rent, salary, electricity) this product needs to cover."
              value={fixedCosts}
              onChange={(e) => setFixedCosts(Math.max(0, safeNum(e.target.value, 0)))}
            />
            <Input
              label="Variable Cost per Unit"
              type="number"
              min="0"
              step="0.01"
              prefixText="Rs."
              helpText="Landed purchase cost + transport + packaging per unit sold."
              value={variableCost}
              onChange={(e) => setVariableCost(Math.max(0, safeNum(e.target.value, 0)))}
            />
            <div>
              <Input
                label="Selling Price per Unit"
                type="number"
                min="0"
                step="0.01"
                prefixText="Rs."
                value={sellingPrice}
                onChange={(e) => setSellingPrice(Math.max(0, safeNum(e.target.value, 0)))}
              />
              <input
                type="range"
                min={Math.max(1, Math.floor(variableCost * 0.8))}
                max={Math.max(100, Math.ceil(variableCost * 2.2))}
                value={sellingPrice}
                onChange={(e) => setSellingPrice(Number(e.target.value))}
                className="ps-slider mt-2 w-full"
              />
            </div>
            <div>
              <Input
                label="Expected Monthly Sales Quantity"
                type="number"
                min="0"
                value={expectedUnits}
                onChange={(e) => setExpectedUnits(Math.max(0, safeNum(e.target.value, 0)))}
              />
              <input
                type="range"
                min={0}
                max={Math.max(400, (productResult.breakEvenUnits ?? 200) * 2)}
                value={expectedUnits}
                onChange={(e) => setExpectedUnits(Number(e.target.value))}
                className="ps-slider mt-2 w-full"
              />
            </div>
          </Card>

          {/* Results & Chart */}
          <div className="space-y-5 xl:col-span-8">
            {/* Plain-language takeaway banner */}
            <div
              className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${
                !productResult.hasFiniteBreakEven
                  ? 'border-red-200 bg-red-50 text-red-900 dark:bg-red-950/30 dark:text-red-200 dark:border-red-900'
                  : productResult.isProfitableAtExpectedVolume
                    ? 'border-emerald-200 bg-[#E7F5EF]/70 text-[#065F46] dark:bg-emerald-950/30 dark:text-emerald-200 dark:border-emerald-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200 dark:border-amber-900'
              }`}
            >
              {productResult.hasFiniteBreakEven && productResult.isProfitableAtExpectedVolume ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
              ) : (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
              )}
              <div>
                <p className="font-semibold">{productResult.message}</p>
                {productResult.hasFiniteBreakEven ? (
                  <p className="mt-1 text-xs opacity-90">
                    At your expected sales of {expectedUnits} units/month, you will{' '}
                    <strong>
                      {productResult.expectedProfitOrLoss >= 0
                        ? `make a profit of ${formatNPR(productResult.expectedProfitOrLoss)}`
                        : `incur a loss of ${formatNPR(Math.abs(productResult.expectedProfitOrLoss))}`}
                    </strong>
                    .
                  </p>
                ) : null}
              </div>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 lg:grid-cols-5">
              <Card padding="sm">
                <p className="text-[11px] text-[#667085]">Contribution / Unit</p>
                <p className={`mt-1 text-lg font-bold tabular-nums ${productResult.contributionPerUnit > 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                  {formatNPR(productResult.contributionPerUnit, { showDecimals: true })}
                </p>
                <p className="text-[11px] text-[#667085]">{formatPercent(productResult.contributionMarginRatio)} CM</p>
              </Card>
              <Card padding="sm">
                <p className="text-[11px] text-[#667085]">Break-even Units</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-[#087F5B]">
                  {productResult.breakEvenUnits !== null ? `${productResult.breakEvenUnits} units` : 'None'}
                </p>
                <p className="text-[11px] text-[#667085]">Rounded up</p>
              </Card>
              <Card padding="sm">
                <p className="text-[11px] text-[#667085]">Break-even Revenue</p>
                <p className="mt-1 text-lg font-bold tabular-nums">
                  {productResult.breakEvenRevenue !== null ? formatNPR(productResult.breakEvenRevenue) : '—'}
                </p>
              </Card>
              <Card padding="sm">
                <p className="text-[11px] text-[#667085]">Expected Profit / Loss</p>
                <p className={`mt-1 text-lg font-bold tabular-nums ${productResult.expectedProfitOrLoss >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                  {formatNPR(productResult.expectedProfitOrLoss, { showSign: true })}
                </p>
              </Card>
              <Card padding="sm">
                <p className="text-[11px] text-[#667085]">Margin of Safety</p>
                <p className="mt-1 text-lg font-bold tabular-nums">
                  {productResult.marginOfSafetyUnits !== null
                    ? `${productResult.marginOfSafetyUnits >= 0 ? '+' : ''}${productResult.marginOfSafetyUnits} u`
                    : '—'}
                </p>
                <p className="text-[11px] text-[#667085]">
                  {productResult.marginOfSafetyPercent !== null
                    ? formatPercent(productResult.marginOfSafetyPercent)
                    : '—'}
                </p>
              </Card>
            </div>

            {/* Interactive Break-even Chart */}
            <Card>
              <CardHeader
                title="Revenue vs Total Cost (Break-even Intersection)"
                subtitle="Left of the vertical break-even line is the Loss region; right of it is the Profit region"
                action={
                  productResult.breakEvenUnits !== null ? (
                    <Badge variant="primary">Break-even @ {productResult.breakEvenUnits} units</Badge>
                  ) : (
                    <Badge variant="danger">No finite break-even</Badge>
                  )
                }
              />
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={productChartData} margin={{ top: 10, right: 20, left: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" opacity={0.6} />
                    <XAxis
                      dataKey="units"
                      tick={{ fontSize: 11, fill: '#667085' }}
                      label={{ value: 'Monthly Units Sold', position: 'insideBottom', offset: -2, fontSize: 11 }}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#667085' }}
                      tickFormatter={(v) => formatNPR(v, { compact: true })}
                    />
                    <RechartsTooltip
                      formatter={(v: number, name: string) => [
                        formatNPR(v),
                        name === 'revenue' ? 'Total Revenue' : 'Total Cost',
                      ]}
                      labelFormatter={(u) => `${u} units sold`}
                    />
                    {productResult.breakEvenUnits !== null ? (
                      <ReferenceLine
                        x={productResult.breakEvenUnits}
                        stroke="#087F5B"
                        strokeDasharray="4 4"
                        strokeWidth={2}
                      />
                    ) : null}
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#16A34A"
                      fill="#16A34A"
                      fillOpacity={0.12}
                      strokeWidth={2.5}
                    />
                    <Area
                      type="monotone"
                      dataKey="totalCost"
                      stroke="#DC2626"
                      fill="#DC2626"
                      fillOpacity={0.1}
                      strokeWidth={2.5}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex items-center justify-center gap-6 text-xs text-[#667085]">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" /> Total Revenue (Profit Region above Cost)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" /> Total Cost (Loss Region above Revenue)
                </span>
              </div>
            </Card>
          </div>
        </div>
      ) : (
        /* Business-Level Break-even */
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <Card className="xl:col-span-4 space-y-4">
            <CardHeader
              title="Whole-Shop Break-even Inputs"
              subtitle="Pre-filled from your active Profit & Loss sales mix"
            />
            <Input
              label="Total Fixed Monthly Operating Costs"
              type="number"
              min="0"
              prefixText="Rs."
              value={bizFixedCosts}
              onChange={(e) => setBizFixedCosts(Math.max(0, safeNum(e.target.value, 0)))}
            />
            <Input
              label="Weighted Contribution Margin (%)"
              type="number"
              min="-50"
              max="99"
              step="0.5"
              suffixText="%"
              helpText="Blended gross margin ratio across your shop's product mix (Gross Profit ÷ Net Sales)."
              value={bizContributionMarginPct}
              onChange={(e) => setBizContributionMarginPct(safeNum(e.target.value, 0))}
            />
            <Input
              label="Expected Monthly Sales Revenue"
              type="number"
              min="0"
              prefixText="Rs."
              value={bizExpectedRevenue}
              onChange={(e) => setBizExpectedRevenue(Math.max(0, safeNum(e.target.value, 0)))}
            />
          </Card>

          <div className="space-y-5 xl:col-span-8">
            <div
              className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${
                businessResult.hasFiniteBreakEven
                  ? 'border-emerald-200 bg-[#E7F5EF]/70 text-[#065F46] dark:bg-emerald-950/30 dark:text-emerald-200 dark:border-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              <Scale className="mt-0.5 h-5 w-5 shrink-0 text-[#087F5B]" />
              <p className="font-medium">{businessResult.message}</p>
            </div>

            <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-4">
              <Card padding="sm">
                <p className="text-[11px] text-[#667085]">Break-even Monthly Sales</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-[#087F5B]">
                  {businessResult.breakEvenRevenue !== null ? formatNPR(businessResult.breakEvenRevenue) : 'None'}
                </p>
              </Card>
              <Card padding="sm">
                <p className="text-[11px] text-[#667085]">Daily Sales Target (30d)</p>
                <p className="mt-1 text-lg font-bold tabular-nums">
                  {businessResult.breakEvenRevenue !== null
                    ? formatNPR(Math.ceil(businessResult.breakEvenRevenue / 30))
                    : '—'}
                </p>
              </Card>
              <Card padding="sm">
                <p className="text-[11px] text-[#667085]">Expected Monthly Profit</p>
                <p className={`mt-1 text-lg font-bold tabular-nums ${businessResult.expectedMonthlyProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                  {formatNPR(businessResult.expectedMonthlyProfit, { showSign: true })}
                </p>
              </Card>
              <Card padding="sm">
                <p className="text-[11px] text-[#667085]">Margin of Safety</p>
                <p className="mt-1 text-lg font-bold tabular-nums">
                  {businessResult.marginOfSafetyPercent !== null
                    ? formatPercent(businessResult.marginOfSafetyPercent)
                    : '—'}
                </p>
              </Card>
            </div>

            <Card>
              <CardHeader title="Shop Revenue vs Total Cost Curve" subtitle="Across blended store sales volume" />
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={businessChartData} margin={{ top: 10, right: 20, left: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" opacity={0.6} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#667085' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#667085' }} tickFormatter={(v) => formatNPR(v, { compact: true })} />
                    <RechartsTooltip formatter={(v: number) => formatNPR(v)} />
                    <Area type="monotone" dataKey="revenue" name="Monthly Sales" stroke="#16A34A" fill="#16A34A" fillOpacity={0.12} strokeWidth={2.5} />
                    <Area type="monotone" dataKey="totalCost" name="Total Business Cost" stroke="#DC2626" fill="#DC2626" fillOpacity={0.1} strokeWidth={2.5} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
