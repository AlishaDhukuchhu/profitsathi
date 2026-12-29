import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Tag, CheckCircle2, AlertTriangle, Save, Trash2, Info } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import {
  calculateMarkup,
  calculateProfitMargin,
  calculateRecommendedPriceForMargin,
  calculateRecommendedPriceForMarkup,
  decMul,
  decSub,
  roundCurrency,
  roundSellingPrice,
  type PriceRoundingRule,
} from '../../lib/calculations/engine';
import { formatNPR, formatPercent, safeNum } from '../../lib/format';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Input,
  PageHeader,
  Select,
} from '../../components/ui/Primitives';

const BENCHMARK_MARGINS = [10, 15, 20, 25, 30];

export function SmartPricingPage() {
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const {
    products,
    settings,
    pricingScenarios,
    updateProduct,
    savePricingScenario,
    deletePricingScenario,
  } = useApp();

  const activeProducts = useMemo(() => products.filter((p) => !p.archived), [products]);
  const [selectedProductId, setSelectedProductId] = useState(
    searchParams.get('productId') ?? activeProducts[0]?.id ?? ''
  );

  const selectedProduct = activeProducts.find((p) => p.id === selectedProductId);

  const [actualCost, setActualCost] = useState(585);
  const [currentPrice, setCurrentPrice] = useState(650);
  const [desiredMargin, setDesiredMargin] = useState(20);
  const [desiredMarkup, setDesiredMarkup] = useState(25);
  const [expectedQty, setExpectedQty] = useState(100);
  const [competitorPrice, setCompetitorPrice] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [roundingRule, setRoundingRule] = useState<PriceRoundingRule>('nearest_10');
  const [customRoundStep, setCustomRoundStep] = useState(25);
  const [sliderPrice, setSliderPrice] = useState(730);
  const [customScenarioPrice, setCustomScenarioPrice] = useState(750);

  // Sync inputs when query params or product selection changes
  useEffect(() => {
    const qCost = searchParams.get('cost');
    const qPrice = searchParams.get('price');
    const qQty = searchParams.get('qty');
    if (qCost) {
      const c = safeNum(qCost, 585);
      const p = safeNum(qPrice ?? undefined, 650);
      setActualCost(c);
      setCurrentPrice(p);
      setSliderPrice(p);
      setCustomScenarioPrice(roundCurrency(p * 1.1));
      if (qQty) setExpectedQty(Math.max(1, safeNum(qQty, 100)));
      return;
    }
    if (selectedProduct) {
      const cost = roundCurrency(
        selectedProduct.averageCost + selectedProduct.allocatedOverheadPerUnit
      );
      setActualCost(cost);
      setCurrentPrice(selectedProduct.sellingPrice);
      setDesiredMargin(selectedProduct.targetMargin || settings.defaultProfitMargin);
      setSliderPrice(selectedProduct.sellingPrice);
      const rec = calculateRecommendedPriceForMargin(
        cost,
        selectedProduct.targetMargin || settings.defaultProfitMargin
      );
      setCustomScenarioPrice(rec ? roundSellingPrice(rec, 'nearest_10') : selectedProduct.sellingPrice);
    }
  }, [selectedProduct, searchParams, settings.defaultProfitMargin]);

  const rawRecommendedMarginPrice = useMemo(
    () => calculateRecommendedPriceForMargin(actualCost, desiredMargin),
    [actualCost, desiredMargin]
  );

  const recommendedRoundedPrice = useMemo(() => {
    if (rawRecommendedMarginPrice === null) return 0;
    return roundSellingPrice(rawRecommendedMarginPrice, roundingRule, customRoundStep);
  }, [rawRecommendedMarginPrice, roundingRule, customRoundStep]);

  const recommendedMarkupPrice = useMemo(
    () => roundSellingPrice(calculateRecommendedPriceForMarkup(actualCost, desiredMarkup), roundingRule, customRoundStep),
    [actualCost, desiredMarkup, roundingRule, customRoundStep]
  );

  // Margin benchmark table (10%, 15%, 20%, 25%, 30%)
  const benchmarkRows = useMemo(() => {
    return BENCHMARK_MARGINS.map((m) => {
      const exact = calculateRecommendedPriceForMargin(actualCost, m) ?? 0;
      const rounded = roundSellingPrice(exact, roundingRule, customRoundStep);
      const unitProfit = roundCurrency(decSub(rounded, actualCost));
      const resultingMargin = calculateProfitMargin(unitProfit, rounded);
      const expectedProfit = roundCurrency(decMul(unitProfit, expectedQty));
      return { targetMargin: m, exact, rounded, unitProfit, resultingMargin, expectedProfit };
    });
  }, [actualCost, roundingRule, customRoundStep, expectedQty]);

  // Live Slider Metrics
  const sliderMetrics = useMemo(() => {
    const unitProfit = roundCurrency(decSub(sliderPrice, actualCost));
    const margin = calculateProfitMargin(unitProfit, sliderPrice);
    const markup = calculateMarkup(unitProfit, actualCost);
    const expectedRevenue = roundCurrency(decMul(sliderPrice, expectedQty));
    const expectedProfit = roundCurrency(decMul(unitProfit, expectedQty));
    const breakEvenStatus =
      sliderPrice > actualCost + 0.01
        ? 'Above Break-even'
        : sliderPrice < actualCost - 0.01
          ? 'Below Break-even (Loss)'
          : 'At Break-even';
    return { unitProfit, margin, markup, expectedRevenue, expectedProfit, breakEvenStatus };
  }, [sliderPrice, actualCost, expectedQty]);

  // Transparent rule-based practical recommendations (no fake AI guarantees!)
  const recommendations = useMemo(() => {
    const msgs: { tone: 'danger' | 'warning' | 'success' | 'info'; text: string }[] = [];
    const curProfit = decSub(currentPrice, actualCost);
    const curMargin = calculateProfitMargin(curProfit, currentPrice);
    const compNum = competitorPrice.trim() ? safeNum(competitorPrice) : null;
    const maxNum = maxPrice.trim() ? safeNum(maxPrice) : null;

    if (currentPrice < actualCost) {
      msgs.push({
        tone: 'danger',
        text: `Your current selling price (${formatNPR(currentPrice)}) does not cover all allocated costs (${formatNPR(actualCost)}). You lose ${formatNPR(Math.abs(curProfit), { showDecimals: true })} per unit.`,
      });
    } else if (curMargin < desiredMargin) {
      msgs.push({
        tone: 'warning',
        text: `Your current price gives a ${formatPercent(curMargin)} margin, which is below your target profit margin of ${desiredMargin}%.`,
      });
    } else {
      msgs.push({
        tone: 'success',
        text: `Your current selling price meets your ${desiredMargin}% target profit margin (${formatPercent(curMargin)} actual margin).`,
      });
    }

    if (recommendedRoundedPrice > 0 && recommendedRoundedPrice !== currentPrice) {
      const recMargin = calculateProfitMargin(
        decSub(recommendedRoundedPrice, actualCost),
        recommendedRoundedPrice
      );
      msgs.push({
        tone: 'info',
        text: `Adjusting your selling price to ${formatNPR(recommendedRoundedPrice)} achieves approximately ${formatPercent(recMargin)} profit margin after rounding (note: sales volume depends on local demand).`,
      });
    }

    if (compNum && recommendedRoundedPrice > compNum) {
      msgs.push({
        tone: 'warning',
        text: `The target price (${formatNPR(recommendedRoundedPrice)}) is ${formatNPR(recommendedRoundedPrice - compNum)} higher than your competitor's price (${formatNPR(compNum)}). Consider negotiating lower supplier costs if customers are price-sensitive.`,
      });
    }

    if (maxNum && recommendedRoundedPrice > maxNum) {
      const marginAtMax = calculateProfitMargin(decSub(maxNum, actualCost), maxNum);
      msgs.push({
        tone: 'warning',
        text: `At your maximum acceptable price of ${formatNPR(maxNum)}, your achievable margin is ${formatPercent(marginAtMax)}. To reach ${desiredMargin}%, lower actual unit cost to ${formatNPR(maxNum * (1 - desiredMargin / 100))}.`,
      });
    }

    return msgs;
  }, [currentPrice, actualCost, desiredMargin, recommendedRoundedPrice, competitorPrice, maxPrice]);

  // Side-by-Side 3 Scenarios (A: Current, B: Recommended, C: Custom)
  const scenarios = useMemo(() => {
    const build = (label: string, price: number) => {
      const unitProfit = roundCurrency(decSub(price, actualCost));
      const margin = calculateProfitMargin(unitProfit, price);
      const revenue = roundCurrency(decMul(price, expectedQty));
      const totalProfit = roundCurrency(decMul(unitProfit, expectedQty));
      return { label, price, unitProfit, margin, revenue, totalProfit };
    };
    return [
      build('Scenario A: Current Price', currentPrice),
      build(`Scenario B: Recommended (${desiredMargin}%)`, recommendedRoundedPrice),
      build('Scenario C: Custom Price', customScenarioPrice),
    ];
  }, [currentPrice, recommendedRoundedPrice, customScenarioPrice, actualCost, expectedQty, desiredMargin]);

  const sliderMin = Math.max(1, Math.floor(actualCost * 0.7));
  const sliderMax = Math.max(sliderMin + 50, Math.ceil(actualCost * 2.1));

  const handleApplyToProduct = (newPrice: number) => {
    if (!selectedProduct) return;
    updateProduct(selectedProduct.id, { sellingPrice: roundCurrency(newPrice) });
    setCurrentPrice(roundCurrency(newPrice));
    toast.success('Product price updated', `${selectedProduct.name} selling price set to ${formatNPR(newPrice)}.`);
  };

  const handleSaveScenario = () => {
    savePricingScenario({
      productId: selectedProduct?.id,
      name: `${selectedProduct?.name ?? 'Custom Item'} @ ${formatNPR(sliderPrice)}`,
      currentPrice,
      simulatedPrice: sliderPrice,
      actualCost,
      expectedQuantity: expectedQty,
      expectedProfit: sliderMetrics.expectedProfit,
      marginPercent: sliderMetrics.margin,
      notes: `Rounding: ${roundingRule}`,
    });
    toast.success('Pricing scenario saved');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Smart Pricing Assistant"
        subtitle="Find the right selling price using your true unit cost, target margin, rounding rules, and side-by-side scenarios"
        badge={<Badge variant="primary">Rule-Based Engine</Badge>}
      />

      {/* Inputs Card */}
      <Card>
        <CardHeader title="Pricing Inputs" subtitle="Pick an existing product or type any actual cost to calculate recommended selling prices" />
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            label="Select Product"
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
          >
            {activeProducts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <Input
            label="Actual Cost / Unit"
            type="number"
            min="0"
            step="0.01"
            prefixText="Rs."
            helpText="Landed cost + allocated shop overhead per unit"
            value={actualCost}
            onChange={(e) => setActualCost(Math.max(0, safeNum(e.target.value, 0)))}
          />
          <Input
            label="Current Selling Price"
            type="number"
            min="0"
            step="0.01"
            prefixText="Rs."
            value={currentPrice}
            onChange={(e) => setCurrentPrice(Math.max(0, safeNum(e.target.value, 0)))}
          />
          <Input
            label="Expected Sales Quantity"
            type="number"
            min="1"
            value={expectedQty}
            onChange={(e) => setExpectedQty(Math.max(1, safeNum(e.target.value, 1)))}
          />
          <Input
            label="Desired Profit Margin"
            type="number"
            min="1"
            max="95"
            suffixText="%"
            value={desiredMargin}
            onChange={(e) => setDesiredMargin(Math.min(95, Math.max(0, safeNum(e.target.value, 0))))}
          />
          <Input
            label="Desired Markup"
            type="number"
            min="1"
            max="400"
            suffixText="%"
            value={desiredMarkup}
            onChange={(e) => setDesiredMarkup(Math.max(0, safeNum(e.target.value, 0)))}
          />
          <Input
            label="Competitor Price (Optional)"
            type="number"
            min="0"
            prefixText="Rs."
            placeholder="e.g., 720"
            value={competitorPrice}
            onChange={(e) => setCompetitorPrice(e.target.value)}
          />
          <Input
            label="Max Acceptable Price (Optional)"
            type="number"
            min="0"
            prefixText="Rs."
            placeholder="e.g., 750"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
          />
        </div>

        {/* Rounding Rules */}
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#E4E7EC] dark:border-slate-800 pt-4 text-xs">
          <span className="font-medium text-[#667085]">Price Rounding:</span>
          {(
            [
              ['none', 'Exact (No rounding)'],
              ['nearest_1', 'Nearest Rs. 1'],
              ['nearest_5', 'Nearest Rs. 5'],
              ['nearest_10', 'Nearest Rs. 10'],
              ['custom', 'Custom step'],
            ] as const
          ).map(([rule, label]) => (
            <button
              key={rule}
              type="button"
              onClick={() => setRoundingRule(rule)}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                roundingRule === rule
                  ? 'bg-[#087F5B] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-[#475467] dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
          {roundingRule === 'custom' ? (
            <input
              type="number"
              min="1"
              value={customRoundStep}
              onChange={(e) => setCustomRoundStep(Math.max(1, safeNum(e.target.value, 5)))}
              className="w-20 rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-2 py-1 text-center font-semibold"
            />
          ) : null}
        </div>
      </Card>

      {/* Recommendations + Interactive Price Slider */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Interactive Slider */}
        <Card className="xl:col-span-7">
          <CardHeader
            title="Interactive Price Explorer"
            subtitle="Slide to test any selling price and immediately see profit, margin, and break-even status"
            action={
              <Badge
                variant={
                  sliderPrice > actualCost
                    ? 'success'
                    : sliderPrice < actualCost
                      ? 'danger'
                      : 'info'
                }
              >
                {sliderMetrics.breakEvenStatus}
              </Badge>
            }
          />

          <div className="mt-5">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-[#667085]">Test Selling Price</span>
              <span className="text-2xl sm:text-3xl font-bold tabular-nums text-[#087F5B]">
                {formatNPR(sliderPrice, { showDecimals: true })}
              </span>
            </div>
            <input
              type="range"
              min={sliderMin}
              max={sliderMax}
              step={1}
              value={Math.min(sliderMax, Math.max(sliderMin, sliderPrice))}
              onChange={(e) => setSliderPrice(Number(e.target.value))}
              className="ps-slider mt-3 w-full"
            />
            <div className="mt-1 flex justify-between text-[11px] text-[#667085] tabular-nums">
              <span>{formatNPR(sliderMin)}</span>
              <span>Break-even: {formatNPR(actualCost)}</span>
              <span>{formatNPR(sliderMax)}</span>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-xl bg-[#F6F8FA] dark:bg-slate-900/60 p-3">
              <p className="text-[#667085]">Profit / Unit</p>
              <p className={`mt-1 text-base font-bold tabular-nums ${sliderMetrics.unitProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                {formatNPR(sliderMetrics.unitProfit, { showDecimals: true, showSign: true })}
              </p>
            </div>
            <div className="rounded-xl bg-[#F6F8FA] dark:bg-slate-900/60 p-3">
              <p className="text-[#667085]">Profit Margin</p>
              <p className="mt-1 text-base font-bold tabular-nums">{formatPercent(sliderMetrics.margin)}</p>
              <p className="text-[10px] text-[#667085]">Markup: {formatPercent(sliderMetrics.markup)}</p>
            </div>
            <div className="rounded-xl bg-[#F6F8FA] dark:bg-slate-900/60 p-3">
              <p className="text-[#667085]">Expected Revenue</p>
              <p className="mt-1 text-base font-bold tabular-nums">{formatNPR(sliderMetrics.expectedRevenue)}</p>
            </div>
            <div className="rounded-xl bg-[#F6F8FA] dark:bg-slate-900/60 p-3">
              <p className="text-[#667085]">Expected Profit</p>
              <p className={`mt-1 text-base font-bold tabular-nums ${sliderMetrics.expectedProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                {formatNPR(sliderMetrics.expectedProfit, { showSign: true })}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {selectedProduct ? (
              <Button size="sm" leftIcon={<Tag className="h-3.5 w-3.5" />} onClick={() => handleApplyToProduct(sliderPrice)}>
                Apply {formatNPR(sliderPrice)} to {selectedProduct.name}
              </Button>
            ) : null}
            <Button size="sm" variant="outline" leftIcon={<Save className="h-3.5 w-3.5" />} onClick={handleSaveScenario}>
              Save Scenario
            </Button>
          </div>
        </Card>

        {/* Practical Pricing Guidance */}
        <Card className="xl:col-span-5">
          <CardHeader
            title="Practical Pricing Guidance"
            subtitle="Transparent rule-based analysis based on your real numbers"
          />
          <div className="mt-4 space-y-2.5">
            {recommendations.map((rec, i) => {
              const styles = {
                danger: 'border-red-200 bg-red-50 text-red-900 dark:bg-red-950/30 dark:text-red-200 dark:border-red-900',
                warning: 'border-amber-200 bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200 dark:border-amber-900',
                success: 'border-emerald-200 bg-[#E7F5EF]/70 text-[#065F46] dark:bg-emerald-950/30 dark:text-emerald-200 dark:border-emerald-900',
                info: 'border-blue-200 bg-blue-50 text-blue-900 dark:bg-blue-950/30 dark:text-blue-200 dark:border-blue-900',
              }[rec.tone];
              const Icon =
                rec.tone === 'success'
                  ? CheckCircle2
                  : rec.tone === 'info'
                    ? Info
                    : AlertTriangle;
              return (
                <div key={i} className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs leading-relaxed ${styles}`}>
                  <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{rec.text}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-4 rounded-xl bg-[#F6F8FA] dark:bg-slate-900/60 p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-[#667085]">Target {desiredMargin}% Margin Price:</span>
              <strong className="tabular-nums text-[#087F5B]">
                {formatNPR(recommendedRoundedPrice, { showDecimals: true })}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#667085]">Target {desiredMarkup}% Markup Price:</span>
              <strong className="tabular-nums text-[#2563EB]">
                {formatNPR(recommendedMarkupPrice, { showDecimals: true })}
              </strong>
            </div>
          </div>
        </Card>
      </div>

      {/* Recommended Prices Table + Side-by-Side 3 Scenarios */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card padding="none" className="xl:col-span-6 overflow-hidden">
          <div className="p-5 pb-3">
            <CardHeader
              title="Recommended Selling Price Ladder"
              subtitle={`Calculated from Actual Cost ${formatNPR(actualCost, { showDecimals: true })} with ${roundingRule.replace('_', ' ')} rounding`}
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead>
                <tr className="border-y border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[#667085]">
                  <th className="px-4 py-2.5">Target Margin</th>
                  <th className="px-3 py-2.5 text-right">Exact Price</th>
                  <th className="px-3 py-2.5 text-right">Rounded Price</th>
                  <th className="px-3 py-2.5 text-right">Profit / u</th>
                  <th className="px-3 py-2.5 text-right">Actual Margin</th>
                  <th className="px-4 py-2.5 text-right">Expected Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
                {benchmarkRows.map((row) => (
                  <tr
                    key={row.targetMargin}
                    onClick={() => setSliderPrice(row.rounded)}
                    className="cursor-pointer hover:bg-[#E7F5EF]/40 dark:hover:bg-emerald-950/20"
                  >
                    <td className="px-4 py-2.5 font-semibold">{row.targetMargin}%</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-[#667085]">
                      {formatNPR(row.exact, { showDecimals: true })}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums text-[#087F5B]">
                      {formatNPR(row.rounded, { showDecimals: true })}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-[#16A34A]">
                      {formatNPR(row.unitProfit, { showDecimals: true })}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatPercent(row.resultingMargin)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums">
                      {formatNPR(row.expectedProfit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Side-by-Side Scenario Comparison (A, B, C) */}
        <Card className="xl:col-span-6">
          <CardHeader
            title="Pricing Scenario Comparison"
            subtitle={`Compare Current vs Recommended vs Custom price over ${expectedQty} units`}
            action={
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-[#667085]">Scenario C:</span>
                <input
                  type="number"
                  min="0"
                  value={customScenarioPrice}
                  onChange={(e) => setCustomScenarioPrice(Math.max(0, safeNum(e.target.value, 0)))}
                  className="w-24 rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-2 py-1 text-right font-semibold"
                />
              </div>
            }
          />
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {scenarios.map((sc, idx) => (
              <div
                key={sc.label}
                className={`rounded-2xl border p-3.5 ${
                  idx === 1
                    ? 'border-[#087F5B] bg-[#E7F5EF]/35 dark:bg-emerald-950/20'
                    : 'border-[#E4E7EC] dark:border-slate-800'
                }`}
              >
                <p className="text-[11px] font-semibold text-[#667085]">{sc.label}</p>
                <p className="mt-1 text-xl font-bold tabular-nums">{formatNPR(sc.price, { showDecimals: true })}</p>
                <div className="mt-3 space-y-1.5 border-t border-[#E4E7EC] dark:border-slate-800 pt-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#667085]">Profit / u</span>
                    <span className={`font-semibold tabular-nums ${sc.unitProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                      {formatNPR(sc.unitProfit, { showDecimals: true, showSign: true })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#667085]">Margin</span>
                    <span className="font-semibold tabular-nums">{formatPercent(sc.margin)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#667085]">Est. Revenue</span>
                    <span className="tabular-nums">{formatNPR(sc.revenue)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#667085]">Est. Profit</span>
                    <span className={`font-bold tabular-nums ${sc.totalProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                      {formatNPR(sc.totalProfit, { showSign: true })}
                    </span>
                  </div>
                </div>
                {selectedProduct && idx > 0 ? (
                  <Button
                    size="xs"
                    variant={idx === 1 ? 'primary' : 'outline'}
                    className="mt-3 w-full"
                    onClick={() => handleApplyToProduct(sc.price)}
                  >
                    Use This Price
                  </Button>
                ) : null}
              </div>
            ))}
          </div>

          {pricingScenarios.length > 0 ? (
            <div className="mt-4 border-t border-[#E4E7EC] dark:border-slate-800 pt-3">
              <p className="mb-2 text-xs font-semibold text-[#667085]">Saved Pricing Scenarios</p>
              <div className="space-y-1.5">
                {pricingScenarios.map((ps) => (
                  <div key={ps.id} className="flex items-center justify-between rounded-lg bg-[#F6F8FA] dark:bg-slate-900/50 px-3 py-2 text-xs">
                    <div>
                      <span className="font-semibold">{ps.name}</span>
                      <span className="ml-2 text-[#667085]">
                        Margin {formatPercent(ps.marginPercent)} • Est. Profit {formatNPR(ps.expectedProfit)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => deletePricingScenario(ps.id)}
                      className="text-[#667085] hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
